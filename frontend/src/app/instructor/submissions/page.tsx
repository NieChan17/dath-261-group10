"use client";

import { useEffect, useState } from "react";
import { SubmissionList } from "@/components/instructor/submissions/submission-list";
import { Button } from "@/components/ui/button";
import { loadAssignmentSubmissions, type AssignmentReview } from "@/lib/instructor-submissions";
import { readSubmissionFilters, type SubmissionSearchParams } from "@/lib/instructor-submission-view";

export default function InstructorSubmissionsPage({ searchParams }: { searchParams: SubmissionSearchParams }) {
  const [submissions, setSubmissions] = useState<AssignmentReview[]>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setError("");
    loadAssignmentSubmissions().then((items) => {
      if (active) setSubmissions(items);
    }).catch((err: Error) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [retry]);

  if (error) return <div className="p-6" role="alert"><p>{error}</p><Button onClick={() => setRetry(retry + 1)}>Try Again</Button></div>;
  if (!submissions) return <p className="p-6" role="status">Loading submissions…</p>;
  return <SubmissionList submissions={submissions} filters={readSubmissionFilters(searchParams, submissions)} />;
}
