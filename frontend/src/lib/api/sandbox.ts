import { apiClient } from "../api";

export interface SandboxTestCase {
  id: number;
  name: string;
  shortName: string;
  seqLen?: string;
  inputDescription?: string;
  passed?: boolean;
  details?: {
    expected?: string;
    received?: string;
    delta?: string;
    errorMsg?: string | null;
    timeMs?: number;
  };
}

export interface SandboxProblem {
  id: string;
  slug: string;
  number: string;
  title: string;
  subtitle?: string | null;
  description: string;
  category: string;
  difficulty: "Easy" | "Medium" | "Hard";
  language: string;
  languageLabel: string;
  timeLimitMs: number;
  memoryLimitMb: number;
  starterCode: string;
  exampleSnippet?: string | null;
  testCases: SandboxTestCase[];
  isExecutableInSandbox: boolean;
  courseId?: string | null;
  orderIndex?: number;
}

export interface SandboxExecutionResult {
  problemId: string | null;
  slug: string | null;
  language: string;
  status: "passed" | "failed" | "runtime_error" | "timeout";
  passedCount: number;
  totalCount: number;
  executionTimeMs: number;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
  testResults: Array<
    SandboxTestCase & {
      passed: boolean;
      seqLen: string;
      inputDescription: string;
      details: {
        expected: string;
        received: string;
        delta?: string;
        errorMsg?: string | null;
        timeMs: number;
      };
    }
  >;
}

export interface SandboxSubmissionRecord {
  id: string;
  problemId: string;
  language: string;
  sourceCode: string;
  passedCount: number;
  totalCount: number;
  status: string;
  executionTimeMs: number;
  stdout: string;
  stderr: string;
  testResults: SandboxExecutionResult["testResults"];
  submittedAt: string;
}

export async function getSandboxHealth(): Promise<{
  success: boolean;
  available: boolean;
  runnerImage: string;
  message: string;
}> {
  return apiClient("/v1/sandbox/health", { method: "GET" });
}

export async function getSandboxProblems(): Promise<{
  success: boolean;
  data: SandboxProblem[];
}> {
  return apiClient("/v1/sandbox/problems", { method: "GET" });
}

export async function getSandboxProblem(idOrSlug: string): Promise<{
  success: boolean;
  data: SandboxProblem;
}> {
  return apiClient(`/v1/sandbox/problems/${encodeURIComponent(idOrSlug)}`, {
    method: "GET",
  });
}

export async function runSandboxCode(payload: {
  problemId?: string;
  language?: "python";
  code: string;
  stdin?: string;
}): Promise<{ success: boolean; data: SandboxExecutionResult }> {
  return apiClient("/v1/sandbox/run", {
    method: "POST",
    credentials: "include",
    body: JSON.stringify(payload),
  });
}

export async function submitSandboxCode(payload: {
  problemId: string;
  language?: "python";
  code: string;
}): Promise<{
  success: boolean;
  message: string;
  data: SandboxExecutionResult & { submission: SandboxSubmissionRecord | null };
}> {
  return apiClient("/v1/sandbox/submit", {
    method: "POST",
    credentials: "include",
    body: JSON.stringify(payload),
  });
}

export async function getMySandboxSubmissions(idOrSlug: string): Promise<{
  success: boolean;
  data: SandboxSubmissionRecord[];
}> {
  return apiClient(
    `/v1/sandbox/problems/${encodeURIComponent(idOrSlug)}/my-submissions`,
    {
      method: "GET",
      credentials: "include",
    },
  );
}
