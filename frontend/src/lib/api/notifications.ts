import { apiClient } from '../api';
import type {
  NotificationItem,
  NotificationsListResponse,
  QueryNotificationsParams,
} from '@/types/notification';

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
  meta?: any;
}

/**
 * Lấy danh sách thông báo của người dùng hiện tại
 */
export async function getMyNotifications(
  params?: QueryNotificationsParams,
): Promise<NotificationsListResponse> {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set('page', params.page.toString());
  if (params?.limit) searchParams.set('limit', params.limit.toString());
  if (params?.unreadOnly) searchParams.set('unreadOnly', 'true');

  const queryStr = searchParams.toString();
  const endpoint = `/v1/notifications${queryStr ? `?${queryStr}` : ''}`;

  return apiClient<NotificationsListResponse>(endpoint, {
    method: 'GET',
    credentials: 'include',
  });
}

/**
 * Lấy số lượng thông báo chưa đọc (badge count)
 */
export async function getUnreadNotificationsCount(): Promise<{
  success: boolean;
  unreadCount: number;
}> {
  return apiClient<{ success: boolean; unreadCount: number }>(
    '/v1/notifications/unread-count',
    {
      method: 'GET',
      credentials: 'include',
    },
  );
}

/**
 * Đánh dấu một thông báo là đã đọc
 */
export async function markNotificationAsRead(
  notificationId: string,
): Promise<ApiResponse<NotificationItem>> {
  return apiClient<ApiResponse<NotificationItem>>(`/v1/notifications/${notificationId}/read`, {
    method: 'PATCH',
    credentials: 'include',
  });
}

/**
 * Đánh dấu toàn bộ thông báo là đã đọc
 */
export async function markAllNotificationsAsRead(): Promise<ApiResponse<any>> {
  return apiClient<ApiResponse<any>>('/v1/notifications/read-all', {
    method: 'PATCH',
    credentials: 'include',
  });
}

/**
 * Xóa một thông báo
 */
export async function deleteNotification(notificationId: string): Promise<ApiResponse<any>> {
  return apiClient<ApiResponse<any>>(`/v1/notifications/${notificationId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
}

/**
 * Xóa toàn bộ thông báo đã đọc
 */
export async function clearAllReadNotifications(): Promise<ApiResponse<any>> {
  return apiClient<ApiResponse<any>>('/v1/notifications/read', {
    method: 'DELETE',
    credentials: 'include',
  });
}
