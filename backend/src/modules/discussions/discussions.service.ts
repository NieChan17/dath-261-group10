import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { CurrentUserPayload } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/constants/roles.enum';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateThreadDto } from './dto/create-thread.dto';
import { UpdateThreadDto } from './dto/update-thread.dto';
import { QueryThreadsDto } from './dto/query-threads.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';

@Injectable()
export class DiscussionsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly notificationsService: NotificationsService,
  ) {}

  // ---------------------------------------------------------------------------
  // Helper Checks
  // ---------------------------------------------------------------------------
  private async getLessonContext(lessonId: string) {
    const context = await this.db.queryOne<{
      lesson_id: string;
      lesson_title: string;
      section_id: string;
      course_id: string;
      course_title: string;
      instructor_id: string;
    }>(
      `SELECT l.id AS lesson_id, l.title AS lesson_title,
              s.id AS section_id,
              c.id AS course_id, c.title AS course_title, c.instructor_id
       FROM lessons l
       JOIN sections s ON l.section_id = s.id
       JOIN courses c ON s.course_id = c.id
       WHERE l.id = $1`,
      [lessonId],
    );

    if (!context) {
      throw new NotFoundException(`Không tìm thấy bài học với ID: ${lessonId}`);
    }
    return context;
  }

  private async verifyLessonAccess(lessonId: string, user: CurrentUserPayload) {
    const ctx = await this.getLessonContext(lessonId);

    if (user.role === Role.ADMIN || user.userId === ctx.instructor_id) {
      return ctx;
    }

    if (user.role === Role.STUDENT) {
      const enrollment = await this.db.queryOne<{ id: string; status: string }>(
        `SELECT id, status FROM enrollments
         WHERE student_id = $1 AND course_id = $2 AND status IN ('active', 'completed')`,
        [user.userId, ctx.course_id],
      );
      if (!enrollment) {
        throw new ForbiddenException('Bạn cần đăng ký khóa học này để tham gia thảo luận');
      }
    }

    return ctx;
  }

  private async getThreadContext(threadId: string) {
    const thread = await this.db.queryOne<{
      id: string;
      lesson_id: string;
      author_id: string;
      title: string;
      content: string;
      is_pinned: boolean;
      is_locked: boolean;
      is_resolved: boolean;
      is_hidden: boolean;
      view_count: number;
      upvotes: number;
      created_at: Date;
      updated_at: Date;
      lesson_title: string;
      course_id: string;
      course_title: string;
      instructor_id: string;
      author_name: string;
      author_email: string;
      author_avatar: string | null;
      author_role: string;
    }>(
      `SELECT t.*,
              l.title AS lesson_title,
              c.id AS course_id, c.title AS course_title, c.instructor_id,
              u.full_name AS author_name, u.email AS author_email, u.avatar_url AS author_avatar,
              r.name AS author_role
       FROM discussion_threads t
       JOIN lessons l ON t.lesson_id = l.id
       JOIN sections s ON l.section_id = s.id
       JOIN courses c ON s.course_id = c.id
       JOIN users u ON t.author_id = u.id
       JOIN roles r ON u.role_id = r.id
       WHERE t.id = $1`,
      [threadId],
    );

    if (!thread) {
      throw new NotFoundException(`Không tìm thấy chủ đề thảo luận với ID: ${threadId}`);
    }
    return thread;
  }

  // ---------------------------------------------------------------------------
  // 1. Quản lý Chủ đề Thảo luận (Discussion Threads)
  // ---------------------------------------------------------------------------
  async createThread(lessonId: string, dto: CreateThreadDto, user: CurrentUserPayload) {
    const ctx = await this.verifyLessonAccess(lessonId, user);

    const created = await this.db.queryOne<{
      id: string;
      lesson_id: string;
      author_id: string;
      title: string;
      content: string;
      is_pinned: boolean;
      is_locked: boolean;
      is_resolved: boolean;
      is_hidden: boolean;
      view_count: number;
      upvotes: number;
      created_at: Date;
      updated_at: Date;
    }>(
      `INSERT INTO discussion_threads (lesson_id, author_id, title, content, created_at, updated_at)
       VALUES ($1, $2, $3, $4, NOW(), NOW())
       RETURNING *`,
      [lessonId, user.userId, dto.title.trim(), dto.content.trim()],
    );

    // Notify instructor if a student posts a new thread
    if (user.role === Role.STUDENT && ctx.instructor_id !== user.userId) {
      await this.notificationsService.create({
        userId: ctx.instructor_id,
        type: 'new_comment',
        title: 'Chủ đề thảo luận mới trong khóa học',
        message: `${user.fullName} đã đặt câu hỏi mới: "${dto.title.trim()}" trong bài học "${ctx.lesson_title}"`,
        data: {
          lessonId,
          courseId: ctx.course_id,
          threadId: created!.id,
        },
      });
    }

    return {
      success: true,
      message: 'Tạo chủ đề thảo luận thành công',
      data: {
        ...created,
        author: {
          id: user.userId,
          fullName: user.fullName,
          email: user.email,
          role: user.role,
        },
      },
    };
  }

  async getLessonThreads(lessonId: string, query: QueryThreadsDto, user: CurrentUserPayload) {
    await this.verifyLessonAccess(lessonId, user);

    const page = Math.max(1, query.page || 1);
    const limit = Math.min(50, Math.max(1, query.limit || 15));
    const offset = (page - 1) * limit;

    const conditions: string[] = ['t.lesson_id = $1', 't.is_hidden = false'];
    const params: any[] = [lessonId];

    if (query.search && query.search.trim()) {
      params.push(`%${query.search.trim()}%`);
      conditions.push(`(t.title ILIKE $${params.length} OR t.content ILIKE $${params.length})`);
    }

    let orderBy = 't.is_pinned DESC, t.created_at DESC';
    if (query.sortBy === 'top') {
      orderBy = 't.is_pinned DESC, t.upvotes DESC, t.created_at DESC';
    } else if (query.sortBy === 'unanswered') {
      conditions.push(`(SELECT COUNT(*) FROM comments c WHERE c.thread_id = t.id AND c.is_hidden = false) = 0`);
    }

    const whereClause = conditions.join(' AND ');

    const countRes = await this.db.queryOne<{ count: string }>(
      `SELECT COUNT(*)::text as count FROM discussion_threads t WHERE ${whereClause}`,
      params,
    );
    const total = parseInt(countRes?.count || '0', 10);

    const threads = await this.db.query(
      `SELECT t.id, t.lesson_id, t.author_id, t.title, t.content,
              t.is_pinned, t.is_locked, t.is_resolved, t.view_count, t.upvotes,
              t.created_at, t.updated_at,
              u.full_name AS author_name, u.email AS author_email, u.avatar_url AS author_avatar,
              r.name AS author_role,
              (SELECT COUNT(*)::int FROM comments c WHERE c.thread_id = t.id AND c.is_hidden = false) AS comments_count,
              EXISTS(SELECT 1 FROM thread_votes tv WHERE tv.thread_id = t.id AND tv.user_id = $${params.length + 1}) AS has_voted
       FROM discussion_threads t
       JOIN users u ON t.author_id = u.id
       JOIN roles r ON u.role_id = r.id
       WHERE ${whereClause}
       ORDER BY ${orderBy}
       LIMIT $${params.length + 2} OFFSET $${params.length + 3}`,
      [...params, user.userId, limit, offset],
    );

    return {
      success: true,
      data: threads.map((t) => ({
        id: t.id,
        lessonId: t.lesson_id,
        title: t.title,
        content: t.content,
        isPinned: t.is_pinned,
        isLocked: t.is_locked,
        isResolved: t.is_resolved,
        viewCount: t.view_count,
        upvotes: t.upvotes,
        commentsCount: t.comments_count,
        hasVoted: t.has_voted,
        createdAt: t.created_at,
        updatedAt: t.updated_at,
        author: {
          id: t.author_id,
          fullName: t.author_name,
          email: t.author_email,
          avatarUrl: t.author_avatar,
          role: t.author_role,
        },
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async getThreadDetail(threadId: string, user: CurrentUserPayload) {
    const thread = await this.getThreadContext(threadId);
    await this.verifyLessonAccess(thread.lesson_id, user);

    // Increment view count asynchronously
    await this.db.query(
      'UPDATE discussion_threads SET view_count = view_count + 1 WHERE id = $1',
      [threadId],
    );

    // Check if user voted on this thread
    const voteCheck = await this.db.queryOne(
      'SELECT id FROM thread_votes WHERE thread_id = $1 AND user_id = $2',
      [threadId, user.userId],
    );

    // Fetch all comments for this thread
    const commentRows = await this.db.query(
      `SELECT c.id, c.thread_id, c.author_id, c.parent_id, c.content,
              c.is_endorsed, c.is_hidden, c.upvotes, c.created_at, c.updated_at,
              u.full_name AS author_name, u.email AS author_email, u.avatar_url AS author_avatar,
              r.name AS author_role,
              EXISTS(SELECT 1 FROM comment_votes cv WHERE cv.comment_id = c.id AND cv.user_id = $2) AS has_voted
       FROM comments c
       JOIN users u ON c.author_id = u.id
       JOIN roles r ON u.role_id = r.id
       WHERE c.thread_id = $1 AND c.is_hidden = false
       ORDER BY c.created_at ASC`,
      [threadId, user.userId],
    );

    // Build comment tree (nested replies)
    const commentMap = new Map<string, any>();
    const rootComments: any[] = [];

    for (const row of commentRows) {
      const commentNode = {
        id: row.id,
        threadId: row.thread_id,
        parentId: row.parent_id,
        content: row.content,
        isEndorsed: row.is_endorsed,
        upvotes: row.upvotes,
        hasVoted: row.has_voted,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        author: {
          id: row.author_id,
          fullName: row.author_name,
          email: row.author_email,
          avatarUrl: row.author_avatar,
          role: row.author_role,
        },
        replies: [],
      };
      commentMap.set(row.id, commentNode);
    }

    for (const row of commentRows) {
      const node = commentMap.get(row.id);
      if (row.parent_id && commentMap.has(row.parent_id)) {
        commentMap.get(row.parent_id).replies.push(node);
      } else {
        rootComments.push(node);
      }
    }

    return {
      success: true,
      data: {
        id: thread.id,
        lessonId: thread.lesson_id,
        lessonTitle: thread.lesson_title,
        courseId: thread.course_id,
        courseTitle: thread.course_title,
        title: thread.title,
        content: thread.content,
        isPinned: thread.is_pinned,
        isLocked: thread.is_locked,
        isResolved: thread.is_resolved,
        viewCount: thread.view_count + 1,
        upvotes: thread.upvotes,
        hasVoted: !!voteCheck,
        commentsCount: commentRows.length,
        createdAt: thread.created_at,
        updatedAt: thread.updated_at,
        author: {
          id: thread.author_id,
          fullName: thread.author_name,
          email: thread.author_email,
          avatarUrl: thread.author_avatar,
          role: thread.author_role,
        },
        comments: rootComments,
      },
    };
  }

  async updateThread(threadId: string, dto: UpdateThreadDto, user: CurrentUserPayload) {
    const thread = await this.getThreadContext(threadId);

    const isAdmin = user.role === Role.ADMIN;
    const isAuthor = user.userId === thread.author_id;
    if (!isAdmin && !isAuthor) {
      throw new ForbiddenException('Chỉ người tạo chủ đề mới có quyền chỉnh sửa');
    }

    const fields: string[] = ['updated_at = NOW()'];
    const values: any[] = [];
    let idx = 1;

    if (dto.title !== undefined) {
      fields.push(`title = $${idx++}`);
      values.push(dto.title.trim());
    }
    if (dto.content !== undefined) {
      fields.push(`content = $${idx++}`);
      values.push(dto.content.trim());
    }

    values.push(threadId);
    const updated = await this.db.queryOne(
      `UPDATE discussion_threads SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
      values,
    );

    return {
      success: true,
      message: 'Cập nhật chủ đề thảo luận thành công',
      data: updated,
    };
  }

  async deleteThread(threadId: string, user: CurrentUserPayload) {
    const thread = await this.getThreadContext(threadId);

    const isAdmin = user.role === Role.ADMIN;
    const isOwner = user.userId === thread.instructor_id;
    const isAuthor = user.userId === thread.author_id;

    if (!isAdmin && !isOwner && !isAuthor) {
      throw new ForbiddenException('Bạn không có quyền xóa chủ đề thảo luận này');
    }

    await this.db.query('DELETE FROM discussion_threads WHERE id = $1', [threadId]);

    return {
      success: true,
      message: 'Xóa chủ đề thảo luận thành công',
    };
  }

  async togglePin(threadId: string, user: CurrentUserPayload) {
    const thread = await this.getThreadContext(threadId);

    const isAdmin = user.role === Role.ADMIN;
    const isOwner = user.userId === thread.instructor_id;
    if (!isAdmin && !isOwner) {
      throw new ForbiddenException('Chỉ giảng viên khóa học hoặc quản trị viên mới có thể ghim bài');
    }

    const newPinned = !thread.is_pinned;
    await this.db.query('UPDATE discussion_threads SET is_pinned = $1 WHERE id = $2', [
      newPinned,
      threadId,
    ]);

    return {
      success: true,
      message: newPinned ? 'Đã ghim chủ đề thảo luận' : 'Đã bỏ ghim chủ đề thảo luận',
      data: { isPinned: newPinned },
    };
  }

  async toggleLock(threadId: string, user: CurrentUserPayload) {
    const thread = await this.getThreadContext(threadId);

    const isAdmin = user.role === Role.ADMIN;
    const isOwner = user.userId === thread.instructor_id;
    if (!isAdmin && !isOwner) {
      throw new ForbiddenException('Chỉ giảng viên khóa học hoặc quản trị viên mới có thể khóa chủ đề');
    }

    const newLocked = !thread.is_locked;
    await this.db.query('UPDATE discussion_threads SET is_locked = $1 WHERE id = $2', [
      newLocked,
      threadId,
    ]);

    return {
      success: true,
      message: newLocked ? 'Đã khóa chủ đề thảo luận' : 'Đã mở khóa chủ đề thảo luận',
      data: { isLocked: newLocked },
    };
  }

  async toggleThreadVote(threadId: string, user: CurrentUserPayload) {
    await this.getThreadContext(threadId);

    const existingVote = await this.db.queryOne(
      'SELECT id FROM thread_votes WHERE thread_id = $1 AND user_id = $2',
      [threadId, user.userId],
    );

    if (existingVote) {
      // Remove vote
      await this.db.query('DELETE FROM thread_votes WHERE id = $1', [existingVote.id]);
      const updated = await this.db.queryOne<{ upvotes: number }>(
        'UPDATE discussion_threads SET upvotes = GREATEST(0, upvotes - 1) WHERE id = $1 RETURNING upvotes',
        [threadId],
      );
      return {
        success: true,
        message: 'Đã hủy bình chọn',
        data: { hasVoted: false, upvotes: updated?.upvotes ?? 0 },
      };
    } else {
      // Add vote
      await this.db.query(
        'INSERT INTO thread_votes (thread_id, user_id) VALUES ($1, $2)',
        [threadId, user.userId],
      );
      const updated = await this.db.queryOne<{ upvotes: number }>(
        'UPDATE discussion_threads SET upvotes = upvotes + 1 WHERE id = $1 RETURNING upvotes',
        [threadId],
      );
      return {
        success: true,
        message: 'Đã bình chọn chủ đề',
        data: { hasVoted: true, upvotes: updated?.upvotes ?? 1 },
      };
    }
  }

  // ---------------------------------------------------------------------------
  // 2. Bình luận & Phản hồi Lồng nhau (Comments & Nested Replies)
  // ---------------------------------------------------------------------------
  async createComment(threadId: string, dto: CreateCommentDto, user: CurrentUserPayload) {
    const thread = await this.getThreadContext(threadId);
    await this.verifyLessonAccess(thread.lesson_id, user);

    if (thread.is_locked) {
      throw new BadRequestException('Chủ đề thảo luận này đã bị khóa, không thể bình luận thêm');
    }

    let parentComment: any = null;
    if (dto.parentId) {
      parentComment = await this.db.queryOne<{ id: string; author_id: string; thread_id: string }>(
        'SELECT id, author_id, thread_id FROM comments WHERE id = $1',
        [dto.parentId],
      );
      if (!parentComment) {
        throw new NotFoundException('Không tìm thấy bình luận cha cần trả lời');
      }
      if (parentComment.thread_id !== threadId) {
        throw new BadRequestException('Bình luận cha không thuộc chủ đề này');
      }
    }

    const created = await this.db.queryOne<{
      id: string;
      thread_id: string;
      author_id: string;
      parent_id: string | null;
      content: string;
      is_endorsed: boolean;
      upvotes: number;
      created_at: Date;
      updated_at: Date;
    }>(
      `INSERT INTO comments (thread_id, author_id, parent_id, content, created_at, updated_at)
       VALUES ($1, $2, $3, $4, NOW(), NOW())
       RETURNING *`,
      [threadId, user.userId, dto.parentId || null, dto.content.trim()],
    );

    // Send notifications:
    // 1. If replying to another comment: notify parent comment author
    if (parentComment && parentComment.author_id !== user.userId) {
      await this.notificationsService.create({
        userId: parentComment.author_id,
        type: 'thread_reply',
        title: 'Phản hồi mới cho bình luận của bạn',
        message: `${user.fullName} đã trả lời bình luận của bạn trong "${thread.title}"`,
        data: {
          threadId,
          lessonId: thread.lesson_id,
          commentId: created!.id,
          parentId: parentComment.id,
        },
      });
    }

    // 2. If replying in thread: notify thread author if they are not the commenter and not the parent comment author
    if (
      thread.author_id !== user.userId &&
      (!parentComment || parentComment.author_id !== thread.author_id)
    ) {
      await this.notificationsService.create({
        userId: thread.author_id,
        type: 'new_comment',
        title: 'Bình luận mới trong chủ đề của bạn',
        message: `${user.fullName} đã bình luận trong "${thread.title}"`,
        data: {
          threadId,
          lessonId: thread.lesson_id,
          commentId: created!.id,
        },
      });
    }

    return {
      success: true,
      message: 'Gửi bình luận thành công',
      data: {
        ...created,
        hasVoted: false,
        author: {
          id: user.userId,
          fullName: user.fullName,
          email: user.email,
          role: user.role,
        },
      },
    };
  }

  async updateComment(commentId: string, dto: UpdateCommentDto, user: CurrentUserPayload) {
    const comment = await this.db.queryOne<{ id: string; author_id: string }>(
      'SELECT id, author_id FROM comments WHERE id = $1',
      [commentId],
    );
    if (!comment) throw new NotFoundException('Không tìm thấy bình luận');

    const isAdmin = user.role === Role.ADMIN;
    const isAuthor = user.userId === comment.author_id;
    if (!isAdmin && !isAuthor) {
      throw new ForbiddenException('Chỉ tác giả mới có quyền chỉnh sửa bình luận');
    }

    const updated = await this.db.queryOne(
      `UPDATE comments
       SET content = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [dto.content.trim(), commentId],
    );

    return {
      success: true,
      message: 'Cập nhật bình luận thành công',
      data: updated,
    };
  }

  async deleteComment(commentId: string, user: CurrentUserPayload) {
    const comment = await this.db.queryOne<{
      id: string;
      author_id: string;
      thread_id: string;
    }>(
      `SELECT c.id, c.author_id, c.thread_id
       FROM comments c
       WHERE c.id = $1`,
      [commentId],
    );
    if (!comment) throw new NotFoundException('Không tìm thấy bình luận để xóa');

    const thread = await this.getThreadContext(comment.thread_id);

    const isAdmin = user.role === Role.ADMIN;
    const isOwner = user.userId === thread.instructor_id;
    const isAuthor = user.userId === comment.author_id;

    if (!isAdmin && !isOwner && !isAuthor) {
      throw new ForbiddenException('Bạn không có quyền xóa bình luận này');
    }

    await this.db.query('DELETE FROM comments WHERE id = $1', [commentId]);

    return {
      success: true,
      message: 'Xóa bình luận thành công',
    };
  }

  async toggleEndorse(commentId: string, user: CurrentUserPayload) {
    const comment = await this.db.queryOne<{ id: string; thread_id: string; is_endorsed: boolean; author_id: string }>(
      'SELECT id, thread_id, is_endorsed, author_id FROM comments WHERE id = $1',
      [commentId],
    );
    if (!comment) throw new NotFoundException('Không tìm thấy bình luận');

    const thread = await this.getThreadContext(comment.thread_id);

    const isAdmin = user.role === Role.ADMIN;
    const isOwner = user.userId === thread.instructor_id;
    if (!isAdmin && !isOwner) {
      throw new ForbiddenException('Chỉ giảng viên phụ trách khóa học hoặc quản trị viên mới có thể chứng thực câu trả lời');
    }

    const newEndorsed = !comment.is_endorsed;
    await this.db.query('UPDATE comments SET is_endorsed = $1 WHERE id = $2', [
      newEndorsed,
      commentId,
    ]);

    // Send notification to author if endorsed
    if (newEndorsed && comment.author_id !== user.userId) {
      await this.notificationsService.create({
        userId: comment.author_id,
        type: 'system',
        title: 'Câu trả lời của bạn được Giảng viên chứng thực ⭐',
        message: `Giảng viên đã chứng thực câu trả lời của bạn trong chủ đề "${thread.title}" là câu trả lời chính xác!`,
        data: {
          threadId: thread.id,
          commentId,
          lessonId: thread.lesson_id,
        },
      });
    }

    return {
      success: true,
      message: newEndorsed ? 'Đã chứng thực câu trả lời này' : 'Đã hủy chứng thực câu trả lời',
      data: { isEndorsed: newEndorsed },
    };
  }

  async toggleCommentVote(commentId: string, user: CurrentUserPayload) {
    const comment = await this.db.queryOne<{ id: string }>(
      'SELECT id FROM comments WHERE id = $1',
      [commentId],
    );
    if (!comment) throw new NotFoundException('Không tìm thấy bình luận');

    const existingVote = await this.db.queryOne(
      'SELECT id FROM comment_votes WHERE comment_id = $1 AND user_id = $2',
      [commentId, user.userId],
    );

    if (existingVote) {
      await this.db.query('DELETE FROM comment_votes WHERE id = $1', [existingVote.id]);
      const updated = await this.db.queryOne<{ upvotes: number }>(
        'UPDATE comments SET upvotes = GREATEST(0, upvotes - 1) WHERE id = $1 RETURNING upvotes',
        [commentId],
      );
      return {
        success: true,
        message: 'Đã hủy thích bình luận',
        data: { hasVoted: false, upvotes: updated?.upvotes ?? 0 },
      };
    } else {
      await this.db.query(
        'INSERT INTO comment_votes (comment_id, user_id) VALUES ($1, $2)',
        [commentId, user.userId],
      );
      const updated = await this.db.queryOne<{ upvotes: number }>(
        'UPDATE comments SET upvotes = upvotes + 1 WHERE id = $1 RETURNING upvotes',
        [commentId],
      );
      return {
        success: true,
        message: 'Đã thích bình luận',
        data: { hasVoted: true, upvotes: updated?.upvotes ?? 1 },
      };
    }
  }
}
