"use client";

import { useEffect, useState } from "react";
import { CourseForm } from "@/components/instructor/course-form";
import { getInstructorSession, getOwnedPublishedCourses } from "@/components/instructor/course-data";
import { readBuilderAssessments, type BuilderAssessments } from "@/components/instructor/builder-assessment-data";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { getCourseById, type BackendCourseDetail, type BackendCourseSummary } from "@/lib/api/courses";
import type { Course, MaterialType } from "@/types/course";

const lessonTypes: Record<string, MaterialType> = { video: "video", slide: "slide", slides: "slide", file: "file" };
const isCourseLevel = (value: string): value is Course["level"] => ["Beginner", "Intermediate", "Advanced"].includes(value);

export default function EditCoursePage({ params }: { params: { id: string } }) {
  const [loaded, setLoaded] = useState<{ course: BackendCourseDetail; assessments: BuilderAssessments }>();
  const [courses, setCourses] = useState<BackendCourseSummary[]>([]);
  const [error, setError] = useState("");
  const [listError, setListError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setLoaded(undefined);
    setError("");
    Promise.all([getInstructorSession(), getCourseById(params.id)]).then(async ([user, { data }]) => {
      if (!active) return;
      if (data.instructor.id !== user?.id && user?.role !== "admin") {
        setError("You do not have permission to manage this course.");
        return;
      }
      const assessments = await readBuilderAssessments(data);
      if (active) setLoaded({ course: data, assessments });
    }).catch((err: Error) => {
      if (!active) return;
      setError(err instanceof ApiError && err.status === 403
        ? "This course is unavailable. The backend does not return draft course details, even to the owner."
        : err.message);
    });
    return () => { active = false; };
  }, [params.id, retry]);

  useEffect(() => {
    let active = true;
    setListError(false);
    getInstructorSession().then((user) => getOwnedPublishedCourses(user.id)).then((data) => {
      if (active) setCourses(data);
    }).catch(() => { if (active) setListError(true); });
    return () => { active = false; };
  }, [retry]);

  if (error) return <div className="p-6" role="alert"><p>{error}</p><Button onClick={() => setRetry(retry + 1)}>Try Again</Button></div>;
  if (loaded?.course.id !== params.id) return <p className="p-6" role="status">Loading course…</p>;
  const { course, assessments } = loaded;

  return (
    <CourseForm
      key={course.id}
      mode="edit"
      courseId={course.id}
      courseOptions={courses}
      courseOptionsError={listError}
      initialAssessments={assessments}
      initialChapters={course.sections.map((section) => ({
        id: section.id,
        title: section.title,
        order: section.orderIndex,
        lessons: Array.from(new Map(section.lessons.map((lesson) => [lesson.id, lesson])).values()).map((lesson) => ({
          id: lesson.id,
          title: lesson.title,
          order: lesson.orderIndex,
          durationMinutes: lesson.durationMinutes,
          type: lessonTypes[lesson.contentType] ?? "text",
        })),
      }))}
      initialIsPublished={course.isPublished}
      initialValues={{
        code: course.code,
        title: course.title,
        description: course.description ?? "",
        thumbnailUrl: course.thumbnailUrl ?? "",
        category: course.category ?? "",
        level: isCourseLevel(course.level) ? course.level : "Beginner",
      }}
    />
  );
}
