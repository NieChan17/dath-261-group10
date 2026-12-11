import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { CurrentUserPayload } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/constants/roles.enum';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateReportDto } from './dto/create-report.dto';
import { ResolveReportDto } from './dto/resolve-report.dto';
import { QueryReportsDto } from './dto/query-reports.dto';

export interface AbuseReportRecord {
  id: string;
  reporter_id: string;
  target_type: 'thread' | 'comment' | 'user';
  target_id: string;
  reason: string;
  description: string | null;
  status: 'pending' | 'investigating' | 'resolved' | 'dismissed';
  action_taken: string;
  resolution_note: string | null;
  resolved_by: string | null;
  resolved_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private async fetchTargetPreview(targetType: string, targetId: string) {
    if (targetType === 'thread') {
      const thread = await this.db.queryOne<{
        title: string;
        content: string;
        author_id: string;
        author_name: string;
        is_hidden: boolean;
      }>(
        `SELECT t.title, t.content, t.author_id, t.is_hidden, u.full_name AS author_name
         FROM discussion_threads t
         JOIN users u ON t.author_id = u.id
         WHERE t.id = $1`,
        [targetId],
      );
      return thread
        ? {
            title: thread.title,
            snippet: thread.content.length > 200 ? `${thread.content.slice(0, 200)}...` : thread.content,
            authorId: thread.author_id,
            authorName: thread.author_name,
            isHidden: thread.is_hidden,
          }
        : null;
    } else if (targetType === 'comment') {
      const comment = await this.db.queryOne<{
        content: string;
        author_id: string;
        author_name: string;
        is_hidden: boolean;
        thread_id: string;
      }>(
        `SELECT c.content, c.author_id, c.is_hidden, c.thread_id, u.full_name AS author_name
         FROM comments c
         JOIN users u ON c.author_id = u.id
         WHERE c.id = $1`,
        [targetId],
      );
      return comment
        ? {
            snippet: comment.content.length > 200 ? `${comment.content.slice(0, 200)}...` : comment.content,
            authorId: comment.author_id,
            authorName: comment.author_name,
            isHidden: comment.is_hidden,
            threadId: comment.thread_id,
          }
        : null;
    } else if (targetType === 'user') {
      const user = await this.db.queryOne<{ id: string; full_name: string; email: string }>(
        `SELECT id, full_name, email FROM users WHERE id = $1`,
        [targetId],
      );
      return user
        ? {
            authorId: user.id,
            authorName: user.full_name,
            email: user.email,
          }
        : null;
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // 1. Tạo báo cáo vi phạm (Mọi người dùng đã đăng nhập)
  // ---------------------------------------------------------------------------
  async createReport(dto: CreateReportDto, user: CurrentUserPayload) {
    // 1. Verify that target exists
    const preview = await this.fetchTargetPreview(dto.targetType, dto.targetId);
    if (!preview) {
      throw new NotFoundException(`Đối tượng ${dto.targetType} cần báo cáo không tồn tại`);
    }

    // 2. Prevent duplicate pending report from the same user on the same target
    const existing = await this.db.queryOne(
      `SELECT id FROM abuse_reports
       WHERE reporter_id = $1 AND target_type = $2 AND target_id = $3 AND status IN ('pending', 'investigating')`,
      [user.userId, dto.targetType, dto.targetId],
    );
    if (existing) {
      throw new ConflictException('Bạn đã gửi báo cáo vi phạm cho đối tượng này và đang chờ xử lý');
    }

    // 3. Insert report
    const created = await this.db.queryOne<AbuseReportRecord>(
      `INSERT INTO abuse_reports (reporter_id, target_type, target_id, reason, description, status, action_taken, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'pending', 'none', NOW(), NOW())
       RETURNING *`,
      [
        user.userId,
        dto.targetType,
        dto.targetId,
        dto.reason,
        dto.description ? dto.description.trim() : null,
      ],
    );

    return {
      success: true,
      message: 'Gửi báo cáo vi phạm thành công. Ban quản trị sẽ sớm xem xét xử lý.',
      data: created,
    };
  }

  // ---------------------------------------------------------------------------
  // 2. Xem các báo cáo của bản thân (Người dùng)
  // ---------------------------------------------------------------------------
  async findMyReports(user: CurrentUserPayload, query: QueryReportsDto) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(50, Math.max(1, query.limit || 15));
    const offset = (page - 1) * limit;

    const countRes = await this.db.queryOne<{ count: string }>(
      `SELECT COUNT(*)::text as count FROM abuse_reports WHERE reporter_id = $1`,
      [user.userId],
    );
    const total = parseInt(countRes?.count || '0', 10);

    const rows = await this.db.query<AbuseReportRecord>(
      `SELECT r.*
       FROM abuse_reports r
       WHERE r.reporter_id = $1
       ORDER BY r.created_at DESC
       LIMIT $2 OFFSET $3`,
      [user.userId, limit, offset],
    );

    const enriched = await Promise.all(
      rows.map(async (row) => ({
        ...row,
        targetPreview: await this.fetchTargetPreview(row.target_type, row.target_id),
      })),
    );

    return {
      success: true,
      data: enriched,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 3. Danh sách toàn bộ báo cáo vi phạm (Giảng viên & Quản trị viên)
  // ---------------------------------------------------------------------------
  async findAllReports(query: QueryReportsDto, user: CurrentUserPayload) {
    if (user.role !== Role.ADMIN && user.role !== Role.INSTRUCTOR) {
      throw new ForbiddenException('Chỉ Quản trị viên hoặc Giảng viên mới có quyền xem danh sách báo cáo vi phạm');
    }

    const page = Math.max(1, query.page || 1);
    const limit = Math.min(50, Math.max(1, query.limit || 15));
    const offset = (page - 1) * limit;

    const conditions: string[] = ['1=1'];
    const params: any[] = [];

    if (query.status) {
      params.push(query.status);
      conditions.push(`r.status = $${params.length}`);
    }

    if (query.targetType) {
      params.push(query.targetType);
      conditions.push(`r.target_type = $${params.length}`);
    }

    const whereClause = conditions.join(' AND ');

    const countRes = await this.db.queryOne<{ count: string }>(
      `SELECT COUNT(*)::text as count FROM abuse_reports r WHERE ${whereClause}`,
      params,
    );
    const total = parseInt(countRes?.count || '0', 10);

    const rows = await this.db.query(
      `SELECT r.*,
              u.full_name AS reporter_name, u.email AS reporter_email,
              resolver.full_name AS resolver_name
       FROM abuse_reports r
       JOIN users u ON r.reporter_id = u.id
       LEFT JOIN users resolver ON r.resolved_by = resolver.id
       WHERE ${whereClause}
       ORDER BY CASE WHEN r.status = 'pending' THEN 0 WHEN r.status = 'investigating' THEN 1 ELSE 2 END, r.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset],
    );

    const enriched = await Promise.all(
      rows.map(async (row) => ({
        id: row.id,
        targetType: row.target_type,
        targetId: row.target_id,
        reason: row.reason,
        description: row.description,
        status: row.status,
        actionTaken: row.action_taken,
        resolutionNote: row.resolution_note,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        resolvedAt: row.resolved_at,
        reporter: {
          id: row.reporter_id,
          fullName: row.reporter_name,
          email: row.reporter_email,
        },
        resolver: row.resolved_by
          ? {
              id: row.resolved_by,
              fullName: row.resolver_name,
            }
          : null,
        targetPreview: await this.fetchTargetPreview(row.target_type, row.target_id),
      })),
    );

    return {
      success: true,
      data: enriched,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 4. Xem chi tiết báo cáo vi phạm
  // ---------------------------------------------------------------------------
  async getReportDetail(id: string, user: CurrentUserPayload) {
    const report = await this.db.queryOne<{
      id: string;
      reporter_id: string;
      target_type: 'thread' | 'comment' | 'user';
      target_id: string;
      reason: string;
      description: string | null;
      status: 'pending' | 'investigating' | 'resolved' | 'dismissed';
      action_taken: string;
      resolution_note: string | null;
      resolved_by: string | null;
      resolved_at: Date | null;
      created_at: Date;
      updated_at: Date;
      reporter_name: string;
      reporter_email: string;
      resolver_name: string | null;
    }>(
      `SELECT r.*,
              u.full_name AS reporter_name, u.email AS reporter_email,
              resolver.full_name AS resolver_name
       FROM abuse_reports r
       JOIN users u ON r.reporter_id = u.id
       LEFT JOIN users resolver ON r.resolved_by = resolver.id
       WHERE r.id = $1`,
      [id],
    );

    if (!report) {
      throw new NotFoundException('Không tìm thấy báo cáo vi phạm');
    }

    const isAdmin = user.role === Role.ADMIN;
    const isInstructor = user.role === Role.INSTRUCTOR;
    const isReporter = user.userId === report.reporter_id;

    if (!isAdmin && !isInstructor && !isReporter) {
      throw new ForbiddenException('Bạn không có quyền xem báo cáo vi phạm này');
    }

    const preview = await this.fetchTargetPreview(report.target_type, report.target_id);

    return {
      success: true,
      data: {
        ...report,
        targetPreview: preview,
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 5. Xử lý giải quyết hoặc bác bỏ báo cáo (Admin, Instructor)
  // ---------------------------------------------------------------------------
  async resolveReport(id: string, dto: ResolveReportDto, user: CurrentUserPayload) {
    if (user.role !== Role.ADMIN && user.role !== Role.INSTRUCTOR) {
      throw new ForbiddenException('Chỉ Quản trị viên hoặc Giảng viên mới có quyền xử lý báo cáo vi phạm');
    }

    const report = await this.db.queryOne<AbuseReportRecord>(
      'SELECT * FROM abuse_reports WHERE id = $1',
      [id],
    );
    if (!report) {
      throw new NotFoundException('Không tìm thấy báo cáo vi phạm');
    }

    const actionTaken = dto.actionTaken || 'none';

    // Execute requested moderation action on the target
    if (actionTaken === 'content_hidden') {
      if (report.target_type === 'thread') {
        await this.db.query('UPDATE discussion_threads SET is_hidden = true WHERE id = $1', [
          report.target_id,
        ]);
      } else if (report.target_type === 'comment') {
        await this.db.query('UPDATE comments SET is_hidden = true WHERE id = $1', [
          report.target_id,
        ]);
      }
    } else if (actionTaken === 'content_deleted') {
      if (report.target_type === 'thread') {
        await this.db.query('DELETE FROM discussion_threads WHERE id = $1', [report.target_id]);
      } else if (report.target_type === 'comment') {
        await this.db.query('DELETE FROM comments WHERE id = $1', [report.target_id]);
      }
    }

    const updated = await this.db.queryOne<AbuseReportRecord>(
      `UPDATE abuse_reports
       SET status = $1, action_taken = $2, resolution_note = $3,
           resolved_by = $4, resolved_at = NOW(), updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [
        dto.status,
        actionTaken,
        dto.resolutionNote ? dto.resolutionNote.trim() : null,
        user.userId,
        id,
      ],
    );

    // Send notification to the reporter
    await this.notificationsService.create({
      userId: report.reporter_id,
      type: 'report_resolved',
      title: 'Báo cáo vi phạm của bạn đã được xử lý',
      message: dto.status === 'resolved'
        ? `Báo cáo về ${report.target_type} của bạn đã được giải quyết với biện pháp: ${actionTaken}. Cảm ơn bạn đã đóng góp xây dựng môi trường học tập văn minh!`
        : `Báo cáo về ${report.target_type} của bạn đã được xem xét và kết luận không có vi phạm.`,
      data: {
        reportId: id,
        status: dto.status,
        actionTaken,
      },
    });

    return {
      success: true,
      message: 'Xử lý báo cáo vi phạm thành công',
      data: updated,
    };
  }
}
