"use client";

import * as React from "react";
import { extractAuthUser, getCurrentUser } from "@/lib/api/auth";
import {
  getCourseById,
  getCourses,
  type BackendCourseLesson,
  type BackendCourseSummary,
} from "@/lib/api/courses";
import { LessonDiscussionForum } from "@/components/discussion/lesson-discussion-forum";
import { SEEDED_DEFAULT_LESSON_ID } from "@/lib/m5-adapters";
import type { User } from "@/types/auth";
import { Loader2, MessageSquare } from "lucide-react";

export default function DiscussionsPage() {
  const [currentUser, setCurrentUser] = React.useState<User | null>(null);
  const [courses, setCourses] = React.useState<BackendCourseSummary[]>([]);
  const [selectedCourseId, setSelectedCourseId] = React.useState<string>("");
  const [lessons, setLessons] = React.useState<
    Array<BackendCourseLesson & { sectionTitle: string }>
  >([]);
  const [selectedLessonId, setSelectedLessonId] = React.useState<string>(
    SEEDED_DEFAULT_LESSON_ID,
  );
  const [isLoading, setIsLoading] = React.useState(true);

  React.useEffect(() => {
    let active = true;

    async function initHub() {
      const [userRes, coursesRes] = await Promise.all([
        getCurrentUser().catch(() => null),
        getCourses({ limit: 20, isPublished: true }).catch(() => null),
      ]);
      if (!active) return;

      if (userRes) {
        setCurrentUser(extractAuthUser(userRes));
      }

      if (coursesRes?.data && coursesRes.data.length > 0) {
        setCourses(coursesRes.data);
        const preferred =
          coursesRes.data.find((c) => c.code === "CO3001") || coursesRes.data[0];
        setSelectedCourseId(preferred.id);
      }
      setIsLoading(false);
    }

    initHub();
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    if (!selectedCourseId) return;
    let active = true;

    getCourseById(selectedCourseId)
      .then((res) => {
        if (!active) return;
        const flatLessons = (res.data.sections || []).flatMap((sec) =>
          (sec.lessons || []).map((lesson) => ({
            ...lesson,
            sectionTitle: sec.title,
          })),
        );
        setLessons(flatLessons);
        if (flatLessons.length > 0) {
          const hasSeeded = flatLessons.some(
            (l) => l.id === SEEDED_DEFAULT_LESSON_ID,
          );
          setSelectedLessonId(
            hasSeeded ? SEEDED_DEFAULT_LESSON_ID : flatLessons[0].id,
          );
        }
      })
      .catch(() => {
        if (!active) return;
        setLessons([]);
      });

    return () => {
      active = false;
    };
  }, [selectedCourseId]);

  if (isLoading) {
    return (
      <div className="min-h-[calc(100vh-8rem)] bg-[#f8f9ff] flex items-center justify-center">
        <div className="flex items-center gap-2 text-xs text-[#737686]">
          <Loader2 className="h-4 w-4 animate-spin text-[#2563eb]" />
          <span>Loading community discussions...</span>
        </div>
      </div>
    );
  }

  return (
    <div
      data-component="DiscussionHub"
      className="discussion-hub__container_01 min-h-[calc(100vh-8rem)] bg-[#f8f9ff] pb-16"
    >
      <div className="discussion-hub__content_01 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        <div className="discussion-hub__header_01 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#2563eb] uppercase tracking-wider">
            <MessageSquare className="h-4 w-4" />
            <span>Community Q&amp;A &amp; Course Forums</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-[#0b1c30]">
            Community Forum &amp; Discussions
          </h1>
          <p className="text-xs text-[#737686]">
            Select any course lesson below to inspect, ask questions, endorse answers, or moderate threads.
          </p>
        </div>

        {/* Course & Lesson Selector */}
        {courses.length > 0 && (
          <div className="discussion-hub__selector_01 grid grid-cols-1 md:grid-cols-2 gap-4 rounded-[15px] border border-[#e2e8f0] bg-white p-4 shadow-2xs">
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-[#434655] uppercase">
                Course
              </label>
              <select
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                className="w-full h-10 rounded-lg border border-[#e2e8f0] bg-[#f8f9ff] px-3 text-xs font-semibold text-[#0b1c30]"
              >
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.code} — {course.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-[#434655] uppercase">
                Lesson Thread Context
              </label>
              <select
                value={selectedLessonId}
                onChange={(e) => setSelectedLessonId(e.target.value)}
                className="w-full h-10 rounded-lg border border-[#e2e8f0] bg-[#f8f9ff] px-3 text-xs font-semibold text-[#0b1c30]"
              >
                {lessons.length > 0 ? (
                  lessons.map((lesson) => (
                    <option key={lesson.id} value={lesson.id}>
                      {lesson.sectionTitle} — {lesson.title}
                    </option>
                  ))
                ) : (
                  <option value={SEEDED_DEFAULT_LESSON_ID}>
                    CO3001 Default Lesson 1.1
                  </option>
                )}
              </select>
            </div>
          </div>
        )}

        <LessonDiscussionForum
          lessonId={selectedLessonId}
          currentUser={currentUser}
        />
      </div>
    </div>
  );
}
