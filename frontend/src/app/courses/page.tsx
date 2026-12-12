"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { CourseCard, type CourseCardData } from "@/components/course/course-card";
import { getCourses } from "@/lib/api/courses";
import { extractAuthUser, getCurrentUser } from "@/lib/api/auth";
import { getMyEnrollments } from "@/lib/api/enrollments";
import {
  isStudentSessionRole,
  normalizeCourseCardFromApi,
} from "@/lib/learner-adapters";
import { Search, SlidersHorizontal, BookOpen, Loader2 } from "lucide-react";

const CATALOG_COURSES: (CourseCardData & { level: "Beginner" | "Intermediate" | "Advanced" })[] = [
  {
    id: "advanced-llm-rag",
    title: "Advanced LLM Engineering & RAG",
    description: "End-to-end vector embeddings, retrieval chunking, and grounded synthesis pipelines.",
    instructor: "Dr. Elena Rostova",
    lessonsCount: 18,
    rating: 4.9,
    category: "AI & Machine Learning",
    level: "Advanced",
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
    level: "Intermediate",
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
    level: "Advanced",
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
    level: "Intermediate",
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
    level: "Beginner",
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
    level: "Intermediate",
    isEnrolled: false,
    thumbnailSvgType: "rust",
  },
];

const DEFAULT_CATEGORIES = [
  "All",
  "AI & Machine Learning",
  "Systems & Architecture",
  "Cloud & DevOps",
];

const LEVELS = ["All Levels", "Beginner", "Intermediate", "Advanced"];

function CoursesCatalogContent() {
  const searchParams = useSearchParams();
  const initialSearch = searchParams.get("search") || "";

  /*
  const [courses, setCourses] = React.useState<
    (CourseCardData & { level?: string })[]
  >(CATALOG_COURSES);
  const [dataMode, setDataMode] = React.useState<"live" | "demo">("demo");
  */
  const [courses, setCourses] = React.useState<
    (CourseCardData & { level?: string })[]
  >([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [dataMode, setDataMode] = React.useState<"live" | "demo">("live");
  const [selectedCategory, setSelectedCategory] = React.useState("All");
  const [selectedLevel, setSelectedLevel] = React.useState("All Levels");
  const [searchQuery, setSearchQuery] = React.useState(initialSearch);

  React.useEffect(() => {
    const paramSearch = searchParams.get("search") || "";
    if (paramSearch) {
      setSearchQuery(paramSearch);
    }
  }, [searchParams]);

  React.useEffect(() => {
    let active = true;

    async function loadCatalog() {
      try {
        const [coursesRes, userRes] = await Promise.all([
          getCourses({ limit: 50, isPublished: true }),
          getCurrentUser().catch(() => null),
        ]);
        if (!active) return;

        const currentUser = userRes ? extractAuthUser(userRes) : null;
        let enrolledIds = new Set<string>();
        if (currentUser && isStudentSessionRole(currentUser.role)) {
          try {
            const enrollmentsRes = await getMyEnrollments();
            if (!active) return;
            enrolledIds = new Set(
              (enrollmentsRes.data || []).map((e) => e.course.id),
            );
          } catch {
            // Keep catalog loading cleanly without enrollment markers
          }
        }

        if (Array.isArray(coursesRes.data) && coursesRes.data.length > 0) {
          setCourses(
            coursesRes.data.map((course) =>
              normalizeCourseCardFromApi(course, enrolledIds),
            ),
          );
          setDataMode("live");
        } else {
          setCourses(CATALOG_COURSES);
          setDataMode("demo");
        }
      } catch {
        // Fallback to static CATALOG_COURSES when backend is unreachable
        if (active) {
          setCourses(CATALOG_COURSES);
          setDataMode("demo");
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }

    loadCatalog();
    return () => {
      active = false;
    };
  }, []);

  const categories = React.useMemo(() => {
    const unique = Array.from(new Set(courses.map((c) => c.category))).filter(Boolean);
    return unique.length > 0 ? ["All", ...unique] : DEFAULT_CATEGORIES;
  }, [courses]);

  const filteredCourses = React.useMemo(() => {
    return courses.filter((course) => {
      const matchCategory =
        selectedCategory === "All" || course.category === selectedCategory;
      const matchLevel =
        selectedLevel === "All Levels" || course.level === selectedLevel;
      const query = searchQuery.toLowerCase().trim();
      const matchQuery =
        !query ||
        course.title.toLowerCase().includes(query) ||
        course.description.toLowerCase().includes(query) ||
        course.instructor.toLowerCase().includes(query) ||
        (course.code || "").toLowerCase().includes(query);

      return matchCategory && matchLevel && matchQuery;
    });
  }, [courses, selectedCategory, selectedLevel, searchQuery]);

  return (
    <div
      data-component="CoursesCatalogPage"
      className="courses-catalog__container_01 min-h-[calc(100vh-8rem)] bg-[#f8f9ff] pb-16"
    >
      <div className="courses-catalog__content_01 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-8 space-y-8">
        {/* 1. Header Banner */}
        <div className="courses-catalog__header_01 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#2563eb] uppercase tracking-wider">
            <BookOpen className="h-4 w-4" />
            <span>Academic &amp; Systems Catalog</span>
            {!isLoading && dataMode === "demo" && (
              <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-800 normal-case">
                Demo Mode
              </span>
            )}
          </div>
          {/*
          <h1 className="courses-catalog__title_01 font-display text-3xl sm:text-4xl font-extrabold text-[#0b1c30] tracking-tight">
          */}
          <h1 className="courses-catalog__title_01 font-display text-3xl font-extrabold text-[#0b1c30] tracking-tight">
            Verified Engineering Curricula
          </h1>
          {/*
          <p className="courses-catalog__desc_01 text-sm text-[#434655] max-w-2xl leading-relaxed">
          */}
          <p className="courses-catalog__desc_01 text-xs text-[#737686] max-w-2xl leading-relaxed">
            Explore rigorous courses across software engineering, cloud security, RAG pipelines,
            and high-performance systems computing.
          </p>
        </div>

        {/* 2. Search & Filter Bar */}
        <div className="courses-catalog__filter-bar_01 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 p-4 rounded-[15px] bg-white border border-[#e2e8f0] shadow-xs">
          {/* Search Box */}
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#737686] pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by keyword, course code, instructor..."
              className="w-full h-10.5 rounded-lg border border-[#e2e8f0] bg-[#f8f9ff] pl-10 pr-4 text-xs text-[#0b1c30] placeholder:text-[#737686] focus:border-[#2563eb] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 transition-all"
            />
          </div>

          {/* Level Dropdown & Counter */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-[#737686]" />
              <select
                value={selectedLevel}
                onChange={(e) => setSelectedLevel(e.target.value)}
                className="h-10.5 rounded-lg border border-[#e2e8f0] bg-[#f8f9ff] px-3 text-xs font-semibold text-[#0b1c30] focus:border-[#2563eb] focus:outline-none cursor-pointer"
              >
                {LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </select>
            </div>
            <span className="text-xs text-[#737686] whitespace-nowrap pl-2 border-l border-[#e2e8f0]">
              Showing <strong className="text-[#0b1c30]">{filteredCourses.length}</strong> courses
            </span>
          </div>
        </div>

        {/* 3. Category Pills */}
        <div className="courses-catalog__categories_01 flex flex-wrap gap-2">
          {categories.map((category) => {
            const isActive = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`courses-catalog__pill_01 rounded-full px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
                  isActive
                    ? "bg-[#2563eb] text-white shadow-xs"
                    : "border border-[#e2e8f0] bg-white text-[#434655] hover:border-[#cbdbf5] hover:text-[#0b1c30]"
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>

        {/* 4. Course Cards Grid */}
        {isLoading ? (
          <div className="courses-catalog__loading_01 flex min-h-[260px] items-center justify-center rounded-[15px] border border-[#e2e8f0] bg-white">
            <div className="flex items-center gap-2 text-xs text-[#737686]">
              <Loader2 className="h-4 w-4 animate-spin text-[#2563eb]" />
              <span>Loading course catalog...</span>
            </div>
          </div>
        ) : filteredCourses.length > 0 ? (
          <div className="courses-catalog__grid_01 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredCourses.map((course) => (
              <CourseCard key={course.id} course={course} />
            ))}
          </div>
        ) : (
          <div className="courses-catalog__empty_01 rounded-[15px] border border-dashed border-[#cbdbf5] bg-white p-12 text-center space-y-3">
            <div className="mx-auto h-12 w-12 rounded-full bg-[#eff4ff] flex items-center justify-center text-[#2563eb]">
              <Search className="h-6 w-6" />
            </div>
            <h3 className="font-display font-bold text-base text-[#0b1c30]">
              No matching courses found
            </h3>
            <p className="text-xs text-[#737686] max-w-sm mx-auto">
              Try adjusting your keyword search or changing the selected category and level filters.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory("All");
                setSelectedLevel("All Levels");
                setSearchQuery("");
              }}
              className="text-xs font-bold text-[#2563eb] hover:underline cursor-pointer"
            >
              Reset all filters
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function CoursesPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-[calc(100vh-8rem)] bg-[#f8f9ff] p-12 text-center text-xs text-[#737686]">
          Loading course catalog...
        </div>
      }
    >
      <CoursesCatalogContent />
    </React.Suspense>
  );
}
