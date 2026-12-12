import { ApiError } from "../api";
import { APP_CONFIG } from "../constants";

export interface AiSyncSummary {
  status: "queued" | "skipped" | "failed";
  jobId?: string;
  reason?: string;
}

export interface MaterialRecord {
  id: string;
  lessonId: string;
  type: string;
  fileUrl: string | null;
  hasTranscript: boolean;
  transcript?: string | null;
  durationSeconds?: number | null;
  aiSync?: AiSyncSummary;
}

export interface UpsertMaterialPayload {
  type?: "slides" | "slide" | "notes" | "text" | "transcript" | "video" | "file";
  file?: File;
  fileUrl?: string;
  transcript?: string;
  durationSeconds?: number;
}

function getApiOrigin(): string {
  const raw = APP_CONFIG.apiUrl || "/api";
  if (/^https?:\/\//i.test(raw)) {
    try {
      return new URL(raw).origin;
    } catch {
      return "";
    }
  }
  return "";
}

/**
 * Resolves a material URL returned by the backend so it works identically
 * behind production Nginx (/api) and during local dev (http://localhost:5000/api).
 */
export function resolveMaterialUrl(fileUrl?: string | null): string {
  if (!fileUrl) {
    return "";
  }
  if (/^https?:\/\//i.test(fileUrl)) {
    return fileUrl;
  }
  if (fileUrl.startsWith("/api/")) {
    const origin = getApiOrigin();
    return origin ? `${origin}${fileUrl}` : fileUrl;
  }
  return fileUrl;
}

function buildMaterialFormData(payload: UpsertMaterialPayload): FormData {
  const form = new FormData();
  if (payload.type) form.append("type", payload.type);
  if (payload.file) form.append("file", payload.file);
  if (payload.fileUrl) form.append("fileUrl", payload.fileUrl);
  if (payload.transcript) form.append("transcript", payload.transcript);
  if (payload.durationSeconds !== undefined) {
    form.append("durationSeconds", String(payload.durationSeconds));
  }
  return form;
}

async function parseMaterialResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const rawMsg = body.message;
    const message = Array.isArray(rawMsg)
      ? rawMsg.join("; ")
      : rawMsg || `API error: ${response.statusText}`;
    throw new ApiError(message, response.status);
  }
  return response.json();
}

export async function uploadLessonMaterial(
  lessonId: string,
  payload: UpsertMaterialPayload,
): Promise<{ success: boolean; data: MaterialRecord }> {
  const url = `${APP_CONFIG.apiUrl}/v1/lessons/${lessonId}/materials`;
  const response = await fetch(url, {
    method: "POST",
    credentials: "include",
    body: buildMaterialFormData(payload),
  });
  return parseMaterialResponse(response);
}

export async function updateMaterial(
  materialId: string,
  payload: UpsertMaterialPayload,
): Promise<{ success: boolean; data: MaterialRecord }> {
  const url = `${APP_CONFIG.apiUrl}/v1/materials/${materialId}`;
  const response = await fetch(url, {
    method: "PUT",
    credentials: "include",
    body: buildMaterialFormData(payload),
  });
  return parseMaterialResponse(response);
}

export async function deleteMaterial(
  materialId: string,
): Promise<{ success: boolean; message: string }> {
  const url = `${APP_CONFIG.apiUrl}/v1/materials/${materialId}`;
  const response = await fetch(url, {
    method: "DELETE",
    credentials: "include",
  });
  return parseMaterialResponse(response);
}

export async function resyncMaterialAi(
  materialId: string,
): Promise<{ success: boolean; data: { materialId: string; aiSync: AiSyncSummary } }> {
  const url = `${APP_CONFIG.apiUrl}/v1/materials/${materialId}/sync-ai`;
  const response = await fetch(url, {
    method: "POST",
    credentials: "include",
  });
  return parseMaterialResponse(response);
}
