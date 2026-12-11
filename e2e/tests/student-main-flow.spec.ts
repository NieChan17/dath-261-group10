import { test, expect } from '@playwright/test';

const STUDENT_EMAIL = process.env.E2E_STUDENT_EMAIL || 'student@edupulse.hcmut.edu.vn';
const STUDENT_PASSWORD = process.env.E2E_STUDENT_PASSWORD || 'Student@123456';

test('student main flow: login, learn, complete lesson, quiz, AI drawer, view score', async ({ page }) => {
  // 1. Đăng nhập tài khoản học viên mẫu
  await page.goto('/login');
  const emailInput = page.locator('input[type="email"]');
  if (await emailInput.isVisible({ timeout: 5_000 }).catch(() => false)) {
    await emailInput.fill(STUDENT_EMAIL);
    await page.locator('input[type="password"]').fill(STUDENT_PASSWORD);
  }
  await page.getByRole('button', { name: /Sign In & Enter Portal/i }).click();
  await expect(page.getByText('Sign Out')).toBeVisible({ timeout: 15_000 });

  // 2. Mở trang My Learning và chờ tải giao diện học
  await page.getByRole('link', { name: 'My Learning' }).click();
  await expect(page).toHaveURL(/\/my-learning/, { timeout: 15_000 });
  await expect(page.getByRole('button', { name: /Lesson 1\.3: OWASP Hardening/i })).toBeVisible({ timeout: 15_000 });

  // 3. Đánh dấu hoàn thành bài giảng (an toàn khi chạy lặp nhiều lần)
  const markCompleteBtn = page.getByRole('button', { name: /Mark Complete/i });
  const completedBtn = page.getByRole('button', { name: /Completed/i });
  await markCompleteBtn.or(completedBtn).waitFor({ state: 'visible', timeout: 15_000 });
  if (await markCompleteBtn.isVisible()) {
    await markCompleteBtn.click();
  }
  await expect(completedBtn).toBeVisible({ timeout: 15_000 });

  // 4. Mở bài có Quiz, làm trắc nghiệm và nộp bài (hoặc xác nhận điểm nếu đã hết lượt)
  await page.getByRole('button', { name: /Lesson 1\.3: OWASP Hardening/i }).click();
  await page.getByRole('button', { name: 'Timed Quiz' }).click();
  await page.getByRole('button', { name: 'Start Timed Quiz' }).click();

  const firstOption = page.locator('label').filter({ hasText: 'HttpOnly' });
  const maxAttemptMsg = page.getByText(/hết số lần làm bài/i);
  await firstOption.or(maxAttemptMsg).waitFor({ state: 'visible', timeout: 15_000 });

  if (await firstOption.isVisible()) {
    await firstOption.click();
    await page.getByText('whitelist: true and').click();
    await page.getByRole('button', { name: 'Submit Quiz Answers' }).click();
  }

  await expect(page.getByText(/%|Score|Passed|Failed|Result/i).first()).toBeVisible({ timeout: 15_000 });

  // 5. Mở AI Side-drawer bằng nút AI Assistant trên thanh Header
  const chatDrawer = page.locator('aside[data-component="ChatDrawer"]');
  await page.getByRole('button', { name: 'AI Assistant' }).click();
  await expect(chatDrawer).not.toHaveClass(/translate-x-full/, { timeout: 10_000 });

  const courseSelect = chatDrawer.locator('#ai-course');
  await expect(courseSelect).toBeEnabled({ timeout: 15_000 });
  const validCourseValue = await courseSelect.locator('option').evaluateAll((opts) => {
    const found = opts.find((o) => (o as HTMLOptionElement).value.trim() !== '');
    return found ? (found as HTMLOptionElement).value : '';
  });
  if (validCourseValue) {
    await courseSelect.selectOption(validCourseValue);
  }

  const promptInput = chatDrawer.getByPlaceholder("Ask about this course's materials...");
  await promptInput.fill('What is HttpOnly cookie used for?');

  const askBtn = chatDrawer.getByRole('button', { name: 'Ask', exact: true });
  await expect(askBtn).toBeEnabled({ timeout: 10_000 });

  const aiResponsePromise = page.waitForResponse(
    (res) => res.url().includes('/ai/ask') && res.request().method() === 'POST',
    { timeout: 30_000 }
  );
  await askBtn.click();
  const aiResponse = await aiResponsePromise;
  expect(aiResponse.ok()).toBeTruthy();

  await chatDrawer.getByTitle(/Close Assistant/i).click();

  // 6. Xem điểm và tổng quan tiến độ trên trang Analytics
  await page.getByRole('link', { name: 'Analytics' }).click();
  await expect(page).toHaveURL(/\/analytics/, { timeout: 10_000 });
  await expect(page.locator('main')).toBeVisible();
});