"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ROUTES } from "@/lib/constants";
import { getCourseById, type BackendCourseDetail } from "@/lib/api/courses";
import { checkCourseEnrollment, enrollCourse } from "@/lib/api/enrollments";
import { extractAuthUser, getCurrentUser } from "@/lib/api/auth";
import { getUserInitials, isStudentSessionRole, isUuid } from "@/lib/learner-adapters";
import { ApiError } from "@/lib/api";
import {
  BookOpen,
  Star,
  CheckCircle2,
  Clock,
  PlayCircle,
  FileText,
  Sparkles,
  ChevronRight,
  ShieldCheck,
  ArrowRight,
  Loader2,
  Award,
} from "lucide-react";

const DEMO_COURSE_FALLBACK = {
  title: "Advanced LLM Engineering & RAG",
  subtitle:
    "Architect production-grade retrieval augmented generation systems with grounded citations and vector benchmarks.",
  category: "AI & Machine Learning",
  instructor: "Dr. Elena Rostova",
  instructorRole: "Principal Research Scientist at Stanford AI Lab",
  instructorBio:
    "Specializing in vector space indexing, state-space models, and verifiable citation systems for generative AI architectures.",
  rating: 4.9,
  reviewsCount: 384,
  studentsCount: 3420,
  durationHours: 14,
  level: "Advanced",
  objectives: [
    "Derive and implement Scaled Dot-Product Attention and Rotary Position Embeddings (RoPE) from first principles.",
    "Construct hybrid sparse-dense retrieval pipelines combining BM25 and HNSW vector indexing.",
    "Design zero-hallucination citation engines with paragraph and lemma-level grounding verification.",
    "Profile and optimize memory footprints of KV cache and FlashAttention kernels in production clusters.",
    "Deploy reproducible RAG microservices orchestrating pgvector with FastEmbed and streaming responses.",
  ],
  chapters: [
    {
      title: "Module 1: Foundations of Attention Mechanisms",
      lessonsCount: 3,
      duration: "1h 15m",
      lessons: [
        { id: "demo-1-1", title: "1.1 Self-Attention Mathematical Formulation", duration: "25m", hasQuiz: false },
        { id: "demo-1-2", title: "1.2 Query, Key, and Value Tensor Projections", duration: "20m", hasQuiz: false },
        { id: "demo-1-3", title: "1.3 Multi-Head Stacking & Linear Complexity Bottlenecks", duration: "30m", hasQuiz: true },
      ],
    },
    {
      title: "Module 2: Positional Encodings & RoPE",
      lessonsCount: 4,
      duration: "2h 10m",
      lessons: [
        { id: "demo-2-1", title: "2.1 Absolute vs Relative Position Encodings", duration: "25m", hasQuiz: false },
        { id: "demo-2-2", title: "2.2 Complex Space 2D Rotation Foundations", duration: "35m", hasQuiz: false },
        { id: "demo-2-3", title: "2.3 Rotary Embedding Kernel Implementation in PyTorch", duration: "40m", hasQuiz: false },
        { id: "demo-2-4", title: "2.4 Context Window Extrapolation & NTK-Aware Scaling", duration: "30m", hasQuiz: true },
      ],
    },
  ],
};

export default function CourseDetailPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const courseId = params.id || "advanced-llm-rag";
  const isRealUuid = isUuid(courseId);

  const [liveCourse, setLiveCourse] = React.useState<BackendCourseDetail | null>(null);
  const [isLoading, setIsLoading] = React.useState<boolean>(isRealUuid);
  const [isEnrolled, setIsEnrolled] = React.useState<boolean>(!isRealUuid);
  const [isEnrolling, setIsEnrolling] = React.useState<boolean>(false);
  const [enrollMessage, setEnrollMessage] = React.useState<string | null>(null);
  const [enrollError, setEnrollError] = React.useState<string | null>(null);
  const [isGuest, setIsGuest] = React.useState<boolean>(false);

  React.useEffect(() => {
    if (!isRealUuid) {
      setIsLoading(false);
      return;
    }

    let active = true;

    async function loadCourseDetail() {
      setIsLoading(true);
      try {
        const [courseRes, userRes] = await Promise.all([
          getCourseById(courseId),
          getCurrentUser().catch(() => null),
        ]);
        if (!active) return;

        setLiveCourse(courseRes.data);

        const user = userRes ? extractAuthUser(userRes) : null;
        setIsGuest(!user);
        if (user && isStudentSessionRole(user.role)) {
          try {
            const status = await checkCourseEnrollment(courseId);
            if (!active) return;
            setIsEnrolled(Boolean(status.isEnrolled));
          } catch {
            if (active) setIsEnrolled(false);
          }
        } else {
          setIsEnrolled(false);
        }
      } catch {
        // Fallback to demo presentation if course fetch fails
      } finally {
        if (active) setIsLoading(false);
      }
    }

    loadCourseDetail();
    return () => {
      active = false;
    };
  }, [courseId, isRealUuid]);

  const handleEnroll = async () => {
    if (!isRealUuid) {
      router.push("/my-learning");
      return;
    }
    if (isEnrolled) {
      router.push(ROUTES.LEARN(courseId));
      return;
    }
    if (isGuest) {
      router.push(`${ROUTES.LOGIN}?redirect=/courses/${courseId}`);
      return;
    }

    setIsEnrolling(true);
    setEnrollError(null);
    setEnrollMessage(null);
    try {
      await enrollCourse(courseId);
      setIsEnrolled(true);
      setEnrollMessage("Enrolled successfully! Opening Learning Workstation...");
      router.push(ROUTES.LEARN(courseId));
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        router.push(`${ROUTES.LOGIN}?redirect=/courses/${courseId}`);
        return;
      }
      setEnrollError(
        err instanceof Error
          ? err.message
          : "Unable to complete enrollment right now.",
      );
    } finally {
      setIsEnrolling(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-[calc(100vh-8rem)] bg-[#f8f9ff] flex items-center justify-center">
        <div className="flex items-center gap-2 text-xs text-[#737686]">
          <Loader2 className="h-4 w-4 animate-spin text-[#2563eb]" />
          <span>Loading course syllabus...</span>
        </div>
      </div>
    );
  }

  const courseData = liveCourse
    ? {
        id: liveCourse.id,
        code: liveCourse.code,
        title: liveCourse.title,
        subtitle:
          liveCourse.description ||
          "Structured EduPulse engineering syllabus with interactive lessons and assessments.",
        category: liveCourse.category || "Systems & Engineering",
        level: liveCourse.level || "Intermediate",
        instructor: liveCourse.instructor?.fullName || "EduPulse Faculty",
        instructorEmail: liveCourse.instructor?.email || "",
        instructorRole: `${liveCourse.code} Course Lead • EduPulse Faculty`,
        instructorBio:
          "Verified institutional instructor guiding hands-on architecture modules, quizzes, and practical deliverables.",
        rating: null as number | null,
        reviewsCount: 0,
        studentsCount: null as number | null,
        totalLessonsCount: liveCourse.totalLessonsCount,
        chapters: (liveCourse.sections || []).map((sec) => {
          const totalMin = sec.lessons.reduce(
            (sum, lesson) => sum + Number(lesson.durationMinutes || 0),
            0,
          );
          return {
            id: sec.id,
            title: sec.title,
            lessonsCount: sec.lessons.length,
            duration: totalMin > 0 ? `${totalMin}m` : `${sec.lessons.length} lessons`,
            lessons: sec.lessons.map((lesson) => ({
              id: lesson.id,
              title: lesson.title,
              duration: lesson.durationMinutes ? `${lesson.durationMinutes}m` : "15m",
              hasQuiz: Boolean(lesson.quiz),
            })),
          };
        }),
      }
    : {
        id: courseId,
        code: "DEMO",
        ...DEMO_COURSE_FALLBACK,
        instructorEmail: "",
        totalLessonsCount: DEMO_COURSE_FALLBACK.chapters.reduce(
          (sum, c) => sum + c.lessons.length,
          0,
        ),
      };

  const learnHref = liveCourse ? ROUTES.LEARN(liveCourse.id) : "/my-learning";

  return (
    <div
      data-component="CourseDetailPage"
      className="course-detail__container_01 min-h-[calc(100vh-8rem)] bg-[#f8f9ff] pb-16 select-none"
    >
      {/* 1. Top Breadcrumbs Header */}
      <div className="border-b border-[#e2e8f0] bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-3.5 flex items-center gap-2 text-xs text-[#737686]">
          <Link href={ROUTES.HOME} className="hover:text-[#0b1c30] transition-colors">
            Home
          </Link>
          <ChevronRight className="h-3 w-3" />
          <Link href={ROUTES.COURSES} className="hover:text-[#0b1c30] transition-colors">
            Catalog
          </Link>
          <ChevronRight className="h-3 w-3" />
          <span className="font-semibold text-[#0b1c30] truncate">{courseData.title}</span>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column (~65%): Main Content */}
          <div className="course-detail__left-col_01 lg:col-span-8 space-y-8">
            {/* Header Hero */}
            <div className="space-y-4 rounded-[15px] border border-[#e2e8f0] bg-white p-6 sm:p-8 shadow-xs">
              <div className="flex flex-wrap items-center gap-2">
                {courseData.code && (
                  <span className="rounded-full bg-[#0b1c30] px-3 py-1 font-mono text-xs font-bold text-white">
                    {courseData.code}
                  </span>
                )}
                <span className="rounded-full bg-[#eff4ff] px-3 py-1 text-xs font-bold text-[#2563eb]">
                  {courseData.category}
                </span>
                <span className="rounded-full bg-[#f0fdfa] px-3 py-1 text-xs font-bold text-[#006a61]">
                  {courseData.level}
                </span>
                {!liveCourse && (
                  <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800">
                    Demo Course Preview
                  </span>
                )}
              </div>

              <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[#0b1c30] tracking-tight leading-tight">
                {courseData.title}
              </h1>
              <p className="text-sm sm:text-base text-[#434655] leading-relaxed">
                {courseData.subtitle}
              </p>

              {/* Meta row */}
              <div className="flex flex-wrap items-center gap-4 text-xs text-[#737686] pt-2 border-t border-[#e2e8f0]">
                {typeof courseData.rating === "number" && (
                  <>
                    <div className="flex items-center gap-1.5 text-[#0b1c30] font-semibold">
                      <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                      <span>{courseData.rating}</span>
                      <span className="text-[#737686] font-normal">
                        ({courseData.reviewsCount} reviews)
                      </span>
                    </div>
                    <span>•</span>
                  </>
                )}
                <span>
                  <strong className="text-[#0b1c30]">{courseData.totalLessonsCount}</strong> lessons
                </span>
                <span>•</span>
                <span>
                  Created by <strong className="text-[#0b1c30]">{courseData.instructor}</strong>
                </span>
              </div>
            </div>

            {/* Syllabus Chapters */}
            <div className="rounded-[15px] border border-[#e2e8f0] bg-white p-6 sm:p-8 shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-4">
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#0b1c30] flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-[#2563eb]" />
                  <span>Course Syllabus</span>
                </h2>
                <span className="text-xs text-[#737686] font-mono">
                  {courseData.chapters.length} modules • {courseData.totalLessonsCount} lessons
                </span>
              </div>

              <div className="space-y-4">
                {courseData.chapters.map((chapter, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-[#e2e8f0] bg-[#f8f9ff] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-sm text-[#0b1c30]">{chapter.title}</h3>
                      <span className="text-[11px] text-[#737686] font-mono">
                        {chapter.duration}
                      </span>
                    </div>
                    <div className="space-y-2 pl-2">
                      {chapter.lessons.map((lesson, lIdx) => (
                        <div
                          key={lesson.id || lIdx}
                          className="flex items-center justify-between py-1 text-xs text-[#434655] border-b border-[#e2e8f0]/60 last:border-none"
                        >
                          <div className="flex items-center gap-2">
                            <PlayCircle className="h-3.5 w-3.5 text-[#2563eb] shrink-0" />
                            {liveCourse && isEnrolled ? (
                              <Link
                                href={`${ROUTES.LEARN(liveCourse.id)}?lessonId=${lesson.id}`}
                                className="hover:text-[#2563eb] font-medium transition-colors"
                              >
                                {lesson.title}
                              </Link>
                            ) : (
                              <span>{lesson.title}</span>
                            )}
                            {lesson.hasQuiz && (
                              <span className="inline-flex items-center gap-1 rounded bg-[#f0fdfa] px-1.5 py-0.5 text-[10px] font-bold text-[#006a61] border border-[#99f6e4]">
                                <Award className="h-3 w-3" /> Quiz
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-[#737686]">{lesson.duration}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Instructor Bio Card */}
            <div className="rounded-[15px] border border-[#e2e8f0] bg-white p-6 sm:p-8 shadow-xs space-y-4">
              <h2 className="font-display text-lg font-bold text-[#0b1c30]">Your Instructor</h2>
              <div className="flex items-start gap-4">
                <div className="h-14 w-14 rounded-full bg-[#eff4ff] ring-2 ring-[#2563eb]/20 shrink-0 flex items-center justify-center font-display font-bold text-base text-[#2563eb]">
                  {getUserInitials(courseData.instructor)}
                </div>
                <div className="space-y-1 text-xs">
                  <h3 className="font-bold text-sm text-[#0b1c30]">{courseData.instructor}</h3>
                  <p className="text-[#2563eb] font-semibold">{courseData.instructorRole}</p>
                  {courseData.instructorEmail && (
                    <p className="text-[#737686] font-mono text-[11px]">
                      {courseData.instructorEmail}
                    </p>
                  )}
                  <p className="text-[#434655] leading-relaxed pt-1">{courseData.instructorBio}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column (~35%): Sticky Action Card */}
          <div className="course-detail__right-col_01 lg:col-span-4 sticky top-20 space-y-4">
            <div className="rounded-[15px] border border-[#e2e8f0] bg-white p-6 shadow-sm space-y-6">
              {/* Visual Preview Card */}
              <div className="h-40 rounded-xl bg-[#0b1c30] p-4 flex flex-col justify-between border border-slate-800 text-white">
                <div className="flex justify-between text-[10px] text-teal-400 font-mono">
                  <span>{courseData.code || "EDUPULSE"}</span>
                  <span>{courseData.level}</span>
                </div>
                <div className="my-auto text-center space-y-1">
                  <span className="inline-block px-3 py-1 rounded bg-[#2563eb]/20 border border-[#2563eb]/50 text-xs font-mono text-blue-300">
                    {courseData.category}
                  </span>
                  <p className="text-[10px] text-slate-400">
                    {courseData.chapters.length} Modules • {courseData.totalLessonsCount} Lessons
                  </p>
                </div>
                <div className="text-right text-[10px] text-teal-300 font-mono">
                  {isEnrolled ? "Enrolled Track" : "Open Enrollment"}
                </div>
              </div>

              {/* Status & Primary CTA */}
              <div className="space-y-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-2xl font-extrabold text-[#0b1c30] font-display">Free</span>
                  <span className="text-xs text-[#006a61] font-bold bg-[#f0fdfa] px-2 py-0.5 rounded">
                    {isEnrolled ? "Enrolled" : "Institutional Sponsored"}
                  </span>
                </div>

                {isEnrolled ? (
                  <Link href={learnHref} className="block w-full">
                    <button
                      type="button"
                      className="course-detail__learn-btn_01 w-full h-11 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white font-bold text-xs shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-98"
                    >
                      <span>Go to Learning Workstation</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={handleEnroll}
                    disabled={isEnrolling}
                    className="course-detail__enroll-btn_01 w-full h-11 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-60 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-98"
                  >
                    {isEnrolling ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    <span>
                      {isGuest ? "Sign In to Enroll" : "Enroll in This Course"}
                    </span>
                  </button>
                )}

                {enrollMessage && (
                  <p className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
                    {enrollMessage}
                  </p>
                )}
                {enrollError && (
                  <p className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                    {enrollError}
                  </p>
                )}
              </div>

              {/* What is included */}
              <div className="space-y-3 border-t border-[#e2e8f0] pt-4 text-xs text-[#434655]">
                <h4 className="font-bold text-[#0b1c30]">This track includes:</h4>
                <div className="space-y-2 text-[11px]">
                  <div className="flex items-center gap-2">
                    <Clock className="h-3.5 w-3.5 text-[#2563eb]" />
                    <span>Structured lectures, slides &amp; progress sync</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-3.5 w-3.5 text-[#006a61]" />
                    <span>Lesson discussions &amp; peer Q&amp;A threads</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <FileText className="h-3.5 w-3.5 text-[#2563eb]" />
                    <span>Timed Quizzes &amp; Rubric / Sandbox labs</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#006a61]" />
                    <span>Verified progress tracking</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
