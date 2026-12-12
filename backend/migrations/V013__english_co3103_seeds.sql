-- ==============================================================================
-- V013: Localize all seeded CO3103 course, syllabus, quiz, assignment, and
--       rubric records from Vietnamese to English for Syllabus Section 8.1.1
--       compliance (English-only UI and demo dataset).
-- ==============================================================================

-- 1. Course description (CO3103)
UPDATE courses
SET description = 'Software Engineering Integration Project (Semester 261) - HCMUT. Build the EduPulse online learning platform integrated with a grounded RAG AI teaching assistant and isolated code execution sandbox.'
WHERE id = 'c0310300-0000-0000-0000-000000000001';

-- 2. Course sections (CO3103)
UPDATE sections
SET title = 'Module 1: Overview & Project Initialization'
WHERE id = 'c0310301-0000-0000-0000-000000000001';

UPDATE sections
SET title = 'Module 2: System Architecture & Database Design'
WHERE id = 'c0310301-0000-0000-0000-000000000002';

UPDATE sections
SET title = 'Module 3: Core Modules Development & RAG Integration'
WHERE id = 'c0310301-0000-0000-0000-000000000003';

-- 3. Course lessons (CO3103)
UPDATE lessons
SET title = 'Lesson 1.1: Project Scope & WBS Allocation'
WHERE id = 'c0310302-0000-0000-0000-000000000001';

UPDATE lessons
SET title = 'Lesson 1.2: Monorepo Setup & Engineering Standards'
WHERE id = 'c0310302-0000-0000-0000-000000000002';

UPDATE lessons
SET title = 'Lesson 2.1: ERD Design & PostgreSQL Normalization'
WHERE id = 'c0310302-0000-0000-0000-000000000003';

UPDATE lessons
SET title = 'Lesson 2.2: RBAC Architecture & Token Authentication Quiz'
WHERE id = 'c0310302-0000-0000-0000-000000000004';

-- 4. Quiz & Questions (CO3103)
UPDATE quizzes
SET title = 'Quiz: RBAC & Token Security Fundamentals'
WHERE id = 'c0310303-0000-0000-0000-000000000001';

UPDATE questions
SET prompt = 'Which Cookie security flag prevents JavaScript from accessing authentication tokens to mitigate XSS attacks?'
WHERE id = 'c0310304-0000-0000-0000-000000000001';

UPDATE questions
SET prompt = 'Which password hashing algorithm won the Password Hashing Competition and is the top OWASP recommendation?'
WHERE id = 'c0310304-0000-0000-0000-000000000002';

-- 5. Assignment 1 (CO3103)
UPDATE assignments
SET
    title = 'Assignment 1: Monorepo Setup & CI/CD Pipeline Configuration',
    description = 'Students package the source code or configuration documentation for the monorepo, docker-compose, and GitHub Actions pipeline as a ZIP or PDF archive.'
WHERE id = 'c0310305-0000-0000-0000-000000000001';

-- 6. Grading Rubric Criteria (Assignment 1)
UPDATE assignment_rubrics
SET
    criterion_name = 'Monorepo Structure & Clean Architecture Standards',
    description = 'Clear directory layout, clean frontend/backend separation, and well-structured tsconfig and build scripts.',
    levels = '[
        {"label": "Excellent", "points": 30, "description": "Standard NestJS + Next.js layout with smooth build scripts"},
        {"label": "Good", "points": 22, "description": "Solid structure with a few unoptimized scripts"},
        {"label": "Fair", "points": 15, "description": "Modules are not clearly separated"}
    ]'::jsonb
WHERE id = 'c0310306-0000-0000-0000-000000000001';

UPDATE assignment_rubrics
SET
    criterion_name = 'Containerization & Docker Compose',
    description = 'Successfully start backend, frontend, PostgreSQL, and Nginx services via docker-compose up.',
    levels = '[
        {"label": "Excellent", "points": 40, "description": "All services start cleanly with working healthchecks"},
        {"label": "Good", "points": 30, "description": "Services run but miss volume or network configuration"},
        {"label": "Needs Improvement", "points": 15, "description": "Containers fail or crash during build/startup"}
    ]'::jsonb
WHERE id = 'c0310306-0000-0000-0000-000000000002';

UPDATE assignment_rubrics
SET
    criterion_name = 'Technical Report & Demo Video',
    description = 'PDF report explaining the system architecture, accompanied by a demo video link and test results.',
    levels = '[
        {"label": "Complete", "points": 30, "description": "Clear report, visual diagrams, and crisp demo video"},
        {"label": "Good", "points": 20, "description": "Report covers key points but demo video is brief"},
        {"label": "Incomplete", "points": 10, "description": "Sparse report and missing test evidence"}
    ]'::jsonb
WHERE id = 'c0310306-0000-0000-0000-000000000003';
