import { apiClient } from "@/lib/api";
import { getCourses, type BackendCourseSummary, type CourseListQueryParams } from "@/lib/api/courses";
import type { CourseStudentEnrollment } from "@/types/enrollment";

export interface PublishedCoursePage {
  data: BackendCourseSummary[];
  meta: { page: number; total: number; totalPages: number };
}

export async function getPublishedCoursePage(params: CourseListQueryParams = {}): Promise<PublishedCoursePage> {
  const response = await getCourses(params);
  // The catalog uses the standard backend meta envelope.
  const meta = (response as unknown as Partial<PublishedCoursePage>).meta;
  if (!response.success || !meta || !Array.isArray(response.data)) {
    throw new Error("The catalog returned an invalid course page.");
  }
  return { data: response.data, meta };
}

export async function getPublishedCourses() {
  const first = await getPublishedCoursePage({ limit: 100 });
  const courses = [...first.data];
  for (let page = 2; page <= first.meta.totalPages; page++) {
    courses.push(...(await getPublishedCoursePage({ limit: 100, page })).data);
  }
  return courses;
}

export function enrollmentCompletionRate(rows: readonly CourseStudentEnrollment[]) {
  const eligible = rows.filter(({ status }) => status === "active" || status === "completed");
  const completed = eligible.filter(({ status }) => status === "completed").length;
  return eligible.length ? Math.round(completed * 1000 / eligible.length) / 10 : null;
}

export function getQuizAnalytics(id: string) {
  return apiClient<{ success: boolean; data: { totalSubmissions: number } }>(`/v1/quizzes/${id}/analytics`);
}
