import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { createApp } from "../src/app";
import { ragClientService } from "../src/modules/ai/rag-client.service";
import { unifiedLlmService } from "../src/modules/ai/unified-llm.service";
import { pcBuilderService } from "../src/modules/pc-builder/pc-builder.service";

const app = createApp();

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
