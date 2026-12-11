import { apiClient } from '../api';
import type {
  AbuseReportItem,
  CreateReportPayload,
  QueryReportsParams,
  ResolveReportPayload,
} from '@/types/report';

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
  meta?: any;
}

/**
 * Gửi báo cáo vi phạm mới (chủ đề, bình luận hoặc người dùng)
 */
export async function createAbuseReport(
  payload: CreateReportPayload,
): Promise<ApiResponse<AbuseReportItem>> {
  return apiClient<ApiResponse<AbuseReportItem>>('/v1/reports', {
    method: 'POST',
    credentials: 'include',
    body: JSON.stringify(payload),
  });
}

/**
 * Lấy danh sách các báo cáo vi phạm do cá nhân gửi
 */
export async function getMyReports(
  params?: QueryReportsParams,
): Promise<ApiResponse<AbuseReportItem[]>> {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set('page', params.page.toString());
  if (params?.limit) searchParams.set('limit', params.limit.toString());

  const queryStr = searchParams.toString();
  const endpoint = `/v1/reports/my${queryStr ? `?${queryStr}` : ''}`;

  return apiClient<ApiResponse<AbuseReportItem[]>>(endpoint, {
    method: 'GET',
    credentials: 'include',
  });
}

/**
 * Lấy toàn bộ danh sách báo cáo vi phạm (Giảng viên, Admin)
 */
export async function getAllReports(
  params?: QueryReportsParams,
): Promise<ApiResponse<AbuseReportItem[]>> {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set('page', params.page.toString());
  if (params?.limit) searchParams.set('limit', params.limit.toString());
  if (params?.status) searchParams.set('status', params.status);
  if (params?.targetType) searchParams.set('targetType', params.targetType);

  const queryStr = searchParams.toString();
  const endpoint = `/v1/reports${queryStr ? `?${queryStr}` : ''}`;

  return apiClient<ApiResponse<AbuseReportItem[]>>(endpoint, {
    method: 'GET',
    credentials: 'include',
  });
}

/**
 * Xem chi tiết một báo cáo vi phạm
 */
export async function getReportDetail(
  reportId: string,
): Promise<ApiResponse<AbuseReportItem>> {
  return apiClient<ApiResponse<AbuseReportItem>>(`/v1/reports/${reportId}`, {
    method: 'GET',
    credentials: 'include',
  });
}

/**
 * Xử lý giải quyết hoặc bác bỏ báo cáo vi phạm (Giảng viên, Admin)
 */
export async function resolveAbuseReport(
  reportId: string,
  payload: ResolveReportPayload,
): Promise<ApiResponse<AbuseReportItem>> {
  return apiClient<ApiResponse<AbuseReportItem>>(`/v1/reports/${reportId}/resolve`, {
    method: 'PATCH',
    credentials: 'include',
    body: JSON.stringify(payload),
  });
}
