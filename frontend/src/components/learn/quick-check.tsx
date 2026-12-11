"use client";

import * as React from "react";
import { ApiError } from "@/lib/api";
import {
  Zap,
  ExternalLink,
  Code2,
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  RotateCcw,
} from "lucide-react";
import type { BackendLessonQuizSummary } from "@/lib/api/courses";
import {
  getMyQuizSubmissions,
  startQuiz,
  submitQuiz,
  type MyQuizSubmissionsResponse,
  type QuizQuestionDto,
  type QuizQuestionOption,
  type SubmitQuizResponse,
} from "@/lib/api/quizzes";
import { isUuid } from "@/lib/m5-adapters";

export interface QuickCheckProps {
  quiz?: BackendLessonQuizSummary | null;
  onQuizCompleted?: () => void;
}

function getOptionValue(opt: string | QuizQuestionOption): { key: string; label: string } {
  if (typeof opt === "string") {
    return { key: opt, label: opt };
  }
  const value = String(opt.id ?? opt.value ?? opt.text ?? opt.label ?? "");
  const label = String(opt.text ?? opt.label ?? opt.value ?? opt.id ?? "");
  return { key: value, label };
}

export function QuickCheck({ quiz, onQuizCompleted }: QuickCheckProps = {}) {
  // Demo fallback state
  const [selectedDemoOption, setSelectedDemoOption] = React.useState<number>(1);
  const [isDemoSubmitted, setIsDemoSubmitted] = React.useState(false);

  // Live Quiz Engine state
  const isLiveQuiz = Boolean(quiz?.id && isUuid(quiz.id));
  const [isStarting, setIsStarting] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [quizError, setQuizError] = React.useState<string | null>(null);
  const [submissionId, setSubmissionId] = React.useState<string | null>(null);
  const [questions, setQuestions] = React.useState<QuizQuestionDto[]>([]);
  const [answersMap, setAnswersMap] = React.useState<Record<string, string>>({});
  const [remainingSeconds, setRemainingSeconds] = React.useState<number | null>(null);
  const [quizDeadline, setQuizDeadline] = React.useState<number | null>(null);
  const [result, setResult] = React.useState<SubmitQuizResponse["data"] | null>(null);
  const isExpired = remainingSeconds === 0 && !result;
  const [pastSubmissions, setPastSubmissions] = React.useState<
    MyQuizSubmissionsResponse["data"]
  >([]);

  React.useEffect(() => {
    setSubmissionId(null);
    setQuestions([]);
    setAnswersMap({});
    setRemainingSeconds(null);
    setQuizDeadline(null);
    setResult(null);
    setQuizError(null);

    if (!quiz?.id || !isUuid(quiz.id)) {
      setPastSubmissions([]);
      return;
    }

    let active = true;
    getMyQuizSubmissions(quiz.id)
      .then((res) => {
        if (!active) return;
        setPastSubmissions(res.data || []);
      })
      .catch(() => {
        if (!active) return;
        setPastSubmissions([]);
      });

    return () => {
      active = false;
    };
  }, [quiz?.id]);

  React.useEffect(() => {
    if (quizDeadline === null || result) return;
    const updateClock = () => {
      const seconds = Math.max(0, Math.ceil((quizDeadline - performance.now()) / 1000));
      setRemainingSeconds(seconds);
      if (seconds === 0) clearInterval(timer);
    };
    const timer = setInterval(updateClock, 250);
    updateClock();
    return () => clearInterval(timer);
  }, [quizDeadline, result]);

  const handleStartLiveQuiz = async () => {
    if (!quiz?.id) return;
    setIsStarting(true);
    setQuizError(null);
    setResult(null);
    try {
      const res = await startQuiz(quiz.id);
      setSubmissionId(res.data.submissionId);
      setQuestions(res.data.questions || []);
      const remaining = res.data.remainingSeconds;
      setRemainingSeconds(remaining);
      setQuizDeadline(remaining === null ? null : performance.now() + remaining * 1000);
      setAnswersMap({});
    } catch (err: unknown) {
      setQuizError(
        err instanceof Error
          ? err.message
          : "Enroll and sign in as a student to start this timed quiz.",
      );
    } finally {
      setIsStarting(false);
    }
  };

  const handleSubmitLiveQuiz = async () => {
    if (!quiz?.id || isExpired || isSubmitting) return;
    setIsSubmitting(true);
    setQuizError(null);
    try {
      const res = await submitQuiz(quiz.id, {
        submissionId: submissionId || undefined,
        answersMap,
      });
      setResult(res.data);
      const historyRes = await getMyQuizSubmissions(quiz.id).catch(() => null);
      if (historyRes?.data) {
        setPastSubmissions(historyRes.data);
      }
      onQuizCompleted?.();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 410) {
        setRemainingSeconds(0);
        setQuizDeadline(null);
      } else {
        setQuizError(err instanceof Error ? err.message : "Failed to submit quiz answers.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLiveQuiz && quiz) {
    const formattedClock =
      remainingSeconds !== null
        ? `${Math.floor(remainingSeconds / 60)}:${String(remainingSeconds % 60).padStart(2, "0")}`
        : null;

    return (
      <div
        data-component="QuickCheck"
        className="quick-check__container_01 space-y-5 select-none"
      >
        <div className="quick-check__card_01 rounded-[15px] border border-[#dce9ff] bg-[#eff4ff]/60 p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#2563eb]/10 px-2.5 py-1 text-xs font-bold text-[#2563eb]">
              <Zap className="h-3.5 w-3.5 fill-[#2563eb]" />
              Lesson Quiz
            </span>
            {formattedClock ? (
              <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-[#006a61]">
                <Clock className="h-3.5 w-3.5" />
                {formattedClock}
              </span>
            ) : (
              <span className="text-xs font-mono font-medium text-[#737686]">
                Pass: {quiz.passScore}%
              </span>
            )}
          </div>

          <h4 className="font-display text-sm font-bold text-[#0b1c30] leading-snug">
            {quiz.title}
          </h4>

          {quiz.timeLimitMinutes && !submissionId && (
            <p className="text-[11px] text-[#434655]">
              Time limit: <strong>{quiz.timeLimitMinutes} minutes</strong> • Passing score:{" "}
              <strong>{quiz.passScore}%</strong>
            </p>
          )}

          {quizError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              {quizError}
            </div>
          )}

          {result ? (
            <div className="space-y-3">
              <div
                className={`rounded-xl border p-4 space-y-1.5 ${
                  result.isPassed
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-rose-200 bg-rose-50 text-rose-900"
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-xs">
                  {result.isPassed ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <XCircle className="h-4 w-4 text-rose-600" />
                  )}
                  <span>
                    {result.isPassed ? "Quiz Passed" : "Needs Review"} — {Math.round(result.finalScore)}%
                  </span>
                </div>
                <p className="text-[11px]">
                  Points: {result.earnedPoints}/{result.totalPoints} (Required: {result.passScore}%)
                </p>
              </div>
              <button
                type="button"
                onClick={handleStartLiveQuiz}
                disabled={isStarting}
                className="quick-check__retry-btn_01 w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#c3c6d7] bg-white py-2 text-xs font-bold text-[#0b1c30] hover:bg-[#f8f9ff] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Retake Quiz</span>
              </button>
            </div>
          ) : isExpired && !isSubmitting ? (
            <div className="space-y-2">
              <p role="status" className="text-xs font-semibold text-rose-700">
                Time is up. This attempt can no longer be submitted.
              </p>
              <button
                type="button"
                onClick={handleStartLiveQuiz}
                disabled={isStarting}
                className="w-full rounded-lg border border-[#c3c6d7] bg-white py-2 text-xs font-bold text-[#0b1c30] disabled:opacity-60"
              >
                Try Again
              </button>
            </div>
          ) : questions.length > 0 ? (
            <div className="space-y-4">
              {questions.map((q, qIdx) => {
                const opts = Array.isArray(q.options) ? q.options : [];
                return (
                  <div key={q.id} className="space-y-2 border-t border-[#dce9ff] pt-3 first:border-none first:pt-0">
                    <p className="text-xs font-bold text-[#0b1c30]">
                      Q{qIdx + 1}. {q.prompt}
                    </p>
                    {opts.length > 0 ? (
                      <div className="space-y-1.5">
                        {opts.map((opt) => {
                          const { key, label } = getOptionValue(opt);
                          const isChecked = answersMap[q.id] === key;
                          return (
                            <label
                              key={key}
                              onClick={() =>
                                setAnswersMap((prev) => ({ ...prev, [q.id]: key }))
                              }
                              className={`flex items-center gap-2.5 rounded-lg border p-2.5 text-xs transition-all cursor-pointer ${
                                isChecked
                                  ? "border-[#2563eb] bg-white text-[#0b1c30] font-semibold ring-1 ring-[#2563eb]"
                                  : "border-[#dce9ff] bg-white/80 text-[#434655] hover:bg-white"
                              }`}
                            >
                              <span
                                className={`h-3.5 w-3.5 shrink-0 rounded-full border flex items-center justify-center ${
                                  isChecked
                                    ? "border-[#2563eb] bg-[#2563eb]"
                                    : "border-[#c3c6d7] bg-white"
                                }`}
                              >
                                {isChecked && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                              </span>
                              <span>{label}</span>
                            </label>
                          );
                        })}
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={answersMap[q.id] || ""}
                        onChange={(e) =>
                          setAnswersMap((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder="Type your answer..."
                        className="w-full h-9 rounded-lg border border-[#dce9ff] bg-white px-3 text-xs text-[#0b1c30]"
                      />
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={handleSubmitLiveQuiz}
                disabled={isSubmitting || isExpired}
                className="quick-check__submit-btn_01 w-full rounded-lg bg-[#2563eb] py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#1d4ed8] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Submit Quiz Answers</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleStartLiveQuiz}
              disabled={isStarting}
              className="quick-check__start-btn_01 w-full rounded-lg bg-[#2563eb] py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#1d4ed8] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {isStarting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Start Timed Quiz</span>
            </button>
          )}
        </div>

        {pastSubmissions.length > 0 && (
          <div className="quick-check__history_01 rounded-[15px] border border-[#e2e8f0] bg-white p-4 space-y-2">
            <h5 className="text-xs font-bold text-[#0b1c30]">Previous Attempts</h5>
            <div className="space-y-1.5">
              {pastSubmissions.slice(0, 3).map((sub) => (
                <div
                  key={sub.id}
                  className="flex items-center justify-between text-[11px] rounded-lg bg-[#f8f9ff] px-2.5 py-1.5 border border-[#e2e8f0]"
                >
                  <span className="font-mono text-[#434655]">
                    Attempt #{sub.attemptNumber}
                  </span>
                  <span className="font-bold text-[#0b1c30]">
                    {sub.score !== null ? `${Math.round(sub.score)}%` : sub.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Fallback demo QuickCheck
  const options = [
    "Eliminates sequence gradient vanishing",
    "Inner product depends strictly on (m - n)",
    "Adds static learnable absolute embeddings",
  ];

  return (
    <div data-component="QuickCheck" className="quick-check__container_01 space-y-6 select-none">
      <div className="rounded-[15px] border border-[#dce9ff] bg-[#eff4ff]/60 p-5 space-y-4 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#2563eb]/10 px-2.5 py-1 text-xs font-bold text-[#2563eb]">
            <Zap className="h-3.5 w-3.5 fill-[#2563eb]" />
            Quick Check
          </span>
          <span className="text-xs font-mono font-medium text-[#737686]">Q 1 of 3</span>
        </div>

        <h4 className="font-display text-sm font-bold text-[#0b1c30] leading-snug">
          Why does RoPE mathematically preserve relative positional distance decay?
        </h4>

        <div className="space-y-2">
          {options.map((opt, idx) => {
            const isChecked = selectedDemoOption === idx;
            return (
              <label
                key={opt}
                onClick={() => setSelectedDemoOption(idx)}
                className={`flex items-center gap-3 rounded-lg border p-3 text-xs transition-all cursor-pointer ${
                  isChecked
                    ? "border-[#2563eb] bg-white text-[#0b1c30] font-semibold shadow-xs ring-1 ring-[#2563eb]"
                    : "border-[#dce9ff] bg-white/70 text-[#434655] hover:bg-white"
                }`}
              >
                <div
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                    isChecked
                      ? "border-[#2563eb] bg-[#2563eb]"
                      : "border-[#c3c6d7] bg-white"
                  }`}
                >
                  {isChecked && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                </div>
                <span>{opt}</span>
              </label>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setIsDemoSubmitted(true)}
          className="w-full rounded-lg bg-[#2563eb] py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#1d4ed8] transition-all active:scale-[0.99] cursor-pointer"
        >
          {isDemoSubmitted ? "Answer Verified ✓" : "Submit Answer"}
        </button>
      </div>

      <div className="space-y-3 pt-2">
        <h5 className="text-xs font-bold text-[#0b1c30]">Literature &amp; Code:</h5>

        <div className="space-y-2 text-xs">
          <a
            href="https://arxiv.org/abs/2104.09864"
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between rounded-lg border border-[#e2e8f0] bg-white p-2.5 text-[#0b1c30] hover:border-[#2563eb] hover:text-[#2563eb] transition-all shadow-2xs group"
          >
            <span className="truncate pr-2 font-medium">
              RoFormer: Enhanced Transformer (Su et al.)
            </span>
            <ExternalLink className="h-3.5 w-3.5 text-[#737686] group-hover:text-[#2563eb] shrink-0" />
          </a>

          <div className="flex items-center justify-between rounded-lg border border-[#e2e8f0] bg-white p-2.5 text-[#0b1c30] hover:border-[#2563eb] transition-all shadow-2xs">
            <span className="truncate pr-2 font-mono text-[11px] text-[#434655]">
              edupulse/rope-lab (PyTorch 2.4)
            </span>
            <Code2 className="h-3.5 w-3.5 text-[#737686] shrink-0" />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-1 font-mono text-[11px]">
          <span className="rounded bg-[#eff4ff] px-2.5 py-1 text-[#2563eb] border border-[#dce9ff]">
            Complex Numbers
          </span>
          <span className="rounded bg-[#eff4ff] px-2.5 py-1 text-[#2563eb] border border-[#dce9ff]">
            SO(2) Rotations
          </span>
          <span className="rounded bg-[#eff4ff] px-2.5 py-1 text-[#2563eb] border border-[#dce9ff]">
            LLaMA 3
          </span>
        </div>
      </div>
    </div>
  );
}
