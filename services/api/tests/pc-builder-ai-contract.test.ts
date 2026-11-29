import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { createApp } from "../src/app";
import { getDbPool } from "../src/config/database";
import { ragClientService } from "../src/modules/ai/rag-client.service";
import { UnifiedLlmService, unifiedLlmService } from "../src/modules/ai/unified-llm.service";
import { pcBuilderService } from "../src/modules/pc-builder/pc-builder.service";

const app = createApp();

test("audit offers an in-stock compatible upgrade with its price difference and new build total", async t => {
  const products = [
    { skuId: 1, productName: "CPU AMD Ryzen 7 5700G", categoryName: "CPU", price: 3_000_000, stock: 5, specs: {} },
    { skuId: 2, productName: "Mainboard Gigabyte A520M-K V2", categoryName: "MAINBOARD", price: 1_400_000, stock: 5,
      specs: { nvme_m2_sizes: "2280", nvme_m2_slots: "1" } },
    { skuId: 3, productName: "SSD SATA 512GB", categoryName: "SSD", price: 1_990_000, stock: 5, specs: {} },
    { skuId: 4, productName: "SSD NVMe M.2 2280 1TB", categoryName: "SSD", price: 2_300_000, stock: 5, specs: {} },
    { skuId: 5, productName: "SSD NVMe M.2 2230 512GB", categoryName: "SSD", price: 1_200_000, stock: 5, specs: {} }
  ];
  const service = pcBuilderService as unknown as {
    fetchCompatibilityRows: () => Promise<unknown[]>;
    fetchCompatibilityRules: () => Promise<unknown[]>;
    evaluateCompatibility: () => { checks: unknown[]; compatible: boolean };
  };
  t.mock.method(service, "fetchCompatibilityRows", async () => products.flatMap(({ specs, ...product }) => {
    const row = { ...product, productId: product.skuId };
    const values = Object.entries(specs);
    return values.length ? values.map(([attributeName, attributeValue]) => ({ ...row, attributeName, attributeValue })) : [row];
  }));
  t.mock.method(service, "fetchCompatibilityRules", async () => []);
  t.mock.method(service, "evaluateCompatibility", () => ({ checks: [], compatible: true }));
  t.mock.method(unifiedLlmService, "generateText", async () => ({
    provider: "qa-model",
    text: JSON.stringify({
      auditScore: 80, status: "GOOD", report: "Cấu hình phù hợp công việc văn phòng.", summary: "Có thể nâng cấp dung lượng ổ lưu trữ.", issues: []
    })
  }));
  const events: any[] = [];
  await pcBuilderService.streamAiAuditBuild({
    buildId: 42,
    targetBudget: 6_600_000,
    buildItems: [{ componentType: "cpu", variantId: 1 }, { componentType: "mainboard", variantId: 2 },
      { componentType: "storage", variantId: 3 }]
  }, () => {}, event => events.push(event));
  const offers = events[0].issues.find(issue => issue.componentType === "storage").suggestedProducts;
  assert.deepEqual(offers.map(offer => [offer.variantId, offer.replacementPrice, offer.priceDifference, offer.newTotal, offer.overBudget]),
    [[4, 2_300_000, 310_000, 6_700_000, 100_000]]);
  const auditQuote = offers[0].auditQuote;
  assert.match(auditQuote.token, /^[0-9a-f]{64}$/);
  const items = [products[0], products[1], products[3]].map((part, index) => ({
    componentType: ["cpu", "mainboard", "storage"][index], productId: part.skuId, productVariantId: part.skuId,
    expectedPrice: part.price, quantity: 1
  }));
  let persisted = [
    { component_type: "cpu", sku_id: 1, quantity: 1 }, { component_type: "mainboard", sku_id: 2, quantity: 1 },
    { component_type: "storage", sku_id: 3, quantity: 1 }
  ];
  let writes = 0;
  let replacementStock = products[3].stock;
  const connection = {
    beginTransaction: async () => {}, rollback: async () => {}, commit: async () => {}, release: () => {},
    execute: async (sql: string) => {
      if (sql.startsWith("SELECT id, user_id")) return [[{ id: 42, userId: 21 }]];
      if (sql.startsWith("SELECT component_type")) return [persisted];
      if (sql.startsWith("DELETE")) { writes++; return []; }
      throw new Error(`Unexpected SQL: ${sql}`);
    },
    query: async (sql: string) => {
      if (sql.startsWith("INSERT")) { writes++; return []; }
      if (sql.startsWith("SELECT s.id")) return [products.map(part => ({ id: part.skuId, product_id: part.skuId,
        price: part.price, stock: part.skuId === 4 ? replacementStock : part.stock, category: part.categoryName }))];
      throw new Error(`Unexpected SQL: ${sql}`);
    }
  };
  t.mock.method(getDbPool(), "getConnection", async () => connection);
  t.mock.method(pcBuilderService, "getBuildItems", async () => []);
  const rejected = (quote: typeof auditQuote, statusCode: number, acceptedTotal?: number) =>
    assert.rejects(pcBuilderService.applyProposal(21, "42", { items, auditQuote: quote, acceptedTotal }), { statusCode });
  await rejected(auditQuote, 422);
  await rejected({ ...auditQuote, budget: 8_000_000 }, 409, auditQuote.total);
  await rejected({ ...auditQuote, expiresAt: Date.now() - 1 }, 409, auditQuote.total);
  persisted[1].quantity = 2;
  await rejected(auditQuote, 409, auditQuote.total);
  persisted[1].quantity = 1;
  replacementStock = 0;
  await rejected(auditQuote, 409, auditQuote.total);
  assert.equal(writes, 0);
  replacementStock = products[3].stock;
  await pcBuilderService.applyProposal(21, "42", { items, auditQuote, acceptedTotal: auditQuote.total });
  assert.equal(writes, 2);
});

test("audit retries incomplete JSON and includes the conclusion and actual RAM quantity", async t => {
  const result = {
    auditScore: 85, status: "GOOD", report: "Bộ nhớ đáp ứng công việc dựng video.",
    summary: "Cấu hình có 32 GB RAM từ hai thanh 16 GB.", issues: []
  };
  let attempts = 0;
  const writer = t.mock.method(unifiedLlmService, "generateText", async () => ({
    provider: "qa-model", text: ++attempts === 1 ? '{"report":"Bị cắt' : JSON.stringify(result)
  }));
  const events: Array<{ type: string; summary?: string }> = [];
  const chunks: string[] = [];
  await pcBuilderService.streamAiAuditBuild({
    buildItems: [{ componentType: "ram", productName: "RAM DDR4 (1x16GB)", price: 5_416_000, quantity: 2 }]
  }, chunk => chunks.push(chunk), event => events.push(event));
  assert.equal(writer.mock.callCount(), 2);
  const item = JSON.parse(writer.mock.calls[0].arguments[0].prompt).linhKien[0];
  assert.deepEqual(item.ram, { sticks: 2, capacityGb: 32 });
  assert.equal(item.unitPrice, 2_708_000);
  assert.deepEqual(chunks, [result.report]);
  assert.equal(events[0].type, "done");
  assert.equal(events[0].summary, result.summary);
});

test("Gemini uses the configured proposal model and requests structured JSON", () => {
  const llm = new UnifiedLlmService({ provider: "gemini", model: "gemini-3.5-flash-lite" });
  assert.equal(llm.getGeminiCandidateModels()[0], "gemini-3.5-flash-lite");
  assert.ok(!llm.getGeminiCandidateModels().includes("gemini-2.0-flash"));
  const body = JSON.parse(llm.buildGeminiRequestBody({
    prompt: "Mô tả nhu cầu", systemInstruction: "Trả JSON", temp: 0, maxTokens: 2400,
    model: "gemini-3.5-flash-lite", jsonMode: true
  }));
  assert.equal(body.generationConfig.responseMimeType, "application/json");
});

for (const method of ["get", "post"] as const) {
  test(`guest cannot start the AI survey via ${method.toUpperCase()}`, async t => {
    const survey = t.mock.method(ragClientService, "getBuilderQuestions", async () => ({ questions: [] }));
    const input = { purpose: "Quản lý quán cà phê", step: 1, budget: 20_000_000 };
    const endpoint = "/api/ai/builder/questions";
    const response = await (method === "get"
      ? request(app).get(endpoint).query(input)
      : request(app).post(endpoint).send(input));
    assert.deepEqual({ status: response.status, surveyCalls: survey.mock.callCount() },
      { status: 401, surveyCalls: 0 });
  });
}

test("guest cannot start the AI proposal stream", async t => {
  const proposal = t.mock.method(pcBuilderService, "streamAiSuggestBuild", async () => {});
  const response = await request(app).post("/api/pc-builder/ai-suggest-stream")
    .send({ usageDescription: "Quản lý quán cà phê", budget: 20_000_000 });
  assert.deepEqual({ status: response.status, proposalCalls: proposal.mock.callCount() },
    { status: 401, proposalCalls: 0 });
});

// The selector has already used this passage. Only the optional final explanation varies.
for (const explanation of ["available", "unavailable"] as const) {
  test(`proposal retains the selected RAG evidence when the explanation is ${explanation}`, async t => {
    const evidence = { id: "qa-bios-5700g", text: "Ryzen 7 5700G trên B550M Pro4 cần BIOS P1.80." };
    const reason = "Dùng đồ họa tích hợp cho quầy thu ngân.";
    const finalAdvice = "Kiểm tra BIOS trước khi lắp cho khách.";
    const parts = {
      cpu: { name: "Ryzen 7 5700G", price: 3_500_000 }, mainboard: { name: "ASRock B550M Pro4", price: 2_500_000 },
      ram: { name: "DDR4 1x16GB", price: 2_700_000 }, storage: { name: "SSD 512GB", price: 1_500_000 },
      psu: { name: "PSU 450W", price: 1_250_000 }, case: { name: "Case mATX", price: 1_000_000 }
    };
    const verified = {
      status: "ready", requirements: { budget: 20_000_000, resolution: "1080p" },
      parts, total: Object.values(parts).reduce((sum, item) => sum + item.price, 0),
      report: { checks: [], score: 90, compatible: true }, knowledge: [evidence], reason, ramOptions: []
    };
    const selector = pcBuilderService as unknown as { buildVerifiedProposal: () => Promise<typeof verified> };
    t.mock.method(selector, "buildVerifiedProposal", async () => verified);
    const writer = t.mock.method(unifiedLlmService, "generateStreamText", async () => {
      if (explanation === "unavailable") throw new Error("QA: explanation offline");
      return { text: finalAdvice, provider: "qa-model" };
    });
    const events: Array<{ type: string; status: string; advice: string; sources: { id: string }[] }> = [];
    await pcBuilderService.streamAiSuggestBuild({ usageDescription: "Lắp máy cho quầy thu ngân" },
      () => {}, event => events.push(event));
    assert.deepEqual(JSON.parse(writer.mock.calls[0].arguments[0].prompt).taiLieuThamKhao, [evidence.text]);
    assert.equal(events.length, 1);
    const [done] = events;
    assert.equal(done.type, "done");
    assert.equal(done.status, "ready");
    assert.equal(done.advice, explanation === "available" ? finalAdvice : reason);
    assert.deepEqual(done.sources.map(source => source.id), [evidence.id]);
  });
}
