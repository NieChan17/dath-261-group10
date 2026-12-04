import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import {
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AiService } from './ai.service';
import { DatabaseService } from '../../database/database.service';
import { Role } from '../../common/constants/roles.enum';

describe('AiService', () => {
  let service: AiService;
  let mockDb: { queryOne: jest.Mock };
  let fetchMock: jest.Mock;
  const originalFetch = global.fetch;

  const student = {
    userId: 'student-uuid-0001',
    email: 'student@edupulse.hcmut.edu.vn',
    role: Role.STUDENT,
    fullName: 'Tran Van Hoc Vien',
  };
  const admin = { ...student, userId: 'admin-uuid-0001', role: Role.ADMIN };
  const dto = { courseId: 'c0300100-0000-0000-0000-000000000001', question: 'What is the waterfall model?' };
  const course = { code: 'CO3001', instructor_id: 'instructor-uuid-0001' };
  const config: Record<string, string> = {
    AI_SERVICE_URL: 'http://rag-service:8000/',
    AI_INTERNAL_TOKEN: 'test-token',
  };

  beforeEach(async () => {
    mockDb = { queryOne: jest.fn() };
    fetchMock = jest.fn();
    global.fetch = fetchMock;
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiService,
        { provide: DatabaseService, useValue: mockDb },
        { provide: ConfigService, useValue: { get: (key: string) => config[key] } },
      ],
    }).compile();
    service = module.get(AiService);
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('sends the course code and internal token to the AI service', async () => {
    const body = new ReadableStream<Uint8Array>();
    mockDb.queryOne.mockResolvedValueOnce(course).mockResolvedValueOnce({ '?column?': 1 });
    fetchMock.mockResolvedValue({ ok: true, body });

    await expect(service.ask(dto, student)).resolves.toBe(body);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://rag-service:8000/ask');
    expect(init.headers['X-Internal-Token']).toBe('test-token');
    expect(JSON.parse(init.body)).toEqual({ course_id: 'CO3001', question: dto.question });
  });

  it('rejects a student who is not enrolled', async () => {
    mockDb.queryOne.mockResolvedValueOnce(course).mockResolvedValueOnce(null);

    await expect(service.ask(dto, student)).rejects.toBeInstanceOf(ForbiddenException);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('lets an admin ask without an enrollment', async () => {
    mockDb.queryOne.mockResolvedValueOnce(course);
    fetchMock.mockResolvedValue({ ok: true, body: new ReadableStream<Uint8Array>() });

    await service.ask(dto, admin);

    expect(mockDb.queryOne).toHaveBeenCalledTimes(1);
  });

  it('returns 404 for an unknown course', async () => {
    mockDb.queryOne.mockResolvedValueOnce(null);

    await expect(service.ask(dto, student)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns 503 when the AI service fails or is unreachable', async () => {
    mockDb.queryOne.mockResolvedValue(course);
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500, body: null });
    await expect(service.ask(dto, admin)).rejects.toBeInstanceOf(ServiceUnavailableException);

    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    await expect(service.ask(dto, admin)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
