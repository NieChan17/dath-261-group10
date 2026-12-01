export type AbuseTargetType = 'thread' | 'comment' | 'user';

export type AbuseReason =
  | 'spam'
  | 'harassment'
  | 'hate_speech'
  | 'inappropriate_content'
  | 'plagiarism'
  | 'other';

export type AbuseReportStatus = 'pending' | 'investigating' | 'resolved' | 'dismissed';

export type AbuseActionTaken =
  | 'none'
  | 'content_hidden'
  | 'content_deleted'
  | 'user_warned'
  | 'dismissed';

export interface AbuseReportItem {
  id: string;
  targetType: AbuseTargetType;
  targetId: string;
  reason: AbuseReason;
  description: string | null;
  status: AbuseReportStatus;
  actionTaken: AbuseActionTaken;
  resolutionNote: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  reporter?: {
    id: string;
    fullName: string;
    email: string;
  };
  resolver?: {
    id: string;
    fullName: string;
  } | null;
  targetPreview?: {
    title?: string;
    snippet?: string;
    authorId?: string;
    authorName?: string;
    isHidden?: boolean;
    threadId?: string;
    email?: string;
  } | null;
}

export interface CreateReportPayload {
  targetType: AbuseTargetType;
  targetId: string;
  reason: AbuseReason;
  description?: string;
}

export interface ResolveReportPayload {
  status: 'resolved' | 'dismissed' | 'investigating';
  actionTaken?: AbuseActionTaken;
  resolutionNote?: string;
}

export interface QueryReportsParams {
  page?: number;
  limit?: number;
  status?: AbuseReportStatus;
  targetType?: AbuseTargetType;
}
