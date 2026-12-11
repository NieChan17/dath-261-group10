"use client";

import * as React from "react";
import { Award, CheckCircle2, FileText, Lock, Play, PlayCircle } from "lucide-react";
import type { BackendCourseSection } from "@/lib/api/courses";

export interface SyllabusSidebarProps {
  completedLessonIds?: string[];
  activeLessonId?: string;
  onSelectLesson?: (lessonId: string) => void;
  progressPercent?: number;
  courseTitle?: string;
  sections?: BackendCourseSection[];
}

export function SyllabusSidebar({
  completedLessonIds = ["3.1", "3.2", "3.3"],
  activeLessonId = "3.4",
  onSelectLesson,
  progressPercent,
  courseTitle,
  sections,
}: SyllabusSidebarProps = {}) {
  const hasLiveSections = Boolean(sections && sections.length > 0);

  if (hasLiveSections && sections) {
    const allLessons = sections.flatMap((sec) => sec.lessons || []);
    const totalCount = allLessons.length;
    const doneCount = allLessons.filter((l) =>
      completedLessonIds.includes(l.id),
    ).length;
    const computedPct =
      progressPercent !== undefined
        ? Math.round(progressPercent)
        : totalCount > 0
        ? Math.round((doneCount / totalCount) * 100)
        : 0;

    return (
      <aside
        data-component="SyllabusSidebar"
        className="syllabus-sidebar__container_01 w-full lg:w-[310px] shrink-0 rounded-[15px] border border-[#e2e8f0] bg-white p-5 shadow-xs space-y-5 select-none"
      >
        <div className="syllabus-sidebar__header_01 space-y-2 border-b border-[#e2e8f0] pb-4">
          <div className="flex items-center justify-between text-[11px] font-bold">
            <span className="text-[#2563eb] uppercase tracking-wider">
              {sections.length} MODULES • {totalCount} LESSONS
            </span>
            <span className="text-[#006a61] transition-all duration-300">
              {computedPct}% completed
            </span>
          </div>
          <h3 className="font-display text-base font-bold text-[#0b1c30] leading-snug">
            {courseTitle || "Course Curriculum"}
          </h3>
          <div className="h-1.5 w-full rounded-full bg-[#e2e8f0] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#2563eb] to-[#006a61] transition-all duration-500 ease-out"
              style={{ width: `${computedPct}%` }}
            />
          </div>
        </div>

        <div className="syllabus-sidebar__modules_01 space-y-3 text-xs">
          {sections.map((section, sIdx) => {
            const lessons = section.lessons || [];
            const secDone = lessons.filter((l) =>
              completedLessonIds.includes(l.id),
            ).length;
            const containsActive = lessons.some((l) => l.id === activeLessonId);

            return (
              <div
                key={section.id}
                className={`rounded-xl border p-3 space-y-2 ${
                  containsActive
                    ? "border-[#dce9ff] bg-[#eff4ff]/80"
                    : "border-[#e2e8f0] bg-[#f8f9ff]/60"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#0b1c30] line-clamp-2">
                    {sIdx + 1}. {section.title}
                  </span>
                  <span className="rounded-md bg-[#2563eb]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#2563eb] shrink-0">
                    {secDone}/{lessons.length}
                  </span>
                </div>

                <div className="space-y-1 pl-0.5">
                  {lessons.map((lesson) => {
                    const isDone = completedLessonIds.includes(lesson.id);
                    const isActive = activeLessonId === lesson.id;
                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={() => onSelectLesson?.(lesson.id)}
                        className={`syllabus-sidebar__lesson-btn_01 w-full flex items-center justify-between gap-2 rounded-lg p-2 text-left text-[11px] transition-colors cursor-pointer ${
                          isActive
                            ? "bg-white text-[#2563eb] font-bold border border-[#dce9ff] shadow-xs"
                            : "text-[#434655] border border-transparent hover:bg-white hover:text-[#0b1c30]"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {isDone ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#006a61] fill-[#86f2e4]/30 shrink-0" />
                          ) : lesson.quiz ? (
                            <Award className="h-3.5 w-3.5 text-[#2563eb] shrink-0" />
                          ) : isActive ? (
                            <Play className="h-3.5 w-3.5 fill-[#2563eb] text-[#2563eb] shrink-0" />
                          ) : lesson.contentType === "article" ||
                            lesson.contentType === "assignment" ? (
                            <FileText className="h-3.5 w-3.5 text-[#737686] shrink-0" />
                          ) : (
                            <PlayCircle className="h-3.5 w-3.5 text-[#737686] shrink-0" />
                          )}
                          <span
                            className={`truncate ${
                              isDone ? "text-[#006a61]" : ""
                            }`}
                          >
                            {lesson.title}
                          </span>
                        </div>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-mono shrink-0 ${
                            isDone
                              ? "bg-[#f0fdfa] text-[#006a61]"
                              : isActive
                              ? "bg-[#eff4ff] text-[#2563eb]"
                              : "text-[#737686]"
                          }`}
                        >
                          {isDone
                            ? "Done"
                            : lesson.durationMinutes
                            ? `${lesson.durationMinutes}m`
                            : lesson.quiz
                            ? "Quiz"
                            : "View"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </aside>
    );
  }

  // Fallback demo curriculum sidebar
  const isLesson34Completed = completedLessonIds.includes("3.4");
  const calculatedPercent =
    progressPercent !== undefined
      ? progressPercent
      : isLesson34Completed
      ? 80
      : 68;
  const completedInModule3 = isLesson34Completed ? 4 : 3;

  return (
    <aside
      data-component="SyllabusSidebar"
      className="syllabus-sidebar__container_01 w-full lg:w-[310px] shrink-0 rounded-[15px] border border-[#e2e8f0] bg-white p-5 shadow-xs space-y-5 select-none"
    >
      {/* Header Info */}
      <div className="syllabus-sidebar__header_01 space-y-2 border-b border-[#e2e8f0] pb-4">
        <div className="flex items-center justify-between text-[11px] font-bold">
          <span className="text-[#2563eb] uppercase tracking-wider">
            MODULE 3 OF 5
          </span>
          <span className="text-[#006a61] transition-all duration-300">
            {calculatedPercent}% completed
          </span>
        </div>
        <h3 className="font-display text-base font-bold text-[#0b1c30] leading-snug">
          Deep Learning &amp; Transformers
        </h3>
        {/* Progress bar */}
        <div className="h-1.5 w-full rounded-full bg-[#e2e8f0] overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#2563eb] to-[#006a61] transition-all duration-500 ease-out"
            style={{ width: `${calculatedPercent}%` }}
          />
        </div>
      </div>

      {/* Modules List */}
      <div className="syllabus-sidebar__modules_01 space-y-3 text-xs">
        <div className="flex items-center justify-between p-2.5 rounded-lg text-[#0b1c30] hover:bg-[#f8f9ff] transition-colors cursor-pointer">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#006a61] fill-[#86f2e4]/30 shrink-0" />
            <span className="font-semibold">1. Foundations of Attention</span>
          </div>
          <span className="text-[#737686] text-[11px] font-mono">3/3</span>
        </div>

        <div className="flex items-center justify-between p-2.5 rounded-lg text-[#0b1c30] hover:bg-[#f8f9ff] transition-colors cursor-pointer">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#006a61] fill-[#86f2e4]/30 shrink-0" />
            <span className="font-semibold">2. Query-Key-Value Math</span>
          </div>
          <span className="text-[#737686] text-[11px] font-mono">4/4</span>
        </div>

        <div className="rounded-xl border border-[#dce9ff] bg-[#eff4ff]/80 p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-[#0b1c30]">
              3. MHA &amp; Rotary Embeddings
            </span>
            <span className="rounded-md bg-[#2563eb]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#2563eb]">
              {completedInModule3}/5
            </span>
          </div>

          <div className="space-y-1.5 pl-1">
            <div className="flex items-center justify-between py-1 text-[11px] text-[#434655]">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#006a61]" />
                <span>3.1 Scaled Dot Product</span>
              </div>
              <span className="text-[#737686]">12m</span>
            </div>

            <div className="flex items-center justify-between py-1 text-[11px] text-[#434655]">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#006a61]" />
                <span>3.2 Multi-Head Projection</span>
              </div>
              <span className="text-[#737686]">18m</span>
            </div>

            <div className="flex items-center justify-between py-1 text-[11px] text-[#434655]">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#006a61]" />
                <span>3.3 Positional Encodings</span>
              </div>
              <span className="text-[#737686]">24m</span>
            </div>

            <div
              onClick={() => onSelectLesson?.("3.4")}
              className={`flex items-center justify-between rounded-lg p-2 text-[11px] font-bold shadow-xs border transition-colors cursor-pointer ${
                activeLessonId === "3.4"
                  ? "bg-white text-[#2563eb] border-[#dce9ff]"
                  : "bg-transparent text-[#434655] border-transparent hover:bg-white"
              }`}
            >
              <div className="flex items-center gap-2">
                {isLesson34Completed ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#006a61] fill-[#86f2e4]/30 shrink-0" />
                ) : (
                  <Play className="h-3.5 w-3.5 fill-[#2563eb] text-[#2563eb] shrink-0" />
                )}
                <span className={isLesson34Completed ? "text-[#006a61]" : "text-[#2563eb]"}>
                  3.4 RoPE Deep Dive
                </span>
              </div>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-mono transition-colors ${
                  isLesson34Completed
                    ? "bg-[#f0fdfa] text-[#006a61]"
                    : "bg-[#eff4ff] text-[#2563eb]"
                }`}
              >
                {isLesson34Completed ? "Done" : "28m"}
              </span>
            </div>

            <div className="flex items-center justify-between py-1 text-[11px] text-[#737686]">
              <div className="flex items-center gap-2">
                <Lock className="h-3.5 w-3.5 text-[#737686]" />
                <span>3.5 KV Cache Optimization</span>
              </div>
              <span>22m</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between p-2.5 rounded-lg text-[#737686] hover:bg-[#f8f9ff] transition-colors cursor-not-allowed">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#737686] shrink-0" />
            <span>4. FlashAttention &amp; IO</span>
          </div>
          <span className="text-[11px] font-mono">0/4</span>
        </div>

        <div className="flex items-center justify-between p-2.5 rounded-lg text-[#737686] hover:bg-[#f8f9ff] transition-colors cursor-not-allowed">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#737686] shrink-0" />
            <span>5. Grounded Fine-Tuning</span>
          </div>
          <span className="text-[11px] font-mono">0/5</span>
        </div>
      </div>
    </aside>
  );
}
