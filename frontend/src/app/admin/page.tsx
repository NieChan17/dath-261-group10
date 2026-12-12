"use client";

import { useEffect, useRef, useState } from "react";
import { AdminHeading, Metric, Pagination, percent } from "@/components/admin/admin-ui";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

type EnrollmentSnapshot = {
  courses: BackendCourseSummary[];
  byCourseId: Map<string, CourseStudentEnrollment[]>;
};

const COMPLETION_PAGE_SIZE = 6;
const COMPLETION_TICKS = [0, 25, 50, 75, 100];

async function loadEnrollments(courses: BackendCourseSummary[], previous?: EnrollmentSnapshot): Promise<EnrollmentSnapshot> {
  const byCourseId = new Map<string, CourseStudentEnrollment[]>();
  const missing = courses.filter(({ id }) => {
    const rows = previous?.byCourseId.get(id);
    if (!rows) return true;
    byCourseId.set(id, rows);
    return false;
  });
  for (let offset = 0; offset < missing.length; offset += 5) {
    await Promise.allSettled(missing.slice(offset, offset + 5).map(async ({ id }) => {
      const { success, data } = await getCourseStudents(id);
      if (success === true && Array.isArray(data)) byCourseId.set(id, data);
    }));
  }
  return { courses, byCourseId };
}

function courseCompletion(rows: readonly CourseStudentEnrollment[] | undefined) {
  if (!rows) return { rate: null, label: "Unavailable", counts: null };
  const counts = { completed: 0, eligible: 0 };
  for (const { status } of rows) {
    if (status === "completed") counts.completed++;
    if (status === "active" || status === "completed") counts.eligible++;
  }
  const rate = enrollmentCompletionRate(rows);
  return { rate, label: rate === 0 && counts.completed > 0 ? "<0.1%" : percent(rate), counts };
}

function CompletionByCourse({ enrollments, missing }: { enrollments?: EnrollmentSnapshot; missing: string }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string>();
  const selectedColumn = useRef<HTMLButtonElement>(null);
  const courses = enrollments?.courses;
  const total = courses?.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / COMPLETION_PAGE_SIZE));
  const selectedIndex = courses?.findIndex(({ id }) => id === selectedId) ?? -1;
  const currentPage = selectedIndex >= 0 ? Math.floor(selectedIndex / COMPLETION_PAGE_SIZE) + 1 : Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * COMPLETION_PAGE_SIZE;
  const visible = courses?.slice(pageStart, pageStart + COMPLETION_PAGE_SIZE) ?? [];
  const selected = selectedIndex >= 0 ? courses?.[selectedIndex] : undefined;
  const selection = selected && courseCompletion(enrollments?.byCourseId.get(selected.id));
  const query = search.trim().toLowerCase();
  const matches = query && courses ? courses.filter((course) =>
    course.code.toLowerCase().includes(query) || course.title.toLowerCase().includes(query)) : [];

  useEffect(() => {
    if (selectedIndex < 0) return;
    selectedColumn.current?.focus({ preventScroll: true });
    selectedColumn.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selectedId, selectedIndex]);

  function selectCourse(id: string) {
    setSelectedId(id);
    setSearch("");
  }

  return (
    <Card className="min-w-0" aria-labelledby="completion-by-course">
      <CardHeader><CardTitle id="completion-by-course">Completion by Course</CardTitle></CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-2">
          <label htmlFor="completion-course-search" className="text-sm font-medium">Find a course</label>
          <div className="flex flex-wrap items-center gap-2">
            <Input id="completion-course-search" type="search" placeholder="Search by title or code"
              className="w-full sm:max-w-sm" value={search} onChange={(event) => setSearch(event.target.value)} disabled={!total} />
            {selected && <Button variant="outline" onClick={() => { setSearch(""); setSelectedId(undefined); setPage(1); }}>All courses</Button>}
          </div>
          {query && (matches.length ? (
            <ul aria-label="Matching courses" className="max-h-48 space-y-1 overflow-y-auto rounded-md border border-border p-1">
              {matches.map((course) => (
                <li key={course.id}>
                  <Button variant="ghost" onClick={() => selectCourse(course.id)} className="h-auto w-full flex-col items-start gap-1 whitespace-normal text-left">
                    <span className="whitespace-nowrap font-mono text-xs">{course.code}</span>
                    <span className="min-w-0 max-w-full break-words">{course.title}</span>
                  </Button>
                </li>
              ))}
            </ul>
          ) : <p role="status" className="text-sm text-muted-foreground">No matching courses.</p>)}
        </div>
        {selected && selection && (
          <div role="status" className="space-y-1 rounded-lg border border-primary/30 bg-muted/40 p-3 text-sm">
            <p className="break-words font-semibold">{selected.title} <span className="font-mono text-xs text-muted-foreground">({selected.code})</span></p>
            <p className="tabular-nums">
              <strong>{selection.label}</strong>
              {selection.counts ? ` · ${selection.counts.completed} of ${selection.counts.eligible} eligible enrollments completed` : " · Enrollment counts unavailable"}
            </p>
          </div>
        )}
        {visible.length ? (
          <>
            <div className="overflow-x-auto pb-2 scroll-pl-11">
              <div className="grid min-w-[25rem] grid-cols-[2.75rem_minmax(0,1fr)] pt-6">
                <div className="sticky left-0 z-10 h-44 bg-card text-xs tabular-nums text-muted-foreground sm:h-56" aria-hidden="true">
                  {COMPLETION_TICKS.map((tick) => (
                    <span key={tick} className="absolute right-2 translate-y-1/2" style={{ bottom: `${tick}%` }}>{tick}%</span>
                  ))}
                </div>
                <div className="relative">
                  <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-44 border-l border-border sm:h-56">
                    {COMPLETION_TICKS.map((tick) => (
                      <div key={tick} className="absolute inset-x-0 border-t border-border" style={{ bottom: `${tick}%` }} />
                    ))}
                  </div>
                  <ul aria-label="Course completion chart, scale 0 to 100 percent" className="relative grid gap-1"
                    style={{ gridTemplateColumns: `repeat(${visible.length}, minmax(0, 1fr))` }}>
                    {visible.map((course) => {
                      const { rate, label } = courseCompletion(enrollments?.byCourseId.get(course.id));
                      const highlighted = course.id === selectedId;
                      return (
                        <li key={course.id} className="min-w-0">
                          <button type="button" ref={highlighted ? selectedColumn : undefined}
                            aria-label={`${course.code} · ${course.title} · ${label}`} aria-pressed={highlighted}
                            title={course.title} onClick={() => selectCourse(course.id)}
                            className={`group relative isolate block w-full rounded-md text-center focus-visible:outline-none ${highlighted ? "" : "hover:bg-muted/50"}`}>
                            <span aria-hidden="true" data-completion-frame
                              className={`pointer-events-none absolute inset-x-1.5 inset-y-0 -z-10 rounded-md group-focus-visible:ring-2 group-focus-visible:ring-inset group-focus-visible:ring-ring ${highlighted ? "border border-primary bg-primary/10" : ""}`} />
                            <span aria-hidden="true" className="relative block h-44 sm:h-56">
                              {rate !== null && rate > 0 && (
                                <span data-completion-bar className={`absolute bottom-0 left-1/2 w-1/2 max-w-14 -translate-x-1/2 rounded-t-md bg-primary ${highlighted ? "" : "opacity-80"}`}
                                  style={{ height: `${rate}%` }} />
                              )}
                              <span data-completion-label className="absolute inset-x-0 mb-1 break-words px-0.5 text-xs font-medium tabular-nums"
                                style={{ bottom: `${rate ?? 0}%` }}>{label}</span>
                            </span>
                            <span className="block break-all px-1 pb-2 pt-3 font-mono text-xs font-medium" aria-hidden="true">{course.code}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            </div>
            <Pagination page={currentPage} total={total} totalPages={totalPages} onPage={(next) => { setSelectedId(undefined); setPage(next); }} />
          </>
        ) : <p role="status">{enrollments ? "No courses found." : missing}</p>}
      </CardContent>
    </Card>
  );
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
  const [enrollments, setEnrollments] = useState<EnrollmentSnapshot>();
  const [reports, setReports] = useState<number>();
  const [quizAttempts, setQuizAttempts] = useState<number>();
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const enrollmentRequest = useRef<{
    revision: number;
    catalog: Promise<BackendCourseSummary[]>;
    result: Promise<EnrollmentSnapshot>;
  }>();

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrors([]);
    const recordError = (label: string) => { if (active) setErrors((previous) => [...previous, label]); };
    if (enrollmentRequest.current?.revision !== retry) {
      const previous = enrollmentRequest.current?.result.catch(() => undefined);
      const catalog = getPublishedCourses().then((courses) => courses.filter(({ isPublished }) => isPublished));
      const result = catalog.then(async (courses) => loadEnrollments(courses, await previous));
      enrollmentRequest.current = { revision: retry, catalog, result };
    }
    const { catalog, result: enrollmentResult } = enrollmentRequest.current;
    Promise.allSettled([
      getUsers({ page: 1, limit: 100, search: "" }).then(async (result) => {
        if (active) setUsers(result.meta.total);
        const byRole = await getUserRoleCounts(result);
        if (active) setUserRoles(byRole);
      }).catch(() => recordError("users")),
      getPublishedCoursePage({ limit: 1 }).then(({ meta }) => {
        if (active) setPublishedCourses(meta.total);
      }).catch(() => recordError("published course totals")),
      enrollmentResult.then((value) => {
        if (active) setEnrollments(value);
        if (value.courses.some(({ id }) => !value.byCourseId.has(id))) recordError("enrollments");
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

  const rows = enrollments?.courses.every(({ id }) => enrollments.byCourseId.has(id))
    ? Array.from(enrollments.byCourseId.values()).flat()
    : undefined;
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
      <CompletionByCourse enrollments={enrollments} missing={missing} />
    </div>
  );
}
