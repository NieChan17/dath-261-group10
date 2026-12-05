"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ChevronLeft,
  Play,
  Send,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  Terminal,
  Clock,
  HardDrive,
  AlertTriangle,
  Code2,
  Upload,
  Award,
  Loader2,
} from "lucide-react";
import { CodeEditor } from "@/components/editor/code-editor";
import { Button } from "@/components/ui/button";
import {
  getMySandboxSubmissions,
  getSandboxProblem,
  runSandboxCode,
  submitSandboxCode,
  type SandboxProblem,
  type SandboxSubmissionRecord,
} from "@/lib/api/sandbox";
import {
  getAssignmentDetail,
  submitAssignmentFile,
  type FileAssignmentDetail,
} from "@/lib/api/assignments";
import { isUuid } from "@/lib/m5-adapters";

const INITIAL_TRITON_CODE = `import triton
import triton.language as tl
import torch

# FlashAttention-2 Forward Tiling Kernel
@triton.jit
def _fwd_kernel(
    Q, K, V, sm_scale,
    L, Out,
    stride_qz, stride_qh, stride_qm, stride_qk,
    stride_kz, stride_kh, stride_kn, stride_kk,
    stride_vz, stride_vh, stride_vn, stride_vk,
    Z, H, N_CTX,
    BLOCK_M: tl.constexpr, BLOCK_DMODEL: tl.constexpr,
    BLOCK_N: tl.constexpr
):
    start_m = tl.program_id(0)
    offs_m = start_m * BLOCK_M + tl.arange(0, BLOCK_M)
    offs_n = tl.arange(0, BLOCK_N)
    offs_d = tl.arange(0, BLOCK_DMODEL)

    m_i = tl.zeros([BLOCK_M], dtype=tl.float32) - float("inf")
    l_i = tl.zeros([BLOCK_M], dtype=tl.float32)
    acc = tl.zeros([BLOCK_M, BLOCK_DMODEL], dtype=tl.float32)

    q = tl.load(Q + offs_m[:, None] * stride_qm + offs_d[None, :] * stride_qk)
    for start_n in range(0, (start_m + 1) * BLOCK_M, BLOCK_N):
        k = tl.load(K + (start_n + offs_n[:, None]) * stride_kn + offs_d[None, :] * stride_kk)
        qk = tl.zeros([BLOCK_M, BLOCK_N], dtype=tl.float32)
        qk += tl.dot(q, tl.trans(k)) * sm_scale
        pass
`;

interface TestCaseItem {
  id: number;
  name: string;
  shortName: string;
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

const DEMO_TEST_CASES: TestCaseItem[] = [
  {
    id: 1,
    name: "Case 1: Standard Tile [B=2, H=4, N=512]",
    shortName: "Case 1: Standard",
    passed: true,
    seqLen: "seq_len=512",
    inputDescription: "B=2, H=4, N=512, D=64 on CUDA (FP16 precision)",
    details: {
      expected: "[0.4512, 0.1894, -0.9128, 0.3341, ...]",
      received: "[0.4512, 0.1894, -0.9128, 0.3341, ...]",
      delta: "0.0001 < atol (1.000e-03)",
      timeMs: 12.4,
    },
  },
  {
    id: 2,
    name: "Case 2: 2048 Context Length",
    shortName: "Case 2: 2048 Len",
    passed: true,
    seqLen: "seq_len=2048",
    inputDescription: "B=1, H=8, N=2048, D=128 multi-tile pipeline",
    details: {
      expected: "[1.1042, -0.0521, 0.8841, -0.2190, ...]",
      received: "[1.1042, -0.0521, 0.8841, -0.2190, ...]",
      delta: "0.0002 < atol (1.000e-03)",
      timeMs: 28.1,
    },
  },
  {
    id: 3,
    name: "Case 3: Causal Masking (seq_len=768)",
    shortName: "Case 3: Causal Mask",
    passed: false,
    seqLen: "seq_len=768",
    inputDescription: "B=2, H=8, N=768, D=64 causal lower-triangular mask",
    details: {
      errorMsg: "Tolerance delta mismatch at boundary tile edge [row=512, col=512].",
      expected: "[ 0.4512,  0.1894, -0.9128,  0.7201, ... ]",
      received: "[ 0.4512,  0.1894, -0.8994,  0.7201, ... ]",
      delta: "0.0126 > atol (1.000e-03)",
      timeMs: 42.8,
    },
  },
  {
    id: 4,
    name: "Case 4: Stress Memory Alignment",
    shortName: "Case 4: Stress Align",
    passed: true,
    seqLen: "BLOCK_M=128",
    inputDescription: "Odd sequence length boundary padding alignment test",
    details: {
      expected: "[-0.3129, 0.9912, 0.0412, -0.6651, ...]",
      received: "[-0.3129, 0.9912, 0.0412, -0.6651, ...]",
      delta: "0.0004 < atol (1.000e-03)",
      timeMs: 19.6,
    },
  },
];

function RubricAssignmentView({
  detail,
  onSubmitted,
}: {
  detail: FileAssignmentDetail;
  onSubmitted: () => void;
}) {
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [fileUrl, setFileUrl] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [submitErr, setSubmitErr] = React.useState<string | null>(null);
  const [submitOk, setSubmitOk] = React.useState<string | null>(null);

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile && !fileUrl.trim()) {
      setSubmitErr("Please attach a file or provide an HTTP/HTTPS file link.");
      return;
    }
    setSubmitting(true);
    setSubmitErr(null);
    setSubmitOk(null);
    try {
      await submitAssignmentFile(detail.id, {
        file: selectedFile,
        fileUrl: fileUrl.trim() || undefined,
        notes,
      });
      setSubmitOk("Assignment deliverable submitted successfully!");
      setSelectedFile(null);
      setFileUrl("");
      onSubmitted();
    } catch (err: unknown) {
      setSubmitErr(err instanceof Error ? err.message : "Failed to submit assignment.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-component="RubricAssignmentPage"
      className="sandbox__rubric-container_01 min-h-[calc(100vh-4rem)] bg-[#f8f9ff] py-8 px-4 sm:px-6 lg:px-8"
    >
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <Link
            href="/assignments"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563eb] hover:underline"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Back to Assignments</span>
          </Link>
          <span className="rounded-full bg-[#f0fdfa] border border-[#99f6e4] px-3 py-1 text-xs font-bold text-[#006a61]">
            {detail.course.title} • {detail.totalPoints} pts (Pass: {detail.passScore})
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Brief & Rubrics */}
          <div className="lg:col-span-7 space-y-5">
            <div className="sandbox__rubric-brief_01 rounded-[15px] border border-[#e2e8f0] bg-white p-6 shadow-xs space-y-3">
              <h1 className="font-display text-2xl font-extrabold text-[#0b1c30]">
                {detail.title}
              </h1>
              <p className="text-xs text-[#434655] leading-relaxed">{detail.description}</p>
              <div className="flex flex-wrap gap-3 pt-2 text-[11px] text-[#737686]">
                <span>Lesson: {detail.lesson.title}</span>
                <span>•</span>
                <span>Allowed: {detail.allowedFileTypes.join(", ")}</span>
                <span>•</span>
                <span>Max: {detail.maxFileSizeMb} MB</span>
              </div>
            </div>

            <div className="sandbox__rubric-panel_01 rounded-[15px] border border-[#e2e8f0] bg-white p-6 shadow-xs space-y-4">
              <h2 className="font-display text-base font-bold text-[#0b1c30] flex items-center gap-2">
                <Award className="h-4 w-4 text-[#2563eb]" />
                <span>Grading Rubric Criteria ({detail.rubrics.length})</span>
              </h2>
              <div className="space-y-3">
                {detail.rubrics.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-xl border border-[#e2e8f0] bg-[#f8f9ff] p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0b1c30]">
                        {r.criterionName}
                      </span>
                      <span className="rounded bg-[#eff4ff] px-2 py-0.5 font-mono text-[11px] font-bold text-[#2563eb]">
                        Max {r.maxPoints} pts
                      </span>
                    </div>
                    {r.description && (
                      <p className="text-[11px] text-[#434655]">{r.description}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Submission Form & Latest Status */}
          <div className="lg:col-span-5 space-y-5">
            <form
              onSubmit={handleUploadSubmit}
              className="sandbox__upload-form_01 rounded-[15px] border border-[#e2e8f0] bg-white p-6 shadow-xs space-y-4"
            >
              <h2 className="font-display text-base font-bold text-[#0b1c30] flex items-center gap-2">
                <Upload className="h-4 w-4 text-[#006a61]" />
                <span>Submit Deliverable</span>
              </h2>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#0b1c30]">
                  Upload Package ({detail.allowedFileTypes.join(", ")})
                </label>
                <input
                  type="file"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-[#434655] file:mr-3 file:rounded-lg file:border-0 file:bg-[#eff4ff] file:px-3 file:py-2 file:text-xs file:font-bold file:text-[#2563eb] hover:file:bg-[#dbeafe] cursor-pointer"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#0b1c30]">
                  Or External Artifact URL (Optional)
                </label>
                <input
                  type="url"
                  value={fileUrl}
                  onChange={(e) => setFileUrl(e.target.value)}
                  placeholder="https://github.com/..."
                  className="w-full h-9 rounded-lg border border-[#e2e8f0] bg-[#f8f9ff] px-3 text-xs text-[#0b1c30]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#0b1c30]">
                  Submission Notes
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Implementation summary or teammate notes..."
                  className="w-full rounded-lg border border-[#e2e8f0] bg-[#f8f9ff] p-3 text-xs text-[#0b1c30]"
                />
              </div>

              {submitErr && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">
                  {submitErr}
                </div>
              )}
              {submitOk && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-700">
                  {submitOk}
                </div>
              )}

              <Button
                type="submit"
                disabled={submitting}
                className="w-full h-10 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-bold gap-2"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Submit Assignment</span>
              </Button>
            </form>

            {detail.mySubmission && (
              <div className="rounded-[15px] border border-[#dce9ff] bg-white p-5 shadow-xs space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#0b1c30]">Latest Submission</span>
                  <span className="rounded-full bg-[#eff4ff] px-2.5 py-0.5 text-[10px] font-bold text-[#2563eb]">
                    {detail.mySubmission.status}
                  </span>
                </div>
                <p className="font-mono text-[11px] text-[#434655] break-all">
                  {detail.mySubmission.original_filename || detail.mySubmission.file_url}
                </p>
                {detail.mySubmission.totalScore !== null && (
                  <p className="font-bold text-emerald-700">
                    Score: {detail.mySubmission.totalScore}/{detail.totalPoints}
                  </p>
                )}
                {detail.mySubmission.feedback && (
                  <p className="text-[#434655] italic">
                    Feedback: {detail.mySubmission.feedback}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AssignmentDetailPage() {
  const params = useParams<{ id: string }>();
  const problemIdOrSlug = params?.id || "asg-1";

  const [fileAssignment, setFileAssignment] =
    React.useState<FileAssignmentDetail | null>(null);
  const [liveProblem, setLiveProblem] = React.useState<SandboxProblem | null>(null);
  const [starterCode, setStarterCode] = React.useState<string>(INITIAL_TRITON_CODE);
  const [code, setCode] = React.useState<string>(INITIAL_TRITON_CODE);
  const [testCases, setTestCases] = React.useState<TestCaseItem[]>(DEMO_TEST_CASES);
  const [selectedCaseId, setSelectedCaseId] = React.useState<number>(1);
  const [stdoutLog, setStdoutLog] = React.useState<string>(
    "[CUDA Context Initialized: NVIDIA A100-SXM4-40GB]\n>>> Ready for execution.",
  );
  const [stderrLog, setStderrLog] = React.useState<string>("");
  const [lastLatencyMs, setLastLatencyMs] = React.useState<number | null>(null);
  const [submissions, setSubmissions] = React.useState<SandboxSubmissionRecord[]>([]);
  const [sandboxNotice, setSandboxNotice] = React.useState<string | null>(null);

  const [bottomTab, setBottomTab] = React.useState<"testcases" | "stdout">("testcases");
  const [leftTab, setLeftTab] = React.useState<"description" | "submissions">("description");
  const [isRunning, setIsRunning] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isCopied, setIsCopied] = React.useState(false);
  const [submissionSuccess, setSubmissionSuccess] = React.useState(false);
  const [isLoadingPage, setIsLoadingPage] = React.useState(true);

  const [leftWidthPercent, setLeftWidthPercent] = React.useState<number>(40);
  const [editorHeightPercent, setEditorHeightPercent] = React.useState<number>(55);
  const [isDraggingH, setIsDraggingH] = React.useState(false);
  const [isDraggingV, setIsDraggingV] = React.useState(false);

  const containerRef = React.useRef<HTMLDivElement>(null);
  const rightColRef = React.useRef<HTMLDivElement>(null);

  const loadTargetData = React.useCallback(async () => {
    setIsLoadingPage(true);
    try {
      // Check File Assignment first only if ID is a UUID
      if (isUuid(problemIdOrSlug)) {
        const asgRes = await getAssignmentDetail(problemIdOrSlug).catch(() => null);
        if (asgRes?.data) {
          setFileAssignment(asgRes.data);
          setIsLoadingPage(false);
          return;
        }
      }

      const problemRes = await getSandboxProblem(problemIdOrSlug).catch(() => null);
      if (problemRes?.data) {
        const p = problemRes.data;
        setLiveProblem(p);
        setStarterCode(p.starterCode);
        setCode(p.starterCode);
        if (Array.isArray(p.testCases) && p.testCases.length > 0) {
          const initialCases: TestCaseItem[] = p.testCases.map((tc) => ({
            id: tc.id,
            name: tc.name,
            shortName: tc.shortName,
            passed: false,
            seqLen: tc.seqLen || "",
            inputDescription: tc.inputDescription || "",
            details: {
              expected: "Click Run Tests to evaluate inside Docker sandbox",
              received: "Pending execution",
              timeMs: 0,
            },
          }));
          setTestCases(initialCases);
          setSelectedCaseId(initialCases[0].id);
        }
        setStdoutLog(
          p.isExecutableInSandbox
            ? `[EduPulse Docker Sandbox: ${p.languageLabel}] Ready to execute '${p.title}'.`
            : `[Preview Mode: ${p.languageLabel}] CUDA/Triton runtime requires GPU hardware.`,
        );

        const subsRes = await getMySandboxSubmissions(problemIdOrSlug).catch(() => null);
        if (subsRes?.data) {
          setSubmissions(subsRes.data);
        }
      }
    } finally {
      setIsLoadingPage(false);
    }
  }, [problemIdOrSlug]);

  React.useEffect(() => {
    loadTargetData();
  }, [loadTargetData]);

  const handleStartDragH = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDraggingH(true);
    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const newWidth = ((moveEvent.clientX - rect.left) / rect.width) * 100;
      if (newWidth >= 20 && newWidth <= 70) {
        setLeftWidthPercent(Math.round(newWidth));
      }
    };
    const handleMouseUp = () => {
      setIsDraggingH(false);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  };

  const handleStartDragV = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDraggingV(true);
    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!rightColRef.current) return;
      const rect = rightColRef.current.getBoundingClientRect();
      const newHeight = ((moveEvent.clientY - rect.top) / rect.height) * 100;
      if (newHeight >= 25 && newHeight <= 75) {
        setEditorHeightPercent(Math.round(newHeight));
      }
    };
    const handleMouseUp = () => {
      setIsDraggingV(false);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  };

  if (isLoadingPage) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-[#f8f9ff] flex items-center justify-center">
        <div className="flex items-center gap-2 text-xs text-[#737686]">
          <Loader2 className="h-4 w-4 animate-spin text-[#2563eb]" />
          <span>Loading assignment workspace...</span>
        </div>
      </div>
    );
  }

  if (fileAssignment) {
    return (
      <RubricAssignmentView
        detail={fileAssignment}
        onSubmitted={loadTargetData}
      />
    );
  }

  const activeCase = testCases.find((c) => c.id === selectedCaseId) || testCases[0];
  const passedCount = testCases.filter((tc) => tc.passed).length;
  const totalCount = Math.max(1, testCases.length);
  const passPercent = Math.round((passedCount / totalCount) * 100);

  const applyExecutionOutput = (data: {
    stdout: string;
    stderr: string;
    executionTimeMs: number;
    testResults: TestCaseItem[];
  }) => {
    if (Array.isArray(data.testResults) && data.testResults.length > 0) {
      setTestCases(data.testResults);
      setSelectedCaseId(data.testResults[0].id);
    }
    setLastLatencyMs(data.executionTimeMs);
    setStdoutLog(data.stdout || "(No stdout output)");
    setStderrLog(data.stderr || "");
    setSandboxNotice(null);
  };

  const handleRunTests = async () => {
    setIsRunning(true);
    setSandboxNotice(null);

    if (liveProblem?.isExecutableInSandbox) {
      try {
        const res = await runSandboxCode({
          problemId: liveProblem.id,
          language: "python",
          code,
        });
        applyExecutionOutput(res.data);
        setIsRunning(false);
        return;
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : "Sandbox execution unavailable; showing demo fallback.";
        setSandboxNotice(`${msg} (Demo simulation active)`);
      }
    }

    setTimeout(() => {
      setIsRunning(false);
    }, 450);
  };

  const handleCopyExample = () => {
    const snippet =
      liveProblem?.exampleSnippet ||
      'Q = torch.randn((2, 8, 512, 64), device="cuda")';
    navigator.clipboard?.writeText(snippet).catch(() => undefined);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  const handleSubmitSolution = async () => {
    setIsSubmitting(true);
    setSandboxNotice(null);
    if (liveProblem?.isExecutableInSandbox) {
      try {
        const res = await submitSandboxCode({
          problemId: liveProblem.id,
          language: "python",
          code,
        });
        applyExecutionOutput(res.data);
        if (res.data.submission) {
          setSubmissions((prev) => [res.data.submission!, ...prev]);
        }
        setSubmissionSuccess(true);
        setTimeout(() => setSubmissionSuccess(false), 3000);
        setIsSubmitting(false);
        return;
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : "Sign in as a student with Docker runner ready to save submission.";
        setSandboxNotice(msg);
      }
    } else {
      setSubmissionSuccess(true);
      setTimeout(() => setSubmissionSuccess(false), 3000);
    }
    setIsSubmitting(false);
  };

  const headerNumber = liveProblem?.number || "Problem 4.2";
  const headerTitle = liveProblem?.title || "FlashAttention Tiling Kernel";
  const headerDifficulty = liveProblem?.difficulty || "Hard";
  const headerCategory = liveProblem?.category || "GPU Systems";
  const headerTime = liveProblem
    ? `${(liveProblem.timeLimitMs / 1000).toFixed(1)}s`
    : "2.0s";
  const headerMem = liveProblem ? `${liveProblem.memoryLimitMb} MB` : "128 MB";

  return (
    <div className="sandbox__page-wrapper_01 min-h-[calc(100vh-4rem)] bg-[#f8f9ff] py-5 px-4 sm:px-6 lg:px-8">
      <div
        data-component="CodeSandboxPage"
        className="sandbox__container_01 mx-auto max-w-7xl flex flex-col h-[calc(100vh-6.5rem)] bg-white text-[#0b1c30] rounded-[16px] border border-[#e2e8f0] shadow-xs overflow-hidden select-none"
      >
        {/* Top Bar */}
        <header className="sandbox__top-bar_01 flex h-12 shrink-0 items-center justify-between border-b border-[#e2e8f0] bg-white px-5 text-xs shadow-2xs">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/assignments"
              className="flex items-center gap-1.5 font-semibold text-[#2563eb] hover:text-[#1d4ed8] transition-colors shrink-0"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Assignments</span>
            </Link>
            <span className="text-slate-300">/</span>
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-bold text-[#0b1c30] shrink-0">{headerNumber}</span>
              <span className="text-[#434655] truncate">{headerTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 border border-amber-200">
              {headerDifficulty}
            </span>
            <span className="rounded-md bg-[#eff4ff] px-2 py-0.5 text-[10px] font-bold text-[#2563eb] border border-[#dce9ff]">
              {headerCategory}
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-[#737686] pl-1">
              <Clock className="h-3 w-3" />
              <span>{headerTime}</span>
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-[#737686]">
              <HardDrive className="h-3 w-3" />
              <span>{headerMem}</span>
            </span>
          </div>
        </header>

        {/* Split Layout */}
        <div
          ref={containerRef}
          className={`sandbox__canvas_01 flex flex-1 flex-col lg:flex-row overflow-hidden ${
            isDraggingH || isDraggingV ? "select-none" : ""
          }`}
        >
          {/* Left Column */}
          <section
            aria-label="Problem Description"
            style={{ width: `${leftWidthPercent}%` }}
            className="sandbox__pane-desc_01 w-full flex flex-col bg-white overflow-hidden shrink-0"
          >
            <div className="flex h-11 shrink-0 items-center border-b border-[#e2e8f0] bg-[#f8f9ff] px-5 gap-6 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setLeftTab("description")}
                className={`h-full border-b-2 transition-colors cursor-pointer ${
                  leftTab === "description"
                    ? "border-[#2563eb] text-[#2563eb]"
                    : "border-transparent text-[#737686] hover:text-[#0b1c30]"
                }`}
              >
                Description
              </button>
              <button
                type="button"
                onClick={() => setLeftTab("submissions")}
                className={`h-full border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
                  leftTab === "submissions"
                    ? "border-[#2563eb] text-[#2563eb]"
                    : "border-transparent text-[#737686] hover:text-[#0b1c30]"
                }`}
              >
                <span>Submissions</span>
                <span className="rounded-full bg-slate-200 px-1.5 py-0.2 text-[10px] text-slate-700">
                  {submissions.length}
                </span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs text-[#434655] leading-relaxed">
              {leftTab === "description" ? (
                <>
                  <div className="space-y-1">
                    <h2 className="font-display text-lg font-bold text-[#0b1c30]">
                      {headerNumber}: {headerTitle}
                    </h2>
                    <p className="text-xs text-[#737686]">
                      {liveProblem?.subtitle ||
                        "Fused GPU forward attention tiling with online softmax scaling"}
                    </p>
                  </div>

                  <p>
                    {liveProblem?.description ||
                      "Implement a high-throughput fused forward attention kernel using Triton with SRAM block tiling."}
                  </p>

                  {sandboxNotice && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] font-medium text-amber-800">
                      {sandboxNotice}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-[#737686]">
                      <span className="font-semibold text-[#0b1c30]">
                        Verification Example
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyExample}
                        className="flex items-center gap-1 hover:text-[#2563eb] transition-colors cursor-pointer"
                      >
                        {isCopied ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span className={isCopied ? "text-emerald-600 font-semibold" : ""}>
                          {isCopied ? "Copied" : "Copy"}
                        </span>
                      </button>
                    </div>
                    <pre className="rounded-xl border border-[#e2e8f0] bg-[#f8f9ff] p-3.5 font-mono text-[11px] text-[#0b1c30] overflow-x-auto shadow-2xs">
                      {liveProblem?.exampleSnippet ||
                        `Q = torch.randn((2, 8, 512, 64), device='cuda')\nassert torch.allclose(out_triton, out_ref, atol=1e-3)`}
                    </pre>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <h3 className="font-bold text-[#0b1c30] text-xs uppercase tracking-wider">
                    Submission History
                  </h3>
                  {submissions.length > 0 ? (
                    <div className="space-y-2.5">
                      {submissions.map((sub) => (
                        <div
                          key={sub.id}
                          className="p-3.5 rounded-xl border border-[#e2e8f0] bg-[#f8f9ff] space-y-1.5"
                        >
                          <div className="flex items-center justify-between font-mono text-xs">
                            <span className="text-[#0b1c30] font-bold">
                              {sub.passedCount}/{sub.totalCount} Passed
                            </span>
                            <span className="text-[#737686] text-[11px]">
                              {new Date(sub.submittedAt).toLocaleString()}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[11px]">
                            <span
                              className={`font-semibold ${
                                sub.status === "passed"
                                  ? "text-emerald-700"
                                  : "text-rose-600"
                              }`}
                            >
                              {sub.status}
                            </span>
                            <span className="text-[#006a61] font-mono">
                              {sub.executionTimeMs}ms
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#737686]">
                      No recorded submissions yet. Sign in and click Submit Solution to evaluate in the isolated container.
                    </p>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Horizontal Resizer */}
          <div
            onMouseDown={handleStartDragH}
            className={`hidden lg:flex w-1.5 hover:w-2 shrink-0 bg-[#e2e8f0] hover:bg-[#2563eb] cursor-col-resize transition-all select-none relative group z-10 items-center justify-center ${
              isDraggingH ? "bg-[#2563eb] w-2" : ""
            }`}
            title="Drag to resize pane width"
          >
            <div className="h-8 w-1 rounded-full bg-slate-300 group-hover:bg-white transition-colors" />
          </div>

          {/* Right Column */}
          <section
            ref={rightColRef}
            aria-label="Code Editor and Testcases"
            style={{ width: `${100 - leftWidthPercent}%` }}
            className="sandbox__pane-right_01 flex-1 flex flex-col bg-white overflow-hidden shrink-0"
          >
            <div
              style={{ height: `${editorHeightPercent}%` }}
              className={`flex flex-col overflow-hidden shrink-0 ${
                isDraggingH || isDraggingV ? "pointer-events-none" : ""
              }`}
            >
              <div className="flex h-10 shrink-0 items-center justify-between border-b border-[#e2e8f0] bg-[#f8f9ff] px-4 text-xs font-semibold">
                <div className="flex items-center gap-2">
                  <Code2 className="h-4 w-4 text-[#2563eb]" />
                  <span className="font-mono text-[#0b1c30]">submission.py</span>
                  <span className="text-slate-300">•</span>
                  <span className="text-[11px] text-[#737686] font-normal">
                    {liveProblem?.languageLabel || "Python 3.11"}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setCode(starterCode)}
                  className="flex items-center gap-1 text-[11px] font-semibold text-[#737686] hover:text-[#2563eb] transition-colors cursor-pointer"
                  title="Reset initial code template"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              </div>

              <div className="flex-1 w-full overflow-hidden">
                <CodeEditor
                  language="python"
                  initialCode={code}
                  theme="vs"
                  hideHeader={true}
                  onChange={(val) => setCode(val || "")}
                />
              </div>

              <div className="flex h-7 shrink-0 items-center justify-between border-t border-[#e2e8f0] bg-[#f8f9ff] px-4 text-[11px] text-[#737686] font-mono">
                <span>UTF-8</span>
                <span>
                  {lastLatencyMs !== null ? `Last run: ${lastLatencyMs} ms` : "Isolated Container"}
                </span>
              </div>
            </div>

            <div
              onMouseDown={handleStartDragV}
              className={`h-1.5 hover:h-2 shrink-0 bg-[#e2e8f0] hover:bg-[#2563eb] cursor-row-resize transition-all select-none relative group z-10 flex items-center justify-center ${
                isDraggingV ? "bg-[#2563eb] h-2" : ""
              }`}
              title="Drag to resize editor height"
            >
              <div className="w-8 h-1 rounded-full bg-slate-300 group-hover:bg-white transition-colors" />
            </div>

            <div
              style={{ height: `${100 - editorHeightPercent}%` }}
              className="flex flex-col bg-white overflow-hidden shrink-0"
            >
              <div className="flex h-10 shrink-0 items-center border-b border-[#e2e8f0] bg-[#f8f9ff] px-4 gap-6 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setBottomTab("testcases")}
                  className={`h-full border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
                    bottomTab === "testcases"
                      ? "border-[#2563eb] text-[#2563eb]"
                      : "border-transparent text-[#737686] hover:text-[#0b1c30]"
                  }`}
                >
                  <span>Testcases</span>
                  <span className="rounded-full bg-slate-200 px-1.5 py-0.2 text-[10px] text-slate-700">
                    {testCases.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setBottomTab("stdout")}
                  className={`h-full border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
                    bottomTab === "stdout"
                      ? "border-[#2563eb] text-[#2563eb]"
                      : "border-transparent text-[#737686] hover:text-[#0b1c30]"
                  }`}
                >
                  <Terminal className="h-3.5 w-3.5" />
                  <span>Stdout Console</span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-white">
                {bottomTab === "testcases" ? (
                  <>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 rounded-xl border border-[#e2e8f0] bg-[#f8f9ff]">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        <span className="font-semibold text-xs text-[#0b1c30]">
                          Suite Execution
                        </span>
                        <span className="font-mono text-xs font-bold text-[#0b1c30]">
                          {passedCount} / {testCases.length} Passed ({passPercent}%)
                        </span>
                      </div>

                      <div className="h-2 w-full sm:w-48 overflow-hidden rounded-full bg-slate-200 flex shrink-0">
                        <div
                          className="h-full bg-emerald-500 transition-all"
                          style={{ width: `${passPercent}%` }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {testCases.map((tc) => {
                        const isSelected = selectedCaseId === tc.id;
                        return (
                          <button
                            key={tc.id}
                            type="button"
                            onClick={() => setSelectedCaseId(tc.id)}
                            className={`flex items-center justify-between p-2.5 rounded-lg border text-left text-xs transition-all cursor-pointer ${
                              isSelected
                                ? tc.passed
                                  ? "border-emerald-500 bg-emerald-50 text-emerald-900 font-bold shadow-2xs"
                                  : "border-rose-500 bg-rose-50 text-rose-900 font-bold shadow-2xs"
                                : tc.passed
                                ? "border-[#e2e8f0] bg-white text-[#434655] hover:border-slate-300"
                                : "border-rose-200 bg-white text-rose-700 hover:border-rose-300"
                            }`}
                          >
                            <span className="truncate pr-1 text-[11px]">{tc.shortName}</span>
                            {tc.passed ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {activeCase && (
                      <div className="rounded-xl border border-[#e2e8f0] bg-[#f8f9ff] p-3.5 space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            {activeCase.passed ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            ) : (
                              <AlertTriangle className="h-4 w-4 text-rose-600" />
                            )}
                            <span className="font-bold text-[#0b1c30]">
                              {activeCase.name}
                            </span>
                          </div>
                          {activeCase.seqLen && (
                            <span className="font-mono text-[10px] text-[#737686] rounded bg-white border border-[#e2e8f0] px-2 py-0.5 font-semibold">
                              {activeCase.seqLen}
                            </span>
                          )}
                        </div>

                        <p className="text-[11px] text-[#737686]">
                          <span className="font-semibold text-[#434655]">Input Spec:</span>{" "}
                          {activeCase.inputDescription}
                        </p>

                        <div
                          className={`space-y-1 rounded-lg border p-3 font-mono text-[11px] ${
                            activeCase.passed
                              ? "border-emerald-200 bg-emerald-50/60"
                              : "border-rose-200 bg-rose-50/60"
                          }`}
                        >
                          {activeCase.details.errorMsg && (
                            <p className="text-rose-800 font-bold">
                              {activeCase.details.errorMsg}
                            </p>
                          )}
                          <p className="text-emerald-700">
                            Expected: {activeCase.details.expected}
                          </p>
                          <p className="text-[#434655]">
                            Received: {activeCase.details.received}
                          </p>
                          <p className="text-[#006a61] font-semibold">
                            Runtime: {activeCase.details.timeMs}ms
                          </p>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="rounded-xl border border-[#e2e8f0] bg-[#f8f9ff] p-4 font-mono text-xs space-y-2 text-[#0b1c30] shadow-inner">
                    <pre className="whitespace-pre-wrap">{stdoutLog}</pre>
                    {stderrLog && (
                      <pre className="whitespace-pre-wrap text-rose-600 font-semibold">
                        {stderrLog}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Bottom Action Bar */}
        <footer className="sandbox__bottom-bar_01 flex h-12 shrink-0 items-center justify-between border-t border-[#e2e8f0] bg-white px-5 text-xs shadow-xs">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-[#0b1c30]">
              {passedCount}/{testCases.length} tests passed
            </span>

            {submissionSuccess && (
              <span className="flex items-center gap-1 text-xs text-emerald-600 font-bold">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Solution submitted &amp; recorded!</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRunTests}
              disabled={isRunning}
              className="h-8 px-4 rounded-lg border-[#e2e8f0] bg-white text-[#0b1c30] hover:bg-[#f8f9ff] text-xs font-semibold gap-1.5 shadow-2xs cursor-pointer"
            >
              <Play
                className={`h-3 w-3 ${isRunning ? "animate-spin text-[#2563eb]" : "fill-current"}`}
              />
              <span>{isRunning ? "Running in Sandbox..." : "Run Tests"}</span>
            </Button>

            <Button
              type="button"
              size="sm"
              onClick={handleSubmitSolution}
              disabled={isSubmitting}
              className="h-8 px-4 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-bold gap-1.5 shadow-xs cursor-pointer active:scale-95 transition-all"
            >
              {isSubmitting ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Send className="h-3 w-3" />
              )}
              <span>{isSubmitting ? "Submitting..." : "Submit Solution"}</span>
            </Button>
          </div>
        </footer>
      </div>
    </div>
  );
}
