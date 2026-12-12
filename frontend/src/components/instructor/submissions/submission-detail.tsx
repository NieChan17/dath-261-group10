import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { formatSubmissionDate, SUBMISSION_TYPE_LABELS } from "@/lib/instructor-submission-view";
import { formatGradeScore } from "@/lib/instructor-grading";
import { gradingUnavailableReason, type LiveGrading, type LiveSubmission, type RecordedQuizAnswer } from "@/lib/instructor-submissions";
import type { RubricEvaluation } from "@/types/submission";
import { ManualGradingForm } from "./manual-grading-form";
import { SubmissionStatusBadge } from "./submission-shared";
import { WrittenSubmissionReview } from "./written-submission-review";

interface SubmissionDetailProps {
  submission: LiveSubmission;
  backHref: string;
  onGradeSaved: (grading: LiveGrading, evaluations: RubricEvaluation[]) => void;
}

function QuizAnswerValue({ label, value, fallback }: {
  label: string;
  value: RecordedQuizAnswer["studentAnswer"];
  fallback: string;
}) {
  if (!Array.isArray(value) || !value.length) {
    return <p>{label} · {value === null || Array.isArray(value) ? fallback : String(value)}</p>;
  }
  return (
    <div>
      <p className="font-medium">{label}</p>
      <ul aria-label={label} className="list-disc space-y-1 ps-5">
        {value.map((option, index) => <li key={index} className="break-words">{String(option)}</li>)}
      </ul>
    </div>
  );
}

function RecordedQuizAnswers({ answers }: { answers: RecordedQuizAnswer[] }) {
  return <Card className="rounded-[15px]">
    <CardHeader><h2 className="font-display text-lg font-bold">Submitted answers</h2></CardHeader>
    <CardContent>
      {answers.length ? <ol className="divide-y divide-border">
        {answers.map((answer) => {
          // The API treats commas as separators when the recorded response is an array.
          const answerKey = Array.isArray(answer.studentAnswer) && answer.correctAnswer !== null
            ? answer.correctAnswer.split(",").map((option) => option.trim())
            : answer.correctAnswer;
          return <li key={answer.questionId} className="space-y-2 py-4 text-sm">
            <h3 className="font-semibold">{answer.prompt}</h3>
            <QuizAnswerValue label="Student answer" value={answer.studentAnswer} fallback="Unanswered" />
            <QuizAnswerValue label="Answer key" value={answerKey} fallback="Unavailable" />
            <p>{answer.isCorrect ? "Correct" : "Incorrect"} · {answer.pointsAwarded} / {answer.maxPoints} points</p>
            {answer.explanation && <p className="text-muted-foreground">{answer.explanation}</p>}
          </li>;
        })}
      </ol> : <p className="text-sm text-muted-foreground">No per-question results are available for this attempt.</p>}
    </CardContent>
  </Card>;
}

export function SubmissionDetail({ submission, backHref, onGradeSaved }: SubmissionDetailProps) {
  const { student, assessment, grading } = submission;
  const gradeRestriction = submission.type === "written" ? gradingUnavailableReason(submission) : "";
  const quizPoints = submission.type === "quiz" ? submission.recordedPoints : null;
  const maximumScore = submission.type === "quiz" && !quizPoints
    ? "100%"
    : `${formatGradeScore(quizPoints?.totalPoints ?? assessment.maxScore)} points`;
  let gradeLabel = "Not graded";
  if (grading.status === "graded") {
    if (submission.type === "written") {
      gradeLabel = `${formatGradeScore(grading.score)} / ${formatGradeScore(assessment.maxScore)}`;
    } else {
      gradeLabel = quizPoints
        ? `${formatGradeScore(quizPoints.earnedPoints)} / ${formatGradeScore(quizPoints.totalPoints)}`
        : `${formatGradeScore(grading.score)}%`;
    }
  }
  return (
    <div data-component="SubmissionDetail" className="submission-detail__container_01 min-h-screen bg-background pb-16">
      <div className="submission-detail__content_01 mx-auto max-w-7xl space-y-6 px-4 pt-6 sm:px-6 lg:px-8">
        <Button asChild variant="ghost" className="submission-detail__back_01 -ml-3 gap-2">
          <Link href={backHref}>
            <ArrowLeft aria-hidden="true" className="submission-detail__back-icon_01 h-4 w-4" />
            Back to submissions
          </Link>
        </Button>
        <header className="submission-detail__header_01 space-y-2">
          <h1 className="submission-detail__title_01 font-display text-2xl font-bold tracking-tight sm:text-3xl">Submission review</h1>
          <p className="submission-detail__description_01 text-sm text-muted-foreground">
            {submission.type === "quiz" ? "Review the submitted answers and automatic quiz scores. Manual quiz overrides are unavailable." : "Review the submitted work and record rubric scores."}
          </p>
        </header>
        <Card className="submission-detail__summary_01 min-w-0 rounded-[15px]">
          <CardHeader className="submission-detail__summary-header_01 items-start gap-3 sm:flex-row sm:justify-between">
            <div className="submission-detail__assessment_01 min-w-0 space-y-1">
              <p className="submission-detail__type_01 w-fit text-xs font-semibold uppercase tracking-wide text-teal-800 dark:rounded-md dark:bg-teal-950 dark:px-2 dark:py-1 dark:text-teal-200">{SUBMISSION_TYPE_LABELS[submission.type]}</p>
              <h2 className="submission-detail__assessment-title_01 break-words font-display text-xl font-bold">{assessment.title}</h2>
            </div>
            <SubmissionStatusBadge status={grading.status} />
          </CardHeader>
          <CardContent className="submission-detail__summary-content_01 space-y-5">
            <dl className="submission-detail__metadata_01 grid min-w-0 grid-cols-1 gap-5 text-sm sm:grid-cols-2 xl:grid-cols-4">
              <div className="submission-detail__student_01 min-w-0">
                <dt className="submission-detail__label_01 text-muted-foreground">Student</dt>
                <dd className="submission-detail__value_01 mt-1 break-words font-medium">{student.fullName}<span className="submission-detail__email_01 mt-1 block break-all text-xs font-normal text-muted-foreground">{student.email}</span></dd>
              </div>
              <div className="submission-detail__course_01 min-w-0">
                <dt className="submission-detail__label_01 text-muted-foreground">Course</dt>
                <dd className="submission-detail__value_01 mt-1 break-words font-medium">{submission.course.title}</dd>
              </div>
              <div className="submission-detail__submitted_01">
                <dt className="submission-detail__label_01 text-muted-foreground">Submitted · ICT (UTC+7)</dt>
                <dd className="submission-detail__value_01 mt-1 font-medium"><time dateTime={submission.submittedAt}>{formatSubmissionDate(submission.submittedAt)}</time></dd>
              </div>
              <div className="submission-detail__attempt_01">
                <dt className="submission-detail__label_01 text-muted-foreground">Attempt</dt>
                <dd className="submission-detail__value_01 mt-1 font-medium">{submission.attemptNumber ?? "Unavailable"}</dd>
              </div>
              <div className="submission-detail__maximum_01">
                <dt className="submission-detail__label_01 text-muted-foreground">Maximum score</dt>
                <dd className="submission-detail__value_01 mt-1 font-medium">{maximumScore}</dd>
              </div>
              {assessment.deadline && (
                <div className="submission-detail__deadline_01 sm:col-span-2">
                  <dt className="submission-detail__label_01 text-muted-foreground">Deadline · ICT (UTC+7)</dt>
                  <dd className="submission-detail__value_01 mt-1 font-medium"><time dateTime={assessment.deadline}>{formatSubmissionDate(assessment.deadline)}</time></dd>
                </div>
              )}
            </dl>
            {assessment.instructions && <div className="submission-detail__instructions_01 border-t border-border pt-4">
              <h3 className="submission-detail__instructions-title_01 text-sm font-semibold">Assessment instructions</h3>
              <p className="submission-detail__instructions-text_01 mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">{assessment.instructions}</p>
            </div>}
          </CardContent>
        </Card>
        <div className="submission-detail__review-layout_01 grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="submission-detail__work_01 min-w-0">
            {submission.type === "quiz" && <RecordedQuizAnswers answers={submission.recordedAnswers} />}
            {submission.type === "written" && <WrittenSubmissionReview submission={submission} />}
          </div>
          <div className="submission-detail__grading_01 min-w-0 space-y-6">
            <Card className="submission-detail__recorded-grade_01 min-w-0 rounded-[15px]">
              <CardHeader className="submission-detail__grade-header_01">
                <h2 className="submission-detail__grade-title_01 font-display text-lg font-bold">Recorded grade</h2>
              </CardHeader>
              <CardContent className="submission-detail__grade-content_01 space-y-5">
                <p className="submission-detail__score_01 text-2xl font-bold text-foreground">
                  {gradeLabel}
                </p>
                {grading.gradedAt && (
                  <p className="submission-detail__graded-at_01 text-xs text-muted-foreground">Graded <time dateTime={grading.gradedAt}>{formatSubmissionDate(grading.gradedAt)}</time> · ICT (UTC+7)</p>
                )}
                <div className="submission-detail__feedback_01 border-t border-border pt-4">
                  <h3 className="submission-detail__feedback-title_01 text-sm font-semibold">Recorded feedback</h3>
                  <p className="submission-detail__feedback-text_01 mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">{grading.feedback || "No feedback has been recorded."}</p>
                </div>
              </CardContent>
            </Card>
            {submission.type === "written" && (gradeRestriction
              ? <p role="status" className="text-sm text-muted-foreground">{gradeRestriction}</p>
              : <ManualGradingForm key={submission.id} submission={submission} onSaved={onGradeSaved} />)}
          </div>
        </div>
      </div>
    </div>
  );
}
