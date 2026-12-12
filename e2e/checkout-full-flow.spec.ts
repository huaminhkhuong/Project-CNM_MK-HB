import { test, expect } from "@playwright/test";

test.describe("E2E Full Checkout Flow [BUG-002]", () => {
  test.describe.configure({ mode: "serial" });

  test("Complete one-page checkout journey from cart to COD order placement", async ({ page }) => {
    // 1. Login as Customer
    await page.goto("/login");
    await page.fill('input[name="email"]', "customer@pcmall.vn");
    await page.fill('input[name="password"]', "Customer@123");
    await page.getByRole("button", { name: "Đăng nhập" }).click();

    // Wait for redirect to home or profile
    await expect(page).toHaveURL(/\/(profile|home|$)/, { timeout: 10000 });

    // 2. Ensure item is in cart
    await page.goto("/cart");
    await page.waitForLoadState("networkidle");

    const emptyNotice = page.getByText("Giỏ hàng siêu nhẹ");
    if (await emptyNotice.isVisible({ timeout: 2000 }).catch(() => false)) {
      await page.goto("/products");
      const firstCard = page.locator('[data-testid="product-card"]').first();
      await expect(firstCard).toBeVisible({ timeout: 5000 });
      await firstCard.locator("a").first().click();

      const addBtn = page.locator("button").filter({ hasText: "Thêm vào giỏ hàng" }).first();
      await expect(addBtn).toBeVisible({ timeout: 5000 });
      await addBtn.click();
      await page.waitForTimeout(1500);
      await page.goto("/cart");
      await page.waitForLoadState("networkidle");
    }

    // 3. Click Checkout button in Cart
    const checkoutBtn = page.getByRole("button", { name: "XÁC NHẬN THANH TOÁN" });
    await expect(checkoutBtn).toBeVisible({ timeout: 5000 });
    await checkoutBtn.click();

    // 4. Verify One-Page Checkout renders all core sections
    await expect(page).toHaveURL(/\/checkout/, { timeout: 10000 });
    await expect(page.getByRole("heading", { name: /Thanh toán đơn hàng/i })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("heading", { name: "Địa chỉ nhận hàng" })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("heading", { name: /Sản phẩm & Hình thức nhận hàng/i })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("heading", { name: "Phương thức thanh toán" })).toBeVisible({ timeout: 10000 });

    // 5. Ensure a shipping address is selected (if none saved yet, add one)
    const addFirstAddrBtn = page.getByRole("button", { name: /Thêm địa chỉ giao hàng mới|Thêm địa chỉ/i }).first();
    const changeAddrBtn = page.getByRole("button", { name: "Thay đổi" });
    if (!(await changeAddrBtn.isVisible({ timeout: 2000 }).catch(() => false)) && await addFirstAddrBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await addFirstAddrBtn.click();
      await page.locator('input[placeholder*="Nguyễn Văn"]').first().fill("Nguyễn Văn E2E");
      await page.locator('input[placeholder*="090"]').first().fill("0987654321");
      await page.locator('input[placeholder*="Hồ Chí Minh"]').first().fill("TP. Hồ Chí Minh");
      await page.locator('input[placeholder*="Quận"]').first().fill("Quận 1");
      await page.locator('input[placeholder*="Phường"]').first().fill("Phường Bến Nghé");
      await page.locator('input[placeholder*="Số nhà"]').first().fill("Số 99 Đường E2E Test");
      await page.getByRole("button", { name: /Lưu địa chỉ/i }).click();
      await expect(changeAddrBtn).toBeVisible({ timeout: 10000 });
    }

    // 6. Toggle free technician assembly option and fill order note
    const assemblyCheckbox = page.getByRole("checkbox", { name: /lắp ráp/i });
    await expect(assemblyCheckbox).toBeVisible();
    await assemblyCheckbox.check();
    await expect(assemblyCheckbox).toBeChecked();

    const noteInput = page.locator('input[placeholder*="Giao giờ hành chính"], textarea[placeholder*="Giao giờ hành chính"]').first();
    await expect(noteInput).toBeVisible();
    await noteInput.fill("Đơn hàng test tự động E2E - Giao giờ hành chính");

    // 7. Verify VietQR (SePay) payment card shows Sacombank / PCMALL syntax
    const bankOption = page.locator("#payment-method-card-bank_transfer");
    await expect(bankOption).toBeVisible();
    await bankOption.click();
    await expect(page.getByText(/PCMALL<Mã đơn>|SePay Auto/i).first()).toBeVisible({ timeout: 5000 });

    // 8. Switch to COD and place order
    const codOption = page.locator("#payment-method-card-cod");
    await expect(codOption).toBeVisible();
    await codOption.click();

    const placeOrderBtn = page.getByRole("button", { name: /Đặt hàng ngay/i }).first();
    await expect(placeOrderBtn).toBeVisible();
    await expect(placeOrderBtn).toBeEnabled();
    await placeOrderBtn.click();

    // 9. Should redirect to /orders and list the COD order
    await expect(page).toHaveURL(/\/orders/, { timeout: 15000 });
    await expect(page.locator("text=/COD|Tiền mặt|Thanh toán khi nhận hàng/i").first()).toBeVisible({ timeout: 10000 });
  });

  test("One-page delivery mode switching and VNPay payment gateway redirect", async ({ page }) => {
    // 1. Login as Customer
    await page.goto("/login");
    await page.fill('input[name="email"]', "customer@pcmall.vn");
    await page.fill('input[name="password"]', "Customer@123");
    await page.getByRole("button", { name: "Đăng nhập" }).click();
    await expect(page).toHaveURL(/\/(profile|home|$)/, { timeout: 10000 });

    // 2. Add an item to cart
    await page.goto("/products");
    const firstCard = page.locator('[data-testid="product-card"]').first();
    await expect(firstCard).toBeVisible({ timeout: 15000 });
    await firstCard.locator("a").first().click();

    const addBtn = page.locator("button").filter({ hasText: "Thêm vào giỏ hàng" }).first();
    await expect(addBtn).toBeVisible({ timeout: 10000 });
    await addBtn.click();
    await page.waitForTimeout(1500);

    // 3. Go directly to /checkout (One-Page Checkout)
    await page.goto("/checkout");
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { name: /Thanh toán đơn hàng/i })).toBeVisible({ timeout: 10000 });

    // 4. Toggle between Showroom Pickup and Standard Delivery
    const showroomBtn = page.getByRole("button", { name: /Nhận tại Showroom/i });
    const standardBtn = page.getByRole("button", { name: /Giao hàng tiêu chuẩn/i });
    await expect(showroomBtn).toBeVisible();
    await showroomBtn.click();
    await expect(standardBtn).toBeVisible();
    await standardBtn.click();

    // 5. Select VNPay payment method and verify CTA label updates
    const vnpayOption = page.locator("#payment-method-card-vnpay");
    await expect(vnpayOption).toBeVisible();
    await vnpayOption.click();

    const placeOrderBtn = page.getByRole("button", { name: /Đặt hàng ngay \(VNPay\)/i });
    await expect(placeOrderBtn).toBeVisible({ timeout: 5000 });
    await placeOrderBtn.click();

    // 6. Should redirect to VNPay mock/sandbox payment gateway
    await expect(page).toHaveURL(/(payment\/mock|vnpayment\.vn|payment-result)/, { timeout: 15000 });
  });
});

