import { expect, test, type Page } from "@playwright/test";

const purpose = "  Quản lý quán cà phê, dùng KiotViet và hai màn hình.  ";
const user = { id: 21, name: "Khách kiểm thử", email: "qa@example.test", role: "CUSTOMER" };
const rounds = [
  [
    ["pos", "Bạn dùng phần mềm nào tại quầy?", "KiotViet", "Phần mềm khác"],
    ["camera", "Bạn có xem camera tại quầy không?", "Có", "Không"],
    ["shift", "Mỗi ca máy chạy bao lâu?", "Cả ngày", "Nửa ngày"],
    ["reports", "Bạn xem báo cáo ở đâu?", "Tại quầy", "Tại nhà"],
  ],
  [
    ["archives", "Bạn lưu báo cáo ở đâu?", "Trên máy", "Trên dịch vụ trực tuyến"],
    ["tasks", "Khi bán hàng bạn thường mở thêm gì?", "Bảng tính", "Chỉ KiotViet"],
    ["upgrade", "Bạn có muốn chừa khe RAM không?", "Chưa có kế hoạch", "Có"],
  ],
].map(round => round.map(([id, label, first, second]) => ({
  id, topic: id, label, required: true, options: [{ value: "a", label: first }, { value: "b", label: second }]
})));

function part(id: number, name: string, price: number) {
  return { skuId: id + 100, productId: id, name, price, stock: 4 };
}
const ram16 = part(7, "RAM DDR4 1x16GB", 3_000_000);
const ram8 = part(8, "RAM DDR4 1x8GB", 1_900_000);
const selectedComponents = {
  cpu: part(1, "Ryzen 7 5700G", 5_000_000),
  mainboard: { ...part(2, "B550M DDR4", 4_000_000), specs: { ram_slots: "4" } },
  storage: part(3, "SSD 1TB", 3_000_000), psu: part(4, "Nguồn ATX 550W", 2_000_000),
  case: part(5, "Case ATX", 1_800_000), cooling: part(6, "Tản CPU AM4", 1_000_000), ram: ram16
};
const compatibilityReport = { compatible: true, checks: [], score: 100 };
const budget = 20_000_000;
const baseTotal = Object.values(selectedComponents).reduce((sum, item) => sum + item.price, 0);
const dualTotal = baseTotal - ram16.price + 2 * ram8.price;
const offer = {
  type: "done", status: "ready", source: "llm", selectedComponents, totalPrice: baseTotal,
  compatibilityReport, requirements: { budget, workload: "office" }, maximumProposalTotal: budget * 1.1,
  ramOptions: [
    { item: ram16, quantity: 1, totalPrice: baseTotal, compatibilityReport },
    { item: ram8, quantity: 2, totalPrice: dualTotal, compatibilityReport }
  ],
};

async function openWizard(page: Page, interrupt: boolean) {
  const surveyRequests: { step: number; purpose: string; previous_answers: Record<string, unknown> | null }[] = [];
  const proposalRequests: { usageDescription: string; surveyAnswers: Record<string, unknown> }[] = [];
  const writes: { acceptedTotal?: number; items: { componentType: string; productVariantId: number; quantity: number; expectedPrice: number }[] }[] = [];
  await page.addInitScript(session => localStorage.setItem("cnm_auth", JSON.stringify(session)),
    { accessToken: "qa-session", user });
  // Keep the browser flow reproducible without a test account, paid LLM calls or database writes.
  await page.route("**/api/**", async route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path.endsWith("/ai/builder/questions")) {
      const body = req.postDataJSON();
      surveyRequests.push(body);
      const unavailable = interrupt && body.step === 2 && surveyRequests.length === 2;
      const data = unavailable ? { is_valid: false, source: "unavailable", questions: [], error: "Chưa tải được vòng hai." }
        : { is_valid: true, source: "llm", domain: "retail", questions: rounds[body.step - 1] };
      return route.fulfill({ json: { success: true, data } });
    }
    if (path.endsWith("/pc-builder/ai-suggest-stream")) {
      proposalRequests.push(req.postDataJSON());
      const event = interrupt && proposalRequests.length === 1 ? { type: "error", error: "Chưa tạo được đề xuất." } : offer;
      return route.fulfill({ contentType: "text/event-stream", body: "data: " + JSON.stringify(event) + "\n\n" });
    }
    if (path.endsWith("/items") && req.method() === "PUT") {
      const body: typeof writes[number] = req.postDataJSON();
      writes.push(body);
      const catalog = [...Object.values(selectedComponents), ram8];
      const components = Object.fromEntries(body.items.map(item => {
        const product = catalog.find(p => p.skuId === item.productVariantId);
        if (!product) throw new Error("Unexpected proposal SKU " + item.productVariantId);
        return [item.componentType, {
          product, variant: { id: product.skuId, price: product.price }, quantity: item.quantity
        }] as const;
      }));
      const totalPrice = Object.values(components).reduce((sum, item) => sum + item.variant.price * item.quantity, 0);
      return route.fulfill({ json: { success: true, data: { id: 42, components, totalPrice } } });
    }
    const data = path.endsWith("/auth/me") ? user : path.endsWith("/pc-builder/current")
      ? { id: 42, components: {}, totalPrice: 0 } : [];
    return route.fulfill({ json: { success: true, data } });
  });
  await page.goto("/pc-builder");
  await page.getByRole("button", { name: /build PC mới với AI/i }).first().click();
  const wizard = page.getByRole("dialog", { name: "Nhu cầu và ngân sách" });
  await wizard.getByRole("radio", { name: "Tự mô tả nhu cầu" }).check();
  await wizard.getByRole("textbox").fill(purpose);
  await wizard.getByRole("button", { name: "20 Triệu", exact: true }).click();
  await wizard.getByRole("button", { name: "Tiếp tục làm rõ nhu cầu" }).click();
  return { surveyRequests, proposalRequests, writes };
}

for (const dual of [false, true]) {
  test(dual ? "2×8 GB crosses the budget and applies only the displayed total"
    : "round two and proposal retries preserve answers; returning to 1×16 GB clears overage consent", async ({ page }) => {
    const interrupt = !dual;
    const { surveyRequests, proposalRequests, writes } = await openWizard(page, interrupt);
    for (const [index, round] of rounds.entries()) {
      for (const [i, question] of round.entries()) {
        const step = page.getByRole("dialog", { name: `Vòng ${index + 1} · Câu ${i + 1} / ${round.length}` });
        await expect(step.getByRole("group", { name: question.label })).toBeVisible();
        const last = index === 1 && i === round.length - 1;
        const next = step.getByRole("button", { name: last ? "Tạo cấu hình đề xuất" : "Tiếp tục", exact: true });
        await expect(next).toBeDisabled();
        await step.getByRole("radio", { name: question.options[0].label, exact: true }).check();
        expect(proposalRequests).toHaveLength(0);
        await next.click();
        if (interrupt && index === 0 && i === round.length - 1) {
          await expect(step.getByRole("alert")).toHaveText("Chưa tải được vòng hai.");
          await expect(step.getByRole("radio", { checked: true })).toHaveCount(1);
          expect(proposalRequests).toHaveLength(0);
          await next.click();
        }
      }
    }
    const modal = page.getByRole("dialog", { name: "Cấu hình đề xuất cho bạn" });
    if (interrupt) await modal.getByRole("button", { name: "Thử tạo lại đề xuất" }).click();
    const options = modal.getByRole("group", { name: "Phương án RAM cùng dung lượng" });
    await expect(options).toBeVisible();
    expect(surveyRequests.map(r => r.step)).toEqual(interrupt ? [1, 2, 2] : [1, 2]);
    expect(surveyRequests.every(r => r.purpose === purpose)).toBe(true);
    const answers = (round: typeof rounds[number]) => Object.fromEntries(round.map(q => [q.id, {
      topic: q.topic, question: q.label, value: "a", answer: q.options[0].label
    }]));
    for (const req of surveyRequests.slice(1)) expect(req.previous_answers).toEqual(answers(rounds[0]));
    expect(proposalRequests).toHaveLength(interrupt ? 2 : 1);
    expect(proposalRequests[0].surveyAnswers).toEqual(answers(rounds.flat()));
    expect(proposalRequests[0].usageDescription).toBe(purpose);
    if (interrupt) expect(proposalRequests[1]).toEqual(proposalRequests[0]);

    const overview = modal.getByRole("region", { name: "Tóm tắt đề xuất" });
    await expect(overview.locator("strong")).toHaveText("19.800.000 ₫");
    await options.getByRole("button", { name: /2 × 8 GB/ }).click();
    await expect(overview.locator("strong")).toHaveText("20.600.000 ₫");
    await expect(modal.getByRole("row").filter({ hasText: ram8.name })).toContainText("3.800.000 ₫");
    const consent = modal.getByRole("button", { name: "Áp dụng và vượt 600.000 ₫" });
    await expect(consent).toBeEnabled();
    if (!dual) {
      await options.getByRole("button", { name: /1 × 16 GB/ }).click();
      await expect(overview.locator("strong")).toHaveText("19.800.000 ₫");
      await expect(consent).toHaveCount(0);
    }
    expect(writes).toHaveLength(0);
    await (dual ? consent : modal.getByRole("button", { name: "Áp dụng cấu hình", exact: true })).click();
    await expect.poll(() => writes.length).toBe(1);
    expect(writes[0].acceptedTotal).toBe(dual ? dualTotal : undefined);
    expect(writes[0].items.find(i => i.componentType === "ram")).toMatchObject({
      productVariantId: dual ? ram8.skuId : ram16.skuId, quantity: dual ? 2 : 1, expectedPrice: dual ? ram8.price : ram16.price
    });
    expect(writes[0].items.reduce((sum, i) => sum + i.quantity * i.expectedPrice, 0)).toBe(dual ? dualTotal : baseTotal);
    await expect(page.locator(".builder-workspace-total")).toContainText(dual ? "20.600.000" : "19.800.000");
  });
}
