# EduPulse LMS — REST API Specification

> **Course:** CO3103 – Programming Integration Project (Software Engineering, Semester 261)  
> **Group:** Group 10 — *EduPulse Online Learning Platform*  
> **Core API Base Path:** `/api/v1` (NestJS 10 Modular Monolith — **15 controllers, 94 REST endpoints**)  
> **AI Microservice Internal Base Path:** `/api/v1` on `rag-service:8000` (FastAPI — **7 internal endpoints**, protected by `X-Internal-Token`)  
> **Interactive OpenAPI / Swagger UI:** `http://localhost:5000/api/docs` (disabled in production unless `ENABLE_SWAGGER=true`)

---

## Authentication, Validation & Error Conventions

- **Authentication:** Dual extraction via `HttpOnly; SameSite=Lax` cookies (`access_token`, `refresh_token`) or `Authorization: Bearer <token>` header.
- **Role-Based Access Control (RBAC):** Enforced via `JwtAuthGuard` and `RolesGuard` (`student`, `instructor`, `admin`). Routes marked `Public` use `@Public()`.
- **Request Validation:** Global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`.
- **Rate Limiting:** Global `@nestjs/throttler` (120 req/min); tightened to 10 req/min on `/auth/login` and `/auth/register`, and 20 req/min on `/auth/refresh`. `/api/v1/health` is exempt (`@SkipThrottle()`).
- **Error Envelope:** Consistent JSON payload (`statusCode`, `message`, `error`, `timestamp`, `path`), with internal stack traces and raw 500 error details masked in `production`/`staging`.

---

## 1. Core NestJS API (`/api/v1`) — 15 Controllers, 94 Endpoints

### 1.1 Health (`AppController` — 1 endpoint)
| Method | Path | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Public (`@SkipThrottle`) | Liveness and PostgreSQL connectivity health probe. |

### 1.2 Authentication (`AuthController` — 7 endpoints)
| Method | Path | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/register` | Public | Register a new `student` or `instructor` account (`admin` self-registration blocked with HTTP 403). |
| `POST` | `/api/v1/auth/login` | Public | Authenticate credentials (Argon2id/bcrypt) and issue `HttpOnly` JWT cookies. |
| `POST` | `/api/v1/auth/refresh` | Public | Rotate access token using a valid `refresh_token` cookie. |
| `POST` | `/api/v1/auth/logout` | Public | Clear authentication cookies and end session. |
| `GET` | `/api/v1/auth/me` | Authenticated | Return active authenticated user profile and role. |
| `POST` | `/api/v1/auth/forgot-password` | Public | Generate a time-limited password reset token (`password_reset_tokens`). |
| `POST` | `/api/v1/auth/reset-password` | Public | Verify reset token and update password hash (Argon2id). |

### 1.3 Users & Governance (`UsersController` — 3 endpoints)
| Method | Path | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/users` | `admin` | Paginated, searchable list of platform users. |
| `GET` | `/api/v1/users/:id` | Authenticated (IDOR-checked) | Retrieve user profile (`admin` or self only). |
| `PATCH` | `/api/v1/users/:id/role` | `admin` | Update a user's RBAC role (`student`, `instructor`, `admin`). |

### 1.4 Course Catalog (`CoursesController` — 6 endpoints)
| Method | Path | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/courses` | Public | Paginated course catalog with `search`, `category`, `level`, `instructorId`, `isPublished`, and sorting. |
| `GET` | `/api/v1/courses/:id` | Public | Course details with full hierarchical syllabus tree (`sections` → `lessons` → `materials`/`quizzes`). |
| `POST` | `/api/v1/courses` | `instructor`, `admin` | Create a new course. |
| `PUT` | `/api/v1/courses/:id` | Owner, `admin` | Update course metadata. |
| `DELETE` | `/api/v1/courses/:id` | Owner, `admin` | Delete course and cascade curriculum entities. |
| `PATCH` | `/api/v1/courses/:id/publish` | Owner, `admin` | Toggle course publication status (`is_published`). |

### 1.5 Sections (`SectionsController` — 4 endpoints)
| Method | Path | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/courses/:courseId/sections` | Owner, `admin` | Create a new section/chapter in a course. |
| `PUT` | `/api/v1/sections/:id` | Owner, `admin` | Update section title or metadata. |
| `DELETE` | `/api/v1/sections/:id` | Owner, `admin` | Delete section and cascade lessons. |
| `PATCH` | `/api/v1/courses/:courseId/sections/reorder` | Owner, `admin` | Reorder section `order_index` values atomically. |

### 1.6 Lessons (`LessonsController` — 4 endpoints)
| Method | Path | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/sections/:sectionId/lessons` | Owner, `admin` | Create a lesson inside a section (`video`, `slides`, `text`, `quiz`, `assignment`). |
| `GET` | `/api/v1/lessons/:id` | Authenticated | Retrieve lesson content, attached materials, and linked assessments. |
| `PUT` | `/api/v1/lessons/:id` | Owner, `admin` | Update lesson metadata or ordering. |
| `DELETE` | `/api/v1/lessons/:id` | Owner, `admin` | Delete a lesson. |

### 1.7 Learning Materials & AI RAG Sync (`MaterialsController` — 5 endpoints)
| Method | Path | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/lessons/:lessonId/materials` | `instructor`, `admin` | Upload or attach learning material (up to 50 MB) and auto-sync to AI RAG service. |
| `PUT` | `/api/v1/materials/:id` | `instructor`, `admin` | Update or replace learning material and trigger AI re-indexing. |
| `DELETE` | `/api/v1/materials/:id` | `instructor`, `admin` | Delete material file and purge corresponding vectors from AI service. |
| `POST` | `/api/v1/materials/:id/sync-ai` | `instructor`, `admin` | Manually trigger AI RAG ingestion/re-sync for an existing material. |
| `GET` | `/api/v1/materials/:id/file` | Authenticated (Enrolled / Owner / `admin`) | Stream material binary securely with enrollment authorization check and `X-Content-Type-Options: nosniff`. |

### 1.8 Enrollments & Progress Telemetry (`EnrollmentsController` — 8 endpoints)
| Method | Path | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/courses/:courseId/enroll` | `student` | Enroll current learner in a published course. |
| `GET` | `/api/v1/enrollments/me` | `student` | List learner's active and completed enrollments with aggregated completion percentage. |
| `GET` | `/api/v1/courses/:courseId/enrollment` | `student` | Check enrollment status for a specific course. |
| `GET` | `/api/v1/courses/:courseId/progress` | `student` | Retrieve lesson-level completion and resume-point state for a course. |
| `GET` | `/api/v1/enrollments/:enrollmentId/progress` | `student` | Retrieve detailed progress records for an enrollment. |
| `PATCH` | `/api/v1/enrollments/:enrollmentId/lessons/:lessonId/progress` | `student` | Atomically update `is_completed` and/or `last_position_seconds` (video resume). |
| `DELETE` | `/api/v1/enrollments/:enrollmentId` | `student` | Drop/unenroll from a course. |
| `GET` | `/api/v1/courses/:courseId/enrollments` | `instructor`, `admin` | View roster and progress telemetry of students enrolled in a course. |

### 1.9 Timed Quizzes & Auto-Grading (`QuizzesController` — 12 endpoints)
| Method | Path | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/lessons/:lessonId/quizzes` | `instructor`, `admin` | Create a timed quiz with initial questions. |
| `GET` | `/api/v1/quizzes/:id` | Authenticated | Fetch quiz configuration (correct answers redacted for students). |
| `PUT` | `/api/v1/quizzes/:id` | `instructor`, `admin` | Update time limit, pass score, max attempts, shuffle setting, or deadline. |
| `DELETE` | `/api/v1/quizzes/:id` | `instructor`, `admin` | Delete quiz and associated questions. |
| `POST` | `/api/v1/quizzes/:id/questions` | `instructor`, `admin` | Add a question to a quiz. |
| `PUT` | `/api/v1/quizzes/questions/:questionId` | `instructor`, `admin` | Update a quiz question. |
| `DELETE` | `/api/v1/quizzes/questions/:questionId` | `instructor`, `admin` | Delete a quiz question. |
| `POST` | `/api/v1/quizzes/:id/start` | `student`, `admin` | Start a server-timed quiz attempt (enforces attempt limit and deadline). |
| `POST` | `/api/v1/quizzes/:id/submit` | `student`, `admin` | Submit answers for immediate server-side auto-grading and automatic progress sync. |
| `GET` | `/api/v1/quizzes/:id/my-submissions` | `student`, `admin` | List learner's past quiz attempts and scores. |
| `GET` | `/api/v1/quizzes/submissions/:submissionId` | Owner, `instructor`, `admin` | Inspect per-question grading breakdown and explanations. |
| `GET` | `/api/v1/quizzes/:id/analytics` | `instructor`, `admin` | Score distribution, pass rate, and average score analytics. |

### 1.10 Assignments & Rubric Grading (`AssignmentsController` — 13 endpoints)
| Method | Path | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/assignments` | Authenticated | List assignments accessible to the authenticated user. |
| `POST` | `/api/v1/lessons/:lessonId/assignments` | `instructor`, `admin` | Create a file-submission assignment with due date and rubrics. |
| `GET` | `/api/v1/assignments/:id` | Authenticated | Fetch assignment specification, rubric criteria, and personal submission state. |
| `PUT` | `/api/v1/assignments/:id` | `instructor`, `admin` | Update assignment configuration, allowed file types, max size, or due date. |
| `DELETE` | `/api/v1/assignments/:id` | `instructor`, `admin` | Delete an assignment. |
| `POST` | `/api/v1/assignments/:id/rubrics` | `instructor`, `admin` | Add a rubric evaluation criterion. |
| `PUT` | `/api/v1/assignments/rubrics/:rubricId` | `instructor`, `admin` | Update a rubric criterion and scoring levels. |
| `DELETE` | `/api/v1/assignments/rubrics/:rubricId` | `instructor`, `admin` | Delete a rubric criterion. |
| `POST` | `/api/v1/assignments/:id/submit` | `student`, `admin` | Submit assignment via multipart file upload or URL (checks late flag & cleans up invalid temp files). |
| `GET` | `/api/v1/assignments/:id/my-submission` | `student`, `admin` | View learner's submission, rubric scores, and instructor feedback. |
| `GET` | `/api/v1/assignments/:id/submissions` | `instructor`, `admin` | List all student submissions for grading. |
| `POST` | `/api/v1/assignments/submissions/:submissionId/grade` | `instructor`, `admin` | Grade submission per rubric criterion, update progress, and dispatch notification. |
| `GET` | `/api/v1/assignments/files/:filename` | Owner, `instructor`, `admin` | Download submitted assignment file with strict IDOR ownership check and attachment headers. |

### 1.11 Lesson Discussions & Community (`DiscussionsController` — 13 endpoints)
| Method | Path | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/lessons/:lessonId/threads` | Authenticated | Create a lesson-anchored discussion thread. |
| `GET` | `/api/v1/lessons/:lessonId/threads` | Authenticated | List threads with filtering, search, and sorting (`latest`, `top`, `unanswered`). |
| `GET` | `/api/v1/threads/:id` | Authenticated | Fetch thread details and nested reply tree. |
| `PUT` | `/api/v1/threads/:id` | Owner, `admin` | Edit thread title/content. |
| `DELETE` | `/api/v1/threads/:id` | Owner, `instructor`, `admin` | Delete discussion thread. |
| `PATCH` | `/api/v1/threads/:id/pin` | `instructor`, `admin` | Pin or unpin thread. |
| `PATCH` | `/api/v1/threads/:id/lock` | `instructor`, `admin` | Lock or unlock thread against new replies. |
| `POST` | `/api/v1/threads/:id/vote` | Authenticated | Toggle upvote on a thread. |
| `POST` | `/api/v1/threads/:id/comments` | Authenticated | Post top-level or nested reply (`parentId`) and notify parent author. |
| `PUT` | `/api/v1/comments/:id` | Owner, `admin` | Edit comment content. |
| `DELETE` | `/api/v1/comments/:id` | Owner, `instructor`, `admin` | Delete comment. |
| `PATCH` | `/api/v1/comments/:id/endorse` | `instructor`, `admin` | Endorse an accurate learner answer. |
| `POST` | `/api/v1/comments/:id/vote` | Authenticated | Toggle upvote on a comment. |

### 1.12 Notifications (`NotificationsController` — 6 endpoints)
| Method | Path | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/notifications` | Authenticated | Paginated user notifications with unread filter. |
| `GET` | `/api/v1/notifications/unread-count` | Authenticated | Fast unread badge count. |
| `PATCH` | `/api/v1/notifications/read-all` | Authenticated | Mark all notifications as read. |
| `PATCH` | `/api/v1/notifications/:id/read` | Authenticated | Mark a single notification as read. |
| `DELETE` | `/api/v1/notifications/read` | Authenticated | Clear all read notifications. |
| `DELETE` | `/api/v1/notifications/:id` | Authenticated | Delete a specific notification. |

### 1.13 Abuse Reports & Moderation (`ReportsController` — 5 endpoints)
| Method | Path | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/reports` | Authenticated | Submit an abuse report targeting a thread, comment, or user. |
| `GET` | `/api/v1/reports/my` | Authenticated | View abuse reports submitted by the current user. |
| `GET` | `/api/v1/reports` | `instructor`, `admin` | List moderation queue with target content previews. |
| `GET` | `/api/v1/reports/:id` | Reporter, `instructor`, `admin` | Inspect detailed abuse report. |
| `PATCH` | `/api/v1/reports/:id/resolve` | `instructor`, `admin` | Resolve or dismiss report with moderation action and resolution notes. |

### 1.14 Isolated Code Execution Sandbox (`SandboxController` — 6 endpoints)
| Method | Path | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/sandbox/health` | Public | Verify Docker daemon availability and `edupulse-python-runner:latest` image readiness. |
| `GET` | `/api/v1/sandbox/problems` | Public | List available programming problems. |
| `GET` | `/api/v1/sandbox/problems/:idOrSlug` | Public | Fetch problem statement, starter code, and visible test cases. |
| `POST` | `/api/v1/sandbox/run` | Authenticated | Execute Python code inside an isolated Docker `cgroups v2` container and return stdout/stderr/test verdicts. |
| `POST` | `/api/v1/sandbox/submit` | `student`, `admin` | Run against full test suite and persist submission verdict (`code_submissions`). |
| `GET` | `/api/v1/sandbox/problems/:idOrSlug/my-submissions` | `student`, `admin` | Retrieve learner's past code submissions for a problem. |

### 1.15 Grounded AI Tutor Gateway (`AiController` — 1 endpoint)
| Method | Path | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/ai/ask` | Authenticated | Proxy course-scoped question to FastAPI RAG service and stream SSE events (`token`, `citation`, `done`). |

---

## 2. Internal AI RAG Microservice (`service/ai-service`) — 7 Endpoints

Accessible only inside the private Docker network with header `X-Internal-Token` (Nginx explicitly blocks `/rag/(ingest|materials|review)` with HTTP `403`).

| Method | Path | Status | Description |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/v1/ingest` | `202` | Queue multi-format courseware parsing (PDF slides, Markdown, WebVTT) and `BAAI/bge-m3` embedding ingestion. |
| `GET` | `/api/v1/ingest/{job_id}` | `200` | Poll asynchronous ingestion job status and chunk counts. |
| `DELETE` | `/api/v1/materials/{material_id}` | `200` | Remove all indexed chunks/embeddings for a deleted or replaced material. |
| `POST` | `/api/v1/search` | `200` | Execute Hybrid RRF retrieval (pgvector HNSW cosine + PostgreSQL `tsvector` FTS). |
| `POST` | `/api/v1/ask` | `200` (SSE) | Run retrieval, evaluate cosine OOS guardrail ($\tau = 0.55$), stream grounded answer + citations, and log audit record. |
| `POST` | `/api/v1/feedback` | `204` | Persist learner thumbs-up/down rating for an AI answer (`query_audit_log`). |
| `GET` | `/api/v1/review` | `200` | Retrieve low-rated or out-of-scope queries for instructor quality review. |
