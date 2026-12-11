import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DiscussionsService } from './discussions.service';
import { DatabaseService } from '../../database/database.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Role } from '../../common/constants/roles.enum';

describe('DiscussionsService', () => {
  let service: DiscussionsService;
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

  const adminUser = {
    userId: 'admin-1',
    email: 'admin@edupulse.hcmut.edu.vn',
    role: Role.ADMIN,
    fullName: 'Administrator',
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
        DiscussionsService,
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

    service = module.get<DiscussionsService>(DiscussionsService);
    db = module.get(DatabaseService);
    notificationsService = module.get(NotificationsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createThread', () => {
    it('should throw NotFoundException if lesson does not exist', async () => {
      db.queryOne.mockResolvedValueOnce(null);
      await expect(
        service.createThread(
          'lesson-1',
          { title: 'Question about RoPE', content: 'Detailed question content' },
          studentUser,
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if student is not enrolled', async () => {
      db.queryOne
        .mockResolvedValueOnce({
          lesson_id: 'lesson-1',
          lesson_title: 'RoPE',
          section_id: 'sec-1',
          course_id: 'course-1',
          course_title: 'Advanced AI',
          instructor_id: 'inst-1',
        })
        .mockResolvedValueOnce(null); // not enrolled

      await expect(
        service.createThread(
          'lesson-1',
          { title: 'Question about RoPE', content: 'Detailed question content' },
          studentUser,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should create thread and notify instructor when student posts', async () => {
      db.queryOne
        .mockResolvedValueOnce({
          lesson_id: 'lesson-1',
          lesson_title: 'RoPE',
          section_id: 'sec-1',
          course_id: 'course-1',
          course_title: 'Advanced AI',
          instructor_id: 'inst-1',
        })
        .mockResolvedValueOnce({ id: 'enroll-1', status: 'active' }) // enrolled
        .mockResolvedValueOnce({
          id: 'thread-1',
          lesson_id: 'lesson-1',
          author_id: studentUser.userId,
          title: 'Question about RoPE',
          content: 'Detailed question content',
          is_pinned: false,
          is_locked: false,
          is_resolved: false,
          is_hidden: false,
          view_count: 0,
          upvotes: 0,
          created_at: new Date(),
          updated_at: new Date(),
        });

      const res = await service.createThread(
        'lesson-1',
        { title: 'Question about RoPE', content: 'Detailed question content' },
        studentUser,
      );

      expect(res.success).toBe(true);
      expect(res.data.id).toBe('thread-1');
      expect(notificationsService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'inst-1',
          type: 'new_comment',
        }),
      );
    });
  });

  describe('getThreadDetail & nested comments', () => {
    it('should return thread with nested comment tree', async () => {
      const mockThreadCtx = {
        id: 'thread-1',
        lesson_id: 'lesson-1',
        author_id: studentUser.userId,
        title: 'Title',
        content: 'Content',
        is_pinned: false,
        is_locked: false,
        is_resolved: false,
        is_hidden: false,
        view_count: 5,
        upvotes: 2,
        created_at: new Date(),
        updated_at: new Date(),
        lesson_title: 'L1',
        course_id: 'c1',
        course_title: 'Course 1',
        instructor_id: instructorUser.userId,
        author_name: 'Nguyen Van A',
        author_email: 'student@test.com',
        author_avatar: null,
        author_role: 'student',
      };

      db.queryOne
        .mockResolvedValueOnce(mockThreadCtx) // getThreadContext
        .mockResolvedValueOnce({ // getLessonContext in verifyLessonAccess
          lesson_id: 'lesson-1',
          course_id: 'c1',
          instructor_id: instructorUser.userId,
        })
        .mockResolvedValueOnce(null); // voteCheck

      db.query
        .mockResolvedValueOnce([]) // update view_count
        .mockResolvedValueOnce([ // commentRows
          {
            id: 'c-root',
            thread_id: 'thread-1',
            author_id: instructorUser.userId,
            parent_id: null,
            content: 'Root comment',
            is_endorsed: true,
            is_hidden: false,
            upvotes: 3,
            created_at: new Date('2026-11-01'),
            updated_at: new Date('2026-11-01'),
            author_name: 'Dr. Elena',
            author_email: 'inst@test.com',
            author_avatar: null,
            author_role: 'instructor',
            has_voted: false,
          },
          {
            id: 'c-reply',
            thread_id: 'thread-1',
            author_id: studentUser.userId,
            parent_id: 'c-root',
            content: 'Thank you!',
            is_endorsed: false,
            is_hidden: false,
            upvotes: 1,
            created_at: new Date('2026-11-02'),
            updated_at: new Date('2026-11-02'),
            author_name: 'Nguyen Van A',
            author_email: 'student@test.com',
            author_avatar: null,
            author_role: 'student',
            has_voted: false,
          },
        ]);

      const res = await service.getThreadDetail('thread-1', instructorUser);
      expect(res.success).toBe(true);
      expect(res.data.id).toBe('thread-1');
      expect(res.data.comments).toHaveLength(1);
      expect(res.data.comments[0].id).toBe('c-root');
      expect(res.data.comments[0].replies).toHaveLength(1);
      expect(res.data.comments[0].replies[0].id).toBe('c-reply');
    });
  });

  describe('updateThread & deleteThread', () => {
    it('should reject update if user is not author or admin', async () => {
      db.queryOne.mockResolvedValueOnce({
        id: 'thread-1',
        author_id: 'other-user',
      });

      await expect(
        service.updateThread('thread-1', { title: 'New title' }, studentUser),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject delete if user is not author, instructor or admin', async () => {
      db.queryOne.mockResolvedValueOnce({
        id: 'thread-1',
        author_id: 'other-user',
        instructor_id: 'other-inst',
      });

      await expect(
        service.deleteThread('thread-1', studentUser),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should allow course instructor to delete any thread in their course', async () => {
      db.queryOne.mockResolvedValueOnce({
        id: 'thread-1',
        author_id: 'other-user',
        instructor_id: instructorUser.userId,
      });
      db.query.mockResolvedValueOnce([]);

      const res = await service.deleteThread('thread-1', instructorUser);
      expect(res.success).toBe(true);
    });
  });

  describe('togglePin & toggleLock', () => {
    it('should reject non-instructor from pinning a thread', async () => {
      db.queryOne.mockResolvedValueOnce({
        id: 'thread-1',
        instructor_id: instructorUser.userId,
      });

      await expect(service.togglePin('thread-1', studentUser)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should allow instructor to toggle pin', async () => {
      db.queryOne.mockResolvedValueOnce({
        id: 'thread-1',
        is_pinned: false,
        instructor_id: instructorUser.userId,
      });
      db.query.mockResolvedValueOnce([]);

      const res = await service.togglePin('thread-1', instructorUser);
      expect(res.success).toBe(true);
      expect(res.data.isPinned).toBe(true);
    });
  });

  describe('createComment', () => {
    it('should throw BadRequestException if thread is locked', async () => {
      db.queryOne
        .mockResolvedValueOnce({
          id: 'thread-1',
          lesson_id: 'l1',
          is_locked: true,
          instructor_id: instructorUser.userId,
        })
        .mockResolvedValueOnce({
          lesson_id: 'l1',
          course_id: 'c1',
          instructor_id: instructorUser.userId,
        });

      await expect(
        service.createComment(
          'thread-1',
          { content: 'New comment' },
          instructorUser,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should send notification to parent comment author on reply', async () => {
      const mockThread = {
        id: 'thread-1',
        lesson_id: 'l1',
        title: 'Thread title',
        is_locked: false,
        author_id: 'author-1',
        instructor_id: instructorUser.userId,
      };

      db.queryOne
        .mockResolvedValueOnce(mockThread) // getThreadContext
        .mockResolvedValueOnce({ // verifyLessonAccess -> getLessonContext
          lesson_id: 'l1',
          course_id: 'c1',
          instructor_id: instructorUser.userId,
        })
        .mockResolvedValueOnce({ id: 'enroll-1', status: 'active' }) // enrollment check for student
        .mockResolvedValueOnce({ // parentComment query
          id: 'parent-1',
          author_id: 'parent-author',
          thread_id: 'thread-1',
        })
        .mockResolvedValueOnce({ // insert comment
          id: 'new-comment-1',
          thread_id: 'thread-1',
          author_id: studentUser.userId,
          parent_id: 'parent-1',
          content: 'My reply',
          is_endorsed: false,
          upvotes: 0,
          created_at: new Date(),
          updated_at: new Date(),
        });

      const res = await service.createComment(
        'thread-1',
        { content: 'My reply', parentId: 'parent-1' },
        studentUser,
      );

      expect(res.success).toBe(true);
      expect(notificationsService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'parent-author',
          type: 'thread_reply',
        }),
      );
    });
  });

  describe('toggleEndorse', () => {
    it('should allow instructor to endorse a comment and notify author', async () => {
      db.queryOne
        .mockResolvedValueOnce({ // comment query
          id: 'c-1',
          thread_id: 't-1',
          is_endorsed: false,
          author_id: studentUser.userId,
        })
        .mockResolvedValueOnce({ // thread query
          id: 't-1',
          title: 'T1',
          lesson_id: 'l1',
          instructor_id: instructorUser.userId,
        });

      db.query.mockResolvedValueOnce([]); // update query

      const res = await service.toggleEndorse('c-1', instructorUser);
      expect(res.success).toBe(true);
      expect(res.data.isEndorsed).toBe(true);
      expect(notificationsService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: studentUser.userId,
          type: 'system',
        }),
      );
    });
  });
});
