import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { DatabaseService } from '../../database/database.service';
import { CurrentUserPayload } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/constants/roles.enum';
import { UpsertMaterialDto } from './dto/upsert-material.dto';
import {
  inferMimeTypeFromFilename,
  MaterialsStorageService,
  toPublicMaterialUrl,
} from './materials-storage.service';
import { AiSyncResult, MaterialsAiSyncService } from './materials-ai-sync.service';

interface LessonScopeRow {
  lesson_id: string;
  course_id: string;
  course_code: string;
  instructor_id: string;
  is_published: boolean;
}

interface MaterialWithScopeRow extends LessonScopeRow {
  id: string;
  type: string;
  file_url: string | null;
  transcript: string | null;
  duration_seconds: number | null;
  created_at: Date;
}

export interface StreamableMaterialFile {
  filePath: string;
  fileName: string;
  mimeType: string;
}

@Injectable()
export class MaterialsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly storage: MaterialsStorageService,
    private readonly aiSync: MaterialsAiSyncService,
  ) {}

  private normalizeType(rawType: string | undefined, file?: Express.Multer.File): string {
    if (rawType) {
      return rawType === 'slide' ? 'slides' : rawType;
    }
    const ext = file ? path.extname(file.originalname || '').toLowerCase() : '';
    if (ext === '.pdf') return 'slides';
    if (ext === '.vtt' || ext === '.srt') return 'transcript';
    if (ext === '.md' || ext === '.txt') return 'notes';
    if (ext === '.mp4' || ext === '.webm' || ext === '.ogg') return 'video';
    return 'file';
  }

  private validateExternalUrl(url?: string): string | null {
    if (!url || !url.trim()) {
      return null;
    }
    const trimmed = url.trim();
    if (!/^https?:\/\//i.test(trimmed)) {
      throw new BadRequestException('URL học liệu phải bắt đầu bằng http:// hoặc https://');
    }
    return trimmed;
  }

  private async verifyLessonOwnership(
    lessonId: string,
    currentUser: CurrentUserPayload,
  ): Promise<LessonScopeRow> {
    const scope = await this.db.queryOne<LessonScopeRow>(
      `SELECT l.id AS lesson_id, c.id AS course_id, c.code AS course_code,
              c.instructor_id, c.is_published
       FROM lessons l
       JOIN sections s ON l.section_id = s.id
       JOIN courses c ON s.course_id = c.id
       WHERE l.id = $1`,
      [lessonId],
    );

    if (!scope) {
      throw new NotFoundException(`Không tìm thấy bài học với ID: ${lessonId}`);
    }

    const isAdmin = currentUser.role === Role.ADMIN;
    const isOwner = currentUser.userId === scope.instructor_id;
    if (!isAdmin && !isOwner) {
      throw new ForbiddenException('Bạn không có quyền quản lý học liệu của khóa học này');
    }

    return scope;
  }

  private async getMaterialWithScope(materialId: string): Promise<MaterialWithScopeRow> {
    const row = await this.db.queryOne<MaterialWithScopeRow>(
      `SELECT m.id, m.lesson_id, m.type, m.file_url, m.transcript, m.duration_seconds, m.created_at,
              c.id AS course_id, c.code AS course_code, c.instructor_id, c.is_published
       FROM materials m
       JOIN lessons l ON m.lesson_id = l.id
       JOIN sections s ON l.section_id = s.id
       JOIN courses c ON s.course_id = c.id
       WHERE m.id = $1`,
      [materialId],
    );

    if (!row) {
      throw new NotFoundException(`Không tìm thấy học liệu với ID: ${materialId}`);
    }

    return row;
  }

  private formatMaterial(row: {
    id: string;
    lesson_id: string;
    type: string;
    file_url: string | null;
    transcript: string | null;
    duration_seconds: number | null;
    created_at?: Date;
  }) {
    return {
      id: row.id,
      lessonId: row.lesson_id,
      type: row.type,
      fileUrl: toPublicMaterialUrl(row.id, row.file_url),
      hasTranscript: Boolean(row.transcript),
      transcript: row.transcript,
      durationSeconds: row.duration_seconds,
      createdAt: row.created_at,
    };
  }

  async createForLesson(
    lessonId: string,
    dto: UpsertMaterialDto,
    file: Express.Multer.File | undefined,
    currentUser: CurrentUserPayload,
  ) {
    const scope = await this.verifyLessonOwnership(lessonId, currentUser);
    const externalUrl = file ? null : this.validateExternalUrl(dto.fileUrl);
    const transcript = dto.transcript?.trim() || null;

    if (!file && !externalUrl && !transcript) {
      throw new BadRequestException(
        'Cần cung cấp tệp tải lên, đường dẫn fileUrl hợp lệ hoặc nội dung transcript',
      );
    }

    const stored = file ? await this.storage.save(file) : null;
    const storedUrl = stored ? stored.storagePath : externalUrl;
    const resolvedType = this.normalizeType(dto.type, file);

    let created: any;
    try {
      created = await this.db.queryOne(
        `INSERT INTO materials (lesson_id, type, file_url, transcript, duration_seconds)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, lesson_id, type, file_url, transcript, duration_seconds, created_at`,
        [lessonId, resolvedType, storedUrl, transcript, dto.durationSeconds ?? null],
      );
    } catch (err) {
      if (stored) {
        await this.storage.delete(stored.storagePath);
      }
      throw err;
    }

    const aiSync: AiSyncResult = await this.aiSync.syncMaterial({
      materialId: created.id,
      courseCode: scope.course_code,
      lessonId,
      type: created.type,
      fileUrl: created.file_url,
    });

    return {
      success: true,
      message: 'Tải lên học liệu thành công',
      data: {
        ...this.formatMaterial(created),
        aiSync,
      },
    };
  }

  async update(
    materialId: string,
    dto: UpsertMaterialDto,
    file: Express.Multer.File | undefined,
    currentUser: CurrentUserPayload,
  ) {
    const existing = await this.getMaterialWithScope(materialId);
    const isAdmin = currentUser.role === Role.ADMIN;
    if (!isAdmin && existing.instructor_id !== currentUser.userId) {
      throw new ForbiddenException('Bạn không có quyền cập nhật học liệu này');
    }

    const externalUrl = file ? null : this.validateExternalUrl(dto.fileUrl);
    const stored = file ? await this.storage.save(file) : null;
    const nextFileUrl = stored
      ? stored.storagePath
      : externalUrl !== null
        ? externalUrl
        : existing.file_url;
    const nextTranscript =
      dto.transcript !== undefined ? dto.transcript.trim() || null : existing.transcript;

    if (!nextFileUrl && !nextTranscript) {
      if (stored) {
        await this.storage.delete(stored.storagePath);
      }
      throw new BadRequestException('Học liệu phải có ít nhất fileUrl hoặc transcript');
    }

    const nextType = dto.type || file ? this.normalizeType(dto.type, file) : existing.type;
    const nextDuration =
      dto.durationSeconds !== undefined ? dto.durationSeconds : existing.duration_seconds;

    let updated: any;
    try {
      updated = await this.db.queryOne(
        `UPDATE materials
         SET type = $1, file_url = $2, transcript = $3, duration_seconds = $4
         WHERE id = $5
         RETURNING id, lesson_id, type, file_url, transcript, duration_seconds, created_at`,
        [nextType, nextFileUrl, nextTranscript, nextDuration, materialId],
      );
    } catch (err) {
      if (stored) {
        await this.storage.delete(stored.storagePath);
      }
      throw err;
    }

    if (existing.file_url && existing.file_url !== nextFileUrl) {
      await this.storage.delete(existing.file_url);
    }

    const aiSync: AiSyncResult = await this.aiSync.syncMaterial({
      materialId: updated.id,
      courseCode: existing.course_code,
      lessonId: existing.lesson_id,
      type: updated.type,
      fileUrl: updated.file_url,
    });

    return {
      success: true,
      message: 'Cập nhật học liệu thành công',
      data: {
        ...this.formatMaterial(updated),
        aiSync,
      },
    };
  }

  async delete(materialId: string, currentUser: CurrentUserPayload) {
    const existing = await this.getMaterialWithScope(materialId);
    const isAdmin = currentUser.role === Role.ADMIN;
    if (!isAdmin && existing.instructor_id !== currentUser.userId) {
      throw new ForbiddenException('Bạn không có quyền xóa học liệu này');
    }

    await this.db.query('DELETE FROM materials WHERE id = $1', [materialId]);
    if (existing.file_url) {
      await this.storage.delete(existing.file_url);
    }
    await this.aiSync.removeMaterial(materialId);

    return {
      success: true,
      message: 'Đã xóa học liệu thành công',
    };
  }

  async syncAi(materialId: string, currentUser: CurrentUserPayload) {
    const existing = await this.getMaterialWithScope(materialId);
    const isAdmin = currentUser.role === Role.ADMIN;
    if (!isAdmin && existing.instructor_id !== currentUser.userId) {
      throw new ForbiddenException('Bạn không có quyền đồng bộ học liệu này');
    }

    const aiSync = await this.aiSync.syncMaterial({
      materialId: existing.id,
      courseCode: existing.course_code,
      lessonId: existing.lesson_id,
      type: existing.type,
      fileUrl: existing.file_url,
    });

    return {
      success: true,
      data: {
        materialId: existing.id,
        aiSync,
      },
    };
  }

  async getStreamableFile(
    materialId: string,
    currentUser: CurrentUserPayload,
  ): Promise<StreamableMaterialFile> {
    const material = await this.getMaterialWithScope(materialId);
    const isAdmin = currentUser.role === Role.ADMIN;
    const isOwner = currentUser.userId === material.instructor_id;

    if (!isAdmin && !isOwner) {
      if (!material.is_published) {
        throw new ForbiddenException('Khóa học này chưa được xuất bản');
      }
      const enrollment = await this.db.queryOne(
        `SELECT 1 FROM enrollments
         WHERE course_id = $1 AND student_id = $2 AND status IN ('active', 'completed')`,
        [material.course_id, currentUser.userId],
      );
      if (!enrollment) {
        throw new ForbiddenException('Bạn chưa đăng ký khóa học này');
      }
    }

    const localPath = material.file_url ? this.storage.resolveLocalPath(material.file_url) : null;
    if (!localPath || !fs.existsSync(localPath)) {
      throw new NotFoundException('Không tìm thấy tệp học liệu trên máy chủ');
    }

    const fileName = path.basename(localPath);
    return {
      filePath: localPath,
      fileName,
      mimeType: inferMimeTypeFromFilename(fileName),
    };
  }

  async cleanupForLesson(lessonId: string): Promise<void> {
    const rows = await this.db.query<{ id: string; file_url: string | null }>(
      'SELECT id, file_url FROM materials WHERE lesson_id = $1',
      [lessonId],
    );
    for (const row of rows) {
      if (row.file_url) {
        await this.storage.delete(row.file_url);
      }
      await this.aiSync.removeMaterial(row.id);
    }
  }
}
