"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SubmissionDetail } from "@/components/instructor/submissions/submission-detail";
import { Button } from "@/components/ui/button";
import { loadSubmission, type LiveSubmission } from "@/lib/instructor-submissions";
import { readSubmissionFilters, submissionListHref, type SubmissionSearchParams } from "@/lib/instructor-submission-view";

export default function InstructorSubmissionDetailPage({ params, searchParams }: {
  params: { id: string };
  searchParams: SubmissionSearchParams;
}) {
  const [submission, setSubmission] = useState<LiveSubmission>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const assignmentId = typeof searchParams.assignmentId === "string" ? searchParams.assignmentId : undefined;

  useEffect(() => {
    let active = true;
    setSubmission(undefined);
    setError("");
    loadSubmission(params.id, assignmentId).then((item) => {
      if (active) setSubmission(item);
    }).catch((err: Error) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [params.id, assignmentId, retry]);

  if (error) return <div className="space-y-3 p-6" role="alert">
    <p>{error}</p>
    <Button onClick={() => setRetry(retry + 1)}>Try Again</Button>
    <Button asChild variant="ghost"><Link href="/instructor/submissions">Back to submissions</Link></Button>
  </div>;
  if (submission?.id !== params.id) return <p className="p-6" role="status">Loading submission…</p>;

  return <SubmissionDetail key={submission.id} submission={submission}
    backHref={submissionListHref(readSubmissionFilters(searchParams, [submission]))}
    onGradeSaved={(grading, rubricEvaluations) => setSubmission((current) => current?.type === "written" ? { ...current, grading, rubricEvaluations } : current)} />;
}
