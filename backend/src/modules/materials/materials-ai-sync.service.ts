import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as path from 'path';
import { MaterialsStorageService } from './materials-storage.service';

export type AiSourceType = 'slides' | 'notes' | 'transcript';

export interface AiSyncResult {
  status: 'queued' | 'skipped' | 'failed';
  jobId?: string;
  reason?: string;
}

export interface SyncMaterialPayload {
  materialId: string;
  courseCode: string;
  lessonId: string;
  type: string;
  fileUrl: string | null;
}

@Injectable()
export class MaterialsAiSyncService {
  private readonly logger = new Logger(MaterialsAiSyncService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly storage: MaterialsStorageService,
  ) {}

  private getBaseUrl(): string {
    return (this.config.get<string>('AI_SERVICE_URL') || 'http://rag-service:8000').replace(
      /\/+$/,
      '',
    );
  }

  private getHeaders(): Record<string, string> {
    const token = this.config.get<string>('AI_INTERNAL_TOKEN') || '';
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) {
      headers['X-Internal-Token'] = token;
    }
    return headers;
  }

  resolveAiSourceType(materialType: string, fileUrl: string | null): AiSourceType | null {
    const normalized = (materialType || '').toLowerCase();
    const ext = fileUrl ? path.extname(fileUrl.split(/[?#]/)[0]).toLowerCase() : '';

    if (normalized === 'slides' || normalized === 'slide' || ext === '.pdf') {
      return 'slides';
    }
    if (normalized === 'transcript' || ext === '.vtt' || ext === '.srt') {
      return 'transcript';
    }
    if (normalized === 'notes' || normalized === 'text' || ext === '.md' || ext === '.txt') {
      return 'notes';
    }
    return null;
  }

  async syncMaterial(payload: SyncMaterialPayload): Promise<AiSyncResult> {
    const sourceType = this.resolveAiSourceType(payload.type, payload.fileUrl);
    if (!sourceType) {
      return { status: 'skipped', reason: `Unsupported material type for AI RAG: ${payload.type}` };
    }

    const aiFileUrl = payload.fileUrl ? this.storage.buildAiFileUrl(payload.fileUrl) : null;
    if (!aiFileUrl) {
      return { status: 'skipped', reason: 'Material has no ingestible file URL' };
    }

    try {
      const response = await fetch(`${this.getBaseUrl()}/ingest`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          material_id: payload.materialId,
          course_id: payload.courseCode,
          lesson_id: payload.lessonId,
          type: sourceType,
          file_url: aiFileUrl,
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        this.logger.warn(
          `AI ingest returned HTTP ${response.status} for material ${payload.materialId}: ${detail}`,
        );
        return { status: 'failed', reason: `AI service HTTP ${response.status}` };
      }

      const data = (await response.json()) as { job_id?: string };
      return { status: 'queued', jobId: data?.job_id };
    } catch (err: any) {
      this.logger.warn(
        `AI ingest request failed for material ${payload.materialId}: ${err?.message || err}`,
      );
      return { status: 'failed', reason: 'AI service unreachable' };
    }
  }

  async removeMaterial(materialId: string): Promise<void> {
    try {
      const response = await fetch(
        `${this.getBaseUrl()}/materials/${encodeURIComponent(materialId)}`,
        {
          method: 'DELETE',
          headers: this.getHeaders(),
          signal: AbortSignal.timeout(10000),
        },
      );
      if (!response.ok && response.status !== 404) {
        this.logger.warn(
          `AI delete returned HTTP ${response.status} for material ${materialId}`,
        );
      }
    } catch (err: any) {
      this.logger.warn(
        `AI delete request failed for material ${materialId}: ${err?.message || err}`,
      );
    }
  }
}
