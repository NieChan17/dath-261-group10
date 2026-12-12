"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { extractAuthUser, getCurrentUser } from "@/lib/api/auth";
import { getMyEnrollments } from "@/lib/api/enrollments";
import { getMyReports } from "@/lib/api/reports";
import { getUserInitials, isStudentSessionRole } from "@/lib/learner-adapters";
import { ROUTES } from "@/lib/constants";
import type { User } from "@/types/auth";
import type { UserEnrolledCourse } from "@/types/enrollment";
import type { AbuseReportItem } from "@/types/report";
import {
  BookOpen,
  Flag,
  KeyRound,
  Loader2,
  Mail,
  Shield,
  ArrowRight,
  LogIn,
} from "lucide-react";

const DEMO_PROFILE: User = {
  id: "30000000-0000-0000-0000-000000000001",
  email: "student@edupulse.hcmut.edu.vn",
  fullName: "An Le (Demo Preview)",
  role: "student",
  createdAt: "2026-10-01T00:00:00.000Z",
};

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = React.useState<User | null>(null);
  const [enrollments, setEnrollments] = React.useState<UserEnrolledCourse[]>([]);
  const [reports, setReports] = React.useState<AbuseReportItem[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isLiveSession, setIsLiveSession] = React.useState(false);

  React.useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        const userRes = await getCurrentUser();
        const currentUser = extractAuthUser(userRes);
        if (!active) return;

        if (currentUser) {
          setUser(currentUser);
          setIsLiveSession(true);

          const [enrRes, repRes] = await Promise.all([
            isStudentSessionRole(currentUser.role)
              ? getMyEnrollments().catch(() => null)
              : Promise.resolve(null),
            getMyReports({ limit: 10 }).catch(() => null),
          ]);
          if (!active) return;

          if (enrRes?.data) setEnrollments(enrRes.data);
          if (repRes?.data) setReports(repRes.data);
        } else {
          router.replace(ROUTES.LOGIN);
        }
      } catch {
        // Redirect unauthenticated guests to login instead of showing demo profile
        if (active) {
          router.replace(ROUTES.LOGIN);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }

    loadProfile();
    return () => {
      active = false;
    };
  }, [router]);

  if (isLoading || !user) {
    return (
      <div className="min-h-[calc(100vh-8rem)] bg-[#f8f9ff] flex items-center justify-center">
        <div className="flex items-center gap-2 text-xs text-[#737686]">
          <Loader2 className="h-4 w-4 animate-spin text-[#2563eb]" />
          <span>{isLoading ? "Loading profile & account details..." : "Redirecting to sign in..."}</span>
        </div>
      </div>
    );
  }

  /* const displayUser = user || DEMO_PROFILE; */
  const displayUser = user;
  const isInstructorRole = displayUser.role === "instructor";
  const isAdminRole = displayUser.role === "admin";
  const isStudentRole = displayUser.role === "student";

  return (
    <div
      data-component="LearnerProfile"
      className="learner-profile__container_01 min-h-[calc(100vh-8rem)] bg-[#f8f9ff] pb-16"
    >
      <div className="learner-profile__content_01 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        <div className="learner-profile__header_01 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-[#0b1c30]">
              User Profile &amp; Settings
            </h1>
            <p className="text-xs text-[#737686]">
              {isInstructorRole
                ? "Faculty identity, teaching workspace shortcuts, security settings, and submitted reports."
                : isAdminRole
                ? "Administrator identity, governance shortcuts, security settings, and moderation records."
                : "Academic identity, enrolled tracks, security actions, and submitted reports."}
            </p>
          </div>
          {!isLiveSession && (
            <Link
              href={ROUTES.LOGIN}
              className="learner-profile__signin-cta_01 inline-flex items-center gap-2 rounded-lg bg-[#2563eb] px-4 py-2 text-xs font-bold text-white hover:bg-[#1d4ed8]"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Sign In for Live Sync</span>
            </Link>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Identity Card */}
          <section className="learner-profile__card_01 lg:col-span-5 rounded-[15px] border border-[#e2e8f0] bg-white p-6 shadow-xs space-y-5">
            <div className="flex items-center gap-4">
              {displayUser.avatarUrl ? (
                <img
                  src={displayUser.avatarUrl}
                  alt={displayUser.fullName}
                  className="h-16 w-16 rounded-full object-cover ring-2 ring-[#2563eb]/20"
                />
              ) : (
                <div className="h-16 w-16 rounded-full bg-[#eff4ff] border border-[#dce9ff] flex items-center justify-center font-display text-lg font-bold text-[#2563eb]">
                  {getUserInitials(displayUser.fullName, displayUser.email)}
                </div>
              )}
              <div className="space-y-1 min-w-0">
                <h2 className="font-display text-lg font-bold text-[#0b1c30] truncate">
                  {displayUser.fullName}
                </h2>
                <div className="flex items-center gap-1.5 text-xs text-[#434655]">
                  <Mail className="h-3.5 w-3.5 text-[#737686] shrink-0" />
                  <span className="truncate">{displayUser.email}</span>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#f0fdfa] border border-[#99f6e4] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#006a61]">
                  <Shield className="h-3 w-3" />
                  {displayUser.role}
                </span>
              </div>
            </div>

            <div className="learner-profile__security_01 border-t border-[#e2e8f0] pt-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#737686]">
                Security &amp; Credentials
              </h3>
              <Link
                href={ROUTES.FORGOT_PASSWORD}
                className="flex items-center justify-between rounded-xl border border-[#e2e8f0] bg-[#f8f9ff] p-3.5 text-xs font-semibold text-[#0b1c30] hover:border-[#2563eb] hover:text-[#2563eb] transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-[#2563eb]" />
                  <span>Reset / Change Account Password</span>
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </section>

          {/* Right Column: Role-Scoped Workspace Overview & Reports */}
          <div className="lg:col-span-7 space-y-6">
            {isInstructorRole ? (
              <section className="learner-profile__instructor-section_01 rounded-[15px] border border-[#99ded7] bg-white p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-[#0b1c30] flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-[#006a61]" />
                    <span>Instructor Workspace</span>
                  </h3>
                  <Link
                    href={ROUTES.INSTRUCTOR.OVERVIEW}
                    className="text-xs font-bold text-[#006a61] hover:underline"
                  >
                    Return to Dashboard
                  </Link>
                </div>
                <p className="text-xs text-[#434655] leading-relaxed">
                  You are signed in with a Faculty / Instructor account. Use your dedicated teaching tools below without leaving Instructor mode.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <Link
                    href={ROUTES.INSTRUCTOR.COURSES}
                    className="rounded-xl border border-[#e2e8f0] bg-[#f8f9ff] p-3.5 text-xs font-bold text-[#0b1c30] hover:border-[#006a61] hover:text-[#006a61] transition-colors flex items-center justify-between"
                  >
                    <span>My Courses</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    href={ROUTES.INSTRUCTOR.SUBMISSIONS}
                    className="rounded-xl border border-[#e2e8f0] bg-[#f8f9ff] p-3.5 text-xs font-bold text-[#0b1c30] hover:border-[#006a61] hover:text-[#006a61] transition-colors flex items-center justify-between"
                  >
                    <span>Submissions</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    href={ROUTES.INSTRUCTOR.CREATE_COURSE}
                    className="rounded-xl border border-[#e2e8f0] bg-[#f8f9ff] p-3.5 text-xs font-bold text-[#0b1c30] hover:border-[#006a61] hover:text-[#006a61] transition-colors flex items-center justify-between"
                  >
                    <span>Create Course</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </section>
            ) : isAdminRole ? (
              <section className="learner-profile__admin-section_01 rounded-[15px] border border-[#cbd5e1] bg-white p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-[#0b1c30] flex items-center gap-2">
                    <Shield className="h-4 w-4 text-[#0b1c30]" />
                    <span>System Admin Portal</span>
                  </h3>
                  <Link
                    href={ROUTES.ADMIN.OVERVIEW}
                    className="text-xs font-bold text-[#2563eb] hover:underline"
                  >
                    Open Overview
                  </Link>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Link
                    href={ROUTES.ADMIN.USERS}
                    className="rounded-xl border border-[#e2e8f0] bg-[#f8f9ff] p-3.5 text-xs font-bold text-[#0b1c30] hover:border-[#2563eb] transition-colors flex items-center justify-between"
                  >
                    <span>Manage Users</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    href={ROUTES.ADMIN.REPORTS}
                    className="rounded-xl border border-[#e2e8f0] bg-[#f8f9ff] p-3.5 text-xs font-bold text-[#0b1c30] hover:border-[#2563eb] transition-colors flex items-center justify-between"
                  >
                    <span>Moderation Queue</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    href={ROUTES.ADMIN.LOGS}
                    className="rounded-xl border border-[#e2e8f0] bg-[#f8f9ff] p-3.5 text-xs font-bold text-[#0b1c30] hover:border-[#2563eb] transition-colors flex items-center justify-between"
                  >
                    <span>Audit Logs</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </section>
            ) : (
              isStudentRole && (
                <section className="learner-profile__section_01 rounded-[15px] border border-[#e2e8f0] bg-white p-6 shadow-xs space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-bold text-[#0b1c30] flex items-center gap-2">
                      <BookOpen className="h-4 w-4 text-[#2563eb]" />
                      <span>Enrolled Courses ({enrollments.length})</span>
                    </h3>
                    <Link
                      href={ROUTES.COURSES}
                      className="text-xs font-bold text-[#2563eb] hover:underline"
                    >
                      Browse Catalog
                    </Link>
                  </div>

                  {enrollments.length > 0 ? (
                    <div className="space-y-3">
                      {enrollments.map((enr) => (
                        <div
                          key={enr.id}
                          className="rounded-xl border border-[#e2e8f0] bg-[#f8f9ff] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="rounded bg-[#0b1c30] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                                {enr.course.code}
                              </span>
                              <span className="text-xs font-bold text-[#0b1c30]">
                                {enr.course.title}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#737686]">
                              Instructor: {enr.course.instructor?.fullName || "Faculty"} •{" "}
                              {enr.progress.completedLessons}/{enr.progress.totalLessons} lessons (
                              {Math.round(enr.progress.percentage)}%)
                            </p>
                          </div>
                          <Link
                            href={ROUTES.LEARN(enr.course.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#2563eb] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1d4ed8] shrink-0"
                          >
                            <span>Resume</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#737686]">
                      {isLiveSession
                        ? "No active student course enrollments found."
                        : "Sign in as a student (e.g. student@edupulse.hcmut.edu.vn) to inspect live enrollments."}
                    </p>
                  )}
                </section>
              )
            )}

            <section className="learner-profile__reports_01 rounded-[15px] border border-[#e2e8f0] bg-white p-6 shadow-xs space-y-4">
              <h3 className="font-display text-base font-bold text-[#0b1c30] flex items-center gap-2">
                <Flag className="h-4 w-4 text-[#006a61]" />
                <span>My Moderation Reports ({reports.length})</span>
              </h3>
              {reports.length > 0 ? (
                <div className="space-y-2.5">
                  {reports.map((rep) => (
                    <div
                      key={rep.id}
                      className="rounded-xl border border-[#e2e8f0] bg-[#f8f9ff] p-3.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <p className="font-bold text-[#0b1c30] truncate">
                          {rep.targetType.toUpperCase()} • {rep.reason.replace(/_/g, " ")}
                        </p>
                        {rep.description && (
                          <p className="text-[11px] text-[#434655] truncate">
                            {rep.description}
                          </p>
                        )}
                      </div>
                      <span className="rounded-full bg-[#eff4ff] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#2563eb] shrink-0">
                        {rep.status}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#737686]">
                  No moderation reports submitted under this account.
                </p>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
