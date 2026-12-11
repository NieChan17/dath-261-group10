// Unit tests for Learner Portal adapters and API client contracts (courses, quizzes, sandbox, assignments, forgot-password).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const srcRoot = path.resolve(__dirname, "../src");
const originalResolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith("@/")) {
    const mapped = path.join(srcRoot, request.slice(2));
    return originalResolveFilename.call(this, mapped, parent, isMain, options);
  }
  return originalResolveFilename.call(this, request, parent, isMain, options);
};

require.extensions[".ts"] = (module, filename) =>
  module._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
      },
    }).outputText,
    filename,
  );

const {
  isUuid,
  pickThumbnailSvgType,
  normalizeCourseCardFromApi,
  getUserInitials,
  buildHeroBannerFromEnrollment,
  isStudentSessionRole,
  resolveHeaderWorkspace,
} = require("../src/lib/learner-adapters.ts");
const {
  getCourses,
  getCourseById,
  getLessonById,
} = require("../src/lib/api/courses.ts");
const {
  getQuizDetail,
  startQuiz,
  submitQuiz,
  getMyQuizSubmissions,
} = require("../src/lib/api/quizzes.ts");
const {
  getSandboxHealth,
  getSandboxProblems,
  getSandboxProblem,
  runSandboxCode,
  submitSandboxCode,
  getMySandboxSubmissions,
} = require("../src/lib/api/sandbox.ts");
const {
  getAssignmentsList,
  getAssignmentDetail,
  submitAssignmentFile,
  getMyAssignmentSubmission,
} = require("../src/lib/api/assignments.ts");
const {
  forgotPassword,
  resetPassword,
} = require("../src/lib/api/auth.ts");
const { ApiError } = require("../src/lib/api.ts");
const { updateLessonProgress } = require("../src/lib/api/enrollments.ts");

const tasks = [];
function test(name, fn) {
  tasks.push({ name, fn });
}

test("learner-adapters: normalizes backend course without faking rating", () => {
  const card = normalizeCourseCardFromApi(
    {
      id: "c0300100-0000-0000-0000-000000000001",
      code: "CO3001",
      title: "Cloud-Native Microservices",
      description: null,
      thumbnailUrl: null,
      category: "Cloud & DevOps",
      level: "Intermediate",
      isPublished: true,
      instructor: { id: "inst-1", fullName: "Dr. Minh Nguyen" },
      sectionsCount: 2,
      lessonsCount: 4,
      enrollmentCount: 28,
    },
    new Set(["c0300100-0000-0000-0000-000000000001"]),
  );

  assert.equal(card.code, "CO3001");
  assert.equal(card.rating, null);
  assert.equal(card.isEnrolled, true);
  assert.equal(card.enrollmentCount, 28);
  assert.equal(card.thumbnailSvgType, "k8s");
  assert.equal(pickThumbnailSvgType("AI", "CS4010"), "rag");
  assert.equal(isUuid(card.id), true);
  assert.equal(isUuid("advanced-llm-rag"), false);
});

test("learner-adapters: derives initials, student role guard, and hero banner state", () => {
  assert.equal(getUserInitials("An Le", "an@hcmut.edu.vn"), "AL");
  assert.equal(getUserInitials(null, "student@edupulse.edu"), "ST");
  assert.equal(getUserInitials(null, null), "EP");
  assert.equal(isStudentSessionRole("student"), true);
  assert.equal(isStudentSessionRole("instructor"), false);

  assert.equal(resolveHeaderWorkspace("/profile", "instructor"), "instructor");
  assert.equal(resolveHeaderWorkspace("/profile", "admin"), "admin");
  assert.equal(resolveHeaderWorkspace("/profile", "student"), "learner");
  assert.equal(resolveHeaderWorkspace("/portal", "instructor"), "portal");
  assert.equal(resolveHeaderWorkspace("/instructor/courses", "learner"), "instructor");

  const hero = buildHeroBannerFromEnrollment(
    {
      id: "enr-1",
      status: "active",
      enrolledAt: "2026-10-01",
      lastActivityAt: null,
      course: {
        id: "c0300100-0000-0000-0000-000000000001",
        code: "CO3001",
        title: "Cloud-Native Microservices",
        description: "Desc",
        thumbnailUrl: null,
        category: "Cloud & DevOps",
        level: "Intermediate",
        instructor: { id: "inst-1", fullName: "Dr. Minh" },
      },
      progress: { totalLessons: 4, completedLessons: 1, percentage: 25 },
    },
    {
      enrollment: { id: "enr-1", status: "active", enrolledAt: "2026-10-01" },
      summary: { totalLessons: 4, completedLessons: 2, percentage: 50 },
      resumeLesson: {
        lessonId: "b0300103-0000-0000-0000-000000000003",
        sectionId: "a0300101-0000-0000-0000-000000000001",
        title: "Zero-Trust JWT Boundaries",
        lastPositionSeconds: 120,
      },
      lessons: [],
    },
  );

  assert.equal(hero.progressPercent, 50);
  assert.equal(hero.currentLesson, 3);
  assert.equal(hero.totalLessons, 4);
  assert.equal(hero.resumeLessonId, "b0300103-0000-0000-0000-000000000003");
  assert.match(hero.moduleSubtitle, /Zero-Trust JWT Boundaries/);
});

test("API clients (courses, quizzes, sandbox, assignments, auth forgot) dispatch expected HTTP requests", async () => {
  const originalFetch = global.fetch;
  const calls = [];

  global.fetch = async (url, options = {}) => {
    calls.push({
      url: String(url),
      method: options.method || "GET",
      body: options.body,
      headers: options.headers || {},
    });

    if (String(url).includes("/v1/sandbox/run")) {
      return new Response(
        JSON.stringify({ success: false, message: "Docker daemon is not running" }),
        { status: 503, statusText: "Service Unavailable" },
      );
    }

    return new Response(
      JSON.stringify({ success: true, data: [], expiresInMinutes: 15 }),
      { status: 200, statusText: "OK" },
    );
  };

  try {
    await getCourses({ page: 1, limit: 12, search: "CO3001", category: "All" });
    assert.match(calls[0].url, /\/v1\/courses\?page=1&limit=12&search=CO3001$/);

    await getCourseById("c0300100-0000-0000-0000-000000000001");
    assert.match(calls[1].url, /\/v1\/courses\/c0300100-0000-0000-0000-000000000001$/);

    await getLessonById("b0300101-0000-0000-0000-000000000001");
    assert.match(calls[2].url, /\/v1\/lessons\/b0300101-0000-0000-0000-000000000001$/);

    await getQuizDetail("c0300104-0000-0000-0000-000000000001");
    await startQuiz("c0300104-0000-0000-0000-000000000001");
    await submitQuiz("c0300104-0000-0000-0000-000000000001", {
      answersMap: { q1: "A" },
    });
    await getMyQuizSubmissions("c0300104-0000-0000-0000-000000000001");
    assert.equal(calls[4].method, "POST");
    assert.match(calls[5].url, /\/v1\/quizzes\/c0300104-0000-0000-0000-000000000001\/submit$/);

    await getSandboxHealth();
    await getSandboxProblems();
    await getSandboxProblem("asg-4");
    await submitSandboxCode({ problemId: "asg-4", code: "def can_partition(nums): return True" });
    await getMySandboxSubmissions("asg-4");
    assert.match(calls[9].url, /\/v1\/sandbox\/problems\/asg-4$/);
    assert.equal(calls[10].method, "POST");
    assert.match(calls[11].url, /\/v1\/sandbox\/problems\/asg-4\/my-submissions$/);

    await getAssignmentsList();
    await getAssignmentDetail("c0310305-0000-0000-0000-000000000001");
    await getMyAssignmentSubmission("c0310305-0000-0000-0000-000000000001");
    await submitAssignmentFile("c0310305-0000-0000-0000-000000000001", {
      fileUrl: "https://example.com/design.zip",
      notes: "Architecture zip",
    });
    assert.match(calls[12].url, /\/v1\/assignments$/);
    assert.match(calls[15].body, /design\.zip/);

    await forgotPassword("student@edupulse.hcmut.edu.vn");
    await resetPassword({ token: "tok123", newPassword: "NewStrong@123" });
    assert.match(calls[16].url, /\/v1\/auth\/forgot-password$/);
    assert.match(calls[17].url, /\/v1\/auth\/reset-password$/);

    await assert.rejects(
      () => runSandboxCode({ problemId: "asg-4", code: "print(1)" }),
      (err) => err instanceof ApiError && err.status === 503,
    );
  } finally {
    global.fetch = originalFetch;
  }
});

test("video lessons accept the backend material shape and save position independently of completion", async () => {
  const originalFetch = global.fetch;
  const media = {
    id: "material-1",
    type: "video",
    fileUrl: "https://example.com/lesson.mp4",
    durationSeconds: 480,
  };
  try {
    global.fetch = async () => new Response(JSON.stringify({ success: true, data: { materials: [media] } }));
    const lesson = await getLessonById("lesson-1");
    assert.deepEqual(lesson.data.materials, [{ ...media, transcript: null }]);

    global.fetch = async (url, options) => {
      assert.match(url, /\/v1\/enrollments\/enrollment-1\/lessons\/lesson-1\/progress$/);
      assert.equal(options.method, "PATCH");
      assert.equal(options.keepalive, true);
      assert.deepEqual(JSON.parse(options.body), { lastPositionSeconds: 125 });
      return new Response(JSON.stringify({ success: true }));
    };
    await updateLessonProgress("enrollment-1", "lesson-1", { lastPositionSeconds: 125 });
  } finally {
    global.fetch = originalFetch;
  }
});

(async () => {
  let count = 0;
  for (const item of tasks) {
    await item.fn();
    count++;
    console.log(`PASS ${item.name}`);
  }
  console.log(`All ${count} Learner Portal integration test suites passed.`);
})();
