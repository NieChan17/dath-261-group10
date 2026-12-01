export interface AuthorInfo {
  id: string;
  fullName: string;
  email: string;
  avatarUrl?: string | null;
  role: string;
}

export interface CommentItem {
  id: string;
  threadId: string;
  parentId: string | null;
  content: string;
  isEndorsed: boolean;
  upvotes: number;
  hasVoted: boolean;
  createdAt: string;
  updatedAt: string;
  author: AuthorInfo;
  replies: CommentItem[];
}

export interface DiscussionThreadSummary {
  id: string;
  lessonId: string;
  title: string;
  content: string;
  isPinned: boolean;
  isLocked: boolean;
  isResolved: boolean;
  viewCount: number;
  upvotes: number;
  commentsCount: number;
  hasVoted: boolean;
  createdAt: string;
  updatedAt: string;
  author: AuthorInfo;
}

export interface DiscussionThreadDetail extends DiscussionThreadSummary {
  lessonTitle: string;
  courseId: string;
  courseTitle: string;
  comments: CommentItem[];
}

export interface QueryThreadsParams {
  page?: number;
  limit?: number;
  search?: string;
  sortBy?: 'latest' | 'top' | 'unanswered';
}

export interface CreateThreadPayload {
  title: string;
  content: string;
}

export interface UpdateThreadPayload {
  title?: string;
  content?: string;
}

export interface CreateCommentPayload {
  content: string;
  parentId?: string;
}

export interface UpdateCommentPayload {
  content: string;
}
