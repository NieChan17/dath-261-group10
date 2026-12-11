import { apiClient } from "../api";

export interface BackendCourseInstructor {
  id: string;
  fullName: string;
  email?: string;
  avatarUrl?: string | null;
}

export interface BackendCourseSummary {
  id: string;
  code: string;
  title: string;
  description: string | null;
  thumbnailUrl: string | null;
  category: string;
  level: string;
  isPublished: boolean;
  createdAt?: string;
  updatedAt?: string;
  instructor: BackendCourseInstructor;
  sectionsCount: number;
  lessonsCount: number;
  enrollmentCount: number;
}

export interface BackendLessonQuizSummary {
  id: string;
  title: string;
  passScore: number;
  timeLimitMinutes: number | null;
}

export interface BackendCourseLesson {
  id: string;
  sectionId: string;
  title: string;
  contentType: string;
  durationMinutes: number;
  orderIndex: number;
  quiz: BackendLessonQuizSummary | null;
}

export interface BackendCourseSection {
  id: string;
  courseId: string;
  title: string;
  orderIndex: number;
  lessonsCount: number;
  lessons: BackendCourseLesson[];
}

export interface BackendCourseDetail {
  id: string;
  code: string;
  title: string;
  description: string | null;
  thumbnailUrl: string | null;
  category: string;
  level: string;
  isPublished: boolean;
  createdAt?: string;
  updatedAt?: string;
  instructor: BackendCourseInstructor;
  sectionsCount: number;
  totalLessonsCount: number;
  sections: BackendCourseSection[];
  chapters?: BackendCourseSection[];
}

export interface BackendLessonMaterial {
  id: string;
  type: string;
  fileUrl: string;
  transcript: string | null;
  durationSeconds: number | null;
}

export interface BackendLessonDetail {
  id: string;
  sectionId: string;
  courseId?: string;
  title: string;
  contentType: string;
  durationMinutes: number;
  orderIndex: number;
  materials: BackendLessonMaterial[];
  quiz: BackendLessonQuizSummary | null;
}

export interface CourseListQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  category?: string;
  level?: string;
  instructorId?: string;
  isPublished?: boolean;
  sortBy?: string;
  sortOrder?: "ASC" | "DESC";
}

export interface CoursesListResponse {
  success: boolean;
  data: BackendCourseSummary[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface CourseDetailResponse {
  success: boolean;
  data: BackendCourseDetail;
}

export interface LessonDetailResponse {
  success: boolean;
  data: BackendLessonDetail;
}

export async function getCourses(
  params: CourseListQueryParams = {},
): Promise<CoursesListResponse> {
  const qs = new URLSearchParams();
  if (params.page !== undefined) qs.set("page", String(params.page));
  if (params.limit !== undefined) qs.set("limit", String(params.limit));
  if (params.search?.trim()) qs.set("search", params.search.trim());
  if (params.category && params.category !== "All") qs.set("category", params.category);
  if (params.level && params.level !== "All Levels") qs.set("level", params.level);
  if (params.instructorId) qs.set("instructorId", params.instructorId);
  if (params.isPublished !== undefined) qs.set("isPublished", String(params.isPublished));
  if (params.sortBy) qs.set("sortBy", params.sortBy);
  if (params.sortOrder) qs.set("sortOrder", params.sortOrder);

  const query = qs.toString();
  return apiClient<CoursesListResponse>(`/v1/courses${query ? `?${query}` : ""}`, {
    method: "GET",
  });
}

export async function getCourseById(courseId: string): Promise<CourseDetailResponse> {
  return apiClient<CourseDetailResponse>(`/v1/courses/${courseId}`, {
    method: "GET",
  });
}

type LessonMaterialPayload = Pick<BackendLessonMaterial, "id" | "type"> &
  Partial<BackendLessonMaterial> & { file_url?: string; duration_seconds?: number | null };

export async function getLessonById(lessonId: string): Promise<LessonDetailResponse> {
  const response = await apiClient<Omit<LessonDetailResponse, "data"> & {
    data: Omit<BackendLessonDetail, "materials"> & { materials: LessonMaterialPayload[] };
  }>(`/v1/lessons/${lessonId}`, {
    method: "GET",
  });
  return {
    ...response,
    data: {
      ...response.data,
      materials: (response.data.materials ?? []).map((material) => ({
        id: material.id,
        type: material.type,
        fileUrl: material.fileUrl ?? material.file_url ?? "",
        transcript: material.transcript ?? null,
        durationSeconds: material.durationSeconds ?? material.duration_seconds ?? null,
      })),
    },
  };
}
