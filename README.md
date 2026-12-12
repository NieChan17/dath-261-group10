# CO3103: Programming Integration Project (HK261)
## Online Learning Platform — Group 10

---

## 📌 Project Overview

This project is developed as part of **CO3103 (Software Engineering Integration Project - Semester 261)** at Ho Chi Minh City University of Technology (HCMUT). The objective is to design, implement, test, and deploy a production-ready **Online Learning Platform** tailored for a dedicated learning domain.

---

## 👥 User Roles & Access Control

The platform enforces Role-Based Access Control (RBAC) across three primary actors:

| Role | Core Responsibilities |
| :--- | :--- |
| **Learner** | Discover courses, enroll, track study progress, submit assignments/quizzes, and interact via discussion channels. |
| **Instructor** | Create/manage course syllabus, upload learning materials, design assessments, grade submissions, and monitor student progress. |
| **Administrator** | Manage user accounts, moderate courses and categories, audit system operations, and inspect analytical reports. |

---

## 🎯 Functional Scope

### 1. Mandatory Core Modules
- **Authentication & Authorization:** Secure registration, login, logout, password recovery, profile management, and role-guarded APIs.
- **Course & Content Management:** Searchable course catalog with filters/pagination, multi-format learning resources (video, document, slides), modular syllabus (chapters/lessons), and publishing controls.
- **Enrollment & Learning Tracking:** One-click enrollment, sequential module progression, automatic progress persistence, and resume-from-last-viewed.
- **Assessments & Grading:** Multiple-choice quizzes with automated grading, file-submission assignments with deadline constraints, instructor feedback, and grading history.
- **Interaction & Alerts:** Lesson-based discussion forums / Q&A threads, in-app notifications for deadlines/updates, and content reporting mechanisms.
- **Administration & Reporting:** User and course lifecycle management, audit logs, and core performance metrics (enrollment counts, completion rates).

### 2. Selected Advanced Components
EduPulse integrates two measurable, end-to-end verified advanced components directly into the main learning workflow:
- **Primary Track — Track 1 (Grounded AI Teaching Assistant):** Hybrid retrieval (`BAAI/bge-m3` 1024-d dense vectors via PostgreSQL `pgvector` HNSW + `tsvector` full-text search fused via Reciprocal Rank Fusion), interactive clickable citations, empirically calibrated cosine similarity Out-of-Scope guardrail ($\tau = 0.55$, 100% OOS refusal on 106 bilingual BK-LMS questions), automatic courseware-to-RAG synchronization on material upload, and SSE streaming LLM answers (`qwen2.5:7b` / `gemini-3.5-flash-lite`).
- **Secondary Track — Isolated Code Execution Sandbox (Track 4 Extension):** Ephemeral Docker Python runner enforcing Linux `cgroups v2` kernel limits (`--memory=128m`, `--cpus=0.5`, `--pids-limit=32`, `--network none`, `--read-only`, `--cap-drop=ALL`, 10-second hard watchdog) for programming assignments.

---

## 🛡️ Engineering Standards & Quality Constraints

- **Security & Privacy:** Passwords hashed with secure algorithms (e.g., bcrypt/argon2), environment variables and secrets strictly excluded from source control (`.gitignore`), zero-trust API protection.
- **Responsive UI/UX:** Optimized seamless experience across desktop and mobile browsers.
- **Testing & Reliability:** Automated unit tests for critical business logic and end-to-end (E2E) integration test coverage for primary workflows.
- **Reproducibility & Deployment:** Fully containerized with Docker / Docker Compose, seeded sample data for instant grading, and publicly deployed instance.
- **Engineering Discipline:** Feature branch workflow, atomic commits, pull requests, issue tracking, and weekly progress logs.
- **Language Policy:** All deliverables, source code comments, documentation, and live demonstrations are strictly in **English**.

---

## 📅 Milestones & Assessment Breakdown

| Phase | Deliverable | Weight | Deadline |
| :--- | :--- | :---: | :--- |
| **Phase 1** | **Project Proposal** (Max 4 pages) | **20%** | 23:59 Sunday, Sep 20, 2026 (Week 38) |
| **Phase 2** | **Interim Report & Prototype** (Max 10 pages) | **30%** | 23:59 Sunday, Nov 01, 2026 (Week 44) |
| **Phase 3** | **Final Report & Source Code** | **25%** | 23:59 Sunday, Dec 13, 2026 (Week 50) |
| **Phase 4** | **Final Presentation & Live Demo** | **25%** | Week 50 / Schedule TBA |

---

## 📂 Repository Structure

```text
.
├── frontend/             # Client application (UI/UX)
├── backend/              # Core API server & business logic
├── service/              # Auxiliary / microservices (e.g., AI/RAG, Analytics)
├── docker-compose.yml    # Container orchestration configuration
├── .gitignore            # Git exclusion rules
└── README.md             # Project documentation
```

---

## 🌐 Live Deployment & Demo Credentials

- **Production Deployment URL:** `<INSERT_PRODUCTION_URL>`
- **Local Development URL:** `http://localhost:3000` (API Swagger when enabled: `http://localhost:5000/api/docs`)

Seeded demo accounts (idempotent via `npm run db:seed` — 5 users, 6 courses: `CO3103`, `CO3001`, `CS4010`, `SE4990`, `CO2003`, `CO3005`, 6 enrollments):
- **Student:** `student@edupulse.hcmut.edu.vn` / `Student@123456`
- **Instructor:** `instructor@edupulse.hcmut.edu.vn` / `Instructor@123456`
- **Administrator:** `admin@edupulse.hcmut.edu.vn` / `Admin@123456`

---

## 🚀 Getting Started

### Quick Start (Local Reproduction with Docker)

1. Copy `.env.example` to `.env` and configure database/JWT/AI environment variables.
2. Build the isolated Python sandbox runner image (required for coding assignments):
   ```bash
   docker build -t edupulse-python-runner:latest service/sandbox/runners/python/
   ```
3. Start PostgreSQL (`pgvector`), AI RAG service, NestJS backend, Next.js frontend, and Nginx:
   ```bash
   docker compose up -d --build
   ```
4. Apply all 13 SQL migrations (`V001`–`V013`, 26 tables) and run idempotent demo seeding (`backend/`):
   ```bash
   cd backend
   npm ci
   npm run db:migrate
   npm run db:seed
   ```
5. *(Optional — Local AI RAG Sample Corpus)* Ingest sample courseware into `rag-service` so the AI Tutor has immediate grounded chunks locally:
   ```bash
   docker compose exec rag-service python -m app.cli ingest --course-id CO3001 --file /app/sample_data/system-modeling-slides.pdf
   ```
6. Run automated verification suites:
   ```bash
   # Backend Jest unit & security suite (151/151 tests across 17 suites)
   cd backend && npm test -- --runInBand

   # Frontend domain & API integration suite (76/76 tests across 9 files)
   cd ../frontend && for f in tests/*.test.cjs; do node "$f"; done

   # Browser E2E suite (Playwright)
   npx playwright test
   ```

### Documentation & Final Delivery Artifacts

- **REST API Specification (15 Controllers / 94 Endpoints + AI Service):** [docs/API_SPEC.md](./docs/API_SPEC.md)
- **Database Schema & ERD (26 Tables, V001–V013):** [backend/ERD.md](./backend/ERD.md)
- **Test Plan, Automated Test Report & Advanced Evaluation:** [docs/TEST_AND_EVALUATION_REPORT.md](./docs/TEST_AND_EVALUATION_REPORT.md)
- **AI RAG Quantitative Evaluation Raw Results (106 QA + RAGAS):** [service/ai-service/eval/results/](./service/ai-service/eval/results/)
- **Production Deployment, Cloud Blueprint (`render.yaml`) & Runbook:** [DEPLOYMENT.md](./DEPLOYMENT.md)
- **OWASP Top 10:2021 Security Audit & Hardening Controls:** [SECURITY.md](./SECURITY.md)
- **Docker cgroups v2 Sandbox Security Audit:** [service/sandbox/docs/security-audit-cgroups.md](./service/sandbox/docs/security-audit-cgroups.md)
- **Live Demo Script (English) & Backup Video:** [demo/DEMO_SCRIPT_EN.md](./demo/DEMO_SCRIPT_EN.md) | [demo/edupulse-demo.webm](./demo/edupulse-demo.webm)