"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { HeroBanner } from "@/components/dashboard/hero-banner";
import { VerificationBanner } from "@/components/dashboard/verification-banner";
import { CourseCard, type CourseCardData } from "@/components/course/course-card";
import { ChevronDown, GitFork, Loader2 } from "lucide-react";
import { ROUTES } from "@/lib/constants";
import { getCourses } from "@/lib/api/courses";
import { extractAuthUser, getCurrentUser } from "@/lib/api/auth";
import { getCourseProgress, getMyEnrollments } from "@/lib/api/enrollments";
import {
  buildHeroBannerFromEnrollment,
  type HeroBannerState,
  isStudentSessionRole,
  normalizeCourseCardFromApi,
} from "@/lib/learner-adapters";

const INITIAL_COURSES: CourseCardData[] = [
  {
    id: "advanced-llm-rag",
    title: "Advanced LLM Engineering & RAG",
    description: "End-to-end vector embeddings, retrieval chunking, and grounded synthesis pipelines.",
    instructor: "Dr. Elena Rostova",
    lessonsCount: 18,
    rating: 4.9,
    category: "AI & Machine Learning",
    isEnrolled: true,
    thumbnailSvgType: "rag",
  },
  {
    id: "distributed-systems",
    title: "Distributed Systems & Event Streams",
    description: "Build fault-tolerant Raft consensus and high-throughput transactional event brokers.",
    instructor: "Marcus Vance",
    lessonsCount: 24,
    rating: 4.8,
    category: "Systems & Architecture",
    isEnrolled: false,
    thumbnailSvgType: "distributed",
  },
  {
    id: "autonomous-multi-agent",
    title: "Autonomous Multi-Agent Systems",
    description: "Coordinating agent teams, memory, tool invocation, and hierarchical state graphs.",
    instructor: "Sarah Chen",
    lessonsCount: 12,
    rating: 4.9,
    category: "AI & Machine Learning",
    isEnrolled: false,
    thumbnailSvgType: "agents",
  },
  {
    id: "production-k8s-ebpf",
    title: "Production Kubernetes & eBPF",
    description: "Kernel observability, Cilium networking, and cloud multi-cluster mesh governance.",
    instructor: "Alex Rivera",
    lessonsCount: 16,
    rating: 4.7,
    category: "Cloud & DevOps",
    isEnrolled: false,
    thumbnailSvgType: "k8s",
  },
  {
    id: "vector-databases",
    title: "Vector Databases & Similarity Search",
    description: "HNSW indexing, sparse-dense hybrid retrieval, and hardware-accelerated quantizations.",
    instructor: "David K.",
    lessonsCount: 10,
    rating: 4.8,
    category: "AI & Machine Learning",
    isEnrolled: false,
    thumbnailSvgType: "vector",
  },
  {
    id: "modern-rust-systems",
    title: "Modern Rust for Systems Computing",
    description: "Ownership, lock-free concurrency, and WebAssembly runtime integration.",
    instructor: "Linus K.",
    lessonsCount: 28,
    rating: 4.9,
    category: "Systems & Architecture",
    isEnrolled: false,
    thumbnailSvgType: "rust",
  },
];

const CATEGORIES = [
  "All",
  "AI & Machine Learning",
  "Systems & Architecture",
  "Cloud & DevOps",
];

const DEMO_HERO_STATE: HeroBannerState = {
  courseId: "deep-learning-transformers",
  courseTitle: "Deep Learning & Transformer Architectures",
  moduleSubtitle: "Module 3: Multi-Head Attention Mechanisms & Rotary Embeddings",
  currentLesson: 4,
  totalLessons: 12,
  progressPercent: 68,
};

type SortMode = "relevant" | "enrolled" | "title";

export default function LearnerDashboardPage() {
  const router = useRouter();
  const [courses, setCourses] = React.useState<CourseCardData[]>(INITIAL_COURSES);
  const [heroState, setHeroState] = React.useState<HeroBannerState>(DEMO_HERO_STATE);
  const [dataMode, setDataMode] = React.useState<"live" | "demo">("demo");
  const [selectedCategory, setSelectedCategory] = React.useState("All");
  const [sortMode, setSortMode] = React.useState<SortMode>("relevant");
  const [isAuthChecking, setIsAuthChecking] = React.useState(true);
  const [isDataLoading, setIsDataLoading] = React.useState(true);

  // Prototype & server-session role guard: keep Instructor/Admin isolated from Learner flow
  React.useEffect(() => {
    let active = true;

    async function verifyHomePortal() {
      const savedRole =
        typeof window !== "undefined" ? localStorage.getItem("edupulse_role") : null;

      try {
        const res = await getCurrentUser();
        const user = extractAuthUser(res);
        if (!active) return;

        if (user?.role === "instructor") {
          if (typeof window !== "undefined") {
            localStorage.setItem("edupulse_role", "instructor");
          }
          router.replace(ROUTES.INSTRUCTOR.OVERVIEW);
          return;
        }
        if (user?.role === "admin") {
          if (typeof window !== "undefined") {
            localStorage.setItem("edupulse_role", "admin");
          }
          router.replace(ROUTES.ADMIN.OVERVIEW);
          return;
        }
        if (user?.role === "student") {
          if (typeof window !== "undefined") {
            localStorage.setItem("edupulse_role", "learner");
          }
          setIsAuthChecking(false);
          return;
        }
      } catch {
        // Guest or offline demo mode falls back cleanly to local role gate
      }

      if (!active) return;
      if (!savedRole) {
        router.replace(ROUTES.PORTAL);
        return;
      }
      if (savedRole === "instructor") {
        router.replace(ROUTES.INSTRUCTOR.OVERVIEW);
        return;
      }
      if (savedRole === "admin") {
        router.replace(ROUTES.ADMIN.OVERVIEW);
        return;
      }
      setIsAuthChecking(false);
    }

    verifyHomePortal();
    return () => {
      active = false;
    };
  }, [router]);

  // Load real courses + student enrollment progress (hybrid fallback to INITIAL_COURSES)
  React.useEffect(() => {
    if (isAuthChecking) return;
    let active = true;

    async function loadDashboardData() {
      try {
        const [coursesRes, userRes] = await Promise.all([
          getCourses({ limit: 12, isPublished: true }),
          getCurrentUser().catch(() => null),
        ]);
        if (!active) return;

        const currentUser = userRes ? extractAuthUser(userRes) : null;
        let enrolledIds = new Set<string>();

        if (currentUser && isStudentSessionRole(currentUser.role)) {
          try {
            const enrollmentsRes = await getMyEnrollments();
            if (!active) return;
            const enrollments = enrollmentsRes.data || [];
            enrolledIds = new Set(enrollments.map((item) => item.course.id));

            if (enrollments.length > 0) {
              const primaryEnrollment = enrollments[0];
              const progressRes = await getCourseProgress(primaryEnrollment.course.id).catch(
                () => null,
              );
              if (active) {
                setHeroState(
                  buildHeroBannerFromEnrollment(
                    primaryEnrollment,
                    progressRes?.data ?? null,
                  ),
                );
              }
            }
          } catch {
            // Keep catalog loading cleanly if enrollments endpoint returns 401/403
          }
        }

        if (Array.isArray(coursesRes.data) && coursesRes.data.length > 0) {
          setCourses(
            coursesRes.data.map((course) =>
              normalizeCourseCardFromApi(course, enrolledIds),
            ),
          );
          setDataMode("live");

          if (enrolledIds.size === 0) {
            const firstCourse = coursesRes.data[0];
            setHeroState({
              courseId: firstCourse.id,
              courseTitle: firstCourse.title,
              moduleSubtitle: `${firstCourse.code} — ${firstCourse.category}`,
              currentLesson: 1,
              totalLessons: Math.max(1, firstCourse.lessonsCount || 1),
              progressPercent: 0,
            });
          }
        }
      } catch {
        // Keep demo fallback courses intact when backend is unavailable
      } finally {
        if (active) setIsDataLoading(false);
      }
    }

    loadDashboardData();
    return () => {
      active = false;
    };
  }, [isAuthChecking]);

  const categories = React.useMemo(() => {
    const unique = Array.from(new Set(courses.map((c) => c.category))).filter(Boolean);
    return unique.length > 0 ? ["All", ...unique] : CATEGORIES;
  }, [courses]);

  const filteredCourses = React.useMemo(() => {
    const subset =
      selectedCategory === "All"
        ? [...courses]
        : courses.filter((c) => c.category === selectedCategory);

    if (sortMode === "enrolled") {
      subset.sort((a, b) => (b.enrollmentCount ?? 0) - (a.enrollmentCount ?? 0));
    } else if (sortMode === "title") {
      subset.sort((a, b) => a.title.localeCompare(b.title));
    }
    return subset;
  }, [courses, selectedCategory, sortMode]);

  const cycleSortMode = () => {
    setSortMode((prev) =>
      prev === "relevant" ? "enrolled" : prev === "enrolled" ? "title" : "relevant",
    );
  };

  /* if (isAuthChecking) { */
  if (isAuthChecking || isDataLoading) {
    return (
      <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center bg-[#f8f9ff]">
        <div className="flex items-center gap-2 text-xs text-[#737686]">
          <Loader2 className="h-4 w-4 animate-spin text-[#2563eb]" />
          <span>Entering EduPulse workspace...</span>
        </div>
      </div>
    );
  }

  const sortLabel =
    sortMode === "relevant"
      ? "Most Relevant"
      : sortMode === "enrolled"
      ? "Most Enrolled"
      : "Title A-Z";

  return (
    <div
      data-component="LearnerDashboard"
      className="learner-dashboard__container_01 min-h-screen bg-[#f8f9ff] pb-16"
    >
      <div className="learner-dashboard__content_01 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-6 space-y-8">
        {/* 1. Hero Active In-Progress Banner */}
        <HeroBanner
          courseId={heroState.courseId}
          courseTitle={heroState.courseTitle}
          moduleSubtitle={heroState.moduleSubtitle}
          currentLesson={heroState.currentLesson}
          totalLessons={heroState.totalLessons}
          progressPercent={heroState.progressPercent}
          resumeHref={
            heroState.resumeLessonId && heroState.courseId
              ? `${ROUTES.LEARN(heroState.courseId)}?lessonId=${heroState.resumeLessonId}`
              : undefined
          }
        />

        {/* 2. Filter & Sort Bar */}
        <div className="learner-dashboard__filter-bar_01 flex flex-wrap items-center justify-between gap-4 pt-2">
          {/* Categories Pill List */}
          <div className="learner-dashboard__categories_01 flex flex-wrap items-center gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`learner-dashboard__category-btn_01 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  selectedCategory === cat
                    ? "bg-[#2563eb] text-white shadow-xs font-bold"
                    : "bg-white text-[#434655] border border-[#e2e8f0] hover:border-[#2563eb] hover:text-[#0b1c30]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Sort By Dropdown Button */}
          <div className="learner-dashboard__sort_01 flex items-center gap-2">
            {dataMode === "demo" && (
              <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800">
                Demo Mode
              </span>
            )}
            <span className="text-xs font-bold uppercase tracking-wider text-[#737686]">
              Sort By:
            </span>
            <button
              type="button"
              onClick={cycleSortMode}
              className="learner-dashboard__sort-btn_01 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#e2e8f0] bg-white text-xs font-semibold text-[#0b1c30] hover:bg-[#f8f9ff] transition-colors cursor-pointer"
            >
              <span>{sortLabel}</span>
              <ChevronDown className="h-3.5 w-3.5 text-[#737686]" />
            </button>
          </div>
        </div>

        {/* 3. Course Card Grid */}
        <div className="learner-dashboard__grid_01 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCourses.map((course) => (
            <CourseCard key={course.id} course={course} />
          ))}
        </div>

        {/* 4. Verified Academic Certification Banner */}
        <VerificationBanner />
      </div>
    </div>
  );
}
