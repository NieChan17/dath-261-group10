"use client";

import * as React from "react";
import Link from "next/link";
import { SyllabusSidebar } from "@/components/learn/syllabus-sidebar";
import { LecturePlayer } from "@/components/learn/lecture-player";
import { QuickCheck } from "@/components/learn/quick-check";
import { GroundedPlayer } from "@/components/learn/grounded-player";
import { AiGroundedPanel } from "@/components/learn/ai-grounded-panel";
import { LessonDiscussionForum } from "@/components/discussion/lesson-discussion-forum";
import { extractAuthUser, getCurrentUser } from "@/lib/api/auth";
import {
  getCourseById,
  getCourses,
  getLessonById,
  type BackendCourseDetail,
  type BackendCourseLesson,
  type BackendCourseSection,
  type BackendLessonDetail,
} from "@/lib/api/courses";
import {
  getCourseProgress,
  getMyEnrollments,
  updateLessonProgress,
} from "@/lib/api/enrollments";
import { resolveMaterialUrl } from "@/lib/api/materials";
import { isStudentSessionRole } from "@/lib/learner-adapters";
import { isUuid, SEEDED_DEFAULT_LESSON_ID } from "@/lib/m5-adapters";
import { ROUTES } from "@/lib/constants";
import type { User } from "@/types/auth";
import {
  GraduationCap,
  Download,
  Sparkles,
  Check,
  BookOpen,
  HelpCircle,
  FileText,
  Copy,
  CheckCheck,
  MessageSquare,
  FolderDown,
  ExternalLink,
  Loader2,
  ArrowLeft,
} from "lucide-react";

type WorkspaceTab = "overview" | "quiz" | "notes" | "discussion" | "resources";

export interface LearningWorkspaceProps {
  initialCourseId?: string;
  initialLessonId?: string;
  initialTab?: string | null;
}

function findLessonInSections(
  sections: BackendCourseSection[],
  lessonId?: string | null,
): { section: BackendCourseSection; lesson: BackendCourseLesson } | null {
  for (const sec of sections) {
    for (const lesson of sec.lessons || []) {
      if (!lessonId || lesson.id === lessonId) {
        return { section: sec, lesson };
      }
    }
  }
  return null;
}

export function LearningWorkspace({
  initialCourseId,
  initialLessonId,
  initialTab,
}: LearningWorkspaceProps = {}) {
  const validInitialTab: WorkspaceTab =
    initialTab === "overview" ||
    initialTab === "quiz" ||
    initialTab === "notes" ||
    initialTab === "discussion" ||
    initialTab === "resources"
      ? initialTab
      : "discussion";

  const [activeTab, setActiveTab] = React.useState<WorkspaceTab>(validInitialTab);
  const [isCopied, setIsCopied] = React.useState(false);
  const [isAiGroundedMode, setIsAiGroundedMode] = React.useState(false);
  const [currentUser, setCurrentUser] = React.useState<User | null>(null);
  const [discussionCount, setDiscussionCount] = React.useState<number>(3);

  // Live course / progress state (falls back cleanly to demo mode when unavailable)
  /*
  const [isLoading, setIsLoading] = React.useState<boolean>(
    Boolean(initialCourseId && isUuid(initialCourseId)),
  );
  */
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [courseDetail, setCourseDetail] = React.useState<BackendCourseDetail | null>(null);
  const [enrollmentId, setEnrollmentId] = React.useState<string | null>(null);
  const [activeLessonId, setActiveLessonId] = React.useState<string>(
    initialLessonId || "3.4",
  );
  const [completedLessons, setCompletedLessons] = React.useState<string[]>([
    "3.1",
    "3.2",
    "3.3",
  ]);
  const [progressPercent, setProgressPercent] = React.useState<number | undefined>(undefined);
  const [lessonDetail, setLessonDetail] = React.useState<BackendLessonDetail | null>(null);
  const [notesDraft, setNotesDraft] = React.useState<string>("");
  const playbackPositions = React.useRef(new Map<string, {
    saved: number;
    pending?: { seconds: number; request: Promise<void> };
  }>());

  React.useEffect(() => {
    let active = true;

    async function loadWorkspace() {
      let resolvedUser: User | null = null;
      try {
        const userRes = await getCurrentUser();
        resolvedUser = extractAuthUser(userRes);
        if (active) setCurrentUser(resolvedUser);
      } catch {
        if (active) setCurrentUser(null);
      }

      let targetCourseId =
        initialCourseId && isUuid(initialCourseId) ? initialCourseId : null;

      if (!targetCourseId) {
        if (resolvedUser && isStudentSessionRole(resolvedUser.role)) {
          try {
            const enrollmentsRes = await getMyEnrollments();
            if (!active) return;
            const list = enrollmentsRes.data || [];
            if (list.length > 0) {
              targetCourseId = list[0].course.id;
            }
          } catch {
            // Fall through to published catalog lookup
          }
        }
        if (!targetCourseId) {
          try {
            const coursesRes = await getCourses({ limit: 1, isPublished: true });
            if (!active) return;
            if (coursesRes.data && coursesRes.data.length > 0) {
              targetCourseId = coursesRes.data[0].id;
            }
          } catch {
            // Stay in demo workstation when backend is offline
          }
        }
      }

      if (!targetCourseId) {
        if (active) setIsLoading(false);
        return;
      }

      try {
        const courseRes = await getCourseById(targetCourseId);
        if (!active) return;
        const detail = courseRes.data;

        const sections = detail.sections || [];
        let resolvedEnrollmentId: string | null = null;
        let completedIds: string[] = [];
        let pct: number | undefined = undefined;
        let resumeId: string | null = null;

        if (resolvedUser && isStudentSessionRole(resolvedUser.role)) {
          try {
            const progRes = await getCourseProgress(targetCourseId);
            if (!active) return;
            const progData = progRes.data;
            resolvedEnrollmentId = progData.enrollment?.id || null;
            pct = progData.summary?.percentage;
            completedIds = (progData.lessons || [])
              .filter((l) => l.progress?.isCompleted)
              .map((l) => l.id);
            resumeId = progData.resumeLesson?.lessonId || null;
            if (resolvedEnrollmentId) {
              for (const lesson of progData.lessons || []) {
                const key = `${resolvedEnrollmentId}:${lesson.id}`;
                if (!playbackPositions.current.has(key)) {
                  playbackPositions.current.set(key, { saved: lesson.progress.lastPositionSeconds });
                }
              }
            }
          } catch {
            // User may not be enrolled yet
          }
        }

        if (!active) return;
        setCourseDetail(detail);
        setEnrollmentId(resolvedEnrollmentId);
        setCompletedLessons(completedIds);
        setProgressPercent(pct);

        const preferredLessonId =
          initialLessonId && findLessonInSections(sections, initialLessonId)
            ? initialLessonId
            : resumeId || findLessonInSections(sections)?.lesson.id || "";
        if (preferredLessonId) {
          setActiveLessonId(preferredLessonId);
          if (isUuid(preferredLessonId)) {
            try {
              const lessonRes = await getLessonById(preferredLessonId);
              if (active) setLessonDetail(lessonRes.data);
            } catch {
              if (active) setLessonDetail(null);
            }
          }
        }
      } catch {
        // Fallback to demo state cleanly
      } finally {
        if (active) setIsLoading(false);
      }
    }

    loadWorkspace();
    return () => {
      active = false;
    };
  }, [initialCourseId, initialLessonId]);

  React.useEffect(() => {
    if (!isUuid(activeLessonId)) {
      setLessonDetail(null);
      return;
    }
    if (typeof window !== "undefined") {
      setNotesDraft(
        localStorage.getItem(`edupulse_lesson_notes_${activeLessonId}`) || "",
      );
    }
    if (lessonDetail?.id === activeLessonId) {
      return;
    }
    let active = true;
    getLessonById(activeLessonId)
      .then((res) => {
        if (active) setLessonDetail(res.data);
      })
      .catch(() => {
        if (active) setLessonDetail(null);
      });

    return () => {
      active = false;
    };
  }, [activeLessonId, lessonDetail?.id]);

  const sections = courseDetail?.sections || [];
  const activeContext = courseDetail
    ? findLessonInSections(sections, activeLessonId) || findLessonInSections(sections)
    : null;
  const activeSection = activeContext?.section || null;
  const activeLesson = activeContext?.lesson || null;
  const playbackLessonId = activeLesson?.id;
  const playbackKey = enrollmentId && playbackLessonId
    ? `${enrollmentId}:${playbackLessonId}`
    : null;
  const playback = playbackKey ? playbackPositions.current.get(playbackKey) : undefined;

  const saveVideoPosition = React.useCallback((seconds: number) => {
    if (!playbackKey || !enrollmentId || !playbackLessonId) return;

    let progress = playbackPositions.current.get(playbackKey);
    if (!progress) {
      progress = { saved: 0 };
      playbackPositions.current.set(playbackKey, progress);
    }
    const position = progress;
    if (seconds === (position.pending?.seconds ?? position.saved)) return;

    // Keep writes for each lesson in playback order, including backward seeks.
    const save = async () => {
      await updateLessonProgress(enrollmentId, playbackLessonId, { lastPositionSeconds: seconds });
      position.saved = seconds;
    };
    const request = (position.pending ? position.pending.request.then(save) : save())
      .catch(() => {
        // The next playback event can retry a position that could not be saved.
      })
      .finally(() => {
        if (position.pending?.request === request) position.pending = undefined;
      });
    position.pending = { seconds, request };
  }, [enrollmentId, playbackKey, playbackLessonId]);

  const isLessonCompleted = completedLessons.includes(activeLessonId);

  const handleToggleComplete = async () => {
    const targetLessonKey = activeLesson?.id || activeLessonId;
    const currentlyDone = completedLessons.includes(targetLessonKey);
    const nextCompleted = currentlyDone
      ? completedLessons.filter((id) => id !== targetLessonKey)
      : [...completedLessons, targetLessonKey];
    setCompletedLessons(nextCompleted);

    if (courseDetail) {
      const total = Math.max(
        1,
        sections.reduce((sum, s) => sum + (s.lessons?.length || 0), 0),
      );
      setProgressPercent(Math.round((nextCompleted.length / total) * 100));
    }

    if (enrollmentId && isUuid(targetLessonKey)) {
      try {
        await updateLessonProgress(enrollmentId, targetLessonKey, {
          isCompleted: !currentlyDone,
        });
      } catch {
        // Keep optimistic UI if network drops
      }
    }
  };

  const handleSelectLesson = (lessonId: string) => {
    setActiveLessonId(lessonId);
  };

  const pythonCode = `x_rot = torch.view_as_complex(x.reshape(*x.shape[:-1], -1, 2))\nreturn torch.view_as_real(x_rot).flatten(3)`;
  const handleCopyCode = () => {
    navigator.clipboard.writeText(pythonCode);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  const forumLessonId = isUuid(activeLessonId)
    ? activeLessonId
    : SEEDED_DEFAULT_LESSON_ID;
  const currentLessonDetail = lessonDetail?.id === activeLesson?.id ? lessonDetail : null;
  const activeQuiz = currentLessonDetail?.quiz ?? activeLesson?.quiz ?? null;
  const activeMaterials = currentLessonDetail?.materials || [];

  if (isLoading) {
    return (
      <div className="min-h-[calc(100vh-8rem)] bg-[#f8f9ff] flex items-center justify-center">
        <div className="flex items-center gap-2 text-xs text-[#737686]">
          <Loader2 className="h-4 w-4 animate-spin text-[#2563eb]" />
          <span>Loading learning workstation...</span>
        </div>
      </div>
    );
  }

  return (
    <div
      data-component="MyLearningPage"
      className="my-learning__container_01 min-h-[calc(100vh-8rem)] bg-[#f8f9ff] pb-16"
    >
      {/* <div className="my-learning__content_01 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-6"> */}
      <div className="my-learning__content_01 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        <header className="my-learning__header_01 space-y-1.5">
          <div className="my-learning__eyebrow_01 flex items-center gap-2 text-xs font-bold text-[#2563eb] uppercase tracking-wider">
            <BookOpen className="h-4 w-4" />
            <span>Interactive Learning Studio</span>
          </div>
          <h1 className="my-learning__title_01 font-display text-3xl font-extrabold text-[#0b1c30] tracking-tight">
            My Learning Workspace
          </h1>
          <p className="my-learning__desc_01 text-xs text-[#737686] max-w-2xl leading-relaxed">
            Continue your enrolled courses, review lessons, and practice with the grounded AI tutor.
          </p>
        </header>
        {/* Deprecated mock split-screen AI workstation (BUG-005): unified onto live Header ChatDrawer
        {isAiGroundedMode ? (
          <div className="my-learning__ai-workstation_01 flex flex-col lg:flex-row gap-6 items-start transition-all duration-500 ease-out animate-in fade-in-0 slide-in-from-bottom-1">
            <main className="flex-1 w-full lg:w-[62%] space-y-6 transition-all duration-500">
              <GroundedPlayer
                courseTitle={courseDetail?.title}
                sectionTitle={activeSection?.title}
                lessonTitle={activeLesson?.title}
                durationMinutes={activeLesson?.durationMinutes}
                transcript={activeMaterials[0]?.transcript}
                isCompleted={isLessonCompleted}
                onToggleComplete={handleToggleComplete}
              />
            </main>

            <aside className="w-full lg:w-[38%] lg:max-w-[440px] shrink-0 sticky top-20 transition-all duration-500 ease-out animate-in fade-in-0 slide-in-from-right-4">
              <AiGroundedPanel onClose={() => setIsAiGroundedMode(false)} />
            </aside>
          </div>
        ) : (
        */}
          <div className="my-learning__standard-layout_01 flex flex-col lg:flex-row gap-6 items-start transition-all duration-500 ease-out animate-in fade-in-0 slide-in-from-bottom-1">
            <div className="transition-all duration-500 ease-out animate-in fade-in-0 slide-in-from-left-4 w-full lg:w-auto">
              <SyllabusSidebar
                courseTitle={courseDetail?.title}
                sections={courseDetail ? sections : undefined}
                completedLessonIds={completedLessons}
                activeLessonId={activeLesson?.id || activeLessonId}
                onSelectLesson={handleSelectLesson}
                progressPercent={progressPercent}
              />
            </div>

            <main className="my-learning__main-canvas_01 flex-1 w-full space-y-6 transition-all duration-500">
              {/* Top Breadcrumbs & Action Toolbar */}
              <div className="my-learning__toolbar_01 flex flex-wrap items-center justify-between gap-4 rounded-[15px] border border-[#e2e8f0] bg-white px-5 py-3.5 shadow-2xs">
                <div className="flex items-center gap-2 text-xs text-[#434655] min-w-0">
                  {courseDetail && (
                    <Link
                      href={`/courses/${courseDetail.id}`}
                      className="text-[#2563eb] hover:underline inline-flex items-center gap-1 shrink-0"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>{courseDetail.code}</span>
                    </Link>
                  )}
                  <GraduationCap className="h-4 w-4 text-[#2563eb] shrink-0" />
                  <span className="font-semibold text-[#0b1c30] truncate max-w-[160px]">
                    {activeSection?.title || "Module 3"}
                  </span>
                  <span>/</span>
                  <span className="text-[#737686] truncate max-w-[220px]">
                    {activeLesson?.title || "Lesson 3.4: Rotary Positional Embeddings"}
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab("resources")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#e2e8f0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0b1c30] hover:bg-[#f8f9ff] transition-all cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-[#737686]" />
                    <span>Resources</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      /* setIsAiGroundedMode(true); */
                      window.dispatchEvent(new CustomEvent("edupulse:open-ai-drawer"));
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#86f2e4] bg-[#eff4ff] px-3.5 py-1.5 text-xs font-bold text-[#006a61] hover:bg-[#dce9ff] transition-all cursor-pointer active:scale-95 shadow-2xs"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#006a61]" />
                    <span>Ask AI Tutor</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleComplete}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer active:scale-95 shadow-xs ${
                      isLessonCompleted
                        ? "border border-[#86f2e4] bg-[#f0fdfa] text-[#006a61] hover:bg-[#ccfbf1]"
                        : "bg-[#2563eb] text-white hover:bg-[#1d4ed8]"
                    }`}
                  >
                    {isLessonCompleted ? (
                      <>
                        <CheckCheck className="h-3.5 w-3.5 text-[#006a61]" />
                        <span>Completed</span>
                      </>
                    ) : (
                      <>
                        <span>Mark Complete</span>
                        <Check className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Video / Material Player */}
              <LecturePlayer
                key={playbackKey ?? playbackLessonId}
                lessonTitle={activeLesson?.title}
                sectionTitle={activeSection?.title}
                instructorName={courseDetail?.instructor?.fullName}
                durationMinutes={activeLesson?.durationMinutes}
                contentType={activeLesson?.contentType}
                materials={courseDetail ? activeMaterials : undefined}
                resumeSeconds={playback?.pending?.seconds ?? playback?.saved}
                onPositionChange={playbackKey ? saveVideoPosition : undefined}
              />

              {/* Bottom Tabs Header */}
              <div className="my-learning__tabs-header_01 flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] pb-2">
                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setActiveTab("overview")}
                    className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                      activeTab === "overview"
                        ? "bg-[#eff4ff] text-[#2563eb]"
                        : "text-[#434655] hover:text-[#0b1c30] hover:bg-white"
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>Overview</span>
                  </button>

                  {/* Previous conditional hid the full-width Quick Check tab when no timed quiz existed:
                  {activeQuiz && (
                    <button
                      type="button"
                      onClick={() => setActiveTab("quiz")}
                      className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                        activeTab === "quiz"
                          ? "bg-[#2563eb] text-white shadow-xs"
                          : "text-[#434655] hover:text-[#0b1c30] hover:bg-white"
                      }`}
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      <span>Timed Quiz</span>
                    </button>
                  )}
                  */}
                  <button
                    type="button"
                    onClick={() => setActiveTab("quiz")}
                    className={`my-learning__tab-quiz_01 inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                      activeTab === "quiz"
                        ? "bg-[#2563eb] text-white shadow-xs"
                        : "text-[#434655] hover:text-[#0b1c30] hover:bg-white"
                    }`}
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                    <span>{activeQuiz ? "Timed Quiz" : "Quick Check"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab("notes")}
                    className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                      activeTab === "notes"
                        ? "bg-[#eff4ff] text-[#2563eb]"
                        : "text-[#434655] hover:text-[#0b1c30] hover:bg-white"
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Notes</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab("discussion")}
                    className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                      activeTab === "discussion"
                        ? "bg-[#2563eb] text-white shadow-xs"
                        : "text-[#434655] hover:text-[#0b1c30] hover:bg-white"
                    }`}
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>Discussion Forum</span>
                    <span
                      className={`rounded px-1.5 py-0.2 text-[10px] font-bold ${
                        activeTab === "discussion"
                          ? "bg-white/20 text-white"
                          : "bg-blue-100 text-[#2563eb]"
                      }`}
                    >
                      {discussionCount}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab("resources")}
                    className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                      activeTab === "resources"
                        ? "bg-[#eff4ff] text-[#2563eb]"
                        : "text-[#434655] hover:text-[#0b1c30] hover:bg-white"
                    }`}
                  >
                    <FolderDown className="h-3.5 w-3.5" />
                    <span>Resources</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.2 text-[10px] text-slate-700">
                      {courseDetail ? activeMaterials.length : 4}
                    </span>
                  </button>
                </div>

                {/*
                {courseDetail && (
                  <span className="text-[11px] font-mono text-[#737686] pr-1">
                    {courseDetail.code} • {enrollmentId ? "Progress Synced" : "Preview Mode"}
                  </span>
                )}
                */}
              </div>

              {/* Tab Body */}
              {activeTab === "discussion" ? (
                <LessonDiscussionForum
                  lessonId={forumLessonId}
                  currentUser={currentUser}
                  onThreadsCountChange={setDiscussionCount}
                />
              ) : activeTab === "quiz" ? (
                <QuickCheck key={activeQuiz?.id} quiz={activeQuiz} />
              ) : activeTab === "notes" ? (
                <div className="my-learning__notes-card_01 rounded-[15px] border border-[#e2e8f0] bg-white p-6 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-bold text-[#0b1c30]">
                      Personal Study Notes
                    </h3>
                    <span className="text-[11px] text-[#737686]">Saved per lesson locally</span>
                  </div>
                  <textarea
                    rows={6}
                    value={notesDraft}
                    onChange={(e) => {
                      const next = e.target.value;
                      setNotesDraft(next);
                      if (typeof window !== "undefined") {
                        localStorage.setItem(
                          `edupulse_lesson_notes_${activeLessonId}`,
                          next,
                        );
                      }
                    }}
                    placeholder="Write key formulas, questions, or implementation notes for this lesson..."
                    className="w-full rounded-xl border border-[#e2e8f0] bg-[#f8f9ff] p-3.5 text-xs text-[#0b1c30] focus:border-[#2563eb] focus:bg-white focus:outline-none"
                  />
                </div>
              ) : activeTab === "resources" ? (
                <div className="rounded-[15px] border border-[#e2e8f0] bg-white p-6 shadow-xs space-y-4">
                  <h3 className="font-display text-base font-bold text-[#0b1c30]">
                    {courseDetail ? "Lesson Materials & Links" : "Verified Lesson Resources & Citations"}
                  </h3>
                  {courseDetail ? (
                    activeMaterials.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                        {activeMaterials.map((mat) => (
                          <div
                            key={mat.id}
                            className="flex flex-col justify-between p-4 rounded-xl border border-[#e2e8f0] bg-[#f8f9ff] text-xs space-y-2"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold uppercase text-[10px] text-[#2563eb] bg-[#eff4ff] px-2 py-0.5 rounded">
                                {mat.type}
                              </span>
                              {/* Previous: {mat.fileUrl.startsWith("http") && ( */}
                              {mat.fileUrl && /^(https?:\/\/|\/(?!\/))/i.test(mat.fileUrl) && (
                                <a
                                  href={resolveMaterialUrl(mat.fileUrl)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-semibold text-[#2563eb] hover:underline"
                                >
                                  <span>Open</span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                            <p className="font-mono text-[11px] text-[#0b1c30] break-all">
                              {mat.fileUrl}
                            </p>
                            {mat.transcript && (
                              <p className="text-[11px] text-[#434655] line-clamp-3">
                                {mat.transcript}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[#737686]">
                        No external materials attached to this lesson yet. Check the Overview or Quiz tabs.
                      </p>
                    )
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                      <a
                        href="https://arxiv.org/abs/2104.09864"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between p-3.5 rounded-xl border border-[#e2e8f0] hover:border-[#2563eb] hover:bg-[#eff4ff]/40 transition-all text-xs"
                      >
                        <span className="font-semibold text-[#0b1c30]">
                          RoFormer Paper (Su et al. 2021)
                        </span>
                        <span className="text-[#2563eb]">PDF &rarr;</span>
                      </a>
                    </div>
                  )}
                </div>
              ) : (
                <div className="my-learning__tab-body_01 grid grid-cols-1 lg:grid-cols-3 gap-6 pt-2">
                  <div className="lg:col-span-2 space-y-5 rounded-[15px] border border-[#e2e8f0] bg-white p-6 shadow-xs">
                    {courseDetail ? (
                      <div className="space-y-3">
                        <h3 className="font-display text-lg font-bold text-[#0b1c30]">
                          {activeLesson?.title || courseDetail.title}
                        </h3>
                        <p className="text-xs text-[#434655] leading-relaxed">
                          {activeMaterials[0]?.transcript ||
                            courseDetail.description ||
                            "Follow the lesson content above, review materials, and complete any associated timed quiz."}
                        </p>
                        <div className="flex flex-wrap gap-2 pt-2">
                          <Link
                            href={ROUTES.ASSIGNMENTS}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#dce9ff] bg-[#eff4ff] px-3 py-1.5 text-xs font-bold text-[#2563eb] hover:bg-[#dbeafe]"
                          >
                            <span>Open Course Assignments</span>
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="space-y-2">
                          <h3 className="font-display text-lg font-bold text-[#0b1c30]">
                            Geometric Foundations of RoPE
                          </h3>
                          <p className="text-xs text-[#434655] leading-relaxed">
                            Rotary Positional Embeddings incorporate relative token positions by applying orthogonal rotations to Query and Key vectors in 2D block-diagonal spaces.
                          </p>
                        </div>

                        <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0f172a] shadow-inner">
                          <div className="flex items-center justify-between border-b border-slate-800 bg-[#0b1c30] px-4 py-2 text-[11px] text-slate-400">
                            <span className="font-mono text-teal-400">rope_kernel.py</span>
                            <button
                              type="button"
                              onClick={handleCopyCode}
                              className="flex items-center gap-1 text-[10px] text-slate-300 hover:text-white transition-colors cursor-pointer"
                            >
                              {isCopied ? (
                                <>
                                  <CheckCheck className="h-3 w-3 text-teal-400" />
                                  <span className="text-teal-400">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>
                          <pre className="p-4 font-mono text-xs text-slate-200 leading-relaxed overflow-x-auto">
                            <code>{pythonCode}</code>
                          </pre>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="lg:col-span-1 rounded-[15px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
                    <QuickCheck key={activeQuiz?.id} quiz={activeQuiz} />
                  </div>
                </div>
              )}
            </main>
          </div>
        {/* )} */}
      </div>
    </div>
  );
}
