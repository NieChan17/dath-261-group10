import type { CourseCardData } from "@/components/course/course-card";
import type { BackendCourseSummary } from "@/lib/api/courses";
import type { EnrollmentProgressResponse, UserEnrolledCourse } from "@/types/enrollment";
import { isUuid } from "@/lib/m5-adapters";

export { isUuid };

export function pickThumbnailSvgType(
  category: string,
  code?: string,
): NonNullable<CourseCardData["thumbnailSvgType"]> {
  const norm = `${category} ${code || ""}`.toLowerCase();
  if (norm.includes("rag") || norm.includes("cs4010") || norm.includes("ai")) {
    return "rag";
  }
  if (norm.includes("cloud") || norm.includes("k8s") || norm.includes("security")) {
    return "k8s";
  }
  if (norm.includes("co3001") || norm.includes("distributed") || norm.includes("microservice")) {
    return "distributed";
  }
  if (norm.includes("vector") || norm.includes("search")) {
    return "vector";
  }
  if (norm.includes("agent")) {
    return "agents";
  }
  return "rust";
}

export function normalizeCourseCardFromApi(
  course: BackendCourseSummary,
  enrolledCourseIds: Set<string> = new Set(),
): CourseCardData & { level: "Beginner" | "Intermediate" | "Advanced" } {
  const level =
    course.level === "Beginner" || course.level === "Intermediate" || course.level === "Advanced"
      ? course.level
      : "Intermediate";

  return {
    id: course.id,
    code: course.code,
    title: course.title,
    description: course.description || "Verified EduPulse engineering syllabus.",
    instructor: course.instructor?.fullName || "EduPulse Faculty",
    lessonsCount: Number(course.lessonsCount || 0),
    rating: null,
    category: course.category || "Systems & Architecture",
    level,
    enrollmentCount: Number(course.enrollmentCount || 0),
    thumbnailUrl: course.thumbnailUrl || null,
    isEnrolled: enrolledCourseIds.has(course.id),
    thumbnailSvgType: pickThumbnailSvgType(course.category || "", course.code),
  };
}

export function getUserInitials(fullName?: string | null, email?: string | null): string {
  const source = (fullName || "").trim() || (email || "").trim();
  if (!source) return "EP";
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export interface HeroBannerState {
  courseId: string;
  courseTitle: string;
  moduleSubtitle: string;
  currentLesson: number;
  totalLessons: number;
  progressPercent: number;
  resumeLessonId?: string;
}

export function buildHeroBannerFromEnrollment(
  enrollment: UserEnrolledCourse,
  progress?: EnrollmentProgressResponse | null,
): HeroBannerState {
  const totalLessons = Math.max(
    1,
    progress?.summary?.totalLessons ?? enrollment.progress?.totalLessons ?? 1,
  );
  const completedCount =
    progress?.summary?.completedLessons ?? enrollment.progress?.completedLessons ?? 0;
  const percentage = Math.min(
    100,
    Math.max(
      0,
      Math.round(progress?.summary?.percentage ?? enrollment.progress?.percentage ?? 0),
    ),
  );

  const resumeLesson = progress?.resumeLesson;
  const currentLesson = Math.min(totalLessons, Math.max(1, completedCount + (completedCount < totalLessons ? 1 : 0)));
  const moduleSubtitle = resumeLesson?.title
    ? `${enrollment.course.code ? `${enrollment.course.code}: ` : ""}Resume: ${resumeLesson.title}`
    : `${enrollment.course.code ? `${enrollment.course.code} — ` : ""}${enrollment.course.category}`;

  return {
    courseId: enrollment.course.id,
    courseTitle: enrollment.course.title,
    moduleSubtitle,
    currentLesson,
    totalLessons,
    progressPercent: percentage,
    resumeLessonId: resumeLesson?.lessonId,
  };
}

export function isStudentSessionRole(role?: string | null): boolean {
  return role === "student";
}

export type ActiveWorkspaceKind = "portal" | "admin" | "instructor" | "learner";

export function resolveHeaderWorkspace(
  pathname?: string | null,
  effectiveRole?: string | null,
): ActiveWorkspaceKind {
  if (pathname === "/portal") {
    return "portal";
  }
  if (pathname?.startsWith("/admin") || effectiveRole === "admin") {
    return "admin";
  }
  if (pathname?.startsWith("/instructor") || effectiveRole === "instructor") {
    return "instructor";
  }
  return "learner";
}
