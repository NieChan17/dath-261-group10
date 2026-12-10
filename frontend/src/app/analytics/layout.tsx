"use client";

import * as React from "react";
import { LearnerWorkspaceGuard } from "@/components/auth/learner-guard";

export default function AnalyticsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <LearnerWorkspaceGuard>{children}</LearnerWorkspaceGuard>;
}

