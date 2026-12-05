import type {
  AuthorInfo,
  CommentItem,
  DiscussionThreadDetail,
  DiscussionThreadSummary,
} from "@/types/discussion";
import type { NotificationItem } from "@/types/notification";
import type {
  AbuseActionTaken,
  AbuseReason,
  AbuseReportItem,
  AbuseReportStatus,
} from "@/types/report";

export const SEEDED_DEFAULT_LESSON_ID = "b0300101-0000-0000-0000-000000000001";

export const DEFAULT_USER_AVATAR =
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Checks whether an identifier matches UUID syntax accepted by NestJS ParseUUIDPipe. */
export function isUuid(value?: string | null): boolean {
  if (!value || typeof value !== "string") return false;
  return UUID_REGEX.test(value.trim());
}

export type UiAuthorRole =
  | "Student"
  | "Lead Instructor"
  | "Teaching Assistant"
  | "Administrator"
  | "Author";

export interface UiDiscussionReply {
  id: string;
  authorId?: string;
  parentId?: string | null;
  author: string;
  role: UiAuthorRole;
  avatar: string;
  timestamp: string;
  content: string;
  formulaBox?: {
    title: string;
    body: string;
    caption: string;
  };
  upvotes: number;
  hasUpvoted?: boolean;
  isEndorsed?: boolean;
  citationBadge?: string;
  isResolvedBadge?: boolean;
  replies?: UiDiscussionReply[];
}

export interface UiDiscussionThread {
  id: string;
  lessonId?: string;
  authorId?: string;
  author: string;
  role: UiAuthorRole;
  avatar: string;
  timestamp: string;
  contextBadge: string;
  statusBadge?: string;
  title: string;
  content: string;
  codeSnippet?: {
    filename: string;
    tag: string;
    code: string;
  };
  upvotes: number;
  hasUpvoted?: boolean;
  isPinned?: boolean;
  isLocked?: boolean;
  isResolved?: boolean;
  commentsCount?: number;
  isFromApi?: boolean;
  repliesLoaded?: boolean;
  replies: UiDiscussionReply[];
}

/** Maps backend role identifiers to display labels used in the discussion UI. */
export function mapRoleLabel(role?: string | null): UiAuthorRole {
  const normalized = (role || "").trim().toLowerCase();
  if (normalized === "instructor" || normalized === "lead instructor") {
    return "Lead Instructor";
  }
  if (normalized === "admin" || normalized === "administrator") {
    return "Administrator";
  }
  if (normalized === "teaching assistant" || normalized === "ta") {
    return "Teaching Assistant";
  }
  if (normalized === "author") {
    return "Author";
  }
  return "Student";
}

/** Formats ISO timestamps into concise relative strings while preserving pre-formatted labels. */
export function formatRelativeTime(value?: string | Date | null): string {
  if (!value) return "Just now";
  if (typeof value === "string" && !value.includes("T") && Number.isNaN(Date.parse(value))) {
    return value;
  }
  const parsed = value instanceof Date ? value.getTime() : Date.parse(value);
  if (Number.isNaN(parsed)) return String(value);

  const diffSeconds = Math.max(0, Math.floor((Date.now() - parsed) / 1000));
  if (diffSeconds < 60) return "Just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(parsed).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function buildFallbackAuthor(author?: any, fallback?: Partial<AuthorInfo>): AuthorInfo {
  return {
    id: String(author?.id ?? fallback?.id ?? ""),
    fullName: String(
      author?.fullName ?? author?.full_name ?? fallback?.fullName ?? "EduPulse Member",
    ),
    email: String(author?.email ?? fallback?.email ?? ""),
    avatarUrl: author?.avatarUrl ?? author?.avatar_url ?? fallback?.avatarUrl ?? null,
    role: String(author?.role ?? fallback?.role ?? "student"),
  };
}

/** Normalizes both camelCase read responses and snake_case DB Returning rows for threads. */
export function normalizeThreadMutation(
  raw: any,
  fallbackAuthor?: Partial<AuthorInfo>,
): DiscussionThreadSummary {
  const nowIso = new Date().toISOString();
  return {
    id: String(raw?.id ?? ""),
    lessonId: String(raw?.lessonId ?? raw?.lesson_id ?? ""),
    title: String(raw?.title ?? ""),
    content: String(raw?.content ?? ""),
    isPinned: Boolean(raw?.isPinned ?? raw?.is_pinned ?? false),
    isLocked: Boolean(raw?.isLocked ?? raw?.is_locked ?? false),
    isResolved: Boolean(raw?.isResolved ?? raw?.is_resolved ?? false),
    viewCount: Number(raw?.viewCount ?? raw?.view_count ?? 0),
    upvotes: Number(raw?.upvotes ?? 0),
    commentsCount: Number(raw?.commentsCount ?? raw?.comments_count ?? 0),
    hasVoted: Boolean(raw?.hasVoted ?? raw?.has_voted ?? false),
    createdAt: String(raw?.createdAt ?? raw?.created_at ?? nowIso),
    updatedAt: String(raw?.updatedAt ?? raw?.updated_at ?? nowIso),
    author: buildFallbackAuthor(raw?.author, fallbackAuthor),
  };
}

/** Normalizes both camelCase read responses and snake_case DB Returning rows for comments. */
export function normalizeCommentMutation(
  raw: any,
  fallbackAuthor?: Partial<AuthorInfo>,
): CommentItem {
  const nowIso = new Date().toISOString();
  const rawReplies = Array.isArray(raw?.replies) ? raw.replies : [];
  return {
    id: String(raw?.id ?? ""),
    threadId: String(raw?.threadId ?? raw?.thread_id ?? ""),
    parentId: (raw?.parentId ?? raw?.parent_id ?? null) as string | null,
    content: String(raw?.content ?? ""),
    isEndorsed: Boolean(raw?.isEndorsed ?? raw?.is_endorsed ?? false),
    upvotes: Number(raw?.upvotes ?? 0),
    hasVoted: Boolean(raw?.hasVoted ?? raw?.has_voted ?? false),
    createdAt: String(raw?.createdAt ?? raw?.created_at ?? nowIso),
    updatedAt: String(raw?.updatedAt ?? raw?.updated_at ?? nowIso),
    author: buildFallbackAuthor(raw?.author, fallbackAuthor),
    replies: rawReplies.map((child: any) => normalizeCommentMutation(child)),
  };
}

/** Converts a nested backend CommentItem tree into a UI reply tree. */
export function mapApiCommentToUi(comment: CommentItem): UiDiscussionReply {
  const role = mapRoleLabel(comment.author?.role);
  const childReplies = Array.isArray(comment.replies)
    ? comment.replies.map(mapApiCommentToUi)
    : [];

  return {
    id: comment.id,
    authorId: comment.author?.id,
    parentId: comment.parentId,
    author: comment.author?.fullName || "Member",
    role,
    avatar: comment.author?.avatarUrl || DEFAULT_USER_AVATAR,
    timestamp: formatRelativeTime(comment.createdAt),
    content: comment.content,
    upvotes: comment.upvotes ?? 0,
    hasUpvoted: Boolean(comment.hasVoted),
    isEndorsed: Boolean(comment.isEndorsed),
    citationBadge: comment.isEndorsed ? "Instructor Endorsed" : undefined,
    replies: childReplies,
  };
}

/** Converts a backend thread summary or detail object into the forum's UI model. */
export function mapApiThreadToUi(
  thread: DiscussionThreadSummary | DiscussionThreadDetail,
): UiDiscussionThread {
  const detail = thread as DiscussionThreadDetail;
  const hasDetailComments = Array.isArray(detail.comments);
  const comments = hasDetailComments ? detail.comments.map(mapApiCommentToUi) : [];

  return {
    id: thread.id,
    lessonId: thread.lessonId,
    authorId: thread.author?.id,
    author: thread.author?.fullName || "Member",
    role: mapRoleLabel(thread.author?.role),
    avatar: thread.author?.avatarUrl || DEFAULT_USER_AVATAR,
    timestamp: formatRelativeTime(thread.createdAt),
    contextBadge: detail.lessonTitle
      ? `${detail.lessonTitle}${thread.isPinned ? " • Pinned" : ""}`
      : thread.isPinned
      ? "Pinned Discussion"
      : "Lesson Discussion",
    statusBadge: thread.isLocked
      ? "Locked"
      : thread.isResolved
      ? "Resolved"
      : "Open Discussion",
    title: thread.title,
    content: thread.content,
    upvotes: thread.upvotes ?? 0,
    hasUpvoted: Boolean(thread.hasVoted),
    isPinned: Boolean(thread.isPinned),
    isLocked: Boolean(thread.isLocked),
    isResolved: Boolean(thread.isResolved),
    commentsCount: thread.commentsCount ?? comments.length,
    isFromApi: true,
    repliesLoaded: hasDetailComments,
    replies: comments,
  };
}

/** Maps UI filter tab labels to backend QueryThreadsDto sortBy parameters. */
export function mapFilterToApiSortBy(
  filter: "Newest" | "Most Upvoted" | "Instructor Answered" | "My Questions",
): "latest" | "top" | "unanswered" {
  return filter === "Most Upvoted" ? "top" : "latest";
}

/** Enforces backend CreateThreadDto min/max length rules prior to submission. */
export function validateThreadDraft(title: string, content: string): string | null {
  const trimmedTitle = title.trim();
  const trimmedContent = content.trim();
  if (trimmedTitle.length < 5) {
    return "Question title must be at least 5 characters.";
  }
  if (trimmedTitle.length > 255) {
    return "Question title must not exceed 255 characters.";
  }
  if (trimmedContent.length < 10) {
    return "Question details must be at least 10 characters.";
  }
  return null;
}

/** Enforces backend CreateCommentDto minimum length rules prior to submission. */
export function validateCommentDraft(content: string): string | null {
  if (content.trim().length < 2) {
    return "Reply content must be at least 2 characters.";
  }
  return null;
}

export const REPORT_REASON_OPTIONS: ReadonlyArray<{ id: AbuseReason; label: string }> = [
  { id: "spam", label: "Spam, advertising, or self-promotional content" },
  { id: "harassment", label: "Harassment, bullying, or targeted abuse" },
  { id: "hate_speech", label: "Hate speech, discrimination, or offensive language" },
  {
    id: "inappropriate_content",
    label: "Inappropriate, off-topic, or harmful content",
  },
  { id: "plagiarism", label: "Academic dishonesty, plagiarism, or copyright violation" },
  { id: "other", label: "Other issue (specify below)" },
];

export function isValidAbuseReason(value: string): value is AbuseReason {
  return REPORT_REASON_OPTIONS.some((item) => item.id === value);
}

export const REPORT_ACTION_OPTIONS: ReadonlyArray<{
  value: AbuseActionTaken;
  label: string;
}> = [
  { value: "none", label: "No content sanction (Record review only)" },
  { value: "content_hidden", label: "Hide reported thread/comment" },
  { value: "content_deleted", label: "Delete reported thread/comment" },
  { value: "user_warned", label: "Issue formal warning to user" },
  { value: "dismissed", label: "Dismiss report (No violation)" },
];

export function mapApiReportStatusToUi(status: AbuseReportStatus): string {
  switch (status) {
    case "pending":
      return "Pending";
    case "investigating":
      return "Investigating";
    case "resolved":
      return "Resolved";
    case "dismissed":
      return "Dismissed";
    default:
      return status;
  }
}

export function normalizeReportMutation(raw: any): Partial<AbuseReportItem> {
  return {
    id: raw?.id,
    status: raw?.status,
    actionTaken: raw?.actionTaken ?? raw?.action_taken ?? "none",
    resolutionNote: raw?.resolutionNote ?? raw?.resolution_note ?? null,
    resolvedAt: raw?.resolvedAt ?? raw?.resolved_at ?? null,
    updatedAt: raw?.updatedAt ?? raw?.updated_at ?? new Date().toISOString(),
  };
}

/** Resolves a safe navigation path for a notification payload. */
export function getNotificationHref(item: NotificationItem): string | null {
  if (item.type === "report_resolved" && item.data?.reportId) {
    return "/my-learning";
  }
  if (item.type === "grade_posted" || item.type === "assignment_due") {
    return "/assignments";
  }
  if (item.data?.threadId || item.data?.lessonId || item.type === "new_comment" || item.type === "thread_reply") {
    return "/my-learning";
  }
  return null;
}

export const DEMO_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "demo-notif-1",
    type: "thread_reply",
    title: "Instructor answered your question",
    message:
      "Dr. Elena Rostova replied to your thread on Rotary Positional Embeddings (Lesson 3.4).",
    data: { threadId: "thread-1" },
    isRead: false,
    readAt: null,
    createdAt: new Date(Date.now() - 18 * 60 * 1000).toISOString(),
  },
  {
    id: "demo-notif-2",
    type: "system",
    title: "Your answer was endorsed",
    message:
      "An instructor endorsed a technical note in Applied Retrieval-Augmented Generation.",
    data: { lessonId: SEEDED_DEFAULT_LESSON_ID },
    isRead: false,
    readAt: null,
    createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "demo-notif-3",
    type: "grade_posted",
    title: "Assignment rubric feedback posted",
    message: "Check your latest evaluation and feedback in Code Labs.",
    data: {},
    isRead: false,
    readAt: null,
    createdAt: new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString(),
  },
];

/** Recursively inserts a reply at root or under a matching parentId in a reply tree. */
export function appendReplyToTree(
  replies: UiDiscussionReply[],
  newReply: UiDiscussionReply,
  parentId?: string | null,
): UiDiscussionReply[] {
  if (!parentId) {
    return [...replies, newReply];
  }
  return replies.map((item) => {
    if (item.id === parentId) {
      return { ...item, replies: [...(item.replies || []), newReply] };
    }
    if (item.replies && item.replies.length > 0) {
      return {
        ...item,
        replies: appendReplyToTree(item.replies, newReply, parentId),
      };
    }
    return item;
  });
}

/** Recursively updates a matching reply node inside a nested reply tree. */
export function updateReplyInTree(
  replies: UiDiscussionReply[],
  replyId: string,
  updater: (reply: UiDiscussionReply) => UiDiscussionReply,
): UiDiscussionReply[] {
  return replies.map((item) => {
    const updatedSelf = item.id === replyId ? updater(item) : item;
    if (updatedSelf.replies && updatedSelf.replies.length > 0) {
      return {
        ...updatedSelf,
        replies: updateReplyInTree(updatedSelf.replies, replyId, updater),
      };
    }
    return updatedSelf;
  });
}

/** Recursively removes a matching reply node from a nested reply tree. */
export function removeReplyFromTree(
  replies: UiDiscussionReply[],
  replyId: string,
): UiDiscussionReply[] {
  return replies
    .filter((item) => item.id !== replyId)
    .map((item) =>
      item.replies && item.replies.length > 0
        ? { ...item, replies: removeReplyFromTree(item.replies, replyId) }
        : item,
    );
}

