import { apiClient } from "../api";

const COURSE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface CourseDeletionResponse {
  success: true;
  message?: string;
}

// Wire this only after course records come from the server, never for fixture slugs.
export async function deleteInstructorCourse(id: string): Promise<CourseDeletionResponse> {
  if (!COURSE_UUID.test(id)) {
    throw new Error("A valid server course ID is required. No deletion request was sent.");
  }
  const response = await apiClient<CourseDeletionResponse>(`/v1/courses/${id}`, {
    method: "DELETE",
    credentials: "include",
  });
  if (response?.success !== true) throw new Error("The server did not confirm course deletion.");
  return response;
}

// PUT returns the updated database row, including the snake_case publication flag.
export async function setCoursePublication(id: string, isPublished: boolean) {
  if (!COURSE_UUID.test(id)) throw new Error("A valid server course ID is required.");
  if (typeof isPublished !== "boolean") throw new Error("A boolean publication status is required.");

  const response = await apiClient<{
    success?: unknown;
    data?: { id?: unknown; is_published?: unknown } | null;
  }>(`/v1/courses/${id}`, {
    method: "PUT",
    credentials: "include",
    body: JSON.stringify({ isPublished }),
  });

  const row = response?.data;
  if (response?.success !== true || typeof row?.id !== "string" ||
      row.id.toLowerCase() !== id.toLowerCase() || row.is_published !== isPublished) {
    throw new Error("The server did not confirm the requested course publication status.");
  }
  return { id: row.id, isPublished: row.is_published };
}
