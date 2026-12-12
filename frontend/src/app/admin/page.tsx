"use client";

import { useEffect, useState } from "react";
import { AdminHeading, Metric, percent } from "@/components/admin/admin-ui";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getCourseById, type BackendCourseSummary } from "@/lib/api/courses";
import { getCourseStudents } from "@/lib/api/enrollments";
import { getAllReports } from "@/lib/api/reports";
import { getUsers } from "@/lib/api/users";
import type { CourseStudentEnrollment } from "@/types/enrollment";
import { enrollmentCompletionRate, getPublishedCoursePage, getPublishedCourses, getQuizAnalytics } from "./course-data";

const monthKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit" });
const monthLabel = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", year: "numeric", month: "long" });

async function getUserRoleCounts(first: Awaited<ReturnType<typeof getUsers>>) {
  const counts = { student: 0, instructor: 0, admin: 0 };
  first.data.forEach(({ role }) => { counts[role]++; });
  for (let page = 2; page <= first.meta.totalPages; page++) {
    const { data } = await getUsers({ page, limit: first.meta.limit, search: "" });
    data.forEach(({ role }) => { counts[role]++; });
  }
  return counts;
}

async function loadEnrollments(courses: BackendCourseSummary[]) {
  const byCourse: Array<{ course: BackendCourseSummary; rows: CourseStudentEnrollment[] }> = [];
  for (let offset = 0; offset < courses.length; offset += 5) {
    const group = await Promise.all(courses.slice(offset, offset + 5).map(async (course) => ({
      course,
      rows: (await getCourseStudents(course.id)).data,
    })));
    byCourse.push(...group);
  }
  return byCourse;
}

function formatCourseCompletion(rows: readonly CourseStudentEnrollment[]) {
  const rate = enrollmentCompletionRate(rows);
  if (rate === 0 && rows.some(({ status }) => status === "completed")) return "<0.1%";
  return percent(rate);
}

async function loadGradedQuizAttempts(courses: BackendCourseSummary[]) {
  const quizIds = new Set<string>();
  const withLessons = courses.filter((course) => course.lessonsCount > 0);
  for (let offset = 0; offset < withLessons.length; offset += 5) {
    const details = await Promise.all(withLessons.slice(offset, offset + 5).map((course) => getCourseById(course.id)));
    for (const { data } of details) {
      for (const section of data.sections) {
        for (const lesson of section.lessons) {
          if (lesson.quiz) quizIds.add(lesson.quiz.id);
        }
      }
    }
  }
  const ids = Array.from(quizIds);
  let attempts = 0;
  for (let offset = 0; offset < ids.length; offset += 5) {
    const results = await Promise.all(ids.slice(offset, offset + 5).map(getQuizAnalytics));
    attempts += results.reduce((total, { data }) => total + data.totalSubmissions, 0);
  }
  return attempts;
}

export default function AdminOverviewPage() {
  const [users, setUsers] = useState<number>();
  const [userRoles, setUserRoles] = useState<Awaited<ReturnType<typeof getUserRoleCounts>>>();
  const [publishedCourses, setPublishedCourses] = useState<number>();
  const [enrollments, setEnrollments] = useState<Awaited<ReturnType<typeof loadEnrollments>>>();
  const [reports, setReports] = useState<number>();
  const [quizAttempts, setQuizAttempts] = useState<number>();
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrors([]);
    const recordError = (label: string) => { if (active) setErrors((previous) => [...previous, label]); };
    const catalog = getPublishedCourses();
    Promise.allSettled([
      getUsers({ page: 1, limit: 100, search: "" }).then(async (result) => {
        if (active) setUsers(result.meta.total);
        const byRole = await getUserRoleCounts(result);
        if (active) setUserRoles(byRole);
      }).catch(() => recordError("users")),
      getPublishedCoursePage({ limit: 1 }).then(({ meta }) => {
        if (active) setPublishedCourses(meta.total);
      }).catch(() => recordError("published course totals")),
      catalog.then(loadEnrollments).then((value) => {
        if (active) setEnrollments(value);
      }).catch(() => recordError("enrollments")),
      catalog.then(loadGradedQuizAttempts).then((value) => {
        if (active) setQuizAttempts(value);
      }).catch(() => recordError("graded quiz attempts")),
      getAllReports({ status: "pending", limit: 1 }).then(({ meta }) => {
        if (!Number.isInteger(meta?.total)) throw new Error("Missing report total.");
        if (active) setReports(meta.total);
      }).catch(() => recordError("pending reports")),
    ]).then(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [retry]);

  const rows = enrollments?.flatMap((group) => group.rows);
  const months = new Map<string, number>();
  rows?.forEach(({ enrolledAt }) => {
    const key = monthKey.format(new Date(enrolledAt));
    months.set(key, (months.get(key) ?? 0) + 1);
  });
  const missing = loading ? "Loading…" : "Unavailable";
  const activeEnrollments = rows?.filter(({ status }) => status === "active").length;
  const maxMonth = Math.max(1, ...Array.from(months.values()));
  return (
    <div data-component="AdminOverviewPage" className="admin-overview__container_01 space-y-6">
      <AdminHeading title="System Overview" description="An overview of users and activity in published courses." />
      {!!errors.length && <div role="alert" className="flex flex-wrap items-center gap-3">
        <p>Could not load {errors.join(", ")}.</p>
        <Button variant="outline" onClick={() => setRetry(retry + 1)}>Try Again</Button>
      </div>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Total Users" value={users ?? missing}
          help={userRoles ? `${userRoles.student} students · ${userRoles.instructor} instructors · ${userRoles.admin} admins` : "All user accounts."} />
        <Metric label="Published Courses" value={publishedCourses ?? missing} help="Draft totals require authenticated catalog access." />
        <Metric label="Active Enrollments" value={activeEnrollments ?? missing} help="Current active enrollment records in published courses." />
        <Metric label="Course Completion Rate" value={rows ? percent(enrollmentCompletionRate(rows)) : missing}
          help="Completed / (active + completed) enrollments in published courses." />
      </div>
      <details className="rounded-2xl border border-border bg-card p-4 text-sm">
        <summary className="cursor-pointer font-semibold">Metric Definitions</summary>
        <p className="mt-3 text-muted-foreground">
          Completion excludes cancelled and suspended records. N/A indicates zero eligible enrollments.
          The trend groups current enrollment records by their enrollment month in ICT.
        </p>
      </details>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Enrollment Trend</CardTitle></CardHeader>
          <CardContent>
            {months.size ? <table className="w-full text-sm">
              <thead><tr><th className="pb-3 text-left">Month</th><th className="pb-3 text-left">Records</th></tr></thead>
              <tbody>{Array.from(months).sort(([a], [b]) => a.localeCompare(b)).map(([month, total]) => (
                <tr key={month}>
                  <th scope="row" className="py-2 text-left font-medium">{monthLabel.format(new Date(`${month}-01T00:00:00Z`))}</th>
                  <td className="w-2/3">
                    <div className="flex items-center gap-3">
                      <div aria-hidden="true" className="h-3 flex-1 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${total * 100 / maxMonth}%` }} />
                      </div>
                      <span className="tabular-nums">{total}</span>
                    </div>
                  </td>
                </tr>
              ))}</tbody>
            </table> : <p>{rows ? "No enrollment records." : missing}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Learning Results</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <p>Average Score<br /><strong>Unavailable</strong></p>
              <p>Pass Rate<br /><strong>Unavailable</strong></p>
            </div>
            <p className="text-sm">{quizAttempts === undefined ? `Graded attempts · ${missing}` : `${quizAttempts} graded attempts in published courses`}</p>
            <p className="text-sm text-muted-foreground">System-wide averages, pass rates and unique learners need total scores, exact pass counts and a deduplicated learner count from the backend.</p>
            <Badge variant="outline">{reports === undefined ? `Pending reports · ${missing}` : `${reports} pending reports`}</Badge>
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader><CardTitle>Completion by Course</CardTitle></CardHeader>
        <CardContent>
          {enrollments?.length ? <ul className="divide-y divide-border">
            {enrollments.map(({ course, rows: courseRows }) => (
              <li key={course.id} className="flex justify-between gap-4 py-3 text-sm">
                <span><span className="mr-2 font-mono text-xs text-muted-foreground">{course.code}</span>{course.title}</span>
                <span className="tabular-nums">{formatCourseCompletion(courseRows)}</span>
              </li>
            ))}
          </ul> : <p>{enrollments ? "No courses found." : missing}</p>}
        </CardContent>
      </Card>
    </div>
  );
}
