import { apiClient, ApiError } from "../api";
import { APP_CONFIG } from "../constants";

export interface RubricCriterion {
  id: string;
  criterionName: string;
  description: string | null;
  maxPoints: number;
  orderIndex: number;
  levels?: Array<{ label: string; points: number; description?: string }>;
}

export interface FileAssignmentSummary {
  id: string;
  title: string;
  description: string;
  allowedFileTypes: string[];
  maxFileSizeMb: number;
  dueDate: string | null;
  totalPoints: number;
  passScore: number;
  rubricsCount: number;
  lesson: { id: string; title: string };
  course: { id: string; code: string; title: string };
  mySubmission: {
    status: string;
    totalScore: number | null;
    isLate: boolean;
    submittedAt: string;
    gradedAt: string | null;
  } | null;
}

export interface FileAssignmentSubmission {
  id: string;
  file_url: string;
  original_filename: string;
  file_size_bytes: number | null;
  mime_type: string | null;
  notes: string | null;
  status: string;
  totalScore: number | null;
  passScore?: number;
  isPassed?: boolean | null;
  is_late: boolean;
  feedback: string | null;
  submitted_at: string;
  graded_at: string | null;
  rubricEvaluations: Array<{
    rubricId: string;
    criterionName: string;
    maxPoints: number;
    pointsAwarded: number;
    feedback: string | null;
  }>;
}

export interface FileAssignmentDetail {
  id: string;
  title: string;
  description: string;
  allowedFileTypes: string[];
  maxFileSizeMb: number;
  dueDate: string | null;
  totalPoints: number;
  passScore: number;
  lesson: { id: string; title: string };
  course: { id: string; title: string };
  rubrics: RubricCriterion[];
  mySubmission: FileAssignmentSubmission | null;
}

export async function getAssignmentsList(): Promise<{
  success: boolean;
  data: FileAssignmentSummary[];
}> {
  return apiClient("/v1/assignments", {
    method: "GET",
    credentials: "include",
  });
}

export async function getAssignmentDetail(assignmentId: string): Promise<{
  success: boolean;
  data: FileAssignmentDetail;
}> {
  return apiClient(`/v1/assignments/${assignmentId}`, {
    method: "GET",
    credentials: "include",
  });
}

export async function getMyAssignmentSubmission(assignmentId: string): Promise<{
  success: boolean;
  data: FileAssignmentSubmission | null;
}> {
  return apiClient(`/v1/assignments/${assignmentId}/my-submission`, {
    method: "GET",
    credentials: "include",
  });
}

export async function submitAssignmentFile(
  assignmentId: string,
  payload: { file?: File | null; fileUrl?: string; notes?: string },
): Promise<{ success: boolean; message?: string; data: unknown }> {
  if (payload.file) {
    const formData = new FormData();
    formData.append("file", payload.file);
    if (payload.notes?.trim()) {
      formData.append("notes", payload.notes.trim());
    }

    const res = await fetch(
      `${APP_CONFIG.apiUrl}/v1/assignments/${assignmentId}/submit`,
      {
        method: "POST",
        credentials: "include",
        body: formData,
      },
    );

    if (!res.ok) {
      const errorBody = await res.json().catch(() => ({}));
      const rawMsg = errorBody.message;
      const message = Array.isArray(rawMsg)
        ? rawMsg.join("; ")
        : rawMsg || `Upload error: ${res.statusText}`;
      throw new ApiError(message, res.status);
    }

    return res.json();
  }

  return apiClient(`/v1/assignments/${assignmentId}/submit`, {
    method: "POST",
    credentials: "include",
    body: JSON.stringify({
      fileUrl: payload.fileUrl?.trim() || undefined,
      notes: payload.notes?.trim() || undefined,
    }),
  });
}
