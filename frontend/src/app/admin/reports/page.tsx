"use client";

import * as React from "react";
import { useAdminDemo } from "@/components/admin/admin-demo-provider";
import {
  AdminHeading,
  AdminTable,
  controlClass,
  displayDate,
  EmptyRows,
  matches,
  Pagination,
} from "@/components/admin/admin-ui";
import { ApiReportReviewDialog } from "@/components/admin/api-report-dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getAllReports } from "@/lib/api/reports";
import { mapApiReportStatusToUi } from "@/lib/m5-adapters";
import type {
  AbuseReportItem,
  AbuseReportStatus,
  AbuseTargetType,
} from "@/types/report";

const reportStatusClass: Partial<Record<AbuseReportStatus, string>> = {
  investigating: "bg-amber-100 text-amber-900",
  dismissed: "bg-gray-100 text-gray-800",
};

type ReportsState =
  | { phase: "loading" | "error" }
  | { phase: "ready"; reports: AbuseReportItem[]; total: number; totalPages: number };

export default function AdminReportsPage() {
  const { announce } = useAdminDemo();
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [targetType, setTargetType] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [list, setList] = React.useState<ReportsState>({ phase: "loading" });
  const [revision, setRevision] = React.useState(0);
  const refreshReports = () => setRevision((current) => current + 1);

  React.useEffect(() => {
    let active = true;
    setList({ phase: "loading" });

    getAllReports({
      page,
      limit: 10,
      status: status ? status.toLowerCase() as AbuseReportStatus : undefined,
      targetType: targetType ? targetType as AbuseTargetType : undefined,
    }).then((res) => {
      if (!active) return;
      if (!res.success || !Array.isArray(res.data)) {
        setList({ phase: "error" });
        return;
      }
      setList({
        phase: "ready",
        reports: res.data,
        total: res.meta?.total ?? res.data.length,
        totalPages: Math.max(1, res.meta?.totalPages ?? 1),
      });
    }).catch(() => {
      if (active) setList({ phase: "error" });
    });

    return () => { active = false; };
  }, [page, status, targetType, revision]);

  const apiReports = list.phase === "ready" ? list.reports : [];
  const filteredApi = apiReports.filter((report) =>
    matches(
      search,
      report.id,
      report.targetType,
      report.targetPreview?.title || "",
      report.targetPreview?.snippet || "",
      report.reason,
      report.resolutionNote || "",
    ),
  );
  const selectedApi = apiReports.find((report) => report.id === selectedId);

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
        {list.phase === "ready" && <Badge variant="secondary">Live Moderation API</Badge>}
      </div>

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
            {["Pending", "Investigating", "Resolved", "Dismissed"].map((value) => (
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

      {list.phase === "loading" && <p role="status">Loading reports?</p>}
      {list.phase === "error" && (
        <div className="space-y-3">
          <p role="alert" className="text-sm font-medium text-destructive">Could not load reports.</p>
          <Button variant="outline" onClick={refreshReports}>Retry</Button>
        </div>
      )}
      {list.phase === "ready" && (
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
                    className={reportStatusClass[report.status]}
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
            {!apiReports.length ? (
              <tr>
                <td colSpan={5}>
                  <div className="space-y-3 py-6 text-center">
                    <p role="status">No reports found.</p>
                    {(search || status || targetType) && (
                      <Button variant="outline" onClick={clear}>Clear Filters</Button>
                    )}
                  </div>
                </td>
              </tr>
            ) : !filteredApi.length && <EmptyRows columns={5} onClear={clear} />}
          </AdminTable>
          <Pagination
            page={page}
            totalPages={list.totalPages}
            total={list.total}
            onPage={setPage}
          />
          {selectedApi && (
            <ApiReportReviewDialog
              key={selectedApi.id}
              report={selectedApi}
              onClose={() => setSelectedId(null)}
              onResolved={(_, msg) => {
                announce(msg);
                refreshReports();
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
