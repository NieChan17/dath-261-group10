# EduPulse LMS — Test Plan, Automated Verification Report & Advanced Component Evaluation

> **Course:** CO3103 – Programming Integration Project (Software Engineering, Semester 261)  
> **Group:** Group 10 — *EduPulse Online Learning Platform*  
> **Verification Date:** December 12, 2026  
> **Repository:** `https://github.com/NieChan17/dath-261-group10`

---

## 1. Test Strategy & Quality Assurance Pyramid

EduPulse enforces a multi-layer automated verification strategy covering business logic, RBAC security, frontend state contracts, browser end-to-end workflows, container isolation, and AI RAG quality:

| Layer | Tooling / Framework | Verified Execution Result | Scope Covered |
| :--- | :--- | :--- | :--- |
| **Backend Unit & Security** | Jest (`cd backend && npm test -- --runInBand`) | **151 / 151 passed** (17 suites, 14.2 s) | Auth/Argon2id, `RolesGuard`, fail-fast JWT config, `SeedRunner`, Courses, Materials + RAG sync, Enrollments, Quizzes, Assignments, Discussions, Notifications, Reports, Sandbox, AI service, Users |
| **Frontend Domain & API** | Node (`frontend/tests/*.test.cjs`) | **76 / 76 passed** (9 files, < 2 s) | Admin KPI/moderation (`8`), Admin Users API (`19`), Course deletion (`8`), Course publication (`9`), Instructor Assignment (`9`), Instructor Quiz (`2`), Learner integration (`4`), M5 integration (`6`), Rubric grading (`11`) |
| **Browser E2E (Core)** | Playwright (`frontend/e2e/core-flows.spec.ts`) | **5 / 5 passed** (18.3 s) | `E2E-01` Portal/Role Login, `E2E-02` Auth + `/admin` RBAC block, `E2E-03` Catalog search, `E2E-04` Learning Workspace + AI Tutor, `E2E-05` Responsive (`1280x720` & `390x844`) |
| **Browser E2E (CI & Full-Stack)** | Playwright (`.github/workflows/e2e-playwright.yml`, `local-e2e/`) | **CI Student Main Flow + 4 Local Full-Flow Specs** | Registration, Student full flow (catalog, progress, timed quiz, live RAG citations & OOS refusal, sandbox), Lecturer studio flow, Operator admin flow |
| **AI RAG Unit Suite** | Pytest (`service/ai-service/tests/`) | **17 unit tests** (5 files) | PDF slide parser, Markdown chunking, WebVTT timestamps, Hybrid RRF retrieval, prompt/generation guardrails |
| **Sandbox Adversarial Suite** | Python + Docker (`service/sandbox/tests/`) | **4 adversarial scripts** | OOM memory bomb (`128 MB`), infinite loop (`10s` kill), outbound HTTP block (`--network none`), read-only FS immutability |
| **Security Audit & CI** | OWASP Top 10:2021 ([SECURITY.md](../SECURITY.md)) + `.github/workflows/ci.yml` | **All A01–A10 controls verified** | Privilege escalation block, IDOR guards, parameterized SQL + LIKE escaping, multi-layer rate limiting, Helmet CSP/HSTS, secret-leak scanner |

---

## 2. Detailed Automated Test Inventory

### 2.1 Backend Jest Suites (17 Suites, 151/151 Passed)
- `src/modules/auth/auth.service.spec.ts` & `password.service.spec.ts`: Registration validation, blocking public `admin` self-registration, Argon2id hashing/upgrade, password reset token lifecycle.
- `src/common/guards/roles.guard.spec.ts` & `src/common/config/security.config.spec.ts`: RBAC role enforcement and fail-fast JWT secret strength checks in strict environments.
- `src/database/seed.runner.spec.ts`: Idempotent double-run verification (`5 users, 6 courses, 6 enrollments`) and `DISABLE_DEMO_SEED` toggle.
- `src/modules/courses/courses.service.spec.ts` & `src/modules/materials/materials.service.spec.ts`: Catalog filtering/pagination, dynamic material storage, authenticated streaming authorization, and AI RAG auto-sync hooks.
- `src/modules/enrollments/enrollments.service.spec.ts`: Enrollment lifecycle, atomic lesson progress sync, and resume-point calculation.
- `src/modules/quizzes/quizzes.service.spec.ts` & `src/modules/assignments/assignments.service.spec.ts`: Server-enforced quiz timers/deadlines, auto-grading, file upload cleanup, IDOR file download guard, and rubric grading.
- `src/modules/discussions/discussions.service.spec.ts`, `notifications.service.spec.ts`, `reports.service.spec.ts`: M5 threaded discussions, nested replies, votes, notifications, and abuse report resolution.
- `src/modules/sandbox/sandbox.service.spec.ts`, `src/modules/ai/ai.service.spec.ts`, `src/modules/ai/dto/ask.dto.spec.ts`, `src/modules/users/users.service.spec.ts`.

### 2.2 Frontend Domain & API Integration Tests (9 Files, 76/76 Passed)
| Test File | Passed | Focus |
| :--- | :---: | :--- |
| `frontend/tests/admin-demo.test.cjs` | 8 / 8 | Attempt-weighted pass metrics, excluding cancelled/suspended enrollments, immutable moderation |
| `frontend/tests/admin-users-api.test.cjs` | 19 / 19 | Cookie-authenticated user search, pagination, role PATCH, HTTP 400/401/403/404 handling |
| `frontend/tests/course-deletion.test.cjs` | 8 / 8 | Confirmation dialog state machine, duplicate-delete prevention, versioned DELETE contract |
| `frontend/tests/course-publication.test.cjs` | 9 / 9 | Publish/unpublish DB row confirmation, malformed response rejection, HTTP error preservation |
| `frontend/tests/instructor-assignment.test.cjs` | 9 / 9 | Assignment DTO validation, fractional points, extension filtering, deadline checks |
| `frontend/tests/instructor-quiz.test.cjs` | 2 / 2 | Quiz editor validation warnings and PostgreSQL `numeric(8,2)` bounds |
| `frontend/tests/learner-integration.test.cjs` | 4 / 4 | Course adapter normalization, student role guard, video resume position sync |
| `frontend/tests/m5-integration.test.cjs` | 6 / 6 | UUID guards, snake_case mutation normalization, nested reply tree, abuse report DTOs |
| `frontend/tests/rubric-grading.test.cjs` | 11 / 11 | Decimal precision, per-criterion validation, over-max blocking, legacy total fallback |

### 2.3 Full-Stack Local E2E Defect Resolution Log
During independent local full-system verification (`local-e2e/tests/01`–`04`), five defects were identified and resolved prior to final freeze:
1. **BUG-001 (Critical — Resolved):** Empty `material_embedding` table after fresh seed caused AI Tutor to refuse in-scope queries. Verified fix via sample corpus ingestion (`CO3001`: 8 chunks; in-scope query returned HTTP 200 + citations `[1]`–`[3]`).
2. **BUG-002 (Low — Resolved):** Duplicate discussion-forum suggestion appended on Out-of-Scope responses in `ChatDrawer`. Fixed deduplication in `frontend/src/components/ai/chat-drawer.tsx`.
3. **BUG-003 (Medium — Resolved):** `/register` defaulted to Instructor role instead of Learner. Fixed default to `learner` (`role: "student"`).
4. **BUG-004 (High — Resolved via PR #155 & #156):** Connected `/admin` (Overview, Users, Courses, Reports) and `/instructor` (Courses, Quiz, Assignments, Submissions) to live backend APIs; documented `/admin/logs` transparently as a planned backend endpoint.
5. **BUG-005 (High — Resolved):** Replaced static mock `AiGroundedPanel` trigger in `LearningWorkspace` with live `ChatDrawer` event (`edupulse:open-ai-drawer`) connected to `/api/v1/ai/ask`.

---

## 3. Advanced Component Evaluation — Grounded AI Tutor (Track 1)

All raw benchmark datasets, scripts, and outputs are preserved in [`service/ai-service/eval/`](../service/ai-service/eval/).

### 3.1 Evaluation Corpus & Methodology
- **Knowledge Base:** 330 official HCMUT BK-LMS documents (15,400 pages across `CO3001`, `CO2003`, `CO3005`, `CO1023`).
- **Question Set:** 106 real bilingual questions ([`questions.jsonl`](../service/ai-service/eval/questions.jsonl)) — **87 in-scope** (50 English, 37 Vietnamese) and **19 adversarial out-of-scope (OOS)**.
- **Embeddings & Search:** `BAAI/bge-m3` (1,024-d L2-normalized) + PostgreSQL `pgvector` HNSW cosine search fused with `tsvector` full-text search via Reciprocal Rank Fusion ($k = 60$).

### 3.2 Retrieval Baseline Results (`baseline-2026-10-24-questions.md`)
| Retrieval Configuration / Slice | n | Hit@1 | Hit@3 | Recall@5 | MRR |
| :--- | :-: | :-: | :-: | :-: | :-: |
| **Hybrid RRF (Vector + FTS, All)** | 87 | **78.2%** | **93.1%** | **96.6%** | **0.856** |
| Vector-Only Baseline (`bge-m3`) | 87 | 80.5% | 93.1% | 96.6% | 0.869 |
| Hybrid RRF — English (`en`) | 50 | 76.0% | 94.0% | 98.0% | 0.845 |
| Hybrid RRF — Vietnamese (`vi`) | 37 | 81.1% | 91.9% | 94.6% | 0.870 |
| Hybrid RRF — `CO3001` Core Course | 72 | 80.6% | 94.4% | 95.8% | 0.869 |
| Hybrid RRF — Other Courses (`CO2003/3005/1023`) | 15 | 66.7% | 86.7% | 100.0% | 0.793 |

- **Median CPU Retrieval Latency (embed + search):** `651.7 ms`
- **Groundedness (extractive baseline):** `100.0%` | **Top-1 Citation Precision:** `78.2%`

### 3.3 Out-of-Scope Cosine Threshold Calibration ($\tau$)
| Threshold ($\tau$) | In-Scope Answered | OOS Refused | Overall Accuracy | Decision |
| :---: | :---: | :---: | :---: | :--- |
| `0.40` | 100.0% | 42.1% | 89.6% | Rejected (high OOS hallucination risk) |
| `0.50` | 100.0% | 89.5% | 98.1% | Rejected (2/19 OOS queries leaked) |
| **`0.55`** | **95.4%** | **100.0%** | **96.2%** | **Selected (zero OOS leakage + high recall)** |
| `0.60` | 85.1% | 100.0% | 87.7% | Rejected (excessive false refusals on VI) |
| `0.65` (Proposal) | 60.9% | 100.0% | 67.9% | Rejected (39.1% false refusals) |

### 3.4 End-to-End Dual-LLM RAGAS Evaluation (`2026-11-24`)
Evaluated on all 87 in-scope questions with $\tau = 0.55$ (Judge: `gemini-3.5-flash-lite`, Target Faithfulness $\ge 0.90$):

| Generator Model | Answered | Refused by Gate | Refused by LLM | API Errors | Faithfulness | Answer Relevancy | Median Latency |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **`qwen2.5:7b` (Local Ollama)** | 74 | 4 | 9 | **0** | **0.9671** (EN 0.986 / VI 0.939) | **0.9355** | **1,239 ms** |
| **`gemini-3.5-flash-lite` (Cloud)** | 75 | 4 | 3 | 5 | **1.0000** (EN 1.000 / VI 1.000) | **0.9288** | 1,466 ms |

### 3.5 Qualitative Error Analysis & Failure Modes
1. **Borderline Gate Refusals (4 queries: `C10`, `C60`, `X05`, `X15`):** Cosine scores fell narrowly beneath $\tau = 0.55$ (`0.525`–`0.543`) due to terse phrasing or Vietnamese–English code-switching. All 4 safely triggered the discussion-forum fallback without fabricating answers.
2. **Cloud Rate-Limit Sensitivity vs. Local Reliability:** `gemini-3.5-flash-lite` achieved `1.000` faithfulness on answered queries but hit cloud API rate limits on 5 trailing queries (`X10`–`X14`), whereas local `qwen2.5:7b` completed with **0 errors** and faster median latency (`1,239 ms`).
3. **Hybrid RRF vs. Vector-Only Trade-Off:** Both achieved identical `96.6%` Recall@5. Vector-only scored slightly higher on Hit@1 (`80.5%` vs. `78.2%`) for heavily paraphrased queries, while Hybrid RRF safeguards exact-match retrieval for course codes and engineering acronyms.

---

## 4. Secondary Advanced Component — Docker cgroups v2 Sandbox Verification

Documented in [`service/sandbox/docs/security-audit-cgroups.md`](../service/sandbox/docs/security-audit-cgroups.md) and verified via 4 adversarial tests (`service/sandbox/tests/`):

| Adversarial Test Script | Threat Vector | Kernel Control | Expected & Verified Outcome |
| :--- | :--- | :--- | :--- |
| `test_memory_limit.py` | RAM exhaustion / OOM bomb | `--memory=128m --memory-swap=128m` | Container terminated cleanly by OOM killer (`Exit 137`); host unaffected |
| `test_infinite_loop.py` | CPU starvation / infinite loop | `--cpus=0.5` + `10.0s` watchdog | Process killed at 10s timeout; timeout verdict returned |
| `test_network_access.py` | SSRF / data exfiltration | `--network none` | Outbound socket/HTTP request blocked immediately |
| `test_readonly_fs.py` | Host/container FS tampering | `--read-only` + `--cap-drop=ALL` | Write to root FS denied (`OSError: Read-only file system`) |
