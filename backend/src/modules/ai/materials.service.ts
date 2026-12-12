import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { DatabaseService } from '../../database/database.service';
import { CurrentUserPayload } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/constants/roles.enum';

export const MATERIAL_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads/materials');
export const MATERIAL_FILE_ROUTE = '/api/v1/materials/files/';

const MATERIAL_FILES: Record<string, { type: 'video' | 'slide' | 'file'; mime: string }> = {
  '.mp4': { type: 'video', mime: 'video/mp4' },
  '.webm': { type: 'video', mime: 'video/webm' },
  '.pdf': { type: 'slide', mime: 'application/pdf' },
  '.ppt': { type: 'slide', mime: 'application/vnd.ms-powerpoint' },
  '.pptx': {
    type: 'slide',
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  },
  '.doc': { type: 'file', mime: 'application/msword' },
  '.docx': {
    type: 'file',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
};

const STORED_FILENAME_RE = /^[0-9a-f-]{36}\.[a-z0-9]+$/;

export type IngestStatus = 'queued' | 'unavailable' | 'skipped';

@Injectable()
export class MaterialsService {
  private readonly logger = new Logger(MaterialsService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly config: ConfigService,
  ) {}

  async upload(lessonId: string, file: Express.Multer.File | undefined, user: CurrentUserPayload) {
    if (!file?.buffer?.length) {
      throw new BadRequestException('Choose a file that is not empty');
    }
    const extension = path.extname(file.originalname).toLowerCase();
    const format = MATERIAL_FILES[extension];
    if (!format) {
      throw new BadRequestException('Choose an MP4, WebM, PDF, PPT, PPTX, DOC, or DOCX file');
    }

    const lesson = await this.db.queryOne<{ course_code: string; instructor_id: string }>(
      `SELECT c.code AS course_code, c.instructor_id
       FROM lessons l
       JOIN sections s ON s.id = l.section_id
       JOIN courses c ON c.id = s.course_id
       WHERE l.id = $1`,
      [lessonId],
    );
    if (!lesson) {
      throw new NotFoundException('Lesson not found');
    }
    if (user.role !== Role.ADMIN && lesson.instructor_id !== user.userId) {
      throw new ForbiddenException('You cannot edit materials of this course');
    }

    const filename = `${randomUUID()}${extension}`;
    await fs.promises.mkdir(MATERIAL_UPLOAD_DIR, { recursive: true });
    await fs.promises.writeFile(path.join(MATERIAL_UPLOAD_DIR, filename), file.buffer);

    const fileUrl = `${MATERIAL_FILE_ROUTE}${filename}`;
    const material = await this.db.queryOne<{ id: string }>(
      'INSERT INTO materials (lesson_id, type, file_url) VALUES ($1, $2, $3) RETURNING id',
      [lessonId, format.type, fileUrl],
    );
    if (!material) {
      throw new Error('Material was not saved');
    }

    const ingest: IngestStatus =
      extension === '.pdf'
        ? await this.sendToAiService(material.id, lesson.course_code, lessonId, file.buffer)
        : 'skipped';

    return {
      success: true,
      data: { id: material.id, lessonId, type: format.type, fileUrl, ingest },
    };
  }

  async resolveFile(filename: string, user: CurrentUserPayload) {
    if (!STORED_FILENAME_RE.test(filename)) {
      throw new NotFoundException('Material file not found');
    }
    const material = await this.db.queryOne<{ course_id: string; instructor_id: string }>(
      `SELECT c.id AS course_id, c.instructor_id
       FROM materials m
       JOIN lessons l ON l.id = m.lesson_id
       JOIN sections s ON s.id = l.section_id
       JOIN courses c ON c.id = s.course_id
       WHERE m.file_url = $1`,
      [`${MATERIAL_FILE_ROUTE}${filename}`],
    );
    if (!material) {
      throw new NotFoundException('Material file not found');
    }
    if (user.role !== Role.ADMIN && material.instructor_id !== user.userId) {
      const enrollment = await this.db.queryOne(
        `SELECT 1 FROM enrollments
         WHERE course_id = $1 AND student_id = $2 AND status IN ('active', 'completed')`,
        [material.course_id, user.userId],
      );
      if (!enrollment) {
        throw new ForbiddenException('You are not enrolled in this course');
      }
    }
    const filePath = path.join(MATERIAL_UPLOAD_DIR, filename);
    if (!fs.existsSync(filePath)) {
      throw new NotFoundException('Material file not found');
    }
    const mime = MATERIAL_FILES[path.extname(filename)]?.mime ?? 'application/octet-stream';
    return { filePath, mime };
  }

  private async sendToAiService(
    materialId: string,
    courseCode: string,
    lessonId: string,
    data: Buffer,
  ): Promise<IngestStatus> {
    const baseUrl = this.config.get<string>('AI_SERVICE_URL') || 'http://rag-service:8000';
    const query = new URLSearchParams({
      material_id: materialId,
      course_id: courseCode,
      lesson_id: lessonId,
      type: 'slides',
    });
    try {
      const response = await fetch(`${baseUrl.replace(/\/$/, '')}/ingest/file?${query}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/pdf',
          'X-Internal-Token': this.config.get<string>('AI_INTERNAL_TOKEN') || '',
        },
        body: new Blob([new Uint8Array(data)]),
      });
      if (response.ok) {
        return 'queued';
      }
      this.logger.warn(`AI ingestion of material ${materialId} returned ${response.status}`);
    } catch {
      this.logger.warn(`AI ingestion of material ${materialId} could not reach the AI service`);
    }
    return 'unavailable';
  }
}
