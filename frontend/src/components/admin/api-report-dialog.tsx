"use client";

import * as React from "react";
import {
  controlClass,
  DemoDialog,
  Detail,
  displayDate,
} from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { resolveAbuseReport } from "@/lib/api/reports";
import {
  mapApiReportStatusToUi,
  REPORT_ACTION_OPTIONS,
} from "@/lib/m5-adapters";
import type { AbuseActionTaken, AbuseReportItem } from "@/types/report";

export interface ApiReportReviewDialogProps {
  report: AbuseReportItem;
  onClose: () => void;
  onResolved: (updatedReportId: string, summaryMessage: string) => void;
}

/** Modal dialog for reviewing and resolving a real M5 backend abuse report. */
export function ApiReportReviewDialog({
  report,
  onClose,
  onResolved,
}: ApiReportReviewDialogProps) {
  const [status, setStatus] = React.useState<"investigating" | "resolved" | "dismissed">(
    report.status === "dismissed"
      ? "dismissed"
      : report.status === "investigating"
      ? "investigating"
      : "resolved",
  );
  const [actionTaken, setActionTaken] = React.useState<AbuseActionTaken>(
    report.actionTaken || "none",
  );
  const [resolutionNote, setResolutionNote] = React.useState(
    report.resolutionNote || "",
  );
  const [isSaving, setIsSaving] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setErrorMessage(null);
    try {
      await resolveAbuseReport(report.id, {
        status,
        actionTaken,
        ...(resolutionNote.trim()
          ? { resolutionNote: resolutionNote.trim() }
          : {}),
      });
      onResolved(
        report.id,
        `Report ${report.id.slice(0, 8)} updated to ${mapApiReportStatusToUi(status)} (${actionTaken}).`,
      );
      onClose();
    } catch (err: any) {
      setErrorMessage(err?.message || "Failed to update abuse report.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <DemoDialog
      title={`Review Report ${report.id.slice(0, 8)}`}
      description="Moderation actions apply live to the backend database and notify the reporter."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Detail label="Status">
          <Badge variant={report.status === "pending" ? "outline" : "secondary"}>
            {mapApiReportStatusToUi(report.status)}
          </Badge>
        </Detail>

        <Detail label="Target">
          <span className="font-mono text-xs">
            {report.targetType} · {report.targetId}
          </span>
          {report.targetPreview?.title && (
            <p className="mt-1 font-semibold">{report.targetPreview.title}</p>
          )}
        </Detail>

        {report.targetPreview?.snippet && (
          <Detail label="Content Preview">
            <blockquote className="rounded-lg border-l-4 border-primary bg-muted/40 p-3">
              {report.targetPreview.snippet}
            </blockquote>
          </Detail>
        )}

        <Detail label="Author / Reporter">
          Author: {report.targetPreview?.authorName || "Unknown"} · Reporter:{" "}
          {report.reporter?.fullName || "Unknown"} ({displayDate(report.createdAt)})
        </Detail>

        <Detail label="Reason & Description">
          <span className="font-semibold">{report.reason}</span>
          {report.description ? `\n${report.description}` : ""}
        </Detail>

        {errorMessage && (
          <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            {errorMessage}
          </p>
        )}

        <div className="space-y-2">
          <label htmlFor="api-report-status" className="text-sm font-medium">
            Review Outcome
          </label>
          <select
            id="api-report-status"
            className={controlClass}
            value={status}
            onChange={(e) =>
              setStatus(
                e.target.value as "investigating" | "resolved" | "dismissed",
              )
            }
          >
            <option value="investigating">Investigating</option>
            <option value="resolved">Resolved</option>
            <option value="dismissed">Dismissed</option>
          </select>
        </div>

        <div className="space-y-2">
          <label htmlFor="api-report-action" className="text-sm font-medium">
            Moderation Action
          </label>
          <select
            id="api-report-action"
            className={controlClass}
            value={actionTaken}
            onChange={(e) => setActionTaken(e.target.value as AbuseActionTaken)}
          >
            {REPORT_ACTION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <label htmlFor="api-report-note" className="text-sm font-medium">
            Resolution Note
          </label>
          <textarea
            id="api-report-note"
            rows={3}
            maxLength={1000}
            className={`${controlClass} h-auto py-3`}
            value={resolutionNote}
            onChange={(e) => setResolutionNote(e.target.value)}
            placeholder="Optional explanation sent to moderation logs and reporter..."
          />
        </div>

        <Button type="submit" disabled={isSaving}>
          {isSaving ? "Saving..." : "Apply Moderation Decision"}
        </Button>
      </form>
    </DemoDialog>
  );
}
