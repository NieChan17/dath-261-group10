"use client";

import * as React from "react";
import { useAdminDemo } from "@/components/admin/admin-demo-provider";
import {
  AdminHeading,
  AdminTable,
  ConfirmDemo,
  controlClass,
  DemoDialog,
  Detail,
  displayDate,
  EmptyRows,
  matches,
  Pagination,
} from "@/components/admin/admin-ui";
import { ApiReportReviewDialog } from "@/components/admin/api-report-dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { paginate } from "@/lib/admin-demo";
import { getAllReports } from "@/lib/api/reports";
import { mapApiReportStatusToUi } from "@/lib/m5-adapters";
import type { ContentReport, ReportStatus } from "@/types/admin";
import type {
  AbuseReportItem,
  AbuseReportStatus,
  AbuseTargetType,
} from "@/types/report";

function ReportDetails({
  report,
  onClose,
}: {
  report: ContentReport;
  onClose: () => void;
}) {
  const { state, dispatch, announce } = useAdminDemo();
  const [note, setNote] = React.useState(report.review?.note || "");
  const [outcome, setOutcome] = React.useState<"Resolved" | "Dismissed">(
    report.status === "Dismissed" ? "Dismissed" : "Resolved",
  );
  const [confirm, setConfirm] = React.useState(false);
  const changed =
    note.trim().length > 0 &&
    (report.status !== outcome || report.review?.note !== note.trim());
  const userName = (id: string) =>
    state.users.find((u) => u.id === id)?.fullName || "Not provided";
  return (
    <DemoDialog
      title={`Review ${report.id}`}
      description="Reviews update report status only in this frontend session and are not saved to the server. Content is never hidden, removed or edited."
      onClose={onClose}
    >
      <Detail label="Status">
        <Badge variant={report.status === "Pending" ? "outline" : "secondary"}>
          {report.status}
        </Badge>
      </Detail>
      <Detail label="Reported Content">
        {report.target.type} · {report.target.id}
        <br />
        {report.target.title}
      </Detail>
      <Detail label="Content">
        <blockquote className="rounded-lg border-l-4 border-primary bg-muted/40 p-3">
          {report.target.content}
        </blockquote>
      </Detail>
      <Detail label="Author / Course">
        {userName(report.target.authorId)} ·{" "}
        {state.courses.find((c) => c.id === report.target.courseId)?.title ||
          "Not provided"}
      </Detail>
      <Detail label="Reporter / Date">
        {userName(report.reporterId)} · {displayDate(report.reportedAt)}
      </Detail>
      <Detail label="Reason">{report.reason}</Detail>
      <Detail label="Previous Review">
        {report.review
          ? `${report.review.reviewerName} · ${displayDate(report.review.reviewedAt)}\n${report.review.note}`
          : "Not reviewed"}
      </Detail>
      <div className="space-y-2">
        <label htmlFor="review-outcome" className="text-sm font-medium">
          Review Outcome
        </label>
        <select
          id="review-outcome"
          className={controlClass}
          value={outcome}
          onChange={(e) =>
            setOutcome(e.target.value as "Resolved" | "Dismissed")
          }
        >
          <option>Resolved</option>
          <option>Dismissed</option>
        </select>
        <p className="text-xs text-muted-foreground">
          Resolved records a completed review; Dismissed records
          that no further report handling is needed. Neither action changes
          content.
        </p>
      </div>
      <div className="space-y-2">
        <label htmlFor="review-note" className="text-sm font-medium">
          Review Note (required)
        </label>
        <textarea
          id="review-note"
          required
          rows={4}
          maxLength={1000}
          className={`${controlClass} h-auto py-3`}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          aria-describedby="review-note-help"
        />
        <p id="review-note-help" className="text-xs text-muted-foreground">
          Enter a note to record a review. Maximum 1,000 characters. Unchanged
          reviews do not create events.
        </p>
      </div>
      <Button disabled={!changed} onClick={() => setConfirm(true)}>
        Review Changes
      </Button>
      {confirm && (
        <ConfirmDemo
          title="Apply this review?"
          onClose={() => setConfirm(false)}
          onConfirm={() => {
            dispatch({ type: "review", id: report.id, status: outcome, note });
            setConfirm(false);
            announce(
              `Review updated for ${report.id} in this frontend session only. Content unchanged; audit event recorded locally. Changes are not saved to the server.`,
            );
          }}
        >
          <div className="space-y-3">
            <p>
              {report.status} → <strong>{outcome}</strong>
            </p>
            <p className="whitespace-pre-wrap">{note.trim()}</p>
            <p className="text-sm text-muted-foreground">
              Only the report and audit history in this frontend session will change.
            </p>
          </div>
        </ConfirmDemo>
      )}
    </DemoDialog>
  );
}

export default function AdminReportsPage() {
  const { state, announce } = useAdminDemo();
  const [dataSource, setDataSource] = React.useState<"api" | "demo">("demo");
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [targetType, setTargetType] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  const [apiReports, setApiReports] = React.useState<AbuseReportItem[]>([]);
  const [apiTotal, setApiTotal] = React.useState(0);
  const [apiTotalPages, setApiTotalPages] = React.useState(1);
  const [isLoadingApi, setIsLoadingApi] = React.useState(false);

  const fetchApiReports = React.useCallback(async () => {
    setIsLoadingApi(true);
    try {
      const normalizedStatus = status
        ? (status.toLowerCase() as AbuseReportStatus)
        : undefined;
      const res = await getAllReports({
        page,
        limit: 10,
        ...(normalizedStatus ? { status: normalizedStatus } : {}),
        ...(targetType ? { targetType: targetType as AbuseTargetType } : {}),
      });
      setDataSource("api");
      setApiReports(Array.isArray(res.data) ? res.data : []);
      setApiTotal(res.meta?.total ?? (res.data?.length || 0));
      setApiTotalPages(res.meta?.totalPages ?? 1);
    } catch {
      setDataSource("demo");
    } finally {
      setIsLoadingApi(false);
    }
  }, [page, status, targetType]);

  React.useEffect(() => {
    fetchApiReports();
  }, [fetchApiReports]);

  const filteredDemo = state.reports.filter(
    (report) =>
      (!status || report.status === status) &&
      matches(
        search,
        report.id,
        report.target.title,
        report.target.content,
        report.target.type,
        report.reason,
        report.review?.note || "",
      ),
  );
  const demoResult = paginate(filteredDemo, page);

  const filteredApi = React.useMemo(() => {
    return apiReports.filter((r) =>
      matches(
        search,
        r.id,
        r.targetType,
        r.targetPreview?.title || "",
        r.targetPreview?.snippet || "",
        r.reason,
        r.resolutionNote || "",
      ),
    );
  }, [apiReports, search]);

  React.useEffect(() => {
    if (dataSource === "demo" && page !== demoResult.page) {
      setPage(demoResult.page);
    }
  }, [dataSource, page, demoResult.page]);

  const selectedDemo =
    dataSource === "demo"
      ? state.reports.find((report) => report.id === selectedId)
      : undefined;
  const selectedApi =
    dataSource === "api"
      ? apiReports.find((report) => report.id === selectedId)
      : undefined;

  const clear = () => {
    setSearch("");
    setStatus("");
    setTargetType("");
    setPage(1);
  };

  return (
    <div
      data-component="AdminReportsPage"
      className="admin-reports__container_01 space-y-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <AdminHeading
          title="Content Reports"
          description="Review reported discussion threads, comments, and moderation actions."
        />
        <div className="flex items-center gap-2">
          <Badge variant={dataSource === "api" ? "secondary" : "outline"}>
            {dataSource === "api" ? "Live Moderation API" : "Demo Fixture Mode"}
          </Badge>
          {dataSource === "demo" && (
            <Button
              variant="outline"
              size="sm"
              disabled={isLoadingApi}
              onClick={fetchApiReports}
            >
              {isLoadingApi ? "Connecting..." : "Sync Live"}
            </Button>
          )}
        </div>
      </div>

      <p className="text-sm text-muted-foreground">
        {dataSource === "api"
          ? "Connected to backend moderation endpoints (/api/v1/reports). Decisions apply immediately and notify reporters."
          : "Review outcomes: Pending, Resolved or Dismissed. Reviews update local demo reports when backend is offline."}
      </p>

      <div className="grid gap-4 sm:grid-cols-[1fr_200px_180px]">
        <div className="space-y-2">
          <label htmlFor="report-search" className="text-sm font-medium">
            Search Reports
          </label>
          <Input
            id="report-search"
            placeholder="Content, reason, report ID or review note"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="space-y-2">
          <label htmlFor="report-status-filter" className="text-sm font-medium">
            Report Status
          </label>
          <select
            id="report-status-filter"
            className={controlClass}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            {(dataSource === "api"
              ? ["Pending", "Investigating", "Resolved", "Dismissed"]
              : (["Pending", "Resolved", "Dismissed"] as ReportStatus[])
            ).map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <label htmlFor="report-type-filter" className="text-sm font-medium">
            Target Type
          </label>
          <select
            id="report-type-filter"
            className={controlClass}
            value={targetType}
            disabled={dataSource === "demo"}
            onChange={(e) => {
              setTargetType(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All targets</option>
            <option value="thread">Thread</option>
            <option value="comment">Comment</option>
            <option value="user">User</option>
          </select>
        </div>
      </div>

      {dataSource === "api" ? (
        <>
          <AdminTable
            caption="Content reports (Live API)"
            columns={[
              "Report / Content",
              "Reason",
              "Reported",
              "Status",
              "Actions",
            ]}
          >
            {filteredApi.map((report) => (
              <tr key={report.id}>
                <td className="max-w-xs">
                  <p className="font-mono text-xs text-muted-foreground">
                    {report.id.slice(0, 8)} · {report.targetType}
                  </p>
                  <p className="mt-1 font-semibold truncate">
                    {report.targetPreview?.title ||
                      report.targetPreview?.snippet ||
                      report.targetId}
                  </p>
                </td>
                <td className="max-w-xs break-words">{report.reason}</td>
                <td className="whitespace-nowrap text-xs text-muted-foreground">
                  {displayDate(report.createdAt)}
                </td>
                <td>
                  <Badge
                    variant={report.status === "pending" ? "outline" : "secondary"}
                  >
                    {mapApiReportStatusToUi(report.status)}
                  </Badge>
                </td>
                <td>
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={`Review ${report.id}`}
                    onClick={() => setSelectedId(report.id)}
                  >
                    View / Review
                  </Button>
                </td>
              </tr>
            ))}
            {!filteredApi.length && <EmptyRows columns={5} onClear={clear} />}
          </AdminTable>
          <Pagination
            page={page}
            totalPages={apiTotalPages}
            total={apiTotal}
            onPage={setPage}
          />
          {selectedApi && (
            <ApiReportReviewDialog
              key={selectedApi.id}
              report={selectedApi}
              onClose={() => setSelectedId(null)}
              onResolved={(_, msg) => {
                announce(msg);
                fetchApiReports();
              }}
            />
          )}
        </>
      ) : (
        <>
          <AdminTable
            caption="Content reports"
            columns={[
              "Report / Content",
              "Reason",
              "Reported",
              "Status",
              "Actions",
            ]}
          >
            {demoResult.rows.map((report) => (
              <tr key={report.id}>
                <td className="max-w-xs">
                  <p className="font-mono text-xs text-muted-foreground">
                    {report.id} · {report.target.type}
                  </p>
                  <p className="mt-1 font-semibold">{report.target.title}</p>
                </td>
                <td className="max-w-xs break-words">{report.reason}</td>
                <td className="whitespace-nowrap text-xs text-muted-foreground">
                  {displayDate(report.reportedAt)}
                </td>
                <td>
                  <Badge
                    variant={report.status === "Pending" ? "outline" : "secondary"}
                  >
                    {report.status}
                  </Badge>
                </td>
                <td>
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={`Review ${report.id}`}
                    onClick={() => setSelectedId(report.id)}
                  >
                    View / Review
                  </Button>
                </td>
              </tr>
            ))}
            {!filteredDemo.length && <EmptyRows columns={5} onClear={clear} />}
          </AdminTable>
          <Pagination {...demoResult} onPage={setPage} />
          {selectedDemo && (
            <ReportDetails
              key={selectedDemo.id}
              report={selectedDemo}
              onClose={() => setSelectedId(null)}
            />
          )}
        </>
      )}
    </div>
  );
}
