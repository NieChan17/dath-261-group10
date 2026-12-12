"use client";

import * as React from "react";
import { AdminHeading, AdminTable, controlClass, DemoDialog, Detail, EmptyRows, Pagination, percent } from "@/components/admin/admin-ui";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getCourseById, type BackendCourseDetail, type BackendCourseSummary } from "@/lib/api/courses";
import { setCoursePublication } from "@/lib/api/instructor-courses";
import { getCourseStudents } from "@/lib/api/enrollments";
import { enrollmentCompletionRate, getPublishedCoursePage, getPublishedCourses, type PublishedCoursePage } from "../course-data";

function CourseDetails({ summary, onClose, onSaved }: {
  summary: BackendCourseSummary;
  onClose: () => void;
  onSaved: (isPublished: boolean) => void;
}) {
  const [course, setCourse] = React.useState<BackendCourseDetail>();
  const [retry, setRetry] = React.useState(0);
  const [loadError, setLoadError] = React.useState("");
  const [saveError, setSaveError] = React.useState("");
  const [confirm, setConfirm] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [completion, setCompletion] = React.useState("Loading…");

  React.useEffect(() => {
    let active = true;
    setLoadError("");
    getCourseById(summary.id).then(({ data }) => {
      if (active) setCourse(data);
    }).catch((err: Error) => { if (active) setLoadError(err.message); });
    getCourseStudents(summary.id).then(({ data }) => {
      if (active) setCompletion(percent(enrollmentCompletionRate(data)));
    }).catch(() => { if (active) setCompletion("Unavailable"); });
    return () => { active = false; };
  }, [summary.id, retry]);

  const save = async () => {
    if (!course || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      const result = await setCoursePublication(course.id, !course.isPublished);
      setCourse({ ...course, isPublished: result.isPublished });
      onSaved(result.isPublished);
      setConfirm(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Unable to change publication status.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DemoDialog title={course?.title ?? summary.title} description="Course details and publication controls." onClose={() => { if (!saving) onClose(); }}>
      {loadError && <div role="alert"><p>{loadError}</p><Button onClick={() => setRetry(retry + 1)}>Try Again</Button></div>}
      {!course && !loadError && <p role="status">Loading course details…</p>}
      {course && (
        <>
          <Detail label="Course Code / ID"><span className="font-mono">{course.code} / {course.id}</span></Detail>
          <Detail label="Description">{course.description || "Not provided"}</Detail>
          <Detail label="Instructor">{course.instructor.fullName} · {course.instructor.email}</Detail>
          <Detail label="Category / Level">{course.category} · {course.level}</Detail>
          <Detail label="Publication"><Badge variant={course.isPublished ? "secondary" : "outline"}>{course.isPublished ? "Published" : "Draft"}</Badge></Detail>
          <Detail label="Active Enrollments">{summary.enrollmentCount}</Detail>
          <Detail label="Completion Rate">{completion}</Detail>
          <Detail label="Sections / Lessons">{course.sectionsCount} / {course.totalLessonsCount}</Detail>
          <Button onClick={() => setConfirm(true)}>{course.isPublished ? "Move to Draft" : "Publish"}</Button>
          {confirm && (
            <DemoDialog title="Change publication status?" description={course.isPublished ? "Move this course to draft." : "Publish this course."} onClose={() => { if (!saving) { setConfirm(false); setSaveError(""); } }}>
              {saveError && <p role="alert" className="text-destructive">{saveError}</p>}
              <Button disabled={saving} onClick={save}>{saving ? "Saving…" : "Confirm Change"}</Button>
            </DemoDialog>
          )}
        </>
      )}
    </DemoDialog>
  );
}

export default function AdminCoursesPage() {
  const [search, setSearch] = React.useState("");
  const [publication, setPublication] = React.useState("");
  const [instructorId, setInstructorId] = React.useState("");
  const [instructors, setInstructors] = React.useState<Pick<BackendCourseSummary["instructor"], "id" | "fullName">[]>();
  const [instructorsError, setInstructorsError] = React.useState(false);
  const [page, setPage] = React.useState(1);
  const [selected, setSelected] = React.useState<BackendCourseSummary>();
  const [result, setResult] = React.useState<PublishedCoursePage>();
  const [error, setError] = React.useState("");
  const [retry, setRetry] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    getPublishedCourses().then((courses) => {
      if (!active) return;
      const byId = new Map(courses.filter((course) => course.isPublished).map(({ instructor }) => [instructor.id, instructor]));
      setInstructors(Array.from(byId.values()).sort((a, b) => a.fullName.localeCompare(b.fullName)));
    }).catch(() => {
      if (active) setInstructorsError(true);
    });
    return () => { active = false; };
  }, []);

  React.useEffect(() => {
    let active = true;
    setResult(undefined);
    setError("");
    if (publication === "draft") return;
    const timer = setTimeout(() => {
      getPublishedCoursePage({ search, page, isPublished: true, instructorId: instructorId || undefined })
        .then((response) => {
          if (!active) return;
          const lastPage = Math.max(1, response.meta.totalPages);
          if (page > lastPage) setPage(lastPage);
          else setResult(response);
        })
        .catch((err: Error) => { if (active) setError(err.message); });
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [search, publication, instructorId, page, retry]);

  const clear = () => { setSearch(""); setPublication(""); setInstructorId(""); setPage(1); };
  return (
    <div data-component="AdminCoursesPage" className="admin-courses__container_01 space-y-6">
      <AdminHeading title="Courses" description="Inspect published courses, instructors and active enrollments." />
      <p className="text-sm text-muted-foreground">The course API only lists published courses. Drafts disappear from this list after you move them to draft.</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_220px_220px]">
        <div className="space-y-2 sm:col-span-2 lg:col-span-1">
          <label htmlFor="course-search" className="text-sm font-medium">Search Courses</label>
          <Input id="course-search" placeholder="Title, code or description" maxLength={120} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        </div>
        <div className="space-y-2">
          <label htmlFor="publication-filter" className="text-sm font-medium">Publication</label>
          <select id="publication-filter" className={controlClass} value={publication} onChange={(e) => { setPublication(e.target.value); setPage(1); }}>
            <option value="">All publication states</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
          </select>
        </div>
        <div className="space-y-2">
          <label htmlFor="instructor-filter" className="text-sm font-medium">Instructor</label>
          <select id="instructor-filter" className={controlClass} value={instructorId} disabled={!instructors}
            aria-describedby={instructorsError ? "instructor-filter-error" : undefined}
            onChange={(e) => { setInstructorId(e.target.value); setPage(1); }}>
            <option value="">All instructors</option>
            {instructors?.map(({ id, fullName }) => <option key={id} value={id}>{fullName}</option>)}
          </select>
          {instructorsError
            ? <p id="instructor-filter-error" role="alert" className="text-sm text-destructive">Could not load instructors.</p>
            : !instructors && <p role="status" className="text-sm text-muted-foreground">Loading instructors…</p>}
        </div>
      </div>
      {publication === "draft" ? <p role="status" className="rounded-lg border border-border p-4">Drafts are unavailable until the backend provides an authenticated course list.</p> : <AdminTable caption="Courses" columns={["Course", "Instructor", "Publication", "Active Enrollments", "Actions"]}>
        {result?.data.map((course) => (
          <tr key={course.id}>
            <td className="max-w-xs">
              <p className="font-mono text-xs text-muted-foreground">{course.code}</p>
              <p className="mt-1 break-words font-semibold">{course.title}</p>
              <p className="mt-1 text-xs text-muted-foreground">{course.level}</p>
            </td>
            <td>{course.instructor.fullName}</td>
            <td><Badge variant={course.isPublished ? "secondary" : "outline"}>{course.isPublished ? "Published" : "Draft"}</Badge></td>
            <td className="tabular-nums">{course.enrollmentCount}</td>
            <td><Button variant="outline" size="sm" aria-label={`View course ${course.code}`} onClick={() => setSelected(course)}>View Details</Button></td>
          </tr>
        ))}
        {result?.data.length === 0 && <EmptyRows columns={5} onClear={clear} />}
        {!result && <tr><td colSpan={5}>
          {error ? <div role="alert"><p>{error}</p><Button onClick={() => setRetry(retry + 1)}>Try Again</Button></div> : <p role="status">Loading courses…</p>}
        </td></tr>}
      </AdminTable>}
      {publication !== "draft" && result && <Pagination {...result.meta} totalPages={Math.max(1, result.meta.totalPages)} onPage={setPage} />}
      {selected && <CourseDetails key={selected.id} summary={selected} onClose={() => setSelected(undefined)} onSaved={() => setRetry((value) => value + 1)} />}
    </div>
  );
}
