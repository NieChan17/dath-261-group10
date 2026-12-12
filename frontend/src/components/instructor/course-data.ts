import { apiClient } from "@/lib/api";
import { extractAuthUser, getCurrentUser } from "@/lib/api/auth";
import { getCourses, type BackendCourseSummary } from "@/lib/api/courses";
import type { Course } from "@/types/course";

export async function getInstructorSession() {
  const user = extractAuthUser(await getCurrentUser());
  if (user?.role !== "instructor" && user?.role !== "admin") {
    throw new Error("An instructor session is required.");
  }
  return user;
}

async function getCatalogPage(page: number, instructorId?: string) {
  const response = await getCourses({ page, limit: 100, instructorId });
  const meta = (response as unknown as { meta?: { totalPages: number } }).meta;
  if (!response.success || !meta || !Array.isArray(response.data)) {
    throw new Error("The catalog returned an invalid course page.");
  }
  return { data: response.data, totalPages: meta.totalPages };
}

export async function getOwnedPublishedCourses(ownerId: string): Promise<BackendCourseSummary[]> {
  // Seed accounts can have PostgreSQL UUIDs that the catalog query DTO rejects.
  const acceptsInstructorFilter = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ownerId);
  const filter = acceptsInstructorFilter ? ownerId : undefined;
  const first = await getCatalogPage(1, filter);
  const courses = [...first.data];
  for (let page = 2; page <= first.totalPages; page++) {
    courses.push(...(await getCatalogPage(page, filter)).data);
  }
  return courses.filter((course) => course.instructor.id === ownerId && course.isPublished);
}

export type CourseWrite = Pick<Course, "title" | "description" | "thumbnailUrl" | "category" | "level"> & {
  code: string;
  isPublished: boolean;
};

export async function saveCourse(values: CourseWrite, id?: string) {
  const response = await apiClient<{ success: boolean; data: {
    id: string;
    code: string;
    title: string;
    description: string | null;
    thumbnail_url: string | null;
    category: string;
    level: Course["level"];
    is_published: boolean;
  } }>(id ? `/v1/courses/${id}` : "/v1/courses", {
    method: id ? "PUT" : "POST",
    body: JSON.stringify(values),
  });
  const row = response.data;
  if (!response.success || !row?.id || (id && row.id !== id) || row.is_published !== values.isPublished) {
    throw new Error("The server did not confirm the course save.");
  }
  return row;
}
