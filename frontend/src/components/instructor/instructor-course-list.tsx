"use client";

import { useEffect, useState } from "react";
import { InstructorCourseCard } from "@/components/instructor/instructor-course-card";
import { Button } from "@/components/ui/button";
import type { BackendCourseSummary } from "@/lib/api/courses";
import { getInstructorSession, getOwnedPublishedCourses } from "./course-data";

export function InstructorCourseList({ preview = false }: { preview?: boolean }) {
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [courses, setCourses] = useState<BackendCourseSummary[]>();
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setCourses(undefined);
    setError("");
    getInstructorSession().then((user) => getOwnedPublishedCourses(user.id))
      .then((response) => { if (active) setCourses(response); })
      .catch((err: Error) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [retry]);

  if (error) return <div role="alert"><p>{error}</p><Button onClick={() => setRetry(retry + 1)}>Try Again</Button></div>;
  if (!courses) return <p role="status">Loading courses…</p>;
  const pageSize = preview ? 3 : 9;
  const totalPages = Math.max(1, Math.ceil(courses.length / pageSize));
  const visible = courses.slice((page - 1) * pageSize, page * pageSize);
  return (
    <>
      <p className="text-sm text-muted-foreground">{preview ? `${courses.length} published courses. ` : ""}The course API only lists published courses.</p>
      {visible.length ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {visible.map((course) => <InstructorCourseCard key={course.id} course={course} />)}
        </div>
      ) : <p>No published courses found.</p>}
      {!preview && totalPages > 1 && (
        <nav aria-label="Course pagination" className="mt-4 flex items-center gap-3">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span>Page {page} of {totalPages}</span>
          <Button variant="outline" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</Button>
        </nav>
      )}
    </>
  );
}
