import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { DatabaseService } from '../../database/database.service';

describe('NotificationsService', () => {
  let service: NotificationsService;
  let db: jest.Mocked<DatabaseService>;

  beforeEach(async () => {
    const mockDb = {
      query: jest.fn(),
      queryOne: jest.fn(),
      transaction: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        {
          provide: DatabaseService,
          useValue: mockDb,
        },
      ],
    }).compile();

    service = module.get<NotificationsService>(NotificationsService);
    db = module.get(DatabaseService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create a notification successfully', async () => {
      const dto = {
        userId: 'user-1',
        type: 'new_comment',
        title: 'Bình luận mới',
        message: 'Bạn có bình luận mới',
        data: { threadId: 'thread-1' },
      };

      const mockCreated = {
        id: 'notif-1',
        user_id: dto.userId,
        type: dto.type,
        title: dto.title,
        message: dto.message,
        data: dto.data,
        is_read: false,
        read_at: null,
        created_at: new Date(),
      };

      db.queryOne.mockResolvedValueOnce(mockCreated);

      const result = await service.create(dto);
      expect(result).toEqual(mockCreated);
      expect(db.queryOne).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO notifications'),
        expect.arrayContaining([dto.userId, dto.type, dto.title, dto.message]),
      );
    });
  });

  describe('createMany', () => {
    it('should create multiple notifications in transaction', async () => {
      const items = [
        { userId: 'user-1', type: 'system', title: 'T1', message: 'M1' },
        { userId: 'user-2', type: 'system', title: 'T2', message: 'M2' },
      ];

      db.transaction.mockImplementation(async (callback) => {
        const client = { query: jest.fn().mockResolvedValue({}) };
        return callback(client as any);
      });

      const count = await service.createMany(items);
      expect(count).toBe(2);
      expect(db.transaction).toHaveBeenCalled();
    });

    it('should return 0 when items array is empty', async () => {
      const count = await service.createMany([]);
      expect(count).toBe(0);
    });
  });

  describe('findUserNotifications', () => {
    it('should return paginated user notifications with unread count', async () => {
      db.queryOne
        .mockResolvedValueOnce({ count: '5' }) // total count
        .mockResolvedValueOnce({ unread: '2' }); // unread count

      const mockRows = [
        {
          id: 'notif-1',
          user_id: 'user-1',
          type: 'new_comment',
          title: 'Title 1',
          message: 'Msg 1',
          data: { key: 'val' },
          is_read: false,
          read_at: null,
          created_at: new Date(),
        },
      ];

      db.query.mockResolvedValueOnce(mockRows);

      const res = await service.findUserNotifications('user-1', { page: 1, limit: 10 });
      expect(res.success).toBe(true);
      expect(res.data).toHaveLength(1);
      expect(res.meta.total).toBe(5);
      expect(res.meta.unreadCount).toBe(2);
      expect(res.data[0].isRead).toBe(false);
    });
  });

  describe('getUnreadCount', () => {
    it('should return unread count correctly', async () => {
      db.queryOne.mockResolvedValueOnce({ unread: '4' });
      const res = await service.getUnreadCount('user-1');
      expect(res.success).toBe(true);
      expect(res.unreadCount).toBe(4);
    });
  });

  describe('markAsRead', () => {
    it('should throw NotFoundException if notification does not exist or belong to user', async () => {
      db.queryOne.mockResolvedValueOnce(null);
      await expect(service.markAsRead('notif-1', 'user-1')).rejects.toThrow(NotFoundException);
    });

    it('should mark notification as read and return updated record', async () => {
      db.queryOne
        .mockResolvedValueOnce({ id: 'notif-1' }) // existing check
        .mockResolvedValueOnce({ id: 'notif-1', is_read: true, read_at: new Date() }); // update

      const res = await service.markAsRead('notif-1', 'user-1');
      expect(res.success).toBe(true);
      expect(res.data.is_read).toBe(true);
    });
  });

  describe('markAllAsRead', () => {
    it('should update all unread notifications to read', async () => {
      db.query.mockResolvedValueOnce([]);
      const res = await service.markAllAsRead('user-1');
      expect(res.success).toBe(true);
      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('SET is_read = true'),
        ['user-1'],
      );
    });
  });

  describe('delete', () => {
    it('should throw NotFoundException if notification not found', async () => {
      db.queryOne.mockResolvedValueOnce(null);
      await expect(service.delete('notif-1', 'user-1')).rejects.toThrow(NotFoundException);
    });

    it('should delete notification successfully', async () => {
      db.queryOne.mockResolvedValueOnce({ id: 'notif-1' });
      db.query.mockResolvedValueOnce([]);

      const res = await service.delete('notif-1', 'user-1');
      expect(res.success).toBe(true);
      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM notifications'),
        ['notif-1', 'user-1'],
      );
    });
  });

  describe('clearAllRead', () => {
    it('should delete all read notifications', async () => {
      db.query.mockResolvedValueOnce([]);
      const res = await service.clearAllRead('user-1');
      expect(res.success).toBe(true);
      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('is_read = true'),
        ['user-1'],
      );
    });
  });
});
