// Unit tests for M5 frontend adapters, validation guards, tree mutations, and mocked API client calls.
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
  SEEDED_DEFAULT_LESSON_ID,
  normalizeThreadMutation,
  normalizeCommentMutation,
  mapApiThreadToUi,
  mapFilterToApiSortBy,
  validateThreadDraft,
  validateCommentDraft,
  appendReplyToTree,
  updateReplyInTree,
  removeReplyFromTree,
  REPORT_REASON_OPTIONS,
  isValidAbuseReason,
  mapApiReportStatusToUi,
  normalizeReportMutation,
  getNotificationHref,
} = require("../src/lib/m5-adapters.ts");

const {
  getLessonThreads,
  createLessonThread,
  toggleThreadVote,
  createComment,
  toggleEndorseComment,
} = require("../src/lib/api/discussions.ts");

const {
  getMyNotifications,
  getUnreadNotificationsCount,
  markNotificationAsRead,
} = require("../src/lib/api/notifications.ts");

const {
  createAbuseReport,
  getAllReports,
  resolveAbuseReport,
} = require("../src/lib/api/reports.ts");

const { ApiError } = require("../src/lib/api.ts");

const tasks = [];

function test(name, fn) {
  tasks.push({ name, fn });
}

test("isUuid accepts v4 and seeded UUIDs while rejecting mock IDs", () => {
  assert.equal(isUuid(SEEDED_DEFAULT_LESSON_ID), true);
  assert.equal(isUuid("3fa85f64-5717-4562-b3fc-2c963f66afa6"), true);
  assert.equal(isUuid("70300101-0000-0000-0000-000000000001"), true);
  assert.equal(isUuid("thread-1"), false);
  assert.equal(isUuid("rep-1-1"), false);
  assert.equal(isUuid("report-1"), false);
  assert.equal(isUuid(""), false);
  assert.equal(isUuid(null), false);
});

test("normalizeThreadMutation handles snake_case DB Returning rows", () => {
  const normalized = normalizeThreadMutation(
    {
      id: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
      lesson_id: SEEDED_DEFAULT_LESSON_ID,
      title: "How does RoPE handle extrapolation?",
      content: "Looking at NTK-aware scaling beyond 4k tokens...",
      is_pinned: true,
      is_locked: false,
      is_resolved: false,
      view_count: 12,
      upvotes: 3,
      created_at: "2026-12-01T10:00:00.000Z",
      updated_at: "2026-12-01T10:00:00.000Z",
      author: {
        id: "30000000-0000-0000-0000-000000000001",
        fullName: "An Le",
        email: "student@edupulse.hcmut.edu.vn",
        role: "student",
      },
    },
  );
  assert.equal(normalized.lessonId, SEEDED_DEFAULT_LESSON_ID);
  assert.equal(normalized.isPinned, true);
  assert.equal(normalized.isLocked, false);
  assert.equal(normalized.viewCount, 12);
  assert.equal(normalized.createdAt, "2026-12-01T10:00:00.000Z");

  const ui = mapApiThreadToUi(normalized);
  assert.equal(ui.isPinned, true);
  assert.equal(ui.role, "Student");
  assert.equal(ui.isFromApi, true);
});

test("normalizeCommentMutation and nested reply tree operations preserve hierarchy", () => {
  const rootRaw = normalizeCommentMutation({
    id: "11111111-1111-4111-8111-111111111111",
    thread_id: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
    parent_id: null,
    content: "Root instructor explanation",
    is_endorsed: true,
    upvotes: 5,
    hasVoted: true,
    created_at: "2026-12-01T10:05:00.000Z",
    author: {
      id: "20000000-0000-0000-0000-000000000001",
      fullName: "Dr. Minh Nguyen",
      email: "instructor@edupulse.hcmut.edu.vn",
      role: "instructor",
    },
  });

  const detailUi = mapApiThreadToUi({
    id: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
    lessonId: SEEDED_DEFAULT_LESSON_ID,
    lessonTitle: "Lesson 1.1: Dockerfiles",
    courseId: "c0300100-0000-0000-0000-000000000001",
    courseTitle: "Cloud-Native Microservices",
    title: "Docker USER permissions",
    content: "Should volumes be chowned before USER?",
    isPinned: false,
    isLocked: false,
    isResolved: false,
    viewCount: 1,
    upvotes: 1,
    commentsCount: 1,
    hasVoted: false,
    createdAt: "2026-12-01T09:00:00.000Z",
    updatedAt: "2026-12-01T09:00:00.000Z",
    author: {
      id: "30000000-0000-0000-0000-000000000001",
      fullName: "An Le",
      email: "student@edupulse.hcmut.edu.vn",
      role: "student",
    },
    comments: [rootRaw],
  });

  assert.equal(detailUi.replies.length, 1);
  assert.equal(detailUi.replies[0].role, "Lead Instructor");
  assert.equal(detailUi.replies[0].isEndorsed, true);

  const nestedReply = {
    id: "22222222-2222-4222-8222-222222222222",
    parentId: rootRaw.id,
    author: "An Le",
    role: "Student",
    avatar: "",
    timestamp: "Just now",
    content: "Thanks, crystal clear!",
    upvotes: 0,
    replies: [],
  };
  const appended = appendReplyToTree(detailUi.replies, nestedReply, rootRaw.id);
  assert.equal(appended[0].replies.length, 1);
  assert.equal(appended[0].replies[0].id, nestedReply.id);

  const updated = updateReplyInTree(appended, nestedReply.id, (r) => ({
    ...r,
    upvotes: 4,
    hasUpvoted: true,
  }));
  assert.equal(updated[0].replies[0].upvotes, 4);

  const removed = removeReplyFromTree(updated, nestedReply.id);
  assert.equal(removed[0].replies.length, 0);
});

test("DTO validation guards match CreateThreadDto and CreateCommentDto rules", () => {
  assert.ok(validateThreadDraft("Hi", "Valid long description content"));
  assert.ok(validateThreadDraft("Valid title", "Too short"));
  assert.ok(validateThreadDraft("a".repeat(256), "Valid long description content"));
  assert.equal(
    validateThreadDraft("Valid title", "Detailed technical question with > 10 chars."),
    null,
  );
  assert.ok(validateCommentDraft("a"));
  assert.equal(validateCommentDraft("ok"), null);
  assert.equal(mapFilterToApiSortBy("Most Upvoted"), "top");
  assert.equal(mapFilterToApiSortBy("Newest"), "latest");
});

test("Abuse report reasons and resolution normalization align with backend DTOs", () => {
  assert.equal(REPORT_REASON_OPTIONS.length, 6);
  for (const opt of REPORT_REASON_OPTIONS) {
    assert.equal(isValidAbuseReason(opt.id), true);
  }
  assert.equal(isValidAbuseReason("misinformation"), false);
  assert.equal(isValidAbuseReason("offtopic"), false);
  assert.equal(mapApiReportStatusToUi("investigating"), "Investigating");
  const normalized = normalizeReportMutation({
    id: "44444444-4444-4444-8444-444444444444",
    status: "resolved",
    action_taken: "content_hidden",
    resolution_note: "Hidden for review",
  });
  assert.equal(normalized.actionTaken, "content_hidden");
  assert.equal(normalized.resolutionNote, "Hidden for review");
  assert.equal(
    getNotificationHref({
      id: "1",
      type: "new_comment",
      title: "New reply",
      message: "Msg",
      data: { threadId: "t1" },
      isRead: false,
      readAt: null,
      createdAt: "2026-12-01T00:00:00Z",
    }),
    "/my-learning",
  );
});

test("M5 API client functions build expected requests and propagate ApiError (mocked fetch)", async () => {
  const calls = [];
  const originalFetch = global.fetch;

  global.fetch = async (url, options = {}) => {
    calls.push({ url, method: options.method, body: options.body, credentials: options.credentials });

    if (String(url).includes("/v1/reports") && options.method === "POST") {
      return new Response(
        JSON.stringify({ message: "Duplicate pending report" }),
        { status: 409, statusText: "Conflict" },
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        data: [],
        unreadCount: 2,
        meta: { total: 0, totalPages: 1, unreadCount: 2 },
      }),
      { status: 200, statusText: "OK" },
    );
  };

  try {
    await getLessonThreads(SEEDED_DEFAULT_LESSON_ID, {
      page: 2,
      limit: 10,
      search: "rope",
      sortBy: "top",
    });
    assert.match(calls[0].url, /\/v1\/lessons\/b0300101-0000-0000-0000-000000000001\/threads\?page=2&limit=10&search=rope&sortBy=top$/);
    assert.equal(calls[0].method, "GET");
    assert.equal(calls[0].credentials, "include");

    await createLessonThread(SEEDED_DEFAULT_LESSON_ID, {
      title: "Thread Title Test",
      content: "Thread Content Detailed Body",
    });
    assert.equal(calls[1].method, "POST");
    assert.match(calls[1].body, /Thread Title Test/);

    await toggleThreadVote("3fa85f64-5717-4562-b3fc-2c963f66afa6");
    assert.match(calls[2].url, /\/v1\/threads\/3fa85f64-5717-4562-b3fc-2c963f66afa6\/vote$/);

    await createComment("3fa85f64-5717-4562-b3fc-2c963f66afa6", {
      content: "Reply text",
      parentId: "11111111-1111-4111-8111-111111111111",
    });
    assert.match(calls[3].body, /parentId/);

    await toggleEndorseComment("11111111-1111-4111-8111-111111111111");
    assert.equal(calls[4].method, "PATCH");

    await getUnreadNotificationsCount();
    assert.match(calls[5].url, /\/v1\/notifications\/unread-count$/);

    await getMyNotifications({ page: 1, limit: 15, unreadOnly: true });
    assert.match(calls[6].url, /\/v1\/notifications\?page=1&limit=15&unreadOnly=true$/);

    await markNotificationAsRead("55555555-5555-4555-8555-555555555555");
    assert.equal(calls[7].method, "PATCH");

    await getAllReports({ page: 1, limit: 10, status: "pending", targetType: "thread" });
    assert.match(calls[8].url, /\/v1\/reports\?page=1&limit=10&status=pending&targetType=thread$/);

    await resolveAbuseReport("44444444-4444-4444-8444-444444444444", {
      status: "resolved",
      actionTaken: "content_hidden",
      resolutionNote: "Moderated",
    });
    assert.equal(calls[9].method, "PATCH");

    await assert.rejects(
      () =>
        createAbuseReport({
          targetType: "thread",
          targetId: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
          reason: "spam",
        }),
      (err) => err instanceof ApiError && err.status === 409,
    );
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
  console.log(`All ${count} M5 integration test suites passed.`);
})();
