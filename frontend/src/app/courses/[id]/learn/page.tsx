"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { LearningWorkspace } from "@/components/learn/learning-workspace";

function CourseLearnInner({ courseId }: { courseId: string }) {
  const searchParams = useSearchParams();
  const lessonId = searchParams.get("lessonId") || undefined;
  const tab = searchParams.get("tab");

  return (
    <LearningWorkspace
      initialCourseId={courseId}
      initialLessonId={lessonId}
      initialTab={tab}
    />
  );
}

export default function CourseLearnPage({ params }: { params: { id: string } }) {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-[calc(100vh-8rem)] bg-[#f8f9ff] p-12 text-center text-xs text-[#737686]">
          Loading course learning workstation...
        </div>
      }
    >
      <CourseLearnInner courseId={params.id} />
    </React.Suspense>
  );
}
