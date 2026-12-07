import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '../../database/database.service';
import { CurrentUserPayload } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/constants/roles.enum';
import { AskDto } from './dto/ask.dto';

@Injectable()
export class AiService {
  constructor(
    private readonly db: DatabaseService,
    private readonly config: ConfigService,
  ) {}

  async ask(dto: AskDto, user: CurrentUserPayload): Promise<ReadableStream<Uint8Array>> {
    const courseCode = await this.getAccessibleCourseCode(dto.courseId, user);
    const baseUrl = this.config.get<string>('AI_SERVICE_URL') || 'http://rag-service:8000';
    let response: Response;
    try {
      response = await fetch(`${baseUrl.replace(/\/$/, '')}/ask`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Internal-Token': this.config.get<string>('AI_INTERNAL_TOKEN') || '',
        },
        body: JSON.stringify({ course_id: courseCode, question: dto.question }),
      });
    } catch {
      throw new ServiceUnavailableException('AI service is unavailable');
    }
    if (!response.ok || !response.body) {
      throw new ServiceUnavailableException('AI service is unavailable');
    }
    return response.body;
  }

  private async getAccessibleCourseCode(courseId: string, user: CurrentUserPayload): Promise<string> {
    const course = await this.db.queryOne<{ code: string; instructor_id: string }>(
      'SELECT code, instructor_id FROM courses WHERE id = $1',
      [courseId],
    );
    if (!course) {
      throw new NotFoundException('Course not found');
    }
    if (user.role === Role.ADMIN || course.instructor_id === user.userId) {
      return course.code;
    }
    const enrollment = await this.db.queryOne(
      `SELECT 1 FROM enrollments
       WHERE course_id = $1 AND student_id = $2 AND status IN ('active', 'completed')`,
      [courseId, user.userId],
    );
    if (!enrollment) {
      throw new ForbiddenException('You are not enrolled in this course');
    }
    return course.code;
  }
}
