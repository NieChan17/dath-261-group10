import { AdminHeading } from "@/components/admin/admin-ui";
import { Card, CardContent } from "@/components/ui/card";

export default function AuditLogsPage() {
  return (
    <div data-component="AdminLogsPage" className="space-y-6">
      <AdminHeading title="Audit Logs" description="Review administrative activity." />
      <Card>
        <CardContent className="space-y-2 p-6">
          <h2 className="text-lg font-semibold">Audit logs are unavailable</h2>
          <p className="text-sm text-muted-foreground">
            The backend needs an Admin audit endpoint that returns recorded actions, actors, targets, and timestamps.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
