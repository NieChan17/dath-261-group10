import { apiClient } from "../api";

export interface QuizQuestionOption {
  id?: string;
  label?: string;
  text?: string;
  value?: string;
}

export interface QuizQuestionDto {
  id: string;
  prompt: string;
  questionType: string;
  points: number;
  options: Array<string | QuizQuestionOption>;
  orderIndex: number;
}

export interface QuizDetailResponse {
  success: boolean;
  data: {
    id: string;
    title: string;
    description?: string | null;
    passScore: number;
    timeLimitMinutes: number | null;
    maxAttempts?: number | null;
    lessonId?: string;
    questions?: QuizQuestionDto[];
  };
}

export interface StartQuizResponse {
  success: boolean;
  message?: string;
  data: {
    submissionId: string;
    attemptNumber: number;
    quizId: string;
    title: string;
    description?: string | null;
    timeLimitMinutes: number | null;
    startedAt: string;
    expiresAt: string | null;
    remainingSeconds: number | null;
    totalQuestions: number;
    questions: QuizQuestionDto[];
  };
}

export interface SubmitQuizPayload {
  submissionId?: string;
  answers?: Array<{ questionId: string; answer: string | string[] }>;
  answersMap?: Record<string, string | string[]>;
}

export interface SubmitQuizResponse {
  success: boolean;
  message?: string;
  data: {
    submissionId: string;
    quizId?: string;
    finalScore: number;
    passScore: number;
    isPassed: boolean;
    earnedPoints: number;
    totalPoints: number;
    correctCount?: number;
    totalQuestions?: number;
    timeSpentSeconds?: number;
    status?: string;
    gradedAnswers?: Array<{
      questionId: string;
      isCorrect: boolean;
      earnedPoints: number;
      correctAnswer?: unknown;
    }>;
  };
}

export interface MyQuizSubmissionsResponse {
  success: boolean;
  data: Array<{
    id: string;
    attemptNumber: number;
    score: number | null;
    status: string;
    startedAt: string;
    completedAt: string | null;
    timeSpentSeconds: number | null;
  }>;
}

export async function getQuizDetail(quizId: string): Promise<QuizDetailResponse> {
  return apiClient<QuizDetailResponse>(`/v1/quizzes/${quizId}`, {
    method: "GET",
  });
}

export async function startQuiz(quizId: string): Promise<StartQuizResponse> {
  return apiClient<StartQuizResponse>(`/v1/quizzes/${quizId}/start`, {
    method: "POST",
    credentials: "include",
  });
}

export async function submitQuiz(
  quizId: string,
  payload: SubmitQuizPayload,
): Promise<SubmitQuizResponse> {
  return apiClient<SubmitQuizResponse>(`/v1/quizzes/${quizId}/submit`, {
    method: "POST",
    credentials: "include",
    body: JSON.stringify(payload),
  });
}

export async function getMyQuizSubmissions(
  quizId: string,
): Promise<MyQuizSubmissionsResponse> {
  return apiClient<MyQuizSubmissionsResponse>(`/v1/quizzes/${quizId}/my-submissions`, {
    method: "GET",
    credentials: "include",
  });
}
