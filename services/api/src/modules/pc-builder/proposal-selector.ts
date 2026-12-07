import { z } from "zod";
import { BuildRequirements, ExpandablePreference, fold } from "./build-requirements";
import { CatalogPart, ProposalParts, maximumProposalTotal, partCost, requirementIssues } from "./catalog-proposal";
import { CompatibilityReportLike, ReferenceBuild, expandPoolForPreferences } from "./proposal-pool";
import { beforeProposalDeadline, PROPOSAL_RESPONSE_MS } from "./proposal-timing";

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
  })).min(6).max(8).optional(),
  referenceId: z.string().trim().min(1).max(64).optional(),
  summary: z.string().trim().min(5).max(800),
  reasons: z.array(z.object({
    slot: z.enum(VALID_SLOTS),
    text: z.string().trim().min(3).max(400),
    sourceIds: z.array(z.string()).default([])
  })).max(8).default([])
});

const needMoreSchema = z.object({
  status: z.literal("need_more_candidates"),
  gapIds: z.array(z.string().trim().min(1).max(64)).min(1).max(4).optional(),
  gaps: z.array(z.object({
    slot: z.string().trim().min(1).max(32),
    criterion: z.string().trim().min(1).max(120),
    evidenceRef: z.string().trim().max(160).optional()
  })).min(1).max(4).optional()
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
2. Tôn trọng tuyệt đối các yêu cầu cứng trong "requirements" (RAM tối thiểu, SSD tối thiểu, VRAM, cổng xuất hình HDMI/DisplayPort, chừa khe RAM).
3. Không bịa giá bán, tồn kho, thông số hoặc hiệu năng/FPS. Nếu nêu nguồn tham khảo trong sourceIds, chỉ dùng id có trong "ragSources".
4. Chỉ trả status="need_more_candidates" kèm gapIds lấy từ danh sách "expandablePreferences" do backend cung cấp nếu pool chưa có phương án đáp ứng ưu tiên đó.
5. Chỉ trả status="need_clarification" khi chủ đề nằm trong "unknowns" và ảnh hưởng đến tính hợp lệ của cấu hình.
6. Nếu chọn nguyên một cấu hình trong "references", chỉ trả referenceId thay cho danh sách items. Chỉ trả items khi tự kết hợp SKU.
7. Dùng softPreferences.taskPriority và softPreferences.peakLoad để cân nhắc ưu tiên phản hồi, tác vụ nền và khả năng xử lý tải kéo dài khi phù hợp. Đây là ưu tiên mềm, không tự coi là thông số hoặc yêu cầu bắt buộc.
Viết một câu tóm tắt và tối đa 3 lý do, mỗi lý do một câu ngắn.
Trả đúng JSON theo một trong các dạng:
- {"status":"selected","referenceId":"ref-1","summary":"...","reasons":[{"slot":"cpu","text":"...","sourceIds":["..."]}]}
- {"status":"selected","items":[{"slot":"cpu","skuId":101,"quantity":1},...],"summary":"...","reasons":[{"slot":"cpu","text":"...","sourceIds":["..."]}]}
- {"status":"need_more_candidates","gapIds":["ram_upgrade_room"]}
- {"status":"need_clarification","topic":"display_ports","question":"...","whyItMatters":"..."}`;

export function serializePoolForPrompt(pool: CatalogPart[]) {
  return pool.map(p => ({
    skuId: p.skuId,
    slot: Object.entries(slotToCategory).find(([, cat]) => cat === p.categoryName.toUpperCase())?.[0] || p.categoryName.toLowerCase(),
    name: p.name,
    price: p.price,
    stock: p.stock,
    specs: p.specs
  }));
}

export function serializeReferencesForPrompt(refs: ReferenceBuild[]) {
  const covered = new Set<number>();
  return refs.filter(ref => {
    const ids = Object.values(ref.parts).map(p => p.skuId);
    if (ids.every(id => covered.has(id))) return false;
    for (const id of ids) covered.add(id);
    return true;
  }).map(r => ({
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
  references: ReferenceBuild[];
  requirements: BuildRequirements;
  reportFor: (parts: ProposalParts) => CompatibilityReportLike;
  validSourceIds: Set<string>;
}): { ok: true; parts: ProposalParts; total: number; report: CompatibilityReportLike; advice: string } | { ok: false; errors: string[] } {
  const { parsed, pool, references, requirements, reportFor, validSourceIds } = params;
  if (Boolean(parsed.referenceId) === Boolean(parsed.items)) {
    return { ok: false, errors: ["Chọn một referenceId hoặc trả một danh sách items."] };
  }
  const reference = parsed.referenceId && references.find(ref => ref.referenceId === parsed.referenceId);
  if (parsed.referenceId && !reference) {
    return { ok: false, errors: ["referenceId không có trong danh sách cấu hình đã gửi."] };
  }
  const items = reference
    ? Object.entries(reference.parts).map(([slot, part]) => ({ slot: slot as SlotName, skuId: part.skuId, quantity: part.quantity ?? 1 }))
    : parsed.items!;
  const poolBySku = new Map<number, CatalogPart>(pool.map(p => [p.skuId, p]));
  const errors: string[] = [];
  const parts: ProposalParts = {};
  const skuQtyUsed = new Map<number, number>();

  for (const item of items) {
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

  const reqIssues = requirementIssues(parts, requirements, total > requirements.budget ? total : undefined);
  if (reqIssues.length) {
    return { ok: false, errors: reqIssues };
  }

  const report = reportFor(parts);
  if (!report.compatible) {
    const blockers = report.checks.filter(c => !c.ok && c.severity === "BLOCKER").map(c => c.detail || "Lỗi tương thích");
    return { ok: false, errors: blockers.length ? blockers : ["Tổ hợp linh kiện không tương thích."] };
  }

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

const SUPPORTED_CLARIFICATION_TOPICS = new Set(["display_ports", "graphics_mode"]);

export function buildClarificationPayload(topic: string) {
  if (topic === "display_ports") {
    return {
      topic: "display_ports",
      question: "Bạn đang dùng cổng kết nối nào cho hai màn hình?",
      options: [
        { value: "two_native_hdmi", label: "Cả hai màn hình đều cắm HDMI" },
        { value: "mixed_ports", label: "Một màn cắm HDMI, một màn cắm DisplayPort" },
        { value: "unknown", label: "Mình chưa chắc" }
      ]
    };
  }
  return {
    topic: "graphics_mode",
    question: "Nhu cầu của bạn đang có cả ý đồ họa tích hợp và card đồ họa rời. Bạn muốn ưu tiên hướng nào?",
    options: [
      { value: "integrated", label: "Dùng đồ họa tích hợp (tiết kiệm chi phí)" },
      { value: "discrete", label: "Dùng card đồ họa rời" }
    ]
  };
}

function canSingleReferenceCoverAllDisplayModes(
  references: ReferenceBuild[],
  requirements: BuildRequirements
): boolean {
  if ((requirements.minDisplays || 0) < 2) return true;
  const dualHdmiReqs: BuildRequirements = { ...requirements, minHdmi: 2, minDisplayPort: undefined };
  const mixedReqs: BuildRequirements = { ...requirements, minHdmi: 1, minDisplayPort: 1 };
  return references.some(ref =>
    requirementIssues(ref.parts, dualHdmiReqs, ref.total > requirements.budget ? ref.total : undefined).length === 0 &&
    requirementIssues(ref.parts, mixedReqs, ref.total > requirements.budget ? ref.total : undefined).length === 0
  );
}

type SelectionStats = {
  providerCalls: number;
  addedSkuCount: number;
  finalPoolSize: number;
  acceptedGapIds: string[];
  rejectedGapReasons: Record<string, string>;
};

type SelectionResult = SelectionStats & (
  | { status: "ready"; source: "llm"; parts: ProposalParts; total: number; report: CompatibilityReportLike; advice: string }
  | { status: "needs_clarification"; source: "llm"; clarification: ReturnType<typeof buildClarificationPayload> }
  | { status: "timeout" | "ai_unavailable" | "ai_selection_failed" }
);

export async function runSelectionWithExpansion(params: {
  customerInput: Record<string, any>;
  needProfile: any;
  requirements: BuildRequirements;
  softPreferences: Record<string, any>;
  unknowns: string[];
  expandablePreferences?: ExpandablePreference[];
  pool: CatalogPart[];
  references: ReferenceBuild[];
  inventory: CatalogPart[];
  weights: Record<string, number>;
  rules: any;
  reportFor: (parts: ProposalParts) => CompatibilityReportLike;
  ragDocuments: Array<{ id: string; text: string }>;
  callGemini: (promptJson: string, timeoutMs: number) => Promise<{ text?: string; provider?: string }>;
  onStage?: (stage: "selecting" | "retrying") => void;
  deadlineAt?: number;
}): Promise<SelectionResult> {
  const {
    customerInput,
    needProfile,
    requirements,
    softPreferences,
    unknowns,
    expandablePreferences = [],
    pool: initialPool,
    references: initialRefs,
    inventory,
    weights,
    rules,
    reportFor,
    ragDocuments,
    callGemini,
    onStage,
    deadlineAt = performance.now() + PROPOSAL_RESPONSE_MS
  } = params;

  const validSourceIds = new Set(ragDocuments.map(d => d.id));
  const prefById = new Map(expandablePreferences.map(p => [p.id, p]));
  let currentPool = initialPool;
  let currentRefs = initialRefs;
  let providerCalls = 0;
  let addedSkuCount = 0;
  let acceptedGapIds: string[] = [];
  let rejectedGapReasons: Record<string, string> = {};
  let retryFeedback: Record<string, any> | undefined;
  const selectionDeadline = deadlineAt - 350;
  const stats = (): SelectionStats => ({
    providerCalls, addedSkuCount, finalPoolSize: currentPool.length, acceptedGapIds, rejectedGapReasons
  });
  const fail = (status: "timeout" | "ai_unavailable" | "ai_selection_failed"): SelectionResult => ({ status, ...stats() });

  for (let turn = 1; turn <= 2; turn++) {
    if (selectionDeadline - performance.now() < 1_000) return fail("timeout");

    const promptReferences = serializeReferencesForPrompt(currentRefs);
    const sentReferenceIds = new Set(promptReferences.map(ref => ref.referenceId));
    const promptPayload = {
      customerInput,
      needProfile,
      requirements,
      softPreferences,
      unknowns,
      expandablePreferences,
      ragSources: ragDocuments.map(d => ({ id: d.id, text: String(d.text || "").slice(0, 800) })),
      pool: serializePoolForPrompt(currentPool),
      references: promptReferences,
      ...(retryFeedback ? { retryFeedback } : {})
    };

    let rawText = "";
    let provider = "";
    try {
      const prompt = JSON.stringify(promptPayload);
      const now = performance.now();
      const callDeadline = Math.min(selectionDeadline, now + (turn === 1 ? 4_800 : 3_000));
      if (callDeadline - now < 1_000) return fail("timeout");
      onStage?.(turn === 1 ? "selecting" : "retrying");
      providerCalls += 1;
      const res = await beforeProposalDeadline(callGemini(prompt, Math.floor(callDeadline - now)), callDeadline);
      if (!res || performance.now() >= selectionDeadline) return fail("timeout");
      rawText = res?.text || "";
      provider = res?.provider || "";
    } catch {
      rawText = "";
      provider = "error-fallback";
    }

    if (!rawText || /fallback|guardrail|offline/.test(provider)) {
      return fail("ai_unavailable");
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
        references: currentRefs.filter(ref => sentReferenceIds.has(ref.referenceId)),
        requirements,
        reportFor,
        validSourceIds
      });
      if (check.ok) {
        if (performance.now() >= selectionDeadline) return fail("timeout");
        return {
          status: "ready",
          parts: check.parts,
          total: check.total,
          report: check.report,
          advice: check.advice,
          source: "llm",
          ...stats()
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
      const isSupported = SUPPORTED_CLARIFICATION_TOPICS.has(topicFolded);
      const isUnknown = unknowns.includes(topicFolded);
      const alreadyAnswered = Boolean(
        customerInput.clarifications?.[topicFolded] ||
        customerInput.traLoi?.[topicFolded]
      );
      const displayAlreadyCovered =
        topicFolded === "display_ports" &&
        ((requirements.minDisplays || 0) < 2 || canSingleReferenceCoverAllDisplayModes(currentRefs, requirements));

      if (isSupported && isUnknown && !alreadyAnswered && !displayAlreadyCovered) {
        return {
          status: "needs_clarification",
          clarification: buildClarificationPayload(topicFolded),
          source: "llm",
          ...stats()
        };
      }

      retryFeedback = { reason: "Không cần hỏi thêm về chủ đề này. Hãy chọn cấu hình từ pool hiện có." };
      continue;
    }

    if (parsed.status === "need_more_candidates" && turn === 1) {
      const requestedIds = Array.isArray(parsed.gapIds) ? parsed.gapIds : [];
      const verifiedPrefs: ExpandablePreference[] = [];
      for (const id of requestedIds) {
        const pref = prefById.get(id);
        if (pref) {
          verifiedPrefs.push(pref);
        } else {
          rejectedGapReasons[id] = "gapId không nằm trong danh sách expandablePreferences được backend xác minh.";
        }
      }

      if (!verifiedPrefs.length) {
        retryFeedback = { reason: "Lý do bổ sung SKU chưa được xác nhận. Hãy chọn từ pool hiện có." };
        continue;
      }

      const expansionDeadline = Math.min(performance.now() + 650, selectionDeadline - 1_000);
      if (performance.now() >= expansionDeadline) return fail("timeout");

      const expanded = expandPoolForPreferences({
        requestedPreferences: verifiedPrefs,
        currentPool,
        currentReferences: currentRefs,
        inventory,
        requirements,
        weights,
        rules,
        reportFor,
        maxAddedSkus: 16,
        maxTotalSkus: 48,
        deadlineAt: expansionDeadline
      });
      addedSkuCount = expanded.addedCount;
      currentPool = expanded.updatedPool;
      currentRefs = expanded.updatedReferences;
      acceptedGapIds = expanded.acceptedGapIds;
      rejectedGapReasons = { ...rejectedGapReasons, ...expanded.rejectedGapReasons };

      retryFeedback = expanded.addedCount ? {
        reason: `Đã bổ sung ${expanded.addedCount} SKU mới liên quan trực tiếp đến yêu cầu vào pool.`,
        addedSkuIds: expanded.addedSkus.map(s => s.skuId)
      } : {
        reason: "Pool đã có lựa chọn phù hợp hoặc không tìm được SKU bổ sung. Hãy chọn từ pool hiện có."
      };
      continue;
    }
  }

  return fail(performance.now() >= selectionDeadline ? "timeout" : "ai_selection_failed");
}
