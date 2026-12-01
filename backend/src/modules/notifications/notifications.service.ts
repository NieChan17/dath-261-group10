import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { QueryNotificationDto } from './dto/query-notification.dto';

export interface NotificationRecord {
  id: string;
  user_id: string;
  type: string;
  title: string;
  message: string;
  data: Record<string, any>;
  is_read: boolean;
  read_at: Date | null;
  created_at: Date;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly db: DatabaseService) {}

  async create(dto: CreateNotificationDto): Promise<NotificationRecord> {
    const row = await this.db.queryOne<NotificationRecord>(
      `INSERT INTO notifications (user_id, type, title, message, data, is_read, created_at)
       VALUES ($1, $2, $3, $4, $5, false, NOW())
       RETURNING *`,
      [
        dto.userId,
        dto.type,
        dto.title.trim(),
        dto.message.trim(),
        JSON.stringify(dto.data || {}),
      ],
    );
    return row!;
  }

  async createMany(items: CreateNotificationDto[]): Promise<number> {
    if (!items || items.length === 0) return 0;

    let createdCount = 0;
    await this.db.transaction(async (client) => {
      for (const item of items) {
        await client.query(
          `INSERT INTO notifications (user_id, type, title, message, data, is_read, created_at)
           VALUES ($1, $2, $3, $4, $5, false, NOW())`,
          [
            item.userId,
            item.type,
            item.title.trim(),
            item.message.trim(),
            JSON.stringify(item.data || {}),
          ],
        );
        createdCount++;
      }
    });

    return createdCount;
  }

  async findUserNotifications(userId: string, query: QueryNotificationDto) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(50, Math.max(1, query.limit || 15));
    const offset = (page - 1) * limit;

    const conditions: string[] = ['user_id = $1'];
    const params: any[] = [userId];

    if (query.unreadOnly) {
      conditions.push('is_read = false');
    }

    const whereClause = conditions.join(' AND ');

    const countRes = await this.db.queryOne<{ count: string }>(
      `SELECT COUNT(*)::text as count FROM notifications WHERE ${whereClause}`,
      params,
    );
    const total = parseInt(countRes?.count || '0', 10);

    const unreadRes = await this.db.queryOne<{ unread: string }>(
      `SELECT COUNT(*)::text as unread FROM notifications WHERE user_id = $1 AND is_read = false`,
      [userId],
    );
    const unreadCount = parseInt(unreadRes?.unread || '0', 10);

    const rows = await this.db.query<NotificationRecord>(
      `SELECT id, user_id, type, title, message, data, is_read, read_at, created_at
       FROM notifications
       WHERE ${whereClause}
       ORDER BY created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset],
    );

    return {
      success: true,
      data: rows.map((r) => ({
        id: r.id,
        type: r.type,
        title: r.title,
        message: r.message,
        data: typeof r.data === 'string' ? JSON.parse(r.data) : r.data,
        isRead: r.is_read,
        readAt: r.read_at,
        createdAt: r.created_at,
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
        unreadCount,
      },
    };
  }

  async getUnreadCount(userId: string) {
    const res = await this.db.queryOne<{ unread: string }>(
      `SELECT COUNT(*)::text as unread FROM notifications WHERE user_id = $1 AND is_read = false`,
      [userId],
    );
    return {
      success: true,
      unreadCount: parseInt(res?.unread || '0', 10),
    };
  }

  async markAsRead(notificationId: string, userId: string) {
    const existing = await this.db.queryOne<NotificationRecord>(
      `SELECT id FROM notifications WHERE id = $1 AND user_id = $2`,
      [notificationId, userId],
    );

    if (!existing) {
      throw new NotFoundException('Không tìm thấy thông báo hoặc bạn không có quyền truy cập');
    }

    const updated = await this.db.queryOne<NotificationRecord>(
      `UPDATE notifications
       SET is_read = true, read_at = NOW()
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [notificationId, userId],
    );

    return {
      success: true,
      message: 'Đã đánh dấu thông báo là đã đọc',
      data: updated,
    };
  }

  async markAllAsRead(userId: string) {
    await this.db.query(
      `UPDATE notifications
       SET is_read = true, read_at = NOW()
       WHERE user_id = $1 AND is_read = false`,
      [userId],
    );

    return {
      success: true,
      message: 'Đã đánh dấu toàn bộ thông báo là đã đọc',
    };
  }

  async delete(notificationId: string, userId: string) {
    const existing = await this.db.queryOne<NotificationRecord>(
      `SELECT id FROM notifications WHERE id = $1 AND user_id = $2`,
      [notificationId, userId],
    );

    if (!existing) {
      throw new NotFoundException('Không tìm thấy thông báo để xóa');
    }

    await this.db.query(
      `DELETE FROM notifications WHERE id = $1 AND user_id = $2`,
      [notificationId, userId],
    );

    return {
      success: true,
      message: 'Xóa thông báo thành công',
    };
  }

  async clearAllRead(userId: string) {
    await this.db.query(
      `DELETE FROM notifications WHERE user_id = $1 AND is_read = true`,
      [userId],
    );

    return {
      success: true,
      message: 'Đã xóa toàn bộ thông báo đã đọc',
    };
  }
}
