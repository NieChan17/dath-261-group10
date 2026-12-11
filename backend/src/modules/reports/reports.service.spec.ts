import { Test, TestingModule } from '@nestjs/testing';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ReportsService } from './reports.service';
import { DatabaseService } from '../../database/database.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Role } from '../../common/constants/roles.enum';

describe('ReportsService', () => {
  let service: ReportsService;
  let db: jest.Mocked<DatabaseService>;
  let notificationsService: jest.Mocked<NotificationsService>;

  const studentUser = {
    userId: 'student-1',
    email: 'student@edupulse.hcmut.edu.vn',
    role: Role.STUDENT,
    fullName: 'Nguyen Van A',
  };

  const instructorUser = {
    userId: 'inst-1',
    email: 'inst@edupulse.hcmut.edu.vn',
    role: Role.INSTRUCTOR,
    fullName: 'Dr. Elena Rostova',
  };

  beforeEach(async () => {
    const mockDb = {
      query: jest.fn(),
      queryOne: jest.fn(),
      transaction: jest.fn(),
    };

    const mockNotifications = {
      create: jest.fn().mockResolvedValue({}),
      createMany: jest.fn().mockResolvedValue(0),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReportsService,
        {
          provide: DatabaseService,
          useValue: mockDb,
        },
        {
          provide: NotificationsService,
          useValue: mockNotifications,
        },
      ],
    }).compile();

    service = module.get<ReportsService>(ReportsService);
    db = module.get(DatabaseService);
    notificationsService = module.get(NotificationsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createReport', () => {
    it('should throw NotFoundException if target does not exist', async () => {
      db.queryOne.mockResolvedValueOnce(null); // target doesn't exist

      await expect(
        service.createReport(
          {
            targetType: 'thread',
            targetId: 't-none',
            reason: 'spam',
            description: 'Spam link',
          },
          studentUser,
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ConflictException if user already has pending report for target', async () => {
      db.queryOne
        .mockResolvedValueOnce({ title: 'T1', content: 'C1', author_id: 'u1' }) // target exists
        .mockResolvedValueOnce({ id: 'existing-rep-1' }); // duplicate check

      await expect(
        service.createReport(
          {
            targetType: 'thread',
            targetId: 't-1',
            reason: 'spam',
          },
          studentUser,
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('should successfully create report', async () => {
      db.queryOne
        .mockResolvedValueOnce({ title: 'T1', content: 'C1', author_id: 'u1' }) // target exists
        .mockResolvedValueOnce(null) // no duplicate
        .mockResolvedValueOnce({ // insert report
          id: 'rep-1',
          reporter_id: studentUser.userId,
          target_type: 'thread',
          target_id: 't-1',
          reason: 'spam',
          status: 'pending',
          action_taken: 'none',
          created_at: new Date(),
          updated_at: new Date(),
        });

      const res = await service.createReport(
        {
          targetType: 'thread',
          targetId: 't-1',
          reason: 'spam',
          description: 'Spam comment',
        },
        studentUser,
      );

      expect(res.success).toBe(true);
      expect(res.data.id).toBe('rep-1');
      expect(res.data.status).toBe('pending');
    });
  });

  describe('findAllReports', () => {
    it('should reject non-instructor / non-admin users', async () => {
      await expect(
        service.findAllReports({}, studentUser),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should return reports list for instructor', async () => {
      db.queryOne
        .mockResolvedValueOnce({ count: '1' }); // count query
      db.query
        .mockResolvedValueOnce([ // rows
          {
            id: 'rep-1',
            target_type: 'comment',
            target_id: 'c-1',
            reason: 'harassment',
            status: 'pending',
            reporter_id: studentUser.userId,
            reporter_name: studentUser.fullName,
            created_at: new Date(),
          },
        ]);
      db.queryOne
        .mockResolvedValueOnce({ content: 'Offensive comment', author_id: 'bad-user' }); // fetchTargetPreview

      const res = await service.findAllReports({ page: 1, limit: 10 }, instructorUser);
      expect(res.success).toBe(true);
      expect(res.data).toHaveLength(1);
      expect(res.data[0].id).toBe('rep-1');
    });
  });

  describe('resolveReport', () => {
    it('should reject non-admin / non-instructor', async () => {
      await expect(
        service.resolveReport(
          'rep-1',
          { status: 'resolved', actionTaken: 'content_hidden' },
          studentUser,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should hide target content, update status, and notify reporter', async () => {
      const mockReport = {
        id: 'rep-1',
        reporter_id: studentUser.userId,
        target_type: 'comment',
        target_id: 'c-1',
        reason: 'harassment',
      };

      db.queryOne
        .mockResolvedValueOnce(mockReport) // fetch report
        .mockResolvedValueOnce({ ...mockReport, status: 'resolved', action_taken: 'content_hidden' }); // update

      db.query.mockResolvedValueOnce([]); // update comments set is_hidden = true

      const res = await service.resolveReport(
        'rep-1',
        { status: 'resolved', actionTaken: 'content_hidden', resolutionNote: 'Vi phạm đã bị ẩn' },
        instructorUser,
      );

      expect(res.success).toBe(true);
      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE comments SET is_hidden = true'),
        ['c-1'],
      );
      expect(notificationsService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: studentUser.userId,
          type: 'report_resolved',
        }),
      );
    });
  });
});
