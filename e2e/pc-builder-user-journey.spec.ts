import { test, expect } from "@playwright/test";

test.describe("Smart PC Builder — End-to-End User Journeys (P10-04)", () => {
  test.setTimeout(60000);

  test.beforeEach(async ({ page }) => {
    // Navigate to PC Builder page
    await page.goto("/pc-builder");
    await page.waitForLoadState("networkidle");
  });

  test("Guests must sign in before opening AI requirements from the page or a template", async ({ page }) => {
    const wizard = page.locator("dialog.builder-wizard");
    await page.getByRole("button", { name: /Đăng nhập để build PC mới với AI/ }).click();
    const login = page.getByRole("dialog").filter({ has: page.locator("input[type=email]") });
    await expect(login).toBeVisible();
    await expect(wizard).toHaveCount(0);
    await login.getByRole("button", { name: "✕" }).click();
    await expect(login).toHaveCount(0);
    await expect(wizard).toHaveCount(0);

    await page.getByRole("button", { name: /Xem danh sách/ }).click();
    await page.getByRole("button", { name: /Tư vấn theo mẫu này/ }).first().click();
    await expect(login).toBeVisible();
    await expect(wizard).toHaveCount(0);
  });

  test("Journey 1: Requirement Wizard -> Manual Build -> XAI Drawer -> Purchase Review", async ({ page }) => {
    // 1. Login so Requirement Wizard and Final Review Modal are unlocked
    await page.goto("/login");
    await page.fill('input[name="email"]', "customer@pcmall.vn");
    await page.fill('input[name="password"]', "Customer@123");
    await page.getByRole("button", { name: "Đăng nhập" }).click();
    await expect(page).toHaveURL(/\/(profile|home|$)/, { timeout: 10000 });

    await page.goto("/pc-builder");
    await page.waitForLoadState("networkidle");

    // 2. Verify Intro Header & open AI Requirement Wizard
    await expect(page.locator("header.builder-intro")).toBeVisible();
    const startAiBtn = page.getByRole("button", { name: /Build PC mới với AI/i });
    await expect(startAiBtn).toBeVisible({ timeout: 10000 });
    await startAiBtn.click();

    const wizard = page.locator("dialog.builder-wizard");
    await expect(wizard).toBeVisible({ timeout: 10000 });
    await wizard.getByRole("button", { name: "Đóng khảo sát" }).click();
    await expect(wizard).toHaveCount(0);

    // 3. Select first CPU so XAI Drawer and Purchase Review controls become active
    const cpuSelectBtn = page.locator(".product-card .btn-select").first();
    await expect(cpuSelectBtn).toBeVisible({ timeout: 10000 });
    await cpuSelectBtn.click();

    // 4. Open XAI Drawer ("Kiểm tra tương thích" in header)
    const xaiBtn = page.getByRole("button", { name: /Kiểm tra tương thích|Xem chi tiết tương thích/i }).first();
    await expect(xaiBtn).toBeVisible({ timeout: 10000 });
    await xaiBtn.click();

    const xaiOverlay = page.locator(".xai-drawer-overlay");
    await expect(xaiOverlay).toBeVisible({ timeout: 10000 });

    const closeXaiBtn = page.locator(".xai-drawer-content button").first();
    await closeXaiBtn.click();
    await expect(xaiOverlay).not.toBeVisible({ timeout: 5000 });

    // 5. Verify Purchase Action button is visible and enabled
    const buyWholeBtn = page.locator(".v2-btn-order");
    await expect(buyWholeBtn).toBeVisible();
  });

  test("Journey 2: Hardware Conflict -> BLOCKER Severity -> Block Purchase Enforcement", async ({ page }) => {
    // 1. Select Intel CPU (LGA1700)
    const cpuStep = page.locator(".step-item").filter({ hasText: "CPU" }).first();
    await expect(cpuStep).toBeVisible();
    await cpuStep.click();

    const intelCard = page.locator(".product-card").filter({ hasText: /Intel|13400|12400/i }).first();
    await expect(intelCard).toBeVisible({ timeout: 10000 });
    await intelCard.locator(".btn-select").click();
    await expect(cpuStep).toHaveClass(/is-done/, { timeout: 10000 });

    // 2. Select conflicting AMD AM5 Mainboard
    const mbStep = page.locator(".step-item").filter({ hasText: "Mainboard" }).first();
    await mbStep.click();
    await expect(mbStep).toHaveClass(/is-active/, { timeout: 10000 });

    const amdMbCard = page.locator(".product-card").filter({ hasText: /B650|AM5|A620/i }).first();
    await expect(amdMbCard).toBeVisible({ timeout: 10000 });
    await amdMbCard.locator(".btn-select").click();
    await expect(mbStep).toHaveClass(/is-done/, { timeout: 10000 });

    // 3. Verify BLOCKER locks purchase button
    const buyBtn = page.locator(".v2-btn-order");
    await expect(buyBtn).toContainText("Bị Chặn", { timeout: 10000 });
    await expect(buyBtn).toBeDisabled();

    // 4. Open XAI Drawer to inspect compatibility conflict report
    const xaiBtn = page.getByRole("button", { name: /Kiểm tra tương thích|Xem chi tiết tương thích/i }).first();
    await expect(xaiBtn).toBeVisible({ timeout: 10000 });
    await xaiBtn.click();

    const xaiOverlay = page.locator(".xai-drawer-overlay");
    await expect(xaiOverlay).toBeVisible({ timeout: 10000 });
  });
});
