# EduPulse — Entity Relationship Diagram (ERD) & Data Model Specification

Detailed relational and vector database specification for the **EduPulse** online learning platform (**CO3103 – Programming Integration Project, Semester 261, Group 10**).  
PostgreSQL 16 (`pgvector/pgvector:pg16`) with `pgcrypto` (UUIDv4) and `pgvector` (1,024-dimensional HNSW embeddings), managing **26 normalized tables** across **13 sequential SQL migrations** (`V001`–`V013`).

---

## 1. Entity Relationship Diagram (Mermaid)

```mermaid
erDiagram
    ROLES ||--o{ USERS : "assigns"
    USERS ||--o{ PASSWORD_RESET_TOKENS : "requests"
    USERS ||--o{ COURSES : "instructs"
    USERS ||--o{ ENROLLMENTS : "registers"
    USERS ||--o{ SUBMISSIONS : "submits_quiz"
    USERS ||--o{ ASSIGNMENT_SUBMISSIONS : "submits_assignment"
    USERS ||--o{ CODE_SUBMISSIONS : "submits_code"
    USERS ||--o{ DISCUSSION_THREADS : "authors"
    USERS ||--o{ COMMENTS : "writes"
    USERS ||--o{ NOTIFICATIONS : "receives"
    USERS ||--o{ ABUSE_REPORTS : "reports"
    USERS ||--o{ QUERY_AUDIT_LOGS : "queries"

    COURSES ||--o{ SECTIONS : "contains"
    COURSES ||--o{ ENROLLMENTS : "has"
    COURSES ||--o{ CODE_PROBLEMS : "links"

    SECTIONS ||--o{ LESSONS : "contains"

    LESSONS ||--o{ MATERIALS : "provides"
    LESSONS ||--o{ QUIZZES : "evaluates"
    LESSONS ||--o{ ASSIGNMENTS : "assigns"
    LESSONS ||--o{ PROGRESS_RECORDS : "tracks"
    LESSONS ||--o{ DISCUSSION_THREADS : "hosts"

    ENROLLMENTS ||--o{ PROGRESS_RECORDS : "records"

    QUIZZES ||--o{ QUESTIONS : "contains"
    QUIZZES ||--o{ SUBMISSIONS : "receives"

    ASSIGNMENTS ||--o{ ASSIGNMENT_RUBRICS : "defines"
    ASSIGNMENTS ||--o{ ASSIGNMENT_SUBMISSIONS : "collects"
    ASSIGNMENT_SUBMISSIONS ||--o{ RUBRIC_EVALUATIONS : "evaluated_by"
    ASSIGNMENT_RUBRICS ||--o{ RUBRIC_EVALUATIONS : "measured_in"

    CODE_PROBLEMS ||--o{ CODE_SUBMISSIONS : "receives"

    DISCUSSION_THREADS ||--o{ COMMENTS : "contains"
    DISCUSSION_THREADS ||--o{ THREAD_VOTES : "receives"
    COMMENTS ||--o{ COMMENT_VOTES : "receives"
    COMMENTS ||--o{ COMMENTS : "nested_under"
    MATERIALS ||--o{ MATERIAL_EMBEDDINGS : "vectorized_as"
```

---

## 2. Entity Specification (26 Normalized Tables)

### 2.1 Identity & Security (3 Tables)
| Table | Key Columns | Constraints & Notes |
| :--- | :--- | :--- |
| **`roles`** | `id`, `name`, `permissions`, `created_at` | `name` UNIQUE (`admin`, `instructor`, `student`). `permissions` JSONB for extensible RBAC claims. |
| **`users`** | `id`, `role_id`, `email`, `password_hash`, `full_name`, `avatar_url`, `created_at`, `updated_at` | `email` UNIQUE. `password_hash` stores Argon2id hashes (`ON DELETE RESTRICT` on `role_id`). |
| **`password_reset_tokens`** | `id`, `user_id`, `token_hash`, `expires_at`, `used_at`, `created_at` | `token_hash` UNIQUE (`V012`). FK to `users(id)` `ON DELETE CASCADE`; indexed on `user_id` and `expires_at`. |

### 2.2 Course Catalog & Curriculum (4 Tables)
| Table | Key Columns | Constraints & Notes |
| :--- | :--- | :--- |
| **`courses`** | `id`, `instructor_id`, `code`, `title`, `description`, `thumbnail_url`, `category`, `level`, `is_published`, `created_at`, `updated_at` | `code` UNIQUE (e.g., `CO3103`, `CO3001`). `level` ∈ (`Beginner`, `Intermediate`, `Advanced`). |
| **`sections`** | `id`, `course_id`, `title`, `order_index`, `created_at` | FK to `courses(id)` `ON DELETE CASCADE`. `UNIQUE(course_id, order_index)`. |
| **`lessons`** | `id`, `section_id`, `title`, `content_type`, `duration_minutes`, `order_index`, `created_at` | FK to `sections(id)` `ON DELETE CASCADE`. `content_type` ∈ (`video`, `slides`, `text`, `quiz`, `assignment`). |
| **`materials`** | `id`, `lesson_id`, `type`, `file_url`, `transcript`, `duration_seconds`, `created_at` | FK to `lessons(id)` `ON DELETE CASCADE`. `CHECK (file_url IS NOT NULL OR transcript IS NOT NULL)`. |

### 2.3 Enrollment & Learning Telemetry (2 Tables)
| Table | Key Columns | Constraints & Notes |
| :--- | :--- | :--- |
| **`enrollments`** | `id`, `student_id`, `course_id`, `status`, `enrolled_at` | `UNIQUE(student_id, course_id)`. `status` ∈ (`active`, `completed`, `cancelled`, `suspended`). |
| **`progress_records`** | `id`, `enrollment_id`, `lesson_id`, `is_completed`, `last_position_seconds`, `updated_at` | `UNIQUE(enrollment_id, lesson_id)`. Stores video resume timestamps and auto-completes on passing assessments. |

### 2.4 Assessment Engine & Code Sandbox (9 Tables)
| Table | Key Columns | Constraints & Notes |
| :--- | :--- | :--- |
| **`quizzes`** | `id`, `lesson_id`, `title`, `description`, `pass_score`, `time_limit_minutes`, `max_attempts`, `shuffle_questions`, `created_at` | FK to `lessons(id)` `ON DELETE CASCADE`. Enforces server-side timers and pass thresholds (`0..100`). |
| **`questions`** | `id`, `quiz_id`, `prompt`, `question_type`, `points`, `options`, `correct_answer`, `explanation`, `order_index` | FK to `quizzes(id)` `ON DELETE CASCADE`. JSONB options array + explanation shown on review. |
| **`submissions`** | `id`, `quiz_id`, `student_id`, `score`, `status`, `started_at`, `completed_at`, `attempt_number`, `time_spent_seconds`, `answers`, `submitted_at` | `status` ∈ (`draft`, `in_progress`, `submitted`, `graded`, `returned`). Auto-graded quiz attempts. |
| **`assignments`** | `id`, `lesson_id`, `title`, `description`, `allowed_file_types`, `max_file_size_mb`, `due_date`, `total_points`, `pass_score`, `created_at`, `updated_at` | FK to `lessons(id)` `ON DELETE CASCADE`. Validates file extensions, byte limits, and due dates. |
| **`assignment_rubrics`** | `id`, `assignment_id`, `criterion_name`, `description`, `max_points`, `order_index`, `levels`, `created_at` | Multi-level grading rubric definitions stored as JSONB. |
| **`assignment_submissions`** | `id`, `assignment_id`, `student_id`, `file_url`, `original_filename`, `file_size_bytes`, `mime_type`, `notes`, `status`, `total_score`, `is_late`, `feedback`, `graded_by`, `graded_at`, `submitted_at`, `updated_at` | `UNIQUE(student_id, assignment_id)`. Tracks late flags, uploaded file metadata, and instructor feedback. |
| **`rubric_evaluations`** | `id`, `submission_id`, `rubric_id`, `points_awarded`, `feedback`, `created_at` | `UNIQUE(submission_id, rubric_id)`. Per-criterion awarded points and rubric comments. |
| **`code_problems`** | `id`, `slug`, `number_label`, `title`, `description`, `category`, `difficulty`, `language`, `time_limit_ms`, `memory_limit_mb`, `starter_code`, `test_cases`, `is_executable_in_sandbox`, `course_id`, `order_index` | `V012`. Stores programming challenges and JSONB test suites executed in the Docker `cgroups v2` sandbox. |
| **`code_submissions`** | `id`, `problem_id`, `student_id`, `language`, `source_code`, `passed_count`, `total_count`, `status`, `execution_time_ms`, `stdout`, `stderr`, `test_results`, `submitted_at` | `V012`. `status` ∈ (`passed`, `failed`, `runtime_error`, `timeout`, `sandbox_unavailable`). |

### 2.5 Community Interactions & Governance (6 Tables)
| Table | Key Columns | Constraints & Notes |
| :--- | :--- | :--- |
| **`discussion_threads`** | `id`, `lesson_id`, `author_id`, `title`, `content`, `is_pinned`, `is_locked`, `is_resolved`, `is_hidden`, `view_count`, `upvotes`, `created_at`, `updated_at` | Lesson-anchored Q&A threads with instructor pin/lock moderation controls. |
| **`comments`** | `id`, `thread_id`, `author_id`, `parent_id`, `content`, `is_endorsed`, `is_hidden`, `upvotes`, `created_at`, `updated_at` | Self-referencing `parent_id` (`ON DELETE CASCADE`) for nested reply trees + instructor endorsement flag. |
| **`thread_votes`** | `id`, `thread_id`, `user_id`, `created_at` | `UNIQUE(thread_id, user_id)` idempotent thread upvotes (`V011`). |
| **`comment_votes`** | `id`, `comment_id`, `user_id`, `created_at` | `UNIQUE(comment_id, user_id)` idempotent comment upvotes (`V011`). |
| **`notifications`** | `id`, `user_id`, `type`, `title`, `message`, `data`, `is_read`, `read_at`, `created_at` | Event-driven in-app alerts for grading, discussion replies, and moderation actions (`V011`). |
| **`abuse_reports`** | `id`, `reporter_id`, `target_type`, `target_id`, `reason`, `description`, `status`, `action_taken`, `resolution_note`, `resolved_by`, `resolved_at`, `created_at`, `updated_at` | `status` ∈ (`pending`, `investigating`, `resolved`, `dismissed`) (`V011`). |

### 2.6 AI Knowledge Base & Audit (2 Tables)
| Table | Key Columns | Constraints & Notes |
| :--- | :--- | :--- |
| **`material_embeddings`** | `id`, `material_id`, `chunk_content`, `embedding`, `metadata_json`, `created_at` | `pgvector` 1,024-d HNSW cosine index + GIN index on `metadata_json`. |
| **`query_audit_logs`** | `id`, `user_id`, `query_text`, `response_text`, `similarity_score`, `feedback_rating`, `source_citations`, `created_at` | FK to `users(id)` `ON DELETE SET NULL`. Logs RAG similarity scores, citations, and user ratings (`[1, 5]`). |

> **Architectural Note:** As documented in [`SECURITY.md`](../SECURITY.md), backend migrations define `material_embeddings` and `query_audit_logs` (plural), whereas `service/ai-service` queries `material_embedding` and `query_audit_log` (singular). Schema naming unification is tracked as a post-capstone cleanup item.

---

## 3. Sequential SQL Migration Catalog (`backend/migrations/`)

1. `V001__extensions_and_roles_users.sql` — Enables `pgcrypto` and `vector`; creates `roles` and `users`.
2. `V002__courses_sections_lessons.sql` — Creates `courses`, `sections`, and `lessons`.
3. `V003__enrollments_progress.sql` — Creates `enrollments` and `progress_records`.
4. `V004__quizzes_questions_submissions.sql` — Creates `quizzes`, `questions`, and `submissions`.
5. `V005__materials_embeddings.sql` — Creates `materials` and `material_embeddings`.
6. `V006__discussions_comments.sql` — Creates `discussion_threads` and `comments`.
7. `V007__query_audit_logs.sql` — Creates `query_audit_logs`.
8. `V008__updated_at_triggers.sql` — Adds automatic `updated_at` triggers across mutable tables.
9. `V009__course_metadata_and_seeds.sql` — Extends course metadata and seeds baseline records.
10. `V010__assessment_engine_quizzes_assignments.sql` — Adds timed quiz columns, `assignments`, `assignment_rubrics`, `assignment_submissions`, and `rubric_evaluations`.
11. `V011__discussions_notifications_abuse_reports.sql` — Adds `thread_votes`, `comment_votes`, `notifications`, and `abuse_reports`.
12. `V012__password_reset_and_code_sandbox.sql` — Adds `password_reset_tokens`, `code_problems`, `code_submissions`, and starter sandbox problems.
13. `V013__english_co3103_seeds.sql` — Aligns `CO3103` curriculum and assessment seed records to English per Syllabus Section 8.1.1.
