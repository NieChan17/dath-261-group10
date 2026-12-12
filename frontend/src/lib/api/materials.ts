import { ApiError } from "../api";
import { APP_CONFIG } from "../constants";

export type UploadedMaterial = {
  id: string;
  lessonId: string;
  type: "video" | "slide" | "file";
  fileUrl: string;
  ingest: "queued" | "unavailable" | "skipped";
};

export async function uploadLessonMaterial(lessonId: string, file: File): Promise<UploadedMaterial> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${APP_CONFIG.apiUrl}/v1/lessons/${lessonId}/materials`, {
    method: "POST",
    credentials: "include",
    body: formData,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.success) {
    const rawMsg = body.message;
    const message = Array.isArray(rawMsg) ? rawMsg.join("; ") : rawMsg || `Upload error: ${res.statusText}`;
    throw new ApiError(message, res.status);
  }
  return body.data;
}
