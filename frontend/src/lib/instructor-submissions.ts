import { apiClient, ApiError } from "@/lib/api";
import { getAssignmentDetail, getAssignmentsList, type FileAssignmentSummary } from "@/lib/api/assignments";
import { getQuizDetail } from "@/lib/api/quizzes";
import { APP_CONFIG } from "@/lib/constants";
import type { RubricGradePayload } from "@/lib/rubric-grading";
import type { RubricEvaluation, SubmissionCourse, SubmissionStudent, WrittenSubmission } from "@/types/submission";

export type LiveGrading =
  | { status: "pending"; score: null; feedback: string; gradedAt: null }
  | { status: "graded"; score: number; feedback: string; gradedAt: string | null };
type SubmissionSummary = Pick<WrittenSubmission, "id" | "student" | "course" | "assessment" | "submittedAt"> & {
  grading: LiveGrading;
  attemptNumber: number | null;
};

export type AssignmentReview = SubmissionSummary & {
  type: "written";
  attachments: (Omit<WrittenSubmission["attachments"][number], "mimeType"> & {
    upload?: { originalFilename: string | null };
  })[];
  rubricEvaluations?: RubricEvaluation[];
};

interface QuizAnswerBreakdown {
  questionId: string;
  prompt: string;
  studentAnswer: string | number | boolean | Array<string | number | boolean> | null;
  correctAnswer: string | null;
  isCorrect: boolean;
  pointsAwarded: number;
  maxPoints: number;
  explanation: string | null;
}

export type RecordedQuizAnswer = QuizAnswerBreakdown & { questionType?: string };

export type LiveSubmission = AssignmentReview | (SubmissionSummary & {
  type: "quiz";
  recordedAnswers: RecordedQuizAnswer[];
  recordedPoints: { earnedPoints: number; totalPoints: number } | null;
});

interface AssignmentSubmissionRow {
  id: string;
  student: SubmissionStudent;
  fileUrl: string;
  originalFilename: string | null;
  fileSizeBytes: number;
  status: string;
  totalScore: number | null;
  feedback: string | null;
  submittedAt: string;
  gradedAt: string | null;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const gradingUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getAssignmentSubmissions(id: string) {
  return apiClient<{ success: boolean; data: { submissions: AssignmentSubmissionRow[] } }>(`/v1/assignments/${id}/submissions`);
}

export function gradingUnavailableReason(submission: AssignmentReview) {
  const { rubrics } = submission.assessment;
  if (!rubrics?.length) return "Manual grading requires a rubric from the assignment API.";
  if (rubrics.some(({ id }) => !gradingUuid.test(id))) return "The grading API rejects the rubric IDs for this assignment.";
  if (submission.grading.status === "graded" && !submission.rubricEvaluations) {
    return "Recorded rubric scores are unavailable. Regrading requires the backend to return those scores.";
  }
  return "";
}

export async function gradeAssignmentSubmission(submissionId: string, payload: RubricGradePayload) {
  const response = await apiClient<{ success: boolean; data: {
    submissionId: string;
    totalScore: number;
    gradedAt: string;
    generalFeedback: string | null;
    evaluations: { rubricId: string; pointsAwarded: number; feedback: string | null }[];
  } }>(`/v1/assignments/submissions/${submissionId}/grade`, {
    method: "POST", body: JSON.stringify(payload),
  });
  if (!response.success || response.data?.submissionId !== submissionId) throw new Error("The server did not confirm the grade.");
  return response.data;
}

function getQuizSubmission(id: string) {
  return apiClient<{ success: boolean; data: {
    id: string;
    quizId: string;
    quizTitle: string;
    student: SubmissionStudent;
    attemptNumber: number;
    status: string;
    score: number | null;
    submittedAt: string | null;
    summary?: { earnedPoints?: number; totalPoints?: number } | null;
    breakdown: QuizAnswerBreakdown[];
  } }>(`/v1/quizzes/submissions/${id}`);
}

function externalAttachmentUrl(value: string) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function recordedGrade(score: number | null, feedback: string | null, gradedAt: string | null): LiveGrading {
  return score === null
    ? { status: "pending", score: null, feedback: feedback ?? "", gradedAt: null }
    : { status: "graded", score, feedback: feedback ?? "", gradedAt };
}

function toWrittenSubmission(
  assignment: Pick<FileAssignmentSummary, "id" | "title" | "description" | "totalPoints" | "dueDate"> & { course: WrittenSubmission["course"] },
  row: AssignmentSubmissionRow,
): AssignmentReview {
  const uploaded = /^\/uploads\/assignments\/([^/]+)$/.exec(row.fileUrl);
  const url = uploaded
    ? `${APP_CONFIG.apiUrl}/v1/assignments/files/${encodeURIComponent(uploaded[1])}`
    : externalAttachmentUrl(row.fileUrl);
  return {
    id: row.id,
    type: "written",
    student: row.student,
    course: assignment.course,
    assessment: {
      id: assignment.id,
      title: assignment.title,
      instructions: assignment.description ?? "",
      maxScore: assignment.totalPoints,
      deadline: assignment.dueDate ?? undefined,
    },
    submittedAt: row.submittedAt,
    attemptNumber: null,
    grading: recordedGrade(row.status === "graded" ? row.totalScore : null, row.feedback, row.gradedAt),
    attachments: url ? [{
      id: row.id, url, fileName: row.originalFilename || "Submission attachment",
      sizeBytes: row.fileSizeBytes,
      upload: uploaded ? { originalFilename: row.originalFilename || null } : undefined,
    }] : [],
  };
}

export async function loadAssignmentSubmissions() {
  const { data: assignments } = await getAssignmentsList();
  const submissions: AssignmentReview[] = [];
  for (let offset = 0; offset < assignments.length; offset += 5) {
    const group = await Promise.all(assignments.slice(offset, offset + 5).map(async (assignment) => {
      const { data } = await getAssignmentSubmissions(assignment.id);
      return data.submissions.map((row) => toWrittenSubmission(assignment, row));
    }));
    submissions.push(...group.flat());
  }
  return submissions;
}

export async function loadSubmission(id: string, assignmentId?: string): Promise<LiveSubmission> {
  if (!uuid.test(id)) throw new Error("Submission not found.");
  if (assignmentId && uuid.test(assignmentId)) {
    const [{ data: detail }, { data: result }] = await Promise.all([
      getAssignmentDetail(assignmentId),
      getAssignmentSubmissions(assignmentId),
    ]);
    const row = result.submissions.find((submission) => submission.id === id);
    if (!row) throw new Error("Submission not found in this assignment.");
    return withRubrics(toWrittenSubmission(detail, row), detail);
  }

  const quizSubmission = await getQuizSubmission(id).catch((err) => {
    if (!(err instanceof ApiError) || err.status !== 404) throw err;
    return null;
  });
  if (quizSubmission) {
    const { data } = quizSubmission;
    if (!data.submittedAt || data.status === "in_progress" || data.status === "draft") {
      throw new Error("This quiz attempt has not been submitted.");
    }
    const quiz = await getQuizDetail(data.quizId);
    const course = (quiz.data as typeof quiz.data & { course: SubmissionCourse }).course;
    const questionTypes = new Map(quiz.data.questions?.map(({ id, questionType }) => [id, questionType]));
    const { earnedPoints, totalPoints } = data.summary ?? {};
    const recordedPoints = typeof earnedPoints === "number" && Number.isFinite(earnedPoints) &&
      typeof totalPoints === "number" && Number.isFinite(totalPoints)
      ? { earnedPoints, totalPoints }
      : null;
    return {
      id: data.id,
      type: "quiz",
      student: data.student,
      course,
      assessment: { id: data.quizId, title: data.quizTitle, instructions: "", maxScore: 100 },
      submittedAt: data.submittedAt,
      attemptNumber: data.attemptNumber,
      grading: recordedGrade(data.status === "graded" ? data.score : null, null, null),
      recordedAnswers: data.breakdown.map((answer) => ({
        ...answer,
        questionType: questionTypes.get(answer.questionId),
      })),
      recordedPoints,
    };
  }
  const written = (await loadAssignmentSubmissions()).find((submission) => submission.id === id);
  if (!written) throw new Error("Submission not found.");
  const { data } = await getAssignmentDetail(written.assessment.id);
  return withRubrics(written, data);
}

function withRubrics(submission: AssignmentReview, detail: Awaited<ReturnType<typeof getAssignmentDetail>>["data"]): AssignmentReview {
  return {
    ...submission,
    assessment: {
      ...submission.assessment,
      rubricSource: "server",
      rubrics: detail.rubrics.map(({ description, ...rubric }) => ({ ...rubric, description: description ?? undefined })),
    },
  };
}
