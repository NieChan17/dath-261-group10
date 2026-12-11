"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { extractAuthUser, getCurrentUser } from "@/lib/api/auth";
import { ROUTES } from "@/lib/constants";

interface LearnerWorkspaceGuardProps {
  children: React.ReactNode;
}

export function LearnerWorkspaceGuard({ children }: LearnerWorkspaceGuardProps) {
  const router = useRouter();
  const [status, setStatus] = React.useState<"checking" | "allowed">("checking");

  React.useEffect(() => {
    let active = true;

    async function verifyLearnerAccess() {
      const savedRole =
        typeof window !== "undefined" ? localStorage.getItem("edupulse_role") : null;

      try {
        const res = await getCurrentUser();
        const user = extractAuthUser(res);
        if (!active) return;

        if (user?.role === "instructor") {
          if (typeof window !== "undefined") {
            localStorage.setItem("edupulse_role", "instructor");
            localStorage.setItem("edupulse_user", JSON.stringify(user));
          }
          router.replace(ROUTES.INSTRUCTOR.OVERVIEW);
          return;
        }

        if (user?.role === "admin") {
          if (typeof window !== "undefined") {
            localStorage.setItem("edupulse_role", "admin");
            localStorage.setItem("edupulse_user", JSON.stringify(user));
          }
          router.replace(ROUTES.ADMIN.OVERVIEW);
          return;
        }

        if (user?.role === "student" && typeof window !== "undefined") {
          localStorage.setItem("edupulse_role", "learner");
          localStorage.setItem("edupulse_user", JSON.stringify(user));
        }

        setStatus("allowed");
      } catch {
        if (!active) return;
        if (savedRole === "instructor") {
          router.replace(ROUTES.INSTRUCTOR.OVERVIEW);
          return;
        }
        if (savedRole === "admin") {
          router.replace(ROUTES.ADMIN.OVERVIEW);
          return;
        }
        setStatus("allowed");
      }
    }

    verifyLearnerAccess();
    return () => {
      active = false;
    };
  }, [router]);

  if (status === "checking") {
    return (
      <div
        data-component="LearnerWorkspaceGuard"
        className="learner-guard__loader_01 flex min-h-[calc(100vh-8rem)] items-center justify-center bg-[#f8f9ff]"
      >
        <div className="flex items-center gap-2 text-xs text-[#737686]">
          <Loader2 className="h-4 w-4 animate-spin text-[#2563eb]" />
          <span>Verifying workspace permissions...</span>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

