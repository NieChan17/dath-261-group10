"use client";

import * as React from "react";
import Link from "next/link";
import { extractAuthUser, getCurrentUser } from "@/lib/api/auth";
import { getMyEnrollments } from "@/lib/api/enrollments";
import { getSandboxProblems, getMySandboxSubmissions } from "@/lib/api/sandbox";
import { isStudentSessionRole } from "@/lib/learner-adapters";
import { ROUTES } from "@/lib/constants";
import type { UserEnrolledCourse } from "@/types/enrollment";
import {
  Activity,
  Award,
  BookOpen,
  Code2,
  Loader2,
  TrendingUp,
  ArrowRight,
} from "lucide-react";

const DEMO_ANALYTICS_COURSES: UserEnrolledCourse[] = [
  {
    id: "c0300100-0000-0000-0000-000000000001",
    status: "active",
    enrolledAt: "2026-10-01T00:00:00Z",
    lastActivityAt: "2026-11-30T12:00:00Z",
    course: {
      id: "c0300100-0000-0000-0000-000000000001",
      code: "CO3001",
      title: "Cloud-Native Microservices & Production Security",
      description: "Service boundaries, Docker isolation, and observability",
      thumbnailUrl: null,
      category: "Cloud & DevOps",
      level: "Intermediate",
      instructor: { id: "inst-1", fullName: "Dr. Minh Nguyen" },
    },
    progress: { totalLessons: 4, completedLessons: 1, percentage: 25 },
  },
];

export default function AnalyticsPage() {
  const [enrollments, setEnrollments] = React.useState<UserEnrolledCourse[]>([]);
  const [sandboxPassedCount, setSandboxPassedCount] = React.useState<number>(0);
  const [sandboxSubmissionCount, setSandboxSubmissionCount] = React.useState<number>(0);
  const [dataMode, setDataMode] = React.useState<"live" | "demo">("demo");
  const [isLoading, setIsLoading] = React.useState(true);

  React.useEffect(() => {
    let active = true;

    async function loadAnalytics() {
      try {
        const [userRes, problemsRes] = await Promise.all([
          getCurrentUser().catch(() => null),
          getSandboxProblems().catch(() => null),
        ]);
        if (!active) return;

        const user = userRes ? extractAuthUser(userRes) : null;

        if (user && isStudentSessionRole(user.role)) {
          const enrRes = await getMyEnrollments().catch(() => null);
          if (!active) return;
          if (enrRes?.data) {
            setEnrollments(enrRes.data);
            setDataMode("live");
          }

          if (problemsRes?.data && problemsRes.data.length > 0) {
            const subLists = await Promise.all(
              problemsRes.data
                .filter((p) => p.isExecutableInSandbox)
                .map((p) => getMySandboxSubmissions(p.id).catch(() => null)),
            );
            if (!active) return;
            let totalSubs = 0;
            let solvedProblems = 0;
            for (const subRes of subLists) {
              const items = subRes?.data || [];
              totalSubs += items.length;
              if (items.some((s) => s.status === "passed")) {
                solvedProblems += 1;
              }
            }
            setSandboxSubmissionCount(totalSubs);
            setSandboxPassedCount(solvedProblems);
          }
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }

    loadAnalytics();
    return () => {
      active = false;
    };
  }, []);

  if (isLoading) {
    return (
      <div className="min-h-[calc(100vh-8rem)] bg-[#f8f9ff] flex items-center justify-center">
        <div className="flex items-center gap-2 text-xs text-[#737686]">
          <Loader2 className="h-4 w-4 animate-spin text-[#2563eb]" />
          <span>Calculating learning telemetry...</span>
        </div>
      </div>
    );
  }

  const displayCourses = enrollments.length > 0 ? enrollments : DEMO_ANALYTICS_COURSES;
  const totalLessons = displayCourses.reduce(
    (sum, item) => sum + (item.progress?.totalLessons || 0),
    0,
  );
  const completedLessons = displayCourses.reduce(
    (sum, item) => sum + (item.progress?.completedLessons || 0),
    0,
  );
  const avgCompletion =
    displayCourses.length > 0
      ? Math.round(
          displayCourses.reduce((sum, item) => sum + (item.progress?.percentage || 0), 0) /
            displayCourses.length,
        )
      : 0;

  return (
    <div
      data-component="LearnerAnalytics"
      className="learner-analytics__container_01 min-h-[calc(100vh-8rem)] bg-[#f8f9ff] pb-16"
    >
      <div className="learner-analytics__content_01 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        <div className="learner-analytics__header_01 flex flex-wrap items-center justify-between gap-4">
          {/*
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-[#0b1c30]">
              Learning Analytics &amp; Telemetry
            </h1>
            <p className="text-xs text-[#737686]">
              Progress velocity across enrolled courses, completed lessons, and sandbox evaluations.
            </p>
          </div>
          */}
          <div className="space-y-1.5">
            <div className="learner-analytics__eyebrow_01 flex items-center gap-2 text-xs font-bold text-[#2563eb] uppercase tracking-wider">
              <TrendingUp className="h-4 w-4" />
              <span>Performance &amp; Progress Insights</span>
            </div>
            <h1 className="learner-analytics__title_01 font-display text-3xl font-extrabold text-[#0b1c30] tracking-tight">
              Learning Analytics &amp; Telemetry
            </h1>
            <p className="learner-analytics__desc_01 text-xs text-[#737686] max-w-2xl leading-relaxed">
              Progress velocity across enrolled courses, completed lessons, and sandbox evaluations.
            </p>
          </div>
          {dataMode === "demo" && (
            <span className="rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-[10px] font-bold text-amber-800">
              Demo Preview (Sign in as student for live metrics)
            </span>
          )}
        </div>

        {/* Summary Metric Cards */}
        <div className="learner-analytics__metrics-grid_01 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="learner-analytics__metric_01 rounded-[15px] border border-[#e2e8f0] bg-white p-5 shadow-xs space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[#737686]">
              <span>Active Tracks</span>
              <BookOpen className="h-4 w-4 text-[#2563eb]" />
            </div>
            <p className="font-display text-2xl font-extrabold text-[#0b1c30]">
              {displayCourses.length}
            </p>
          </div>

          <div className="learner-analytics__metric_02 rounded-[15px] border border-[#e2e8f0] bg-white p-5 shadow-xs space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[#737686]">
              <span>Lessons Completed</span>
              <Activity className="h-4 w-4 text-[#006a61]" />
            </div>
            <p className="font-display text-2xl font-extrabold text-[#0b1c30]">
              {completedLessons} / {totalLessons}
            </p>
          </div>

          <div className="learner-analytics__metric_03 rounded-[15px] border border-[#e2e8f0] bg-white p-5 shadow-xs space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[#737686]">
              <span>Average Mastery</span>
              <TrendingUp className="h-4 w-4 text-[#2563eb]" />
            </div>
            <p className="font-display text-2xl font-extrabold text-[#0b1c30]">
              {avgCompletion}%
            </p>
          </div>

          <div className="learner-analytics__metric_04 rounded-[15px] border border-[#e2e8f0] bg-white p-5 shadow-xs space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[#737686]">
              <span>Sandbox Solved</span>
              <Code2 className="h-4 w-4 text-[#006a61]" />
            </div>
            <p className="font-display text-2xl font-extrabold text-[#0b1c30]">
              {sandboxPassedCount} ({sandboxSubmissionCount} runs)
            </p>
          </div>
        </div>

        {/* Per-course breakdown */}
        <section className="learner-analytics__breakdown_01 rounded-[15px] border border-[#e2e8f0] bg-white p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#0b1c30] flex items-center gap-2">
              <Award className="h-4 w-4 text-[#2563eb]" />
              <span>Course Completion Breakdown</span>
            </h2>
            <Link
              href={ROUTES.COURSES}
              className="text-xs font-bold text-[#2563eb] hover:underline"
            >
              Explore More Courses
            </Link>
          </div>

          <div className="space-y-4">
            {displayCourses.map((item) => {
              const pct = Math.round(item.progress?.percentage || 0);
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-[#e2e8f0] bg-[#f8f9ff] p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[#0b1c30] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                        {item.course.code}
                      </span>
                      <span className="text-xs font-bold text-[#0b1c30]">
                        {item.course.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs font-bold text-[#006a61]">
                        {pct}% ({item.progress.completedLessons}/{item.progress.totalLessons})
                      </span>
                      <Link
                        href={ROUTES.LEARN(item.course.id)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#2563eb] hover:underline"
                      >
                        <span>Continue</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#e2e8f0] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#2563eb] to-[#006a61] transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
