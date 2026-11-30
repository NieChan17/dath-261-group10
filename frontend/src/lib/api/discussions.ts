import { apiClient } from '../api';
import type {
  CreateCommentPayload,
  CreateThreadPayload,
  DiscussionThreadDetail,
  DiscussionThreadSummary,
  QueryThreadsParams,
  UpdateCommentPayload,
  UpdateThreadPayload,
} from '@/types/discussion';

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
  meta?: any;
}

/**
 * Lấy danh sách chủ đề thảo luận trong bài học
 */
export async function getLessonThreads(
  lessonId: string,
  params?: QueryThreadsParams,
): Promise<ApiResponse<DiscussionThreadSummary[]>> {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set('page', params.page.toString());
  if (params?.limit) searchParams.set('limit', params.limit.toString());
  if (params?.search) searchParams.set('search', params.search);
  if (params?.sortBy) searchParams.set('sortBy', params.sortBy);

  const queryStr = searchParams.toString();
  const endpoint = `/v1/lessons/${lessonId}/threads${queryStr ? `?${queryStr}` : ''}`;

  return apiClient<ApiResponse<DiscussionThreadSummary[]>>(endpoint, {
    method: 'GET',
    credentials: 'include',
  });
}

/**
 * Tạo chủ đề thảo luận mới trong bài học
 */
export async function createLessonThread(
  lessonId: string,
  payload: CreateThreadPayload,
): Promise<ApiResponse<DiscussionThreadSummary>> {
  return apiClient<ApiResponse<DiscussionThreadSummary>>(`/v1/lessons/${lessonId}/threads`, {
    method: 'POST',
    credentials: 'include',
    body: JSON.stringify(payload),
  });
}

/**
 * Lấy chi tiết chủ đề thảo luận kèm cây bình luận lồng nhau
 */
export async function getThreadDetail(
  threadId: string,
): Promise<ApiResponse<DiscussionThreadDetail>> {
  return apiClient<ApiResponse<DiscussionThreadDetail>>(`/v1/threads/${threadId}`, {
    method: 'GET',
    credentials: 'include',
  });
}

/**
 * Cập nhật chủ đề thảo luận (tác giả)
 */
export async function updateThread(
  threadId: string,
  payload: UpdateThreadPayload,
): Promise<ApiResponse<any>> {
  return apiClient<ApiResponse<any>>(`/v1/threads/${threadId}`, {
    method: 'PUT',
    credentials: 'include',
    body: JSON.stringify(payload),
  });
}

/**
 * Xóa chủ đề thảo luận
 */
export async function deleteThread(threadId: string): Promise<ApiResponse<any>> {
  return apiClient<ApiResponse<any>>(`/v1/threads/${threadId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
}

/**
 * Ghim hoặc bỏ ghim chủ đề thảo luận
 */
export async function togglePinThread(
  threadId: string,
): Promise<ApiResponse<{ isPinned: boolean }>> {
  return apiClient<ApiResponse<{ isPinned: boolean }>>(`/v1/threads/${threadId}/pin`, {
    method: 'PATCH',
    credentials: 'include',
  });
}

/**
 * Khóa hoặc mở khóa chủ đề thảo luận
 */
export async function toggleLockThread(
  threadId: string,
): Promise<ApiResponse<{ isLocked: boolean }>> {
  return apiClient<ApiResponse<{ isLocked: boolean }>>(`/v1/threads/${threadId}/lock`, {
    method: 'PATCH',
    credentials: 'include',
  });
}

/**
 * Thích hoặc bỏ thích chủ đề thảo luận
 */
export async function toggleThreadVote(
  threadId: string,
): Promise<ApiResponse<{ hasVoted: boolean; upvotes: number }>> {
  return apiClient<ApiResponse<{ hasVoted: boolean; upvotes: number }>>(
    `/v1/threads/${threadId}/vote`,
    {
      method: 'POST',
      credentials: 'include',
    },
  );
}

/**
 * Thêm bình luận hoặc câu trả lời lồng nhau
 */
export async function createComment(
  threadId: string,
  payload: CreateCommentPayload,
): Promise<ApiResponse<any>> {
  return apiClient<ApiResponse<any>>(`/v1/threads/${threadId}/comments`, {
    method: 'POST',
    credentials: 'include',
    body: JSON.stringify(payload),
  });
}

/**
 * Cập nhật bình luận
 */
export async function updateComment(
  commentId: string,
  payload: UpdateCommentPayload,
): Promise<ApiResponse<any>> {
  return apiClient<ApiResponse<any>>(`/v1/comments/${commentId}`, {
    method: 'PUT',
    credentials: 'include',
    body: JSON.stringify(payload),
  });
}

/**
 * Xóa bình luận
 */
export async function deleteComment(commentId: string): Promise<ApiResponse<any>> {
  return apiClient<ApiResponse<any>>(`/v1/comments/${commentId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
}

/**
 * Giảng viên chứng thực câu trả lời chính xác
 */
export async function toggleEndorseComment(
  commentId: string,
): Promise<ApiResponse<{ isEndorsed: boolean }>> {
  return apiClient<ApiResponse<{ isEndorsed: boolean }>>(`/v1/comments/${commentId}/endorse`, {
    method: 'PATCH',
    credentials: 'include',
  });
}

/**
 * Thích hoặc bỏ thích bình luận
 */
export async function toggleCommentVote(
  commentId: string,
): Promise<ApiResponse<{ hasVoted: boolean; upvotes: number }>> {
  return apiClient<ApiResponse<{ hasVoted: boolean; upvotes: number }>>(
    `/v1/comments/${commentId}/vote`,
    {
      method: 'POST',
      credentials: 'include',
    },
  );
}
