import { BuildRequirements, fold } from "./build-requirements";
import { CatalogPart, ProposalParts, maximumProposalTotal, partCost, ramGeneration, requirementIssues, searchCatalog, storageGb } from "./catalog-proposal";
import { readRamLayout } from "./ram-layout";

export type CompatibilityReportLike = {
  compatible: boolean;
  score: number;
  checks: Array<{ ok: boolean; applicable?: boolean; severity?: string; detail?: string }>;
  summary: { warningCount: number; advisoryCount: number; blockerCount?: number };
};

export type ReferenceBuild = {
  referenceId: string;
  label: string;
  parts: ProposalParts;
  total: number;
  score: number;
  report: CompatibilityReportLike;
  strengths: string[];
  tradeoffs: string[];
  warnings: string[];
};

export type PoolResult = {
  pool: CatalogPart[];
  skuIds: Set<number>;
  references: ReferenceBuild[];
  closestOutsideBudgetTotal: number | null;
};

export type SelectionGap = {
  slot: string;
  criterion: string;
  evidenceRef?: string;
};

type SearchRules = Parameters<typeof searchCatalog>[3];

function referenceSignature(parts: ProposalParts): string {
  const cpu = parts.cpu?.skuId || 0;
  const gpu = parts.gpu?.skuId || 0;
  const board = parts.mainboard?.skuId || 0;
  const ramGb = parts.ram ? readRamLayout(parts.ram).capacity * (parts.ram.quantity ?? 1) : 0;
  const storage = parts.storage ? storageGb(parts.storage) : 0;
  return `${cpu}:${gpu}:${board}:${ramGb}:${storage}`;
}

function buildCharacteristics(parts: ProposalParts, requirements: BuildRequirements, report: CompatibilityReportLike) {
  const strengths: string[] = [];
  const tradeoffs: string[] = [];
  const warnings = report.checks
    .filter(c => !c.ok && c.applicable !== false)
    .map(c => String(c.detail || "").trim())
    .filter(Boolean);

  const ramLayout = parts.ram ? readRamLayout(parts.ram) : null;
  const ramQty = parts.ram?.quantity ?? 1;
  const ramGb = ramLayout ? ramLayout.capacity * ramQty : 0;
  const slots = Number(parts.mainboard?.specs?.ram_slots?.match(/\d+/)?.[0] || 0);
  const usedSticks = ramLayout ? ramLayout.sticks * ramQty : 0;

  if (!parts.gpu) {
    strengths.push("Đồ họa tích hợp tiết kiệm chi phí");
    tradeoffs.push("Không có GPU rời cho tác vụ đồ họa nặng");
  } else {
    strengths.push("Có card đồ họa rời hỗ trợ xử lý hình ảnh/GPU");
  }
  if (slots > 0 && usedSticks > 0 && usedSticks < slots) {
    strengths.push(`Còn ${slots - usedSticks} khe RAM trống để nâng cấp`);
  } else if (slots > 0 && usedSticks >= slots) {
    tradeoffs.push("Đã dùng hết khe RAM trên mainboard");
  }
  if (ramGb >= 32) strengths.push(`Dung lượng RAM ${ramGb} GB`);
  if (parts.storage && storageGb(parts.storage) >= 1000) {
    strengths.push(`SSD ${storageGb(parts.storage)} GB rộng rãi`);
  }
  const total = Object.values(parts).reduce((s, p) => s + partCost(p), 0);
  if (total <= requirements.budget) {
    strengths.push("Trong ngân sách mục tiêu");
  } else {
    tradeoffs.push(`Vượt nhẹ ngân sách (${(total - requirements.budget).toLocaleString("vi-VN")} ₫)`);
  }

  const label = !parts.gpu
    ? "Tiết kiệm với đồ họa tích hợp"
    : slots > 0 && usedSticks < slots
      ? "Cấu hình có khe RAM dự phòng"
      : "Cấu hình tối ưu hiệu năng";

  return { label, strengths, tradeoffs, warnings };
}

export function packWholeReferences(candidates: ReferenceBuild[], maxUniqueSkus = 32, budget?: number): {
  pool: CatalogPart[];
  skuIds: Set<number>;
  references: ReferenceBuild[];
} {
  if (!candidates.length) {
    return { pool: [], skuIds: new Set(), references: [] };
  }

  // Ensure at least one within-budget reference is placed first if available
  const ordered = [...candidates];
  if (typeof budget === "number") {
    const withinIdx = ordered.findIndex(r => r.total <= budget);
    if (withinIdx > 0) {
      const [within] = ordered.splice(withinIdx, 1);
      ordered.unshift(within);
    }
  }

  const poolMap = new Map<number, CatalogPart>();
  const selectedRefs: ReferenceBuild[] = [];

  for (const ref of ordered) {
    const refParts = Object.values(ref.parts);
    const delta = refParts.filter(p => !poolMap.has(p.skuId));
    if (poolMap.size + delta.length > maxUniqueSkus) {
      continue;
    }
    for (const part of refParts) {
      if (!poolMap.has(part.skuId)) {
        poolMap.set(part.skuId, { ...part, quantity: undefined });
      }
    }
    selectedRefs.push(ref);
  }

  // Edge case: if even the first reference had > maxUniqueSkus (impossible for 6-8 slots, but guard anyway)
  if (!selectedRefs.length && ordered.length) {
    const first = ordered[0];
    for (const part of Object.values(first.parts).slice(0, maxUniqueSkus)) {
      poolMap.set(part.skuId, { ...part, quantity: undefined });
    }
    selectedRefs.push(first);
  }

  // Verify every SKU in pool belongs to at least one selected reference
  const coveredSkus = new Set<number>();
  for (const ref of selectedRefs) {
    for (const part of Object.values(ref.parts)) {
      coveredSkus.add(part.skuId);
    }
  }
  for (const skuId of [...poolMap.keys()]) {
    if (!coveredSkus.has(skuId)) poolMap.delete(skuId);
  }

  return {
    pool: [...poolMap.values()],
    skuIds: new Set(poolMap.keys()),
    references: selectedRefs
  };
}

export function buildReferencePool(params: {
  inventory: CatalogPart[];
  searchableInventory: CatalogPart[];
  requirements: BuildRequirements;
  weights: Record<string, number>;
  rules: SearchRules;
  reportFor: (parts: ProposalParts) => CompatibilityReportLike;
  maxUniqueSkus?: number;
}): PoolResult {
  const {
    inventory,
    searchableInventory,
    requirements,
    weights,
    rules,
    reportFor,
    maxUniqueSkus = 32
  } = params;

  const budget = requirements.budget;
  const maximum = maximumProposalTotal(budget);

  const collectFrom = (from: CatalogPart[], searchBudget: number, lowestCost: boolean, broaden: boolean): ReferenceBuild[] => {
    const limits: BuildRequirements = { ...requirements, budget: lowestCost ? Number.MAX_SAFE_INTEGER : searchBudget };
    const states = searchCatalog(from, limits, weights, rules, lowestCost, broaden);
    if (lowestCost || searchBudget > budget) {
      states.sort((a, b) => a.total - b.total || b.score - a.score);
    }

    const valid: ReferenceBuild[] = [];
    const seenSig = new Set<string>();
    const bestPerGraphics = new Map<boolean, ReferenceBuild[]>();

    for (const state of states) {
      if (valid.length >= 16) break;
      if (requirementIssues(state.parts, limits).length) continue;
      const report = reportFor(state.parts);
      if (!report.compatible) continue;

      const sig = referenceSignature(state.parts);
      if (seenSig.has(sig)) continue;
      seenSig.add(sig);

      const score = state.score - report.summary.warningCount * 0.1 - report.summary.advisoryCount * 0.015;
      const chars = buildCharacteristics(state.parts, requirements, report);
      const ref: ReferenceBuild = {
        referenceId: `ref-${valid.length + 1}`,
        label: chars.label,
        parts: state.parts,
        total: state.total,
        score,
        report,
        strengths: chars.strengths,
        tradeoffs: chars.tradeoffs,
        warnings: chars.warnings
      };
      valid.push(ref);
      const hasGpu = Boolean(state.parts.gpu);
      const bucket = bestPerGraphics.get(hasGpu) || [];
      bucket.push(ref);
      bestPerGraphics.set(hasGpu, bucket);
    }

    // Interleave integrated and discrete options if both exist so pool has diversity
    if (bestPerGraphics.size > 1) {
      const a = bestPerGraphics.get(false) || [];
      const b = bestPerGraphics.get(true) || [];
      const interleaved: ReferenceBuild[] = [];
      const maxLen = Math.max(a.length, b.length);
      for (let i = 0; i < maxLen; i++) {
        if (a[i]) interleaved.push(a[i]);
        if (b[i]) interleaved.push(b[i]);
      }
      return interleaved;
    }
    return valid;
  };

  let candidates = collectFrom(searchableInventory, budget, false, false);
  if (!candidates.length && searchableInventory.length !== inventory.length) {
    candidates = collectFrom(inventory, budget, false, false);
  }
  if (!candidates.length) {
    // Widen search within budget
    candidates = collectFrom(inventory, budget, false, true);
  }

  let closestOutsideBudgetTotal: number | null = null;
  if (!candidates.length) {
    // Try within 10% margin
    const marginCandidates = collectFrom(inventory, maximum, false, true);
    if (marginCandidates.length) {
      candidates = marginCandidates;
    } else {
      // Find lowest cost only to report closest total if over 10%
      const cheapest = collectFrom(inventory, budget, true, true);
      if (cheapest.length && cheapest[0].total <= maximum) {
        candidates = cheapest;
      } else if (cheapest.length) {
        closestOutsideBudgetTotal = cheapest[0].total;
      }
    }
  }

  if (!candidates.length) {
    return {
      pool: [],
      skuIds: new Set(),
      references: [],
      closestOutsideBudgetTotal
    };
  }

  // Re-number referenceIds cleanly
  candidates.forEach((r, idx) => { r.referenceId = `ref-${idx + 1}`; });
  const packed = packWholeReferences(candidates, maxUniqueSkus, budget);

  return {
    ...packed,
    closestOutsideBudgetTotal
  };
}

function matchesGapCriterion(parts: ProposalParts, gap: SelectionGap): boolean {
  const crit = fold(gap.criterion);
  const slot = fold(gap.slot);
  if (crit.includes("hdmi") || slot === "mainboard" && crit.includes("2")) {
    const out = parts.gpu || parts.mainboard;
    return Number(out?.specs?.hdmi_outputs || 0) >= 2;
  }
  if (crit.includes("ram_slot") || crit.includes("reserve") || crit.includes("khe ram")) {
    const slots = Number(parts.mainboard?.specs?.ram_slots?.match(/\d+/)?.[0] || 0);
    const layout = parts.ram ? readRamLayout(parts.ram) : null;
    const sticks = layout ? layout.sticks * (parts.ram.quantity ?? 1) : 0;
    return slots > 0 && sticks > 0 && sticks < slots;
  }
  if (crit.includes("32gb") || crit.includes("32 gb")) {
    const layout = parts.ram ? readRamLayout(parts.ram) : null;
    return (layout ? layout.capacity * (parts.ram.quantity ?? 1) : 0) >= 32;
  }
  if (crit.includes("1tb") || crit.includes("1000gb") || crit.includes("storage")) {
    return Boolean(parts.storage && storageGb(parts.storage) >= 1000);
  }
  if (crit.includes("ddr5")) {
    return Boolean(parts.ram && ramGeneration(parts.ram) === "DDR5");
  }
  if (crit.includes("nvidia")) {
    return Boolean(parts.gpu && /\b(?:nvidia|geforce|rtx|gtx)\b/i.test(parts.gpu.name));
  }
  if (crit.includes("amd")) {
    return Boolean(parts.gpu && /\b(?:amd|radeon|rx)\b/i.test(parts.gpu.name));
  }
  return false;
}

export function isGapAlreadySatisfied(references: ReferenceBuild[], gap: SelectionGap): boolean {
  return references.some(ref => matchesGapCriterion(ref.parts, gap));
}

export function expandPoolForGaps(params: {
  gaps: SelectionGap[];
  currentPool: CatalogPart[];
  currentReferences: ReferenceBuild[];
  inventory: CatalogPart[];
  requirements: BuildRequirements;
  weights: Record<string, number>;
  rules: SearchRules;
  reportFor: (parts: ProposalParts) => CompatibilityReportLike;
  maxAddedSkus?: number;
  maxTotalSkus?: number;
}): {
  addedSkus: CatalogPart[];
  updatedPool: CatalogPart[];
  updatedReferences: ReferenceBuild[];
  addedCount: number;
} {
  const {
    gaps,
    currentPool,
    currentReferences,
    inventory,
    requirements,
    weights,
    rules,
    reportFor,
    maxAddedSkus = 16,
    maxTotalSkus = 48
  } = params;

  const poolMap = new Map<number, CatalogPart>(currentPool.map(p => [p.skuId, p]));
  const updatedRefs = [...currentReferences];
  const addedSkus: CatalogPart[] = [];

  // Derive adjusted requirements for grounded gaps
  const adjustedReqs: BuildRequirements = { ...requirements };
  for (const gap of gaps) {
    const crit = fold(gap.criterion);
    if (crit.includes("hdmi")) adjustedReqs.minHdmi = Math.max(adjustedReqs.minHdmi || 0, 2);
    if (crit.includes("ram_slot") || crit.includes("reserve") || crit.includes("khe ram")) adjustedReqs.keepRamSlot = true;
    if (crit.includes("32gb") || crit.includes("32 gb")) adjustedReqs.minRam = Math.max(adjustedReqs.minRam, 32);
    if (crit.includes("1tb") || crit.includes("1000gb")) adjustedReqs.minStorage = Math.max(adjustedReqs.minStorage, 1000);
    if (crit.includes("ddr5")) adjustedReqs.ramType = "DDR5";
    if (crit.includes("nvidia")) { adjustedReqs.gpuBrand = "nvidia"; adjustedReqs.graphics = "discrete"; }
  }

  const states = searchCatalog(inventory, adjustedReqs, weights, rules, false, true);
  for (const state of states) {
    if (addedSkus.length >= maxAddedSkus || poolMap.size >= maxTotalSkus) break;
    if (requirementIssues(state.parts, adjustedReqs).length) continue;
    const report = reportFor(state.parts);
    if (!report.compatible) continue;
    if (!gaps.some(g => matchesGapCriterion(state.parts, g))) continue;

    const newParts = Object.values(state.parts).filter(p => !poolMap.has(p.skuId));
    if (!newParts.length) continue;
    if (addedSkus.length + newParts.length > maxAddedSkus) continue;
    if (poolMap.size + newParts.length > maxTotalSkus) continue;

    for (const p of newParts) {
      const clean = { ...p, quantity: undefined };
      poolMap.set(p.skuId, clean);
      addedSkus.push(clean);
    }

    const chars = buildCharacteristics(state.parts, requirements, report);
    updatedRefs.push({
      referenceId: `ref-${updatedRefs.length + 1}`,
      label: chars.label,
      parts: state.parts,
      total: state.total,
      score: state.score,
      report,
      strengths: chars.strengths,
      tradeoffs: chars.tradeoffs,
      warnings: chars.warnings
    });
  }

  return {
    addedSkus,
    updatedPool: [...poolMap.values()],
    updatedReferences: updatedRefs,
    addedCount: addedSkus.length
  };
}
