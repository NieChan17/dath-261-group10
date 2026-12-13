# EduPulse LMS — Final Live Demo & Backup Video Script (CO3103)

> **Course:** CO3103 – Programming Integration Project (Software Engineering, Semester 261)  
> **Group:** Group 10 — _EduPulse: Production-Ready Online Learning Platform_  
> **Advanced Components:** Track 1 (Grounded AI Tutor with Hybrid RRF + Cosine Guardrail) & Isolated Code Execution Sandbox (Docker `cgroups v2`)  
> **Target Duration:** ~4 minutes 00 seconds – 4 minutes 30 seconds (strictly under 5 minutes)  
> **Language Policy:** Strictly English (per Syllabus Section 8.1.1)  
> **Backup Video:** `demo/edupulse-demo.webm` (recorded 1:1 with this script)

---

## 1. Pre-Demo Checklist & Credentials

Before presenting or playing the backup video, verify:

- Deployment is accessible (production `https://edupulse-frontend-sgi4.onrender.com` or local `http://127.0.0.1:3000`).
- Seeded demo accounts (idempotent via `npm run db:seed`):
  - **Student:** `student@edupulse.hcmut.edu.vn` / `Student@123456`
  - **Instructor:** `instructor@edupulse.hcmut.edu.vn` / `Instructor@123456`
  - **Admin:** `admin@edupulse.hcmut.edu.vn` / `Admin@123456`
- Courseware embeddings are ingested in PostgreSQL `pgvector` (`material_embedding`) for `CO3001`.
- Docker sandbox runner image (`edupulse-python-runner:latest`) is ready (`GET /api/v1/sandbox/health` → `available: true`).

---

## 2. Suggested Team Role Allocation

| Presenter                                                          | Assigned Segment                      | Key Responsibility                                          |
| :----------------------------------------------------------------- | :------------------------------------ | :---------------------------------------------------------- |
| **Lâm Chí Nguyên** (Lead / FE)                                     | Intro + Scene 1–2 (Student Core Flow) | Problem–Solution framing, UI/UX walkthrough                 |
| **Nguyễn Đình Nhã** (AI / Data)                                    | Scene 3 (Grounded AI Tutor)           | Live RAG Citations, OOS Guardrail & 106-QA Benchmark        |
| **Nguyễn Hoàng Phúc Tâm** (QA / Sandbox)                           | Scene 4 (Docker Code Sandbox)         | cgroups v2 isolation, Pass vs. Syntax Error demo, E2E QA    |
| **Bùi Quang Đức** (FE) & **Nguyễn Huỳnh Tấn Phát** (BE)            | Scene 5 (Instructor Studio)           | Course authoring, curriculum builder, submissions & grading |
| **Ngô Võ Gia Minh** (BE) & **Nguyễn Hồng Thiện Nhân** (DevOps/Sec) | Scene 6 (Admin Governance) + Q&A      | RBAC, Admin KPIs/moderation, OWASP hardening & deployment   |

---

## 3. Scene-by-Scene Demo Script

### Scene 1 — Platform Entry & Student Authentication

**Goal:** Establish problem context, verify live deployment access, and authenticate as a Learner.

- **On-Screen Actions:**
  1. Open `/login`.
  2. Enter `student@edupulse.hcmut.edu.vn` and `Student@123456`.
  3. Click **Sign In & Enter Portal**.
  4. Land on the Student Home Dashboard (`/`) displaying active courses, learning stats, and quick navigation.
- **Narration (Problem → Solution → Evidence):**
  > _"University students often face fragmented course materials, slow assessment feedback, and generic AI chatbots that hallucinate outside the syllabus. EduPulse solves this by unifying core LMS workflows with a citation-grounded AI tutor and an isolated code execution sandbox. Let's sign in with our seeded Student account to walk through the live system."_
- **Expected UI Evidence:** Successful `POST /api/v1/auth/login` with HttpOnly session cookie; Student portal renders with zero console errors.

---

### Scene 2 — RBAC Verification & Core Learner Workflow

**Goal:** Prove strict Role-Based Access Control (Section 13) and walk through course discovery, learning progression, timed quiz auto-grading, and analytics.

- **On-Screen Actions:**
  1. **RBAC Proof:** Navigate directly to `/admin` while logged in as Student → system blocks access and redirects/denies entry.
  2. Navigate to `/courses` (Course Catalog), locate **CO3001 — Software Engineering**, and open its Course Detail page (`/courses/[id]`).
  3. Enter the **Learning Workspace** (`/courses/[id]/learn`), select **Lesson 1.3: OWASP Hardening**, and inspect the lesson materials.
  4. Open the **Timed Quiz** tab, click **Start Timed Quiz** (or view active attempt), select answers, and click **Submit Quiz Answers** → immediate server-side auto-graded result displays.
  5. Open `/analytics` briefly to confirm real-time progress telemetry reflects the learner's activity.
- **Narration:**
  > _"First, to verify security and access control, attempting to open `/admin` as a student is immediately blocked by our role guards. Next, from the course catalog, the learner opens CO3001, progresses through structured lessons, and completes a server-timed checkpoint quiz with instant automated grading. All progress synchronizes atomically to the learner's analytics dashboard."_
- **Expected UI Evidence:** `/admin` blocked for Student; CO3001 syllabus & lesson render; quiz score calculated and displayed; `/analytics` lists enrolled course progress.

---

### Scene 3 — Advanced Component 1: Grounded AI Tutor (Track 1)

**Goal:** Demonstrate RAG retrieval with clickable courseware citations and hallucination-resistant Out-of-Scope (OOS) refusal, paired with quantitative benchmark evidence.

- **On-Screen Actions:**
  1. Inside `/courses/[id]/learn`, click **Ask AI Tutor** to open the live `ChatDrawer` scoped to `CO3001`.
  2. **Test A — In-Scope Question:** Type `"What is HttpOnly cookie used for?"` and click **Ask**.
  3. Wait for response streaming to complete; highlight the grounded answer and the **Verified Citations `[1]`–`[3]`** pointing to the ingested courseware chunks.
  4. **Test B — Out-of-Scope (Guardrail) Question:** Type `"What is the weather forecast on Mars tomorrow?"` and click **Ask**.
  5. Show the deterministic refusal message stating the topic is outside the course materials and suggesting the course discussion forum—no hallucination.
  6. Close the AI Drawer.
- **Narration:**
  > _"Now for our primary advanced component: the Grounded AI Tutor powered by BAAI/bge-m3 embeddings, PostgreSQL pgvector, and Hybrid Reciprocal Rank Fusion. When asked an in-scope question about HttpOnly cookies, the tutor retrieves exact courseware chunks and streams a grounded answer with verifiable citations `[1]` through `[3]`. When asked an out-of-scope question about Mars weather, our cosine similarity guardrail at threshold $\tau = 0.55$ refuses to hallucinate and directs the student to the discussion forum. Across our 106-question bilingual benchmark, this hybrid pipeline achieved 96.6% Recall@5, 100% OOS rejection, and 0.92 RAGAS faithfulness."_
- **Expected UI Evidence:** HTTP 200 on `/api/v1/ai/ask`; In-Scope displays `[1]` citations; Out-of-Scope triggers clean refusal without duplicate forum text.

---

### Scene 4 — Isolated Code Execution Sandbox

**Goal:** Demonstrate safe, resource-constrained Python code execution in Docker (`cgroups v2`: 128MB RAM, 0.5 vCPU, `--network=none`) for both passing code and syntax errors.

- **On-Screen Actions:**
  1. Navigate to `/assignments` and open **Problem 1.3: Balanced Array Partition & Subset Sum** (`/assignments/asg-4`).
  2. **Case 1 — Starter Code Passes All Testcases:** Keep the provided starter Python solution (`can_partition`) in the Monaco Editor and click **Run Tests**.
  3. Show the green execution summary: **4 / 4 Passed (100%)** with per-case runtime metrics.
  4. **Case 2 — Syntax Error Handling:** Click into the Monaco Editor, append invalid syntax characters (e.g., `@@@syntax_error(((`), and click **Run Tests**.
  5. Switch to the **Stdout Console** tab to display the isolated Python `SyntaxError` stderr output clearly captured without crashing the platform.
- **Narration:**
  > _"For programming assessments, EduPulse runs student code inside ephemeral Docker containers restricted by Linux cgroups v2—128 MB RAM, half a vCPU, read-only root filesystem, and zero network access. Running the provided starter solution passes all 4 automated test cases cleanly. If we introduce invalid syntax into the editor and re-run, the sandbox safely catches and reports the compilation/syntax error in the console without affecting server stability."_
- **Expected UI Evidence:** Run 1 → `4 / 4 Passed (100%)`; Run 2 → `0 / 4 Passed` + `SyntaxError` visible in **Stdout Console**.

---

### Scene 5 — Instructor Studio Workflow

**Goal:** Demonstrate complete Instructor capabilities: dashboard overview, course & curriculum management, and submission grading workspace.

- **On-Screen Actions:**
  1. Navigate to `/login?role=instructor`, sign in with `instructor@edupulse.hcmut.edu.vn` / `Instructor@123456`.
  2. Land on `/instructor` (Instructor Workspace Dashboard).
  3. Open `/instructor/courses` to display live courses managed by the instructor (published and draft).
  4. Click **Edit** on a course (`/instructor/courses/[id]/edit`) to show syllabus/content authoring controls.
  5. Open `/instructor/submissions` to display the real-time submissions queue (and open a submission's rubric grading view if present).
- **Narration:**
  > _"Switching to the Instructor portal, faculty can monitor course status, author or update structured syllabi and assessments across published and draft courses, and review student assignment submissions directly in the grading studio."_
- **Expected UI Evidence:** Instructor dashboard, live course list, course editor form, and submissions list load from real backend APIs.

---

### Scene 6 — Administrator Governance Portal

**Goal:** Demonstrate platform-wide governance, live operational telemetry, user/course moderation, and content report resolution.

- **On-Screen Actions:**
  1. Navigate to `/login?role=admin`, sign in with `admin@edupulse.hcmut.edu.vn` / `Admin@123456`.
  2. Land on `/admin` (**System Overview**) showing live KPIs (total users, courses, enrollments, completion rate).
  3. Click **Users** (`/admin/users`) in the Admin navigation sidebar → show real user roster and role controls.
  4. Click **Courses** (`/admin/courses`) → show platform-wide course catalog moderation table.
  5. Click **Content Reports** (`/admin/reports`) → show live moderation queue fetched from `/api/v1/reports`.
- **Narration:**
  > _"Finally, in the Administrator portal, operators monitor real-time platform KPIs, manage user accounts and roles, moderate courses across the catalog, and resolve flagged content reports. Together, these three role portals, our grounded AI tutor, and our isolated code sandbox deliver a complete, secure, and verifiable online learning platform."_
- **Expected UI Evidence:** Live metrics on `/admin`, real tables on `/admin/users`, `/admin/courses`, and `/admin/reports` with zero unhandled API errors.

---

## 4. Known Limitations & Q&A Notes (If Asked by Lecturer)

1. **Audit Logs (`/admin/logs`):** Intentionally excluded from the main demo flow. The frontend renders a clear status card noting that a dedicated backend Admin Audit Logs endpoint is planned for the next release, while core user/course/report governance endpoints are fully operational.
2. **RAG Latency & LLM Fallback:** On CPU-only local environments, median retrieval latency is ~651 ms (`BAAI/bge-m3` + `pgvector` HNSW). When `GEMINI_API_KEY` is omitted, the RAG service gracefully falls back to extractive grounded answers while preserving full citation attribution and the $\tau = 0.55$ OOS guardrail.
3. **Backup Plan During Live Demo:** If venue network or external APIs drop during live defense, immediately switch to `demo/edupulse-demo.webm` and narrate directly using Section 3 above.
