"use client";

import * as React from "react";
import {
  HelpCircle,
  ChevronDown,
  ChevronUp,
  Search,
  CheckCircle2,
  MessageSquare,
  Share2,
  Bookmark,
  Flag,
  Send,
  Paperclip,
  Clock,
  Code2,
  Bold,
  Italic,
  Link2,
  List,
  Quote,
  ArrowUp,
  Pin,
  Lock,
  Unlock,
  Pencil,
  Trash2,
  RefreshCw,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ReportModal } from "@/components/discussion/report-modal";
import { ReplyItem } from "@/components/discussion/reply-item";
import {
  createComment,
  createLessonThread,
  deleteComment,
  deleteThread,
  getLessonThreads,
  getThreadDetail,
  toggleCommentVote,
  toggleEndorseComment,
  toggleLockThread,
  togglePinThread,
  toggleThreadVote,
  updateComment,
  updateThread,
} from "@/lib/api/discussions";
import {
  appendReplyToTree,
  DEFAULT_USER_AVATAR,
  isUuid,
  mapApiCommentToUi,
  mapApiThreadToUi,
  mapFilterToApiSortBy,
  mapRoleLabel,
  normalizeCommentMutation,
  normalizeThreadMutation,
  removeReplyFromTree,
  SEEDED_DEFAULT_LESSON_ID,
  updateReplyInTree,
  validateCommentDraft,
  validateThreadDraft,
  type UiDiscussionReply,
  type UiDiscussionThread,
} from "@/lib/m5-adapters";
import type { User } from "@/types/auth";
import type { AbuseTargetType } from "@/types/report";

const INITIAL_THREADS: UiDiscussionThread[] = [
  {
    id: "thread-1",
    author: "Marcus Vance",
    role: "Student",
    avatar: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&auto=format&fit=crop&q=80",
    timestamp: "3 hours ago",
    contextBadge: "Slide 12 • 14:22 • Rotary Invariance Proof",
    title: "Does RoPE scale linearly when extending context length to 32k tokens without frequency interpolation?",
    content:
      "At 14:22, Dr. Rostova demonstrates that the relative angle shift satisfies (R_{θ,m} q, R_{θ,n} k) = g(q, k, m - n). However, when naively extending past the pre-trained context window (e.g. from 4k to 32k tokens), the dot product values for high relative positions $(m - n)$ begin to experience catastrophic perplexity degradation.\n\nIs NTK-aware frequency scaling mathematically required to preserve the rotational resolution of the high-frequency dimensions, or is simple linear position interpolation sufficient for zero-shot attention transfer?",
    upvotes: 19,
    repliesLoaded: true,
    replies: [
      {
        id: "rep-1-1",
        author: "Dr. Elena Rostova",
        role: "Lead Instructor",
        avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80",
        timestamp: "2 hours ago",
        citationBadge: "Grounded in Su et al. (2021)",
        content:
          "Excellent question, Marcus. Linear position interpolation (m' = m / s) stretches the wavelengths equally across all channels. While this prevents out-of-distribution positional distances, it disastrously degrades the high-frequency components that encode close-range syntactic tokens.",
        formulaBox: {
          title: "NTK-Aware RoPE Scaling Relation:",
          body: "θ'_d = b^(-2d/D) * α^((d - D/2) / (D/2)) where α > 1",
          caption: "High frequencies remain intact; only low frequency base angles undergo dilation.",
        },
        upvotes: 34,
      },
      {
        id: "rep-1-2",
        author: "David K.",
        role: "Student",
        avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&auto=format&fit=crop&q=80",
        timestamp: "45 mins ago",
        content:
          "Thank you Dr. Rostova! That explains why NTK-aware scaling is required for extrapolation. When I tried pure linear interpolation on Llama-7B, the needle-in-a-haystack retrieval dropped to 14% past 8k tokens.",
        upvotes: 5,
      },
      {
        id: "rep-1-3",
        author: "Marcus Vance",
        role: "Author",
        avatar: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&auto=format&fit=crop&q=80",
        timestamp: "20 mins ago",
        isResolvedBadge: true,
        content:
          "Makes total sense now! High frequencies preserve local bigrams, low frequencies establish global positioning. Marking this thread as resolved.",
        upvotes: 3,
      },
    ],
  },
  {
    id: "thread-2",
    author: "Sarah Chen",
    role: "Teaching Assistant",
    avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=100&auto=format&fit=crop&q=80",
    timestamp: "1 day ago",
    contextBadge: "Kernel Repo • Line 88 • PyTorch Triton Implementation",
    title: "PyTorch implementation discrepancy in chunked rotary embedding kernel",
    content:
      "When vectorizing the 2D planar rotation matrix pairs, remember that Hugging Face transformers implementations pair adjacent elements (x[0], x[1]), whereas the original RoFormer paper groups elements across split halves (x[0], x[d/2]):",
    codeSnippet: {
      filename: "apply_rotary_pos_emb.py",
      tag: "PyTorch 2.3+ Triton",
      code: `def rotate_half(x):
    # Discrepancy guard: Split dimension in half vs stride 2
    x1 = x[..., : x.shape[-1] // 2]
    x2 = x[..., x.shape[-1] // 2 :]
    return torch.cat((-x2, x1), dim=-1)

def apply_rope(q, k, cos, sin):
    q_embed = (q * cos) + (rotate_half(q) * sin)
    k_embed = (k * cos) + (rotate_half(k) * sin)
    return q_embed, k_embed`,
    },
    upvotes: 14,
    repliesLoaded: true,
    replies: [
      {
        id: "rep-2-1",
        author: "Alex Rivera",
        role: "Student",
        avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&auto=format&fit=crop&q=80",
        timestamp: "18 hours ago",
        content:
          "This saved me 4 hours of debugging! I was loading HuggingFace weights into a custom Triton kernel with alternating index slices and my attention matrices were completely jumbled.",
        upvotes: 8,
      },
    ],
  },
  {
    id: "thread-3",
    author: "Priya Nair",
    role: "Student",
    avatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100&auto=format&fit=crop&q=80",
    timestamp: "2 days ago",
    contextBadge: "⏱ 22:40 • KV Cache Footprint",
    statusBadge: "Open Discussion",
    title: "Can RoPE transformed K-vectors be stored directly in KV cache or do we re-apply rotation at each decoding step?",
    content:
      "Since RoPE operates directly on each token's absolute position index $m$, can we safely cache the already-rotated $K_m$ tensors in VRAM, or does the relative distance logic require storing raw unrotated activations?",
    upvotes: 7,
    repliesLoaded: true,
    replies: [],
  },
];

export interface LessonDiscussionForumProps {
  lessonId?: string;
  currentUser?: User | null;
  onThreadsCountChange?: (count: number) => void;
}

export function LessonDiscussionForum({
  lessonId = SEEDED_DEFAULT_LESSON_ID,
  currentUser = null,
  onThreadsCountChange,
}: LessonDiscussionForumProps = {}) {
  /*
  const [threads, setThreads] = React.useState<UiDiscussionThread[]>(INITIAL_THREADS);
  const [dataSource, setDataSource] = React.useState<"api" | "demo">("demo");
  const [isLoading, setIsLoading] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [page, setPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);
  const [totalCount, setTotalCount] = React.useState<number>(INITIAL_THREADS.length);
  */
  const [threads, setThreads] = React.useState<UiDiscussionThread[]>(() =>
    isUuid(lessonId) ? [] : INITIAL_THREADS,
  );
  const [dataSource, setDataSource] = React.useState<"api" | "demo">(() =>
    isUuid(lessonId) ? "api" : "demo",
  );
  const [isLoading, setIsLoading] = React.useState<boolean>(() => isUuid(lessonId));
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [page, setPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);
  const [totalCount, setTotalCount] = React.useState<number>(() =>
    isUuid(lessonId) ? 0 : INITIAL_THREADS.length,
  );

  const [isComposerOpen, setIsComposerOpen] = React.useState(false);
  const [activeFilter, setActiveFilter] = React.useState<
    "Newest" | "Most Upvoted" | "Instructor Answered" | "My Questions"
  >("Newest");
  const [searchQuery, setSearchQuery] = React.useState("");

  // New Question Form state
  const [questionTitle, setQuestionTitle] = React.useState("");
  const [questionContent, setQuestionContent] = React.useState("");
  const [questionError, setQuestionError] = React.useState<string | null>(null);
  const [isPostingThread, setIsPostingThread] = React.useState(false);
  const [hasPlayheadAnchor, setHasPlayheadAnchor] = React.useState(true);

  // Thread inline edit state
  const [editingThreadId, setEditingThreadId] = React.useState<string | null>(null);
  const [editThreadTitle, setEditThreadTitle] = React.useState("");
  const [editThreadContent, setEditThreadContent] = React.useState("");

  // Active reply box state: threadId + optional parentReplyId
  const [replyBoxTarget, setReplyBoxTarget] = React.useState<{
    threadId: string;
    parentId?: string;
    replyToName?: string;
  } | null>(null);
  const [replyContent, setReplyContent] = React.useState("");
  const [replyError, setReplyError] = React.useState<string | null>(null);
  const [isPostingReply, setIsPostingReply] = React.useState(false);

  // Report Modal state
  const [reportModalData, setReportModalData] = React.useState<{
    isOpen: boolean;
    itemTitle: string;
    authorName: string;
    targetType: AbuseTargetType;
    targetId?: string;
  }>({
    isOpen: false,
    itemTitle: "",
    authorName: "",
    targetType: "thread",
  });

  const canModerate =
    currentUser?.role === "instructor" || currentUser?.role === "admin";

  const fetchThreads = React.useCallback(async () => {
    if (!isUuid(lessonId)) {
      setDataSource("demo");
      setThreads(INITIAL_THREADS);
      setTotalCount(INITIAL_THREADS.length);
      onThreadsCountChange?.(INITIAL_THREADS.length);
      return;
    }

    setIsLoading(true);
    setActionError(null);
    try {
      const res = await getLessonThreads(lessonId, {
        page,
        limit: 10,
        search: searchQuery.trim() || undefined,
        sortBy: mapFilterToApiSortBy(activeFilter),
      });

      const summaries = Array.isArray(res.data) ? res.data : [];
      const mapped = summaries.map((t) => mapApiThreadToUi(t));

      // Hydrate nested replies for threads that already have comments
      const hydrated = await Promise.all(
        mapped.map(async (thread) => {
          if (!thread.commentsCount) {
            return { ...thread, repliesLoaded: true };
          }
          try {
            const detailRes = await getThreadDetail(thread.id);
            return detailRes.data ? mapApiThreadToUi(detailRes.data) : thread;
          } catch {
            return thread;
          }
        }),
      );

      setDataSource("api");
      setThreads(hydrated);
      const nextTotal = res.meta?.total ?? hydrated.length;
      setTotalCount(nextTotal);
      setTotalPages(res.meta?.totalPages ?? 1);
      onThreadsCountChange?.(nextTotal);
    } catch {
      // Graceful fallback when unauthenticated, unenrolled, or backend offline
      setDataSource("demo");
      setThreads((prev) => (prev.some((t) => t.isFromApi) || prev.length === 0 ? INITIAL_THREADS : prev));
      setTotalPages(1);
    } finally {
      setIsLoading(false);
    }
  }, [lessonId, page, searchQuery, activeFilter, onThreadsCountChange]);

  React.useEffect(() => {
    fetchThreads();
  }, [fetchThreads]);

  const handleLoadThreadReplies = async (threadId: string) => {
    if (dataSource !== "api" || !isUuid(threadId)) return;
    try {
      const detailRes = await getThreadDetail(threadId);
      if (detailRes.data) {
        const detailed = mapApiThreadToUi(detailRes.data);
        setThreads((prev) =>
          prev.map((t) => (t.id === threadId ? detailed : t)),
        );
      }
    } catch {
      // Ignore transient hydration error
    }
  };

  // Handle Thread Upvote
  const handleToggleThreadUpvote = async (threadId: string) => {
    setActionError(null);
    if (dataSource === "api" && isUuid(threadId)) {
      try {
        const res = await toggleThreadVote(threadId);
        setThreads((prev) =>
          prev.map((t) =>
            t.id === threadId
              ? {
                  ...t,
                  hasUpvoted: res.data.hasVoted,
                  upvotes: res.data.upvotes,
                }
              : t,
          ),
        );
        return;
      } catch (err: any) {
        setActionError(err?.message || "Failed to update vote.");
        return;
      }
    }

    setThreads((prev) =>
      prev.map((t) => {
        if (t.id === threadId) {
          const hasUpvoted = !t.hasUpvoted;
          return {
            ...t,
            hasUpvoted,
            upvotes: hasUpvoted ? t.upvotes + 1 : Math.max(0, t.upvotes - 1),
          };
        }
        return t;
      }),
    );
  };

  // Handle Reply Upvote
  const handleToggleReplyUpvote = async (threadId: string, replyId: string) => {
    setActionError(null);
    if (dataSource === "api" && isUuid(replyId)) {
      try {
        const res = await toggleCommentVote(replyId);
        setThreads((prev) =>
          prev.map((t) =>
            t.id === threadId
              ? {
                  ...t,
                  replies: updateReplyInTree(t.replies, replyId, (r) => ({
                    ...r,
                    hasUpvoted: res.data.hasVoted,
                    upvotes: res.data.upvotes,
                  })),
                }
              : t,
          ),
        );
        return;
      } catch (err: any) {
        setActionError(err?.message || "Failed to update comment vote.");
        return;
      }
    }

    setThreads((prev) =>
      prev.map((t) =>
        t.id === threadId
          ? {
              ...t,
              replies: updateReplyInTree(t.replies, replyId, (r) => {
                const hasUpvoted = !r.hasUpvoted;
                return {
                  ...r,
                  hasUpvoted,
                  upvotes: hasUpvoted ? r.upvotes + 1 : Math.max(0, r.upvotes - 1),
                };
              }),
            }
          : t,
      ),
    );
  };

  // Handle Post New Question
  const handlePostQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateThreadDraft(questionTitle, questionContent);
    if (validationErr) {
      setQuestionError(validationErr);
      return;
    }

    setQuestionError(null);
    setIsPostingThread(true);

    if (dataSource === "api" && isUuid(lessonId)) {
      try {
        const res = await createLessonThread(lessonId, {
          title: questionTitle.trim(),
          content: questionContent.trim(),
        });
        const normalized = normalizeThreadMutation(res.data, currentUser || undefined);
        const uiThread = { ...mapApiThreadToUi(normalized), repliesLoaded: true };
        setThreads((prev) => [uiThread, ...prev]);
        setTotalCount((prev) => prev + 1);
        onThreadsCountChange?.(totalCount + 1);
        setQuestionTitle("");
        setQuestionContent("");
        setIsComposerOpen(false);
        setIsPostingThread(false);
        return;
      } catch (err: any) {
        setQuestionError(err?.message || "Could not create discussion thread.");
        setIsPostingThread(false);
        return;
      }
    }

    const newThread: UiDiscussionThread = {
      id: `thread-${Date.now()}`,
      authorId: currentUser?.id,
      author: currentUser?.fullName || "You (Learner)",
      role: mapRoleLabel(currentUser?.role || "student"),
      avatar: currentUser?.avatarUrl || DEFAULT_USER_AVATAR,
      timestamp: "Just now",
      contextBadge: hasPlayheadAnchor
        ? "Slide 12 • 14:22 • (Current Playhead)"
        : "General Lesson Question",
      statusBadge: "Open Discussion",
      title: questionTitle.trim(),
      content: questionContent.trim(),
      upvotes: 1,
      hasUpvoted: true,
      repliesLoaded: true,
      replies: [],
    };

    setThreads((prev) => [newThread, ...prev]);
    setQuestionTitle("");
    setQuestionContent("");
    setIsComposerOpen(false);
    setIsPostingThread(false);
  };

  // Handle Edit / Delete Thread
  const handleSaveThreadEdit = async (threadId: string) => {
    const validationErr = validateThreadDraft(editThreadTitle, editThreadContent);
    if (validationErr) {
      setActionError(validationErr);
      return;
    }
    setActionError(null);
    if (dataSource === "api" && isUuid(threadId)) {
      try {
        await updateThread(threadId, {
          title: editThreadTitle.trim(),
          content: editThreadContent.trim(),
        });
      } catch (err: any) {
        setActionError(err?.message || "Could not update thread.");
        return;
      }
    }
    setThreads((prev) =>
      prev.map((t) =>
        t.id === threadId
          ? {
              ...t,
              title: editThreadTitle.trim(),
              content: editThreadContent.trim(),
            }
          : t,
      ),
    );
    setEditingThreadId(null);
  };

  const handleDeleteThread = async (threadId: string) => {
    setActionError(null);
    if (dataSource === "api" && isUuid(threadId)) {
      try {
        await deleteThread(threadId);
      } catch (err: any) {
        setActionError(err?.message || "Could not delete thread.");
        return;
      }
    }
    setThreads((prev) => prev.filter((t) => t.id !== threadId));
    setTotalCount((prev) => Math.max(0, prev - 1));
  };

  // Moderation Actions (Pin / Lock / Endorse)
  const handleTogglePin = async (threadId: string) => {
    if (dataSource === "api" && isUuid(threadId)) {
      try {
        const res = await togglePinThread(threadId);
        setThreads((prev) =>
          prev.map((t) =>
            t.id === threadId ? { ...t, isPinned: res.data.isPinned } : t,
          ),
        );
        return;
      } catch (err: any) {
        setActionError(err?.message || "Could not pin thread.");
        return;
      }
    }
    setThreads((prev) =>
      prev.map((t) => (t.id === threadId ? { ...t, isPinned: !t.isPinned } : t)),
    );
  };

  const handleToggleLock = async (threadId: string) => {
    if (dataSource === "api" && isUuid(threadId)) {
      try {
        const res = await toggleLockThread(threadId);
        setThreads((prev) =>
          prev.map((t) =>
            t.id === threadId
              ? {
                  ...t,
                  isLocked: res.data.isLocked,
                  statusBadge: res.data.isLocked ? "Locked" : "Open Discussion",
                }
              : t,
          ),
        );
        return;
      } catch (err: any) {
        setActionError(err?.message || "Could not lock thread.");
        return;
      }
    }
    setThreads((prev) =>
      prev.map((t) =>
        t.id === threadId
          ? {
              ...t,
              isLocked: !t.isLocked,
              statusBadge: !t.isLocked ? "Locked" : "Open Discussion",
            }
          : t,
      ),
    );
  };

  // Handle Post Reply (root or nested parentId)
  const handlePostReply = async (threadId: string) => {
    const validationErr = validateCommentDraft(replyContent);
    if (validationErr) {
      setReplyError(validationErr);
      return;
    }
    setReplyError(null);
    setIsPostingReply(true);
    const parentId = replyBoxTarget?.parentId;

    if (dataSource === "api" && isUuid(threadId)) {
      try {
        const res = await createComment(threadId, {
          content: replyContent.trim(),
          ...(parentId && isUuid(parentId) ? { parentId } : {}),
        });
        const normalized = normalizeCommentMutation(res.data, currentUser || undefined);
        const uiReply = mapApiCommentToUi(normalized);
        setThreads((prev) =>
          prev.map((t) =>
            t.id === threadId
              ? {
                  ...t,
                  commentsCount: (t.commentsCount ?? t.replies.length) + 1,
                  replies: appendReplyToTree(t.replies, uiReply, parentId),
                }
              : t,
          ),
        );
        setReplyContent("");
        setReplyBoxTarget(null);
        setIsPostingReply(false);
        return;
      } catch (err: any) {
        setReplyError(err?.message || "Could not post reply.");
        setIsPostingReply(false);
        return;
      }
    }

    const newReply: UiDiscussionReply = {
      id: `rep-${Date.now()}`,
      authorId: currentUser?.id,
      parentId: parentId || null,
      author: currentUser?.fullName || "You (Learner)",
      role: mapRoleLabel(currentUser?.role || "student"),
      avatar: currentUser?.avatarUrl || DEFAULT_USER_AVATAR,
      timestamp: "Just now",
      content: replyContent.trim(),
      upvotes: 0,
      replies: [],
    };

    setThreads((prev) =>
      prev.map((t) =>
        t.id === threadId
          ? {
              ...t,
              replies: appendReplyToTree(t.replies, newReply, parentId),
            }
          : t,
      ),
    );
    setReplyContent("");
    setReplyBoxTarget(null);
    setIsPostingReply(false);
  };

  const handleUpdateComment = async (
    threadId: string,
    replyId: string,
    content: string,
  ) => {
    if (dataSource === "api" && isUuid(replyId)) {
      await updateComment(replyId, { content });
    }
    setThreads((prev) =>
      prev.map((t) =>
        t.id === threadId
          ? {
              ...t,
              replies: updateReplyInTree(t.replies, replyId, (r) => ({
                ...r,
                content,
              })),
            }
          : t,
      ),
    );
  };

  const handleDeleteComment = async (threadId: string, replyId: string) => {
    if (dataSource === "api" && isUuid(replyId)) {
      try {
        await deleteComment(replyId);
      } catch (err: any) {
        setActionError(err?.message || "Could not delete comment.");
        return;
      }
    }
    setThreads((prev) =>
      prev.map((t) =>
        t.id === threadId
          ? {
              ...t,
              commentsCount: Math.max(0, (t.commentsCount ?? 1) - 1),
              replies: removeReplyFromTree(t.replies, replyId),
            }
          : t,
      ),
    );
  };

  const handleToggleEndorse = async (threadId: string, replyId: string) => {
    if (dataSource === "api" && isUuid(replyId)) {
      try {
        const res = await toggleEndorseComment(replyId);
        setThreads((prev) =>
          prev.map((t) =>
            t.id === threadId
              ? {
                  ...t,
                  replies: updateReplyInTree(t.replies, replyId, (r) => ({
                    ...r,
                    isEndorsed: res.data.isEndorsed,
                    citationBadge: res.data.isEndorsed
                      ? "Instructor Endorsed"
                      : undefined,
                  })),
                }
              : t,
          ),
        );
        return;
      } catch (err: any) {
        setActionError(err?.message || "Could not endorse comment.");
        return;
      }
    }
    setThreads((prev) =>
      prev.map((t) =>
        t.id === threadId
          ? {
              ...t,
              replies: updateReplyInTree(t.replies, replyId, (r) => {
                const next = !r.isEndorsed;
                return {
                  ...r,
                  isEndorsed: next,
                  citationBadge: next ? "Instructor Endorsed" : undefined,
                };
              }),
            }
          : t,
      ),
    );
  };

  // Open Report Modal
  const handleOpenReport = (
    itemTitle: string,
    authorName: string,
    targetType: AbuseTargetType,
    targetId?: string,
  ) => {
    setReportModalData({
      isOpen: true,
      itemTitle,
      authorName,
      targetType,
      targetId,
    });
  };

  // Filter threads locally (complements server search/sort in API mode)
  const filteredThreads = React.useMemo(() => {
    return threads
      .filter((t) => {
        const matchSearch =
          !searchQuery.trim() ||
          t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          t.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
          t.author.toLowerCase().includes(searchQuery.toLowerCase());

        if (!matchSearch) return false;

        if (activeFilter === "Instructor Answered") {
          return t.replies.some(
            (r) =>
              r.role === "Lead Instructor" ||
              r.role === "Teaching Assistant" ||
              r.isEndorsed,
          );
        }
        if (activeFilter === "My Questions") {
          if (currentUser?.id && t.authorId) {
            return t.authorId === currentUser.id;
          }
          return t.author.includes("You");
        }
        return true;
      })
      .sort((a, b) => {
        if (Boolean(b.isPinned) !== Boolean(a.isPinned)) {
          return b.isPinned ? 1 : -1;
        }
        if (activeFilter === "Most Upvoted") {
          return b.upvotes - a.upvotes;
        }
        return 0;
      });
  }, [threads, searchQuery, activeFilter, currentUser?.id]);

  return (
    <div
      data-component="LessonDiscussionForum"
      className="lesson-discussion__container_01 space-y-6 pt-2"
    >
      {/* 1. Collapsible Question Composer Box */}
      <div className="rounded-[16px] border border-[#dce9ff] bg-white shadow-xs overflow-hidden transition-all">
        <div
          onClick={() => setIsComposerOpen((prev) => !prev)}
          className="flex items-center justify-between p-4 sm:p-5 bg-[#f0f6ff]/70 hover:bg-[#e8f1ff] transition-colors cursor-pointer select-none"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2563eb] text-white shadow-xs">
              <HelpCircle className="h-5 w-5" />
            </div>
            <div>
              <h4 className="font-display text-sm sm:text-base font-bold text-[#0b1c30]">
                Ask a question or start a discussion on Lesson 3.4
              </h4>
              <p className="text-xs text-[#737686]">
                Directly grounded in RoPE 2D unitary matrices, inner products, and extrapolation.
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="hidden sm:inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border-[#2563eb] text-[#2563eb] font-bold text-xs bg-white hover:bg-[#eff4ff]"
          >
            <span>Ask Question</span>
            {isComposerOpen ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </Button>
        </div>

        {isComposerOpen && (
          <form
            onSubmit={handlePostQuestion}
            className="p-4 sm:p-6 space-y-4 border-t border-[#dce9ff] bg-white animate-in fade-in-0 duration-200"
          >
            {questionError && (
              <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0 text-[#ba1a1a]" />
                <span>{questionError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-[#434655] uppercase tracking-wider block">
                Question Title
              </label>
              <input
                type="text"
                value={questionTitle}
                onChange={(e) => setQuestionTitle(e.target.value)}
                placeholder="e.g., Why do rotary position embeddings preserve inner product invariance under relative shifts?"
                className="w-full rounded-xl border border-[#e2e8f0] bg-[#f8f9ff] px-4 py-2.5 text-xs text-[#0b1c30] placeholder:text-[#737686] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563eb]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e2e8f0] pb-2">
                <div className="flex items-center gap-1 text-[#434655]">
                  <button type="button" className="p-1.5 rounded hover:bg-[#f8f9ff] hover:text-[#0b1c30]" title="Bold">
                    <Bold className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" className="p-1.5 rounded hover:bg-[#f8f9ff] hover:text-[#0b1c30]" title="Italic">
                    <Italic className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" className="p-1.5 rounded hover:bg-[#f8f9ff] hover:text-[#0b1c30]" title="Code Snippet">
                    <Code2 className="h-3.5 w-3.5" />
                  </button>
                  <span className="text-slate-300">|</span>
                  <button type="button" className="p-1.5 rounded hover:bg-[#f8f9ff] hover:text-[#0b1c30]" title="Formula (LaTeX)">
                    <span className="font-serif font-bold text-xs">Σ</span>
                  </button>
                  <button type="button" className="p-1.5 rounded hover:bg-[#f8f9ff] hover:text-[#0b1c30]" title="Insert Link">
                    <Link2 className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" className="p-1.5 rounded hover:bg-[#f8f9ff] hover:text-[#0b1c30]" title="Bullet List">
                    <List className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" className="p-1.5 rounded hover:bg-[#f8f9ff] hover:text-[#0b1c30]" title="Quote">
                    <Quote className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-[#737686]">
                    Markdown &amp; LaTeX supported
                  </span>
                </div>
              </div>

              <textarea
                value={questionContent}
                onChange={(e) => setQuestionContent(e.target.value)}
                placeholder="Detail your question (min 10 chars). For math notation use $y = R_{\Theta, m} x$..."
                rows={4}
                className="w-full rounded-xl border border-[#e2e8f0] bg-[#f8f9ff] p-4 text-xs text-[#0b1c30] placeholder:text-[#737686] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563eb] leading-relaxed"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-[#737686]">
                  Attach contextual anchor:
                </span>
                {hasPlayheadAnchor && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eff4ff] px-2.5 py-1 text-[11px] font-semibold text-[#2563eb] border border-[#dce9ff]">
                    <Clock className="h-3 w-3" />
                    <span>@ 14:22 (Current Playhead)</span>
                    <button
                      type="button"
                      onClick={() => setHasPlayheadAnchor(false)}
                      className="hover:text-red-600 ml-0.5"
                    >
                      &times;
                    </button>
                  </span>
                )}
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-[#434655] hover:bg-[#f8f9ff]"
                >
                  <Paperclip className="h-3 w-3" />
                  <span>Attach Code (.py, .cu)</span>
                </button>
              </div>

              <div className="flex items-center gap-2.5 ml-auto">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsComposerOpen(false)}
                  className="h-9 px-4 text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isPostingThread || !questionTitle.trim() || !questionContent.trim()}
                  className="h-9 px-5 text-xs font-bold rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white gap-1.5 shadow-xs"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{isPostingThread ? "Posting..." : "Post Question"}</span>
                </Button>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* 2. Search, Filter Pills & Summary Metrics */}
      <div className="space-y-4">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-lg">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#737686] pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search questions, discussions, or code snippets in this lesson..."
              className="w-full h-10 pl-10 pr-4 rounded-xl border border-[#e2e8f0] bg-white text-xs text-[#0b1c30] placeholder:text-[#737686] focus:outline-none focus:ring-2 focus:ring-[#2563eb] shadow-2xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[#737686] mr-1 hidden sm:inline">
              Filter:
            </span>
            {(
              [
                "Newest",
                "Most Upvoted",
                "Instructor Answered",
                "My Questions",
              ] as const
            ).map((filter) => {
              const isActive = activeFilter === filter;
              return (
                <button
                  key={filter}
                  type="button"
                  onClick={() => {
                    setActiveFilter(filter);
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    isActive
                      ? "bg-[#2563eb] text-white shadow-xs"
                      : "bg-white text-[#434655] hover:bg-[#f8f9ff] border border-[#e2e8f0]"
                  }`}
                >
                  {filter === "Instructor Answered" && (
                    <CheckCircle2
                      className={`h-3.5 w-3.5 ${
                        isActive ? "text-white" : "text-emerald-600"
                      }`}
                    />
                  )}
                  <span>{filter}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sub-Header Metrics & Connection Mode Line */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#737686] border-b border-[#e2e8f0] pb-2 px-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-[#0b1c30]">
              {filteredThreads.length} Discussions
            </span>
            {/*
            <span>&bull;</span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                dataSource === "api"
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-slate-100 text-[#434655] border border-slate-200"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  dataSource === "api" ? "bg-emerald-500" : "bg-amber-500"
                }`}
              />
              <span>
                {dataSource === "api"
                  ? "Live Discussions API"
                  : "Demo Preview Mode"}
              </span>
            </span>
            */}
            {dataSource === "demo" && (
              <button
                type="button"
                onClick={fetchThreads}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563eb] hover:underline cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Sync Live</span>
              </button>
            )}
          </div>
          <div>
            Showing: Page {page} of {totalPages}
          </div>
        </div>

        {actionError && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-[#ba1a1a]" />
              <span>{actionError}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-xs font-bold hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      {/* 3. Discussion Threads Stream */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12 gap-2 text-xs text-[#737686]">
          <Loader2 className="h-4 w-4 animate-spin text-[#2563eb]" />
          <span>Loading lesson discussions...</span>
        </div>
      ) : (
        <div className="space-y-6">
          {filteredThreads.map((thread) => {
            const isThreadOwner = Boolean(
              currentUser?.id && thread.authorId && currentUser.id === thread.authorId,
            );
            const isEditingThis = editingThreadId === thread.id;

            return (
              <article
                key={thread.id}
                className="rounded-[16px] border border-[#e2e8f0] bg-white p-5 sm:p-6 shadow-xs space-y-4 transition-all"
              >
                {/* Thread Author Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={thread.avatar}
                      alt={thread.author}
                      className="h-10 w-10 rounded-full object-cover border border-[#e2e8f0]"
                    />
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-display text-sm font-bold text-[#0b1c30]">
                          {thread.author}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            thread.role === "Lead Instructor"
                              ? "bg-emerald-100 text-emerald-800"
                              : thread.role === "Teaching Assistant"
                              ? "bg-teal-100 text-teal-800"
                              : "bg-[#eff4ff] text-[#2563eb]"
                          }`}
                        >
                          {thread.role}
                        </span>
                        <span className="text-[11px] text-[#737686]">
                          {thread.timestamp}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 mt-1 text-[11px] font-medium text-[#2563eb]">
                        <span className="rounded-full bg-[#eff4ff] px-2 py-0.5 border border-[#dce9ff]">
                          {thread.contextBadge}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap justify-end">
                    {thread.isPinned && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                        <Pin className="h-3 w-3" />
                        <span>Pinned</span>
                      </span>
                    )}
                    {thread.statusBadge && (
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                        {thread.statusBadge}
                      </span>
                    )}
                    {canModerate && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleTogglePin(thread.id)}
                          className={`p-1.5 rounded text-[#737686] hover:bg-[#f8f9ff] cursor-pointer ${
                            thread.isPinned ? "text-amber-600" : "hover:text-[#0b1c30]"
                          }`}
                          title={thread.isPinned ? "Unpin thread" : "Pin thread"}
                        >
                          <Pin className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleLock(thread.id)}
                          className={`p-1.5 rounded text-[#737686] hover:bg-[#f8f9ff] cursor-pointer ${
                            thread.isLocked ? "text-[#ba1a1a]" : "hover:text-[#0b1c30]"
                          }`}
                          title={thread.isLocked ? "Unlock thread" : "Lock thread"}
                        >
                          {thread.isLocked ? (
                            <Lock className="h-3.5 w-3.5" />
                          ) : (
                            <Unlock className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </>
                    )}
                    {isThreadOwner && !isEditingThis && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingThreadId(thread.id);
                          setEditThreadTitle(thread.title);
                          setEditThreadContent(thread.content);
                        }}
                        className="p-1.5 rounded text-[#737686] hover:text-[#0b1c30] hover:bg-[#f8f9ff] cursor-pointer"
                        title="Edit thread"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {(isThreadOwner || canModerate) && (
                      <button
                        type="button"
                        onClick={() => handleDeleteThread(thread.id)}
                        className="p-1.5 rounded text-[#737686] hover:text-[#ba1a1a] hover:bg-[#f8f9ff] cursor-pointer"
                        title="Delete thread"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Thread Title & Content OR Edit Form */}
                {isEditingThis ? (
                  <div className="space-y-3 rounded-xl border border-[#dce9ff] bg-[#f8f9ff] p-4">
                    <input
                      type="text"
                      value={editThreadTitle}
                      onChange={(e) => setEditThreadTitle(e.target.value)}
                      className="w-full rounded-lg border border-[#e2e8f0] bg-white px-3 py-2 text-xs font-bold text-[#0b1c30]"
                    />
                    <textarea
                      value={editThreadContent}
                      onChange={(e) => setEditThreadContent(e.target.value)}
                      rows={4}
                      className="w-full rounded-lg border border-[#e2e8f0] bg-white p-3 text-xs text-[#434655]"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditingThreadId(null)}
                        className="h-8 text-xs"
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handleSaveThreadEdit(thread.id)}
                        className="h-8 text-xs font-bold bg-[#2563eb] hover:bg-[#1d4ed8] text-white"
                      >
                        Save Changes
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <h3 className="font-display text-base font-bold text-[#0b1c30] leading-snug">
                      {thread.title}
                    </h3>
                    <div className="text-xs text-[#434655] leading-relaxed whitespace-pre-line space-y-3">
                      <p>{thread.content}</p>
                      {thread.codeSnippet && (
                        <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0f172a] shadow-inner mt-2">
                          <div className="flex items-center justify-between border-b border-slate-800 bg-[#0b1c30] px-4 py-2 text-[11px] text-slate-400">
                            <span className="font-mono text-teal-400">
                              {thread.codeSnippet.filename}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">
                              {thread.codeSnippet.tag}
                            </span>
                          </div>
                          <pre className="p-4 font-mono text-xs text-slate-200 leading-relaxed overflow-x-auto">
                            <code>{thread.codeSnippet.code}</code>
                          </pre>
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* Thread Footer Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#f0f2f5] text-xs">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleThreadUpvote(thread.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-semibold transition-all cursor-pointer ${
                        thread.hasUpvoted
                          ? "border-[#2563eb] bg-[#eff4ff] text-[#2563eb]"
                          : "border-[#e2e8f0] bg-white text-[#434655] hover:bg-[#f8f9ff]"
                      }`}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                      <span>{thread.upvotes}</span>
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(thread.isLocked)}
                      onClick={() => {
                        if (!thread.repliesLoaded) {
                          handleLoadThreadReplies(thread.id);
                        }
                        setReplyError(null);
                        setReplyBoxTarget((prev) =>
                          prev?.threadId === thread.id && !prev.parentId
                            ? null
                            : { threadId: thread.id, replyToName: thread.author },
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#e2e8f0] bg-white font-semibold text-[#434655] hover:bg-[#f8f9ff] transition-all cursor-pointer disabled:opacity-50"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>
                        {thread.commentsCount ?? thread.replies.length} Replies
                      </span>
                    </button>
                  </div>

                  <div className="flex items-center gap-3 text-[#737686]">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 hover:text-[#0b1c30] transition-colors cursor-pointer"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      <span>Share</span>
                    </button>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 hover:text-[#0b1c30] transition-colors cursor-pointer"
                    >
                      <Bookmark className="h-3.5 w-3.5" />
                      <span>Bookmark</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenReport(
                          thread.title,
                          thread.author,
                          "thread",
                          thread.id,
                        )
                      }
                      className="inline-flex items-center gap-1 hover:text-[#ba1a1a] transition-colors cursor-pointer"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      <span>Report</span>
                    </button>
                  </div>
                </div>

                {/* Nested Replies Container */}
                {thread.replies.length > 0 && (
                  <div className="space-y-3 pt-3 pl-3 sm:pl-6 border-l-2 border-[#e2e8f0]">
                    {thread.replies.map((reply) => (
                      <ReplyItem
                        key={reply.id}
                        threadId={thread.id}
                        reply={reply}
                        isThreadLocked={thread.isLocked}
                        canModerate={canModerate}
                        currentUserId={currentUser?.id}
                        onToggleUpvote={handleToggleReplyUpvote}
                        onStartReply={(tId, parentId, authorName) => {
                          setReplyError(null);
                          setReplyBoxTarget({
                            threadId: tId,
                            parentId,
                            replyToName: authorName,
                          });
                        }}
                        onReport={(title, author, replyId) =>
                          handleOpenReport(title, author, "comment", replyId)
                        }
                        onToggleEndorse={handleToggleEndorse}
                        onUpdateComment={handleUpdateComment}
                        onDeleteComment={handleDeleteComment}
                      />
                    ))}
                  </div>
                )}

                {/* Inline Reply Input Box */}
                {replyBoxTarget?.threadId === thread.id && !thread.isLocked && (
                  <div className="pt-2 pl-3 sm:pl-6 space-y-2">
                    {replyError && (
                      <p className="text-[11px] text-[#ba1a1a]">{replyError}</p>
                    )}
                    <div className="flex items-start gap-2">
                      <textarea
                        value={replyContent}
                        onChange={(e) => setReplyContent(e.target.value)}
                        placeholder={`Reply to ${
                          replyBoxTarget.replyToName || thread.author
                        }...`}
                        rows={2}
                        className="flex-1 rounded-xl border border-[#e2e8f0] bg-[#f8f9ff] p-3 text-xs text-[#0b1c30] placeholder:text-[#737686] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563eb]"
                      />
                      <div className="flex flex-col gap-1.5 shrink-0">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handlePostReply(thread.id)}
                          disabled={isPostingReply || !replyContent.trim()}
                          className="h-8 px-3 text-xs font-bold rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white"
                        >
                          {isPostingReply ? "..." : "Reply"}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setReplyBoxTarget(null);
                            setReplyContent("");
                            setReplyError(null);
                          }}
                          className="h-7 px-2 text-[11px]"
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* 4. Pagination Bar */}
      <div className="flex items-center justify-between pt-4 border-t border-[#e2e8f0] text-xs">
        <Button
          variant="outline"
          size="sm"
          className="h-8 px-3 text-xs font-semibold rounded-lg"
          disabled={page <= 1}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
        >
          &larr; Previous
        </Button>
        <div className="flex items-center gap-1.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#2563eb] text-white font-bold text-xs shadow-xs">
            {page}
          </span>
          <span className="text-xs text-[#737686]">of {totalPages}</span>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="h-8 px-3 text-xs font-semibold rounded-lg"
          disabled={page >= totalPages}
          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
        >
          Next &rarr;
        </Button>
      </div>

      {/* 5. Report Content Modal */}
      <ReportModal
        isOpen={reportModalData.isOpen}
        onClose={() =>
          setReportModalData((prev) => ({ ...prev, isOpen: false }))
        }
        itemTitle={reportModalData.itemTitle}
        authorName={reportModalData.authorName}
        targetType={reportModalData.targetType}
        targetId={reportModalData.targetId}
      />
    </div>
  );
}
