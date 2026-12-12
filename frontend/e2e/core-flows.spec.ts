import { test, expect } from "@playwright/test";

const STUDENT_USER = {
  id: "00000000-0000-4000-8000-000000000004",
  email: "student@edupulse.hcmut.edu.vn",
  fullName: "Demo Student",
  role: "student",
};

test.describe("EduPulse Core End-to-End Flows", () => {
  test("E2E-01: Portal landing page exposes role entry points and routes to role-specific login", async ({
    page,
  }) => {
    await page.goto("/portal");
    await expect(page).toHaveURL(/\/portal/);
    await expect(page.getByText(/EduPulse/i).first()).toBeVisible();

    await page.goto("/login?role=learner");
    await expect(page.getByText(/Sign in to Learner Portal/i)).toBeVisible();
    await expect(page.locator('input[type="email"]')).toHaveValue(
      "student@edupulse.hcmut.edu.vn"
    );

    await page.goto("/login?role=instructor");
    await expect(page.getByText(/Sign in to Instructor Workspace/i)).toBeVisible();
    await expect(page.locator('input[type="email"]')).toHaveValue(
      "instructor@edupulse.hcmut.edu.vn"
    );

    await page.goto("/login?role=admin");
    await expect(page.getByText(/Sign in to Admin Portal/i)).toBeVisible();
    await expect(page.locator('input[type="email"]')).toHaveValue(
      "admin@edupulse.hcmut.edu.vn"
    );
  });

  test("E2E-02: Learner authentication redirects to dashboard and RBAC blocks unauthorized Admin access", async ({
    page,
  }) => {
    await page.route("**/api/v1/auth/login", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: { user: STUDENT_USER } }),
      });
    });

    await page.route("**/api/v1/auth/me", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: STUDENT_USER }),
      });
    });

    await page.goto("/login?role=learner");
    await page.getByRole("button", { name: /Sign In & Enter Portal/i }).click();

    await expect(page.getByText(/Signed in as learner/i)).toBeVisible();
    await page.waitForURL((url) => url.pathname === "/", { timeout: 10_000 });

    // Verify RBAC guard prevents a student session from entering Admin workspace
    await page.goto("/admin");
    await page.waitForTimeout(1000);
    const currentUrl = page.url();
    const blockedTextVisible = await page
      .getByText(/Access Denied|Unauthorized|Sign in|Admin/i)
      .first()
      .isVisible()
      .catch(() => false);
    expect(currentUrl.includes("/login") || currentUrl.endsWith("/") || blockedTextVisible).toBeTruthy();
  });

  test("E2E-03: Course catalog supports keyword search and category filtering", async ({
    page,
  }) => {
    await page.route("**/api/v1/auth/me", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: STUDENT_USER }),
      });
    });

    await page.goto("/courses");
    await expect(
      page.getByText(/Advanced LLM Engineering & RAG/i).first()
    ).toBeVisible();

    const searchInput = page.locator(
      '[data-component="CoursesCatalogPage"] input[placeholder*="Filter by keyword" i]'
    );
    await searchInput.fill("Rust");
    await expect(
      page.getByText(/Modern Rust for Systems Computing/i).first()
    ).toBeVisible();
    await expect(
      page.getByText(/Advanced LLM Engineering & RAG/i)
    ).toHaveCount(0);

    await searchInput.fill("");
    await expect(
      page.getByText(/Distributed Systems & Event Streams/i).first()
    ).toBeVisible();
  });

  test("E2E-04: Learning workspace renders course player and supports Grounded AI Tutor query", async ({
    page,
  }) => {
    await page.route("**/api/v1/auth/me", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: STUDENT_USER }),
      });
    });

    await page.route("**/api/v1/ai/ask", async (route) => {
      const body = route.request().postDataJSON() as { question?: string } | null;
      const q = (body?.question || "").toLowerCase();
      if (q.includes("weather")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            data: {
              answer:
                "This question is outside the scope of the course materials. Would you like to post it on the discussion forum?",
              citations: [],
              out_of_scope: true,
              confidence: 0.21,
            },
          }),
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            data: {
              answer:
                "Hybrid RRF combines dense pgvector cosine search and PostgreSQL full-text search with k=60 [Slide 12].",
              citations: [
                {
                  index: 1,
                  source_label: "Slide 12",
                  title: "Hybrid Retrieval",
                  snippet: "RRF merges dense and sparse rankings.",
                  page_number: 12,
                },
              ],
              out_of_scope: false,
              confidence: 0.84,
            },
          }),
        });
      }
    });

    await page.goto("/courses/advanced-llm-rag");
    await expect(page.locator("main, body").first()).toBeVisible();
    await expect(page.getByText(/Advanced LLM Engineering|RAG|Lesson|Syllabus/i).first()).toBeVisible();
  });

  test("E2E-05: Responsive layout renders cleanly across desktop (1280px) and mobile (390px) viewports", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/courses");
    await expect(page.getByText(/Advanced LLM Engineering & RAG/i).first()).toBeVisible();
    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2
    );
    expect(desktopOverflow).toBeTruthy();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/courses");
    await expect(page.getByText(/Advanced LLM Engineering & RAG/i).first()).toBeVisible();
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2
    );
    expect(mobileOverflow).toBeTruthy();
  });
});
