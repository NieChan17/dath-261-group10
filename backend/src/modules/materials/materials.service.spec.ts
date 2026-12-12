import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { Role } from '../../common/constants/roles.enum';
import { MaterialsService } from './materials.service';
import { MaterialsStorageService, toPublicMaterialUrl } from './materials-storage.service';
import { MaterialsAiSyncService } from './materials-ai-sync.service';

describe('MaterialsService & Storage & AI Sync', () => {
  let tmpDir: string;
  let db: { queryOne: jest.Mock; query: jest.Mock };
  let config: ConfigService;
  let storage: MaterialsStorageService;
  let aiSync: MaterialsAiSyncService;
  let service: MaterialsService;
  const originalFetch = global.fetch;

  const instructor = {
    userId: '20000000-0000-0000-0000-000000000001',
    email: 'instructor@edupulse.hcmut.edu.vn',
    role: Role.INSTRUCTOR,
    fullName: 'Dr. Minh',
  };

  const student = {
    userId: '30000000-0000-0000-0000-000000000001',
    email: 'student@edupulse.hcmut.edu.vn',
    role: Role.STUDENT,
    fullName: 'Student A',
  };

  const lessonScope = {
    lesson_id: '10526300-0000-0000-0000-000000000001',
    course_id: 'c0526300-0000-0000-0000-000000000001',
    course_code: 'CO5263',
    instructor_id: instructor.userId,
    is_published: true,
  };

  const makePdfFile = (name = 'lecture.pdf', content = '%PDF-1.4\nhello'): Express.Multer.File => ({
    fieldname: 'file',
    originalname: name,
    encoding: '7bit',
    mimetype: 'application/pdf',
    size: Buffer.byteLength(content),
    buffer: Buffer.from(content),
    stream: null as any,
    destination: '',
    filename: '',
    path: '',
  });

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'edupulse-materials-test-'));
    db = { queryOne: jest.fn(), query: jest.fn() };
    config = new ConfigService({
      UPLOADS_DIR: tmpDir,
      AI_FILE_BASE_DIR: '/app/uploads',
      AI_SERVICE_URL: 'http://rag-service:8000',
      AI_INTERNAL_TOKEN: 'secret-token',
    });
    storage = new MaterialsStorageService(config);
    aiSync = new MaterialsAiSyncService(config, storage);
    service = new MaterialsService(db as any, storage, aiSync);
    global.fetch = jest.fn();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('uploads a valid PDF, stores it on disk, returns public API URL, and triggers AI ingest', async () => {
    db.queryOne
      .mockResolvedValueOnce(lessonScope)
      .mockImplementationOnce(async (_sql, params) => ({
        id: 'a0526300-0000-0000-0000-000000000001',
        lesson_id: params[0],
        type: params[1],
        file_url: params[2],
        transcript: params[3],
        duration_seconds: params[4],
        created_at: new Date(),
      }));

    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 202,
      json: async () => ({ job_id: 'job-123' }),
    });

    const result = await service.createForLesson(
      lessonScope.lesson_id,
      { type: 'slides' },
      makePdfFile(),
      instructor,
    );

    expect(result.success).toBe(true);
    expect(result.data.fileUrl).toBe('/api/v1/materials/a0526300-0000-0000-0000-000000000001/file');
    expect(result.data.aiSync).toEqual({ status: 'queued', jobId: 'job-123' });

    const [url, init] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toBe('http://rag-service:8000/ingest');
    expect(init.headers['X-Internal-Token']).toBe('secret-token');
    const body = JSON.parse(init.body);
    expect(body.course_id).toBe('CO5263');
    expect(body.type).toBe('slides');
    expect(body.file_url).toMatch(/^file:\/\/\/app\/uploads\/materials\/[0-9a-f-]+\.pdf$/);
  });

  it('rejects disguised non-PDF files with invalid magic bytes', async () => {
    db.queryOne.mockResolvedValueOnce(lessonScope);
    await expect(
      service.createForLesson(
        lessonScope.lesson_id,
        { type: 'slides' },
        makePdfFile('fake.pdf', 'not-a-pdf-header'),
        instructor,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects unsupported file extensions and file:// external URLs (SSRF/LFI protection)', async () => {
    db.queryOne.mockResolvedValueOnce(lessonScope);
    await expect(
      service.createForLesson(
        lessonScope.lesson_id,
        { type: 'file' },
        makePdfFile('malware.exe', 'MZ...'),
        instructor,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    db.queryOne.mockResolvedValueOnce(lessonScope);
    await expect(
      service.createForLesson(
        lessonScope.lesson_id,
        { type: 'slides', fileUrl: 'file:///etc/passwd' },
        undefined,
        instructor,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('gracefully degrades when AI service is unreachable during upload', async () => {
    db.queryOne
      .mockResolvedValueOnce(lessonScope)
      .mockImplementationOnce(async (_sql, params) => ({
        id: 'a0526300-0000-0000-0000-000000000002',
        lesson_id: params[0],
        type: params[1],
        file_url: params[2],
        transcript: null,
        duration_seconds: null,
        created_at: new Date(),
      }));

    (global.fetch as jest.Mock).mockRejectedValue(new Error('ECONNREFUSED'));

    const result = await service.createForLesson(
      lessonScope.lesson_id,
      { type: 'slides' },
      makePdfFile(),
      instructor,
    );

    expect(result.success).toBe(true);
    expect(result.data.aiSync).toEqual({ status: 'failed', reason: 'AI service unreachable' });
  });

  it('blocks unenrolled students from streaming material files and allows enrolled students', async () => {
    const saved = await storage.save(makePdfFile());
    const materialRow = {
      ...lessonScope,
      id: 'a0526300-0000-0000-0000-000000000003',
      type: 'slides',
      file_url: saved.storagePath,
      transcript: null,
      duration_seconds: null,
      created_at: new Date(),
    };

    // Unenrolled student -> 403
    db.queryOne.mockResolvedValueOnce(materialRow).mockResolvedValueOnce(null);
    await expect(service.getStreamableFile(materialRow.id, student)).rejects.toBeInstanceOf(
      ForbiddenException,
    );

    // Enrolled student -> returns streamable file path
    db.queryOne.mockResolvedValueOnce(materialRow).mockResolvedValueOnce({ '?column?': 1 });
    const streamable = await service.getStreamableFile(materialRow.id, student);
    expect(streamable.mimeType).toBe('application/pdf');
    expect(fs.existsSync(streamable.filePath)).toBe(true);
  });

  it('blocks path traversal attempts in resolveLocalPath', () => {
    expect(storage.resolveLocalPath('/uploads/materials/../../etc/passwd')).toBeNull();
    expect(storage.resolveLocalPath('/uploads/materials/valid.pdf')).toContain('valid.pdf');
    expect(toPublicMaterialUrl('id-1', '/uploads/materials/a.pdf')).toBe(
      '/api/v1/materials/id-1/file',
    );
    expect(toPublicMaterialUrl('id-1', 'https://cdn.example.com/a.pdf')).toBe(
      'https://cdn.example.com/a.pdf',
    );
  });

  it('deletes physical file and removes AI chunks when deleting a material', async () => {
    const saved = await storage.save(makePdfFile());
    const localPath = storage.resolveLocalPath(saved.storagePath)!;
    expect(fs.existsSync(localPath)).toBe(true);

    db.queryOne.mockResolvedValueOnce({
      ...lessonScope,
      id: 'a0526300-0000-0000-0000-000000000004',
      type: 'slides',
      file_url: saved.storagePath,
      transcript: null,
      duration_seconds: null,
      created_at: new Date(),
    });
    db.query.mockResolvedValueOnce([]);
    (global.fetch as jest.Mock).mockResolvedValue({ ok: true, status: 200 });

    const res = await service.delete('a0526300-0000-0000-0000-000000000004', instructor);
    expect(res.success).toBe(true);
    expect(fs.existsSync(localPath)).toBe(false);
    expect(global.fetch).toHaveBeenCalledWith(
      'http://rag-service:8000/materials/a0526300-0000-0000-0000-000000000004',
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('throws NotFoundException when streaming missing material', async () => {
    db.queryOne.mockResolvedValueOnce(null);
    await expect(
      service.getStreamableFile('00000000-0000-0000-0000-000000000000', instructor),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
