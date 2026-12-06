import { z } from "zod";
import { BuildRequirements, fold } from "./build-requirements";
import { CatalogPart, ProposalParts, maximumProposalTotal, partCost, requirementIssues } from "./catalog-proposal";
import { CompatibilityReportLike, ReferenceBuild, SelectionGap, expandPoolForGaps, isGapAlreadySatisfied } from "./proposal-pool";
import { modelSheet } from "./hardware-evidence";

const VALID_SLOTS = ["cpu", "mainboard", "ram", "storage", "psu", "case", "cooling", "gpu"] as const;
type SlotName = typeof VALID_SLOTS[number];

const slotToCategory: Record<SlotName, string> = {
  cpu: "CPU",
  mainboard: "MAINBOARD",
  ram: "RAM",
  storage: "SSD",
  psu: "PSU",
  case: "CASE",
  cooling: "COOLING",
  gpu: "GPU"
};

const selectedResponseSchema = z.object({
  status: z.literal("selected"),
  items: z.array(z.object({
    slot: z.enum(VALID_SLOTS),
    skuId: z.number().int().positive(),
    quantity: z.number().int().min(1).max(4).default(1)
  })).min(6).max(8),
  summary: z.string().trim().min(5).max(800),
  reasons: z.array(z.object({
    slot: z.enum(VALID_SLOTS),
    text: z.string().trim().min(3).max(400),
    sourceIds: z.array(z.string()).default([])
  })).default([])
});

const needMoreSchema = z.object({
  status: z.literal("need_more_candidates"),
  gaps: z.array(z.object({
    slot: z.string().trim().min(1).max(32),
    criterion: z.string().trim().min(1).max(120),
    evidenceRef: z.string().trim().max(160).optional()
  })).min(1).max(4)
});

const needClarificationSchema = z.object({
  status: z.literal("need_clarification"),
  topic: z.string().trim().min(1).max(64),
  question: z.string().trim().min(5).max(240),
  whyItMatters: z.string().trim().min(5).max(300)
});

export const geminiSelectionSchema = z.discriminatedUnion("status", [
  selectedResponseSchema,
  needMoreSchema,
  needClarificationSchema
]);

export const SELECTION_SYSTEM_INSTRUCTION = `Bạn là chuyên gia tư vấn lắp ráp PC để bàn tại Việt Nam.
Nhiệm vụ: Chọn một cấu hình PC hoàn chỉnh từ danh sách SKU trong "pool" (tối đa 32 hoặc 48 SKU) và giải thích ngắn gọn bằng tiếng Việt dễ hiểu cho người mua phổ thông.
Quy tắc bắt buộc:
1. Chỉ chọn skuId có mặt trong "pool". Đủ 6 nhóm bắt buộc: cpu, mainboard, ram, storage, psu, case (thêm gpu nếu cần card rời, cooling nếu có trong pool/tham chiếu).
2. Tôn trọng tuyệt đối các yêu cầu cứng trong "requirements" (RAM tối thiểu, SSD tối thiểu, VRAM, cổng xuất hình, chừa khe RAM).
3. Không bịa giá bán, tồn kho, thông số hoặc hiệu năng/FPS. Nếu nêu nguồn tham khảo trong sourceIds, chỉ dùng id có trong "ragSources".
4. Nếu một yêu cầu hoặc ưu tiên có căn cứ từ khách chưa có lựa chọn phù hợp trong pool, trả status="need_more_candidates" kèm gaps cụ thể.
5. Chỉ trả status="need_clarification" khi thực sự thiếu một quyết định của khách làm thay đổi tính hợp lệ của build (ví dụ loại cổng xuất hình khi dùng nhiều màn hình) và chưa có câu trả lời trong hồ sơ/đáp án.
6. Có thể chọn trực tiếp một trong các "references" đã kiểm tra hoặc kết hợp SKU hợp lệ trong pool.
Trả đúng JSON theo một trong 3 dạng:
- {"status":"selected","items":[{"slot":"cpu","skuId":101,"quantity":1},...],"summary":"...","reasons":[{"slot":"cpu","text":"...","sourceIds":["..."]}]}
- {"status":"need_more_candidates","gaps":[{"slot":"mainboard","criterion":"2_native_hdmi","evidenceRef":"..."}]}
- {"status":"need_clarification","topic":"display_ports","question":"...","whyItMatters":"..."}`;

export function serializePoolForPrompt(pool: CatalogPart[]) {
  return pool.map(p => ({
    skuId: p.skuId,
    slot: Object.entries(slotToCategory).find(([, cat]) => cat === p.categoryName.toUpperCase())?.[0] || p.categoryName.toLowerCase(),
    name: p.name,
    price: p.price,
    stock: p.stock,
    specs: p.specs,
    modelSheet: modelSheet(p.name)?.fields
  }));
}

export function serializeReferencesForPrompt(refs: ReferenceBuild[]) {
  return refs.map(r => ({
    referenceId: r.referenceId,
    label: r.label,
    total: r.total,
    items: Object.entries(r.parts).map(([slot, p]) => ({ slot, skuId: p.skuId, quantity: p.quantity ?? 1 })),
    strengths: r.strengths,
    tradeoffs: r.tradeoffs,
    warnings: r.warnings
  }));
}

export function validateSelectedBuild(params: {
  parsed: z.infer<typeof selectedResponseSchema>;
  pool: CatalogPart[];
  requirements: BuildRequirements;
  reportFor: (parts: ProposalParts) => CompatibilityReportLike;
  validSourceIds: Set<string>;
}): { ok: true; parts: ProposalParts; total: number; report: CompatibilityReportLike; advice: string } | { ok: false; errors: string[] } {
  const { parsed, pool, requirements, reportFor, validSourceIds } = params;
  const poolBySku = new Map<number, CatalogPart>(pool.map(p => [p.skuId, p]));
  const errors: string[] = [];
  const parts: ProposalParts = {};
  const skuQtyUsed = new Map<number, number>();

  for (const item of parsed.items) {
    if (parts[item.slot]) {
      errors.push(`Trùng vị trí ${item.slot}.`);
      continue;
    }
    const part = poolBySku.get(item.skuId);
    if (!part) {
      errors.push(`SKU ${item.skuId} không có trong pool được phép.`);
      continue;
    }
    const expectedCat = slotToCategory[item.slot];
    if (part.categoryName.toUpperCase() !== expectedCat) {
      errors.push(`SKU ${item.skuId} (${part.categoryName}) không khớp vị trí ${item.slot}.`);
      continue;
    }
    const used = (skuQtyUsed.get(item.skuId) || 0) + item.quantity;
    if (used > part.stock) {
      errors.push(`SKU ${item.skuId} vượt quá tồn kho (${part.stock}).`);
      continue;
    }
    skuQtyUsed.set(item.skuId, used);
    parts[item.slot] = { ...part, quantity: item.quantity };
  }

  if (errors.length) {
    return { ok: false, errors };
  }

  const total = Object.values(parts).reduce((s, p) => s + partCost(p), 0);
  const maxAllowed = maximumProposalTotal(requirements.budget);
  if (total > maxAllowed) {
    errors.push(`Tổng giá ${total.toLocaleString("vi-VN")} ₫ vượt giới hạn tối đa ${maxAllowed.toLocaleString("vi-VN")} ₫.`);
    return { ok: false, errors };
  }

  const reqCheckLimits = total > requirements.budget ? { ...requirements } : requirements;
  const reqIssues = requirementIssues(parts, reqCheckLimits, total > requirements.budget ? total : undefined);
  if (reqIssues.length) {
    return { ok: false, errors: reqIssues };
  }

  const report = reportFor(parts);
  if (!report.compatible) {
    const blockers = report.checks.filter(c => !c.ok && c.severity === "BLOCKER").map(c => c.detail || "Lỗi tương thích");
    return { ok: false, errors: blockers.length ? blockers : ["Tổ hợp linh kiện không tương thích."] };
  }

  // Filter reasons to only verified slots and valid sourceIds
  const verifiedReasons = parsed.reasons
    .filter(r => Boolean(parts[r.slot]))
    .map(r => ({
      slot: r.slot,
      text: r.text,
      sourceIds: r.sourceIds.filter(id => validSourceIds.has(id))
    }));

  const reasonLines = verifiedReasons.map(r => `- ${r.slot.toUpperCase()}: ${r.text}`);
  const advice = [parsed.summary, ...reasonLines].join("\n");

  return { ok: true, parts, total, report, advice };
}

export function buildClarificationPayload(topic: string, question?: string) {
  if (fold(topic) === "display_ports" || fold(question).includes("hdmi")) {
    return {
      topic: "display_ports",
      question: question || "Bạn có cần cắm cả hai màn hình bằng dây HDMI trực tiếp không?",
      options: [
        { value: "two_native_hdmi", label: "Có, cả hai màn hình dùng HDMI" },
        { value: "mixed_ports", label: "Một màn dùng được dây DisplayPort" },
        { value: "unknown", label: "Mình chưa chắc" }
      ]
    };
  }
  return {
    topic,
    question: question || "Bạn vui lòng làm rõ thêm yêu cầu này để hệ thống chọn cấu hình chính xác hơn.",
    options: [
      { value: "yes", label: "Có, đây là yêu cầu bắt buộc" },
      { value: "no", label: "Không bắt buộc" },
      { value: "unknown", label: "Mình chưa chắc" }
    ]
  };
}

export async function runSelectionWithExpansion(params: {
  customerInput: Record<string, any>;
  needProfile: any;
  requirements: BuildRequirements;
  softPreferences: Record<string, any>;
  unknowns: string[];
  pool: CatalogPart[];
  references: ReferenceBuild[];
  inventory: CatalogPart[];
  weights: Record<string, number>;
  rules: any;
  reportFor: (parts: ProposalParts) => CompatibilityReportLike;
  ragDocuments: Array<{ id: string; text: string }>;
  callGemini: (promptJson: string, timeoutMs: number) => Promise<{ text?: string; provider?: string }>;
  onStage?: (stage: "selecting" | "retrying") => void;
  deadlineMs?: number;
}): Promise<{
  status: "ready" | "needs_clarification";
  parts?: ProposalParts;
  total?: number;
  report?: CompatibilityReportLike;
  advice?: string;
  source: "llm" | "catalog_rules";
  clarification?: { topic: string; question: string; options: Array<{ value: string; label: string }> };
  providerCalls: number;
  addedSkuCount: number;
  finalPoolSize: number;
}> {
  const {
    customerInput,
    needProfile,
    requirements,
    softPreferences,
    unknowns,
    pool: initialPool,
    references: initialRefs,
    inventory,
    weights,
    rules,
    reportFor,
    ragDocuments,
    callGemini,
    onStage,
    deadlineMs = 45000
  } = params;

  const startedAt = Date.now();
  const validSourceIds = new Set(ragDocuments.map(d => d.id));
  let currentPool = initialPool;
  let currentRefs = initialRefs;
  let providerCalls = 0;
  let addedSkuCount = 0;
  let retryFeedback: Record<string, any> | undefined;

  for (let turn = 1; turn <= 2; turn++) {
    const remaining = deadlineMs - (Date.now() - startedAt);
    if (remaining < 3000) break;

    onStage?.(turn === 1 ? "selecting" : "retrying");
    providerCalls += 1;

    const promptPayload = {
      customerInput,
      needProfile,
      requirements,
      softPreferences,
      unknowns,
      ragSources: ragDocuments.map(d => ({ id: d.id, text: String(d.text || "").slice(0, 800) })),
      pool: serializePoolForPrompt(currentPool),
      references: serializeReferencesForPrompt(currentRefs),
      ...(retryFeedback ? { retryFeedback } : {})
    };

    let rawText = "";
    let provider = "";
    try {
      const res = await callGemini(JSON.stringify(promptPayload), Math.min(24000, remaining));
      rawText = res?.text || "";
      provider = res?.provider || "";
    } catch {
      rawText = "";
      provider = "error-fallback";
    }

    if (!rawText || /fallback|guardrail|offline/.test(provider)) {
      retryFeedback = { reason: "Lượt trước không nhận được phản hồi hợp lệ từ model. Hãy chọn từ pool hoặc references." };
      continue;
    }

    let parsed: z.infer<typeof geminiSelectionSchema> | null = null;
    try {
      const cleaned = rawText.trim().replace(/^```(?:json)?\s*|\s*```$/gi, "");
      parsed = geminiSelectionSchema.parse(JSON.parse(cleaned));
    } catch {
      retryFeedback = { reason: "JSON không đúng định dạng yêu cầu. Hãy trả đúng schema JSON." };
      continue;
    }

    if (parsed.status === "selected") {
      const check = validateSelectedBuild({
        parsed,
        pool: currentPool,
        requirements,
        reportFor,
        validSourceIds
      });
      if (check.ok) {
        return {
          status: "ready",
          parts: check.parts,
          total: check.total,
          report: check.report,
          advice: check.advice,
          source: "llm",
          providerCalls,
          addedSkuCount,
          finalPoolSize: currentPool.length
        };
      } else {
        retryFeedback = {
          reason: "Cấu hình bạn chọn chưa đạt kiểm tra của hệ thống.",
          validationErrors: "errors" in check ? check.errors : []
        };
        continue;
      }
    }

    if (parsed.status === "need_clarification") {
      const topicFolded = fold(parsed.topic);
      const alreadyAnswered = Boolean(
        customerInput.clarifications?.[topicFolded] ||
        customerInput.traLoi?.[topicFolded]
      );
      if (alreadyAnswered || (!unknowns.includes(topicFolded) && turn === 2)) {
        retryFeedback = {
          reason: `Thông tin về "${parsed.topic}" đã có hoặc không chặn build. Hãy chọn cấu hình tốt nhất từ pool.`
        };
        continue;
      }
      if (unknowns.includes(topicFolded) || topicFolded === "display_ports") {
        return {
          status: "needs_clarification",
          clarification: buildClarificationPayload(parsed.topic, parsed.question),
          source: "llm",
          providerCalls,
          addedSkuCount,
          finalPoolSize: currentPool.length
        };
      }
      retryFeedback = {
        reason: "Hãy chọn cấu hình từ pool hoặc dùng references thay vì hỏi thêm."
      };
      continue;
    }

    if (parsed.status === "need_more_candidates" && turn === 1) {
      const normalizedGaps: SelectionGap[] = parsed.gaps.map(g => ({
        slot: String(g.slot || ""),
        criterion: String(g.criterion || ""),
        evidenceRef: g.evidenceRef
      }));
      const unsatisfiedGaps: SelectionGap[] = normalizedGaps.filter(
        g => !isGapAlreadySatisfied(currentRefs, g)
      );
      if (!unsatisfiedGaps.length) {
        retryFeedback = {
          reason: "Các điều kiện bạn nêu đã có sẵn trong references của pool hiện tại. Hãy chọn từ pool."
        };
        continue;
      }
      const expanded = expandPoolForGaps({
        gaps: unsatisfiedGaps,
        currentPool,
        currentReferences: currentRefs,
        inventory,
        requirements,
        weights,
        rules,
        reportFor,
        maxAddedSkus: 16,
        maxTotalSkus: 48
      });
      addedSkuCount = expanded.addedCount;
      currentPool = expanded.updatedPool;
      currentRefs = expanded.updatedReferences;
      retryFeedback = expanded.addedCount > 0
        ? {
            reason: `Đã bổ sung ${expanded.addedCount} SKU mới liên quan trực tiếp đến yêu cầu vào pool.`,
            addedSkuIds: expanded.addedSkus.map(s => s.skuId)
          }
        : {
            reason: "Không có thêm SKU mới trong kho đáp ứng điều kiện mà vẫn hợp lệ trong ngân sách. Hãy chọn cấu hình tốt nhất từ pool hiện có."
          };
      continue;
    }
  }

  // Fallback to top verified reference build if model exhausted 2 turns or failed
  const fallbackRef = currentRefs[0];
  return {
    status: "ready",
    parts: fallbackRef.parts,
    total: fallbackRef.total,
    report: fallbackRef.report,
    advice: `${fallbackRef.label}. ${fallbackRef.strengths.join(". ")}.`,
    source: "catalog_rules",
    providerCalls,
    addedSkuCount,
    finalPoolSize: currentPool.length
  };
}
