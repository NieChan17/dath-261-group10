"use client";

import * as React from "react";
import { LearnerWorkspaceGuard } from "@/components/auth/learner-guard";

export default function AssignmentsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <LearnerWorkspaceGuard>{children}</LearnerWorkspaceGuard>;
}

