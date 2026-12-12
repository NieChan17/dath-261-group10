import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

export interface StoredMaterialFile {
  storagePath: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface MaterialStorageAdapter {
  save(file: Express.Multer.File): Promise<StoredMaterialFile>;
  resolveLocalPath(storagePath: string): string | null;
  delete(storagePath: string): Promise<void>;
  buildAiFileUrl(storagePath: string): string | null;
}

export const INTERNAL_MATERIAL_PREFIX = '/uploads/materials/';
const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+$/;

const EXT_TO_MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.vtt': 'text/vtt; charset=utf-8',
  '.srt': 'application/x-subrip; charset=utf-8',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'video/ogg',
};

export function toPublicMaterialUrl(materialId: string, storedUrl: string | null): string | null {
  if (!storedUrl) {
    return null;
  }
  if (storedUrl.startsWith(INTERNAL_MATERIAL_PREFIX)) {
    return `/api/v1/materials/${materialId}/file`;
  }
  return storedUrl;
}

export function inferMimeTypeFromFilename(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase();
  return EXT_TO_MIME[ext] || 'application/octet-stream';
}

@Injectable()
export class MaterialsStorageService implements MaterialStorageAdapter {
  private readonly logger = new Logger(MaterialsStorageService.name);
  private readonly uploadsRoot: string;
  private readonly materialsDir: string;
  private readonly aiFileBaseDir: string;

  constructor(private readonly config: ConfigService) {
    this.uploadsRoot = path.resolve(
      this.config.get<string>('UPLOADS_DIR') || path.resolve(process.cwd(), 'uploads'),
    );
    this.materialsDir = path.join(this.uploadsRoot, 'materials');
    this.aiFileBaseDir = (
      this.config.get<string>('AI_FILE_BASE_DIR') || this.uploadsRoot
    ).replace(/\/+$/, '');
  }

  private ensureDir(): void {
    if (!fs.existsSync(this.materialsDir)) {
      fs.mkdirSync(this.materialsDir, { recursive: true });
    }
  }

  private validateUploadedFile(file: Express.Multer.File): { ext: string; mimeType: string } {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mimeType = EXT_TO_MIME[ext];
    if (!mimeType) {
      throw new BadRequestException(
        `Định dạng tệp không được hỗ trợ (${ext || 'unknown'}). Chỉ chấp nhận: ${Object.keys(EXT_TO_MIME).join(', ')}`,
      );
    }

    if (!file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('Tệp tải lên rỗng');
    }

    if (ext === '.pdf' && !file.buffer.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
      throw new BadRequestException('Tệp PDF không hợp lệ (sai chữ ký định dạng %PDF-)');
    }

    return { ext, mimeType };
  }

  async save(file: Express.Multer.File): Promise<StoredMaterialFile> {
    const { ext, mimeType } = this.validateUploadedFile(file);
    this.ensureDir();

    const fileName = `${crypto.randomUUID()}${ext}`;
    const targetPath = path.join(this.materialsDir, fileName);
    await fs.promises.writeFile(targetPath, file.buffer);

    return {
      storagePath: `${INTERNAL_MATERIAL_PREFIX}${fileName}`,
      fileName,
      mimeType,
      sizeBytes: file.buffer.length,
    };
  }

  resolveLocalPath(storagePath: string): string | null {
    if (!storagePath || !storagePath.startsWith(INTERNAL_MATERIAL_PREFIX)) {
      return null;
    }

    const fileName = storagePath.slice(INTERNAL_MATERIAL_PREFIX.length);
    if (!fileName || !SAFE_FILENAME_RE.test(fileName) || fileName.includes('..')) {
      return null;
    }

    const resolved = path.resolve(this.materialsDir, fileName);
    const normalizedDir = path.resolve(this.materialsDir) + path.sep;
    if (!resolved.startsWith(normalizedDir)) {
      return null;
    }

    return resolved;
  }

  async delete(storagePath: string): Promise<void> {
    const localPath = this.resolveLocalPath(storagePath);
    if (!localPath) {
      return;
    }

    try {
      await fs.promises.unlink(localPath);
    } catch (err: any) {
      if (err?.code !== 'ENOENT') {
        this.logger.warn(`Failed to remove material file ${localPath}: ${err?.message || err}`);
      }
    }
  }

  buildAiFileUrl(storagePath: string): string | null {
    if (!storagePath) {
      return null;
    }

    if (/^https?:\/\//i.test(storagePath)) {
      return storagePath;
    }

    if (storagePath.startsWith(INTERNAL_MATERIAL_PREFIX)) {
      const fileName = storagePath.slice(INTERNAL_MATERIAL_PREFIX.length);
      if (!SAFE_FILENAME_RE.test(fileName)) {
        return null;
      }
      const normalizedBase = this.aiFileBaseDir.replace(/\\/g, '/');
      const prefix = normalizedBase.startsWith('/') ? 'file://' : 'file:///';
      return `${prefix}${normalizedBase}/materials/${fileName}`;
    }

    return null;
  }
}
