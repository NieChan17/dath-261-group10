import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import * as fs from 'fs';
import { MATERIAL_UPLOAD_DIR, MaterialsService } from './materials.service';
import { DatabaseService } from '../../database/database.service';
import { Role } from '../../common/constants/roles.enum';

describe('MaterialsService', () => {
  let service: MaterialsService;
  let mockDb: { queryOne: jest.Mock };
  let fetchMock: jest.Mock;
  const originalFetch = global.fetch;
  const lessonId = 'b0200301-0000-0000-0000-000000000001';
  const instructor = {
    userId: 'instructor-uuid-0001',
    email: 'instructor@edupulse.hcmut.edu.vn',
    role: Role.INSTRUCTOR,
    fullName: 'Instructor',
  };
  const student = { ...instructor, userId: 'student-uuid-0001', role: Role.STUDENT };
  const lesson = { course_code: 'CO2003', instructor_id: instructor.userId };
  const file = (originalname: string) =>
    ({ originalname, buffer: Buffer.from('%PDF-1.4 sample') }) as Express.Multer.File;

  beforeEach(async () => {
    mockDb = { queryOne: jest.fn() };
    fetchMock = jest.fn();
    global.fetch = fetchMock;
    jest.spyOn(fs.promises, 'mkdir').mockResolvedValue(undefined);
    jest.spyOn(fs.promises, 'writeFile').mockResolvedValue(undefined);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MaterialsService,
        { provide: DatabaseService, useValue: mockDb },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) =>
              ({ AI_SERVICE_URL: 'http://rag-service:8000', AI_INTERNAL_TOKEN: 'test-token' })[key],
          },
        },
      ],
    }).compile();
    service = module.get(MaterialsService);
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('stores a PDF, records it as a slide and queues AI ingestion with the course code', async () => {
    mockDb.queryOne.mockResolvedValueOnce(lesson).mockResolvedValueOnce({ id: 'material-1' });
    fetchMock.mockResolvedValue({ ok: true, status: 202 });

    const result = await service.upload(lessonId, file('Week 1.PDF'), instructor);

    expect(result.data).toMatchObject({ id: 'material-1', type: 'slide', ingest: 'queued' });
    expect(result.data.fileUrl).toMatch(/^\/api\/v1\/materials\/files\/[0-9a-f-]{36}\.pdf$/);
    const [, insertParams] = mockDb.queryOne.mock.calls[1];
    expect(insertParams).toEqual([lessonId, 'slide', result.data.fileUrl]);
    const [writtenPath] = (fs.promises.writeFile as unknown as jest.Mock).mock.calls[0];
    expect(String(writtenPath).startsWith(MATERIAL_UPLOAD_DIR)).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    const query = new URL(url).searchParams;
    expect(url.startsWith('http://rag-service:8000/ingest/file?')).toBe(true);
    expect(query.get('material_id')).toBe('material-1');
    expect(query.get('course_id')).toBe('CO2003');
    expect(query.get('lesson_id')).toBe(lessonId);
    expect(query.get('type')).toBe('slides');
    expect(init.headers['X-Internal-Token']).toBe('test-token');
  });

  it('keeps the material when the AI service is down', async () => {
    mockDb.queryOne.mockResolvedValueOnce(lesson).mockResolvedValueOnce({ id: 'material-1' });
    fetchMock.mockRejectedValue(new Error('connect ECONNREFUSED'));

    const result = await service.upload(lessonId, file('notes.pdf'), instructor);

    expect(result.data.ingest).toBe('unavailable');
  });

  it('does not send non-PDF files to the AI service', async () => {
    mockDb.queryOne.mockResolvedValueOnce(lesson).mockResolvedValueOnce({ id: 'material-2' });

    const result = await service.upload(lessonId, file('lecture.mp4'), instructor);

    expect(result.data).toMatchObject({ type: 'video', ingest: 'skipped' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects unsupported or empty files before touching the database', async () => {
    await expect(service.upload(lessonId, file('script.exe'), instructor)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.upload(lessonId, undefined, instructor)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(mockDb.queryOne).not.toHaveBeenCalled();
  });

  it('rejects instructors who do not own the course', async () => {
    mockDb.queryOne.mockResolvedValueOnce({ ...lesson, instructor_id: 'someone-else' });

    await expect(service.upload(lessonId, file('a.pdf'), instructor)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(fs.promises.writeFile).not.toHaveBeenCalled();
  });

  it('serves files only to enrolled students', async () => {
    const filename = '0f8fad5b-d9cb-469f-a165-70867728950e.pdf';
    mockDb.queryOne
      .mockResolvedValueOnce({ course_id: 'course-1', instructor_id: instructor.userId })
      .mockResolvedValueOnce(null);

    await expect(service.resolveFile(filename, student)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.resolveFile('../secret.pdf', student)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
