"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { formatGradeScore } from "@/lib/instructor-grading";
import { gradeAssignmentSubmission, type AssignmentReview, type LiveGrading } from "@/lib/instructor-submissions";
import { scoreRubric, type RubricDraftValues } from "@/lib/rubric-grading";
import type { RubricEvaluation } from "@/types/submission";
import { RubricGradingFields } from "./rubric-grading-fields";
import { GradingDraftDialog } from "./grading-draft-dialog";

type Draft = { evaluations: RubricDraftValues; feedback: string };
type Dialog = { mode: "review"; score: number; draft: Draft } | { mode: "reset" };

function recordedDraft(submission: AssignmentReview): Draft {
  const evaluations = Object.fromEntries(
    (submission.rubricEvaluations ?? []).map(({ rubricId, pointsAwarded, feedback }) =>
      [rubricId, { score: String(pointsAwarded), feedback: feedback ?? "" }],
    ),
  );
  return { evaluations, feedback: submission.grading.feedback };
}

export function ManualGradingForm({ submission, onSaved }: {
  submission: AssignmentReview;
  onSaved: (grading: LiveGrading, evaluations: RubricEvaluation[]) => void;
}) {
  const [draft, setDraft] = useState(() => recordedDraft(submission));
  const [editing, setEditing] = useState(false);
  const [showRubricErrors, setShowRubricErrors] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [notice, setNotice] = useState("");
  const reviewButtonRef = useRef<HTMLButtonElement>(null);
  const resetButtonRef = useRef<HTMLButtonElement>(null);
  const maxScore = submission.assessment.maxScore;
  const rubrics = submission.assessment.rubrics ?? [];
  const rubricResult = scoreRubric(rubrics, draft.evaluations, maxScore);

  function updateDraft(changes: Partial<Draft>) {
    setDraft((previous) => ({ ...previous, ...changes }));
    setEditing(true);
    setNotice("");
  }

  function reviewGrade() {
    if (rubricResult.score === null) {
      setShowRubricErrors(true);
      const index = rubrics.findIndex((rubric) => rubricResult.errors[rubric.id]);
      document.getElementById(rubricResult.errors.rubric || index < 0 ? "grading-rubric" : `rubric-score-${index}`)?.focus();
      return;
    }
    setDialog({ mode: "review", score: rubricResult.score, draft });
  }

  function closeDialog(focusReset = false) {
    setDialog(null);
    setSaveError("");
    requestAnimationFrame(() => (focusReset ? resetButtonRef : reviewButtonRef).current?.focus());
  }

  async function confirmDialog() {
    if (!dialog || saving) return;
    if (dialog.mode === "reset") {
      setDraft(recordedDraft(submission));
      setEditing(false);
      setShowRubricErrors(false);
      closeDialog();
      return;
    }
    setSaving(true);
    setSaveError("");
    try {
      const result = await gradeAssignmentSubmission(submission.id, {
        evaluations: rubrics.map(({ id }) => ({
          rubricId: id,
          pointsAwarded: Number(dialog.draft.evaluations[id].score),
          feedback: dialog.draft.evaluations[id].feedback,
        })),
        generalFeedback: dialog.draft.feedback,
      });
      const evaluations = result.evaluations.map(({ feedback, ...evaluation }) => ({
        ...evaluation, feedback: feedback ?? undefined,
      }));
      const grading = {
        status: "graded" as const,
        score: result.totalScore,
        gradedAt: result.gradedAt,
        feedback: result.generalFeedback ?? "",
      };
      onSaved(grading, evaluations);
      setDraft(recordedDraft({ ...submission, grading, rubricEvaluations: evaluations }));
      setEditing(false);
      setNotice("Grade saved.");
      closeDialog();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Unable to save grade.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card data-component="ManualGradingForm" className="manual-grading__container_01 min-w-0 rounded-[15px]">
      <CardHeader className="manual-grading__header_01 space-y-2">
        <h2 id="manual-grading-title" className="font-display text-lg font-bold">Manual grading</h2>
        <p className="text-sm text-muted-foreground">Enter rubric scores and feedback, then review and confirm the grade.</p>
      </CardHeader>
      <CardContent className="manual-grading__content_01 space-y-4">
        <p role="status" className="rounded-lg border border-border bg-muted p-3 text-sm">
          {notice || (editing ? "Unsaved changes. Leaving this page discards the draft." : "Review rubric scores before saving.")}
        </p>
        <fieldset disabled={saving} className="min-w-0 space-y-5" aria-labelledby="manual-grading-title">
          <RubricGradingFields rubrics={rubrics} evaluations={draft.evaluations}
            errors={showRubricErrors ? rubricResult.errors : {}}
            onChange={(evaluations) => updateDraft({ evaluations })} />
          <div className="space-y-2">
            <p className="text-sm font-semibold">Calculated rubric total</p>
            <p role="status" className="text-xl font-bold">
              {rubricResult.score === null ? "Incomplete or invalid scores" : `${formatGradeScore(rubricResult.score)} / ${formatGradeScore(maxScore)} points`}
            </p>
          </div>
          <div className="space-y-2">
            <label htmlFor="grading-feedback" className="block text-sm font-semibold">General feedback</label>
            <textarea id="grading-feedback" rows={5} value={draft.feedback}
              onChange={(event) => updateDraft({ feedback: event.target.value })}
              className="block w-full resize-y rounded-lg border border-border bg-card px-3 py-2 text-sm" />
          </div>
          <div className="flex flex-wrap gap-3">
            <Button ref={reviewButtonRef} type="button" onClick={reviewGrade}>Review Grade</Button>
            <Button ref={resetButtonRef} type="button" variant="outline" disabled={!editing} onClick={() => setDialog({ mode: "reset" })}>Reset Draft</Button>
          </div>
        </fieldset>
      </CardContent>
      {dialog && <GradingDraftDialog
        mode={dialog.mode}
        studentName={submission.student.fullName}
        assessmentTitle={submission.assessment.title}
        maxScore={maxScore}
        score={dialog.mode === "review" ? dialog.score : undefined}
        feedback={dialog.mode === "review" ? dialog.draft.feedback : undefined}
        rubricRows={dialog.mode === "review" ? rubrics.map((rubric) => ({
          criterionName: rubric.criterionName, maxPoints: rubric.maxPoints,
          score: dialog.draft.evaluations[rubric.id]?.score ?? "",
          feedback: dialog.draft.evaluations[rubric.id]?.feedback ?? "",
        })) : undefined}
        saving={saving}
        error={saveError}
        onCancel={() => { if (!saving) closeDialog(dialog.mode === "reset"); }}
        onConfirm={confirmDialog}
      />}
    </Card>
  );
}
