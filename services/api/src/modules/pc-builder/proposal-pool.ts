import { BuildRequirements, ExpandablePreference } from "./build-requirements";
import { CatalogPart, ProposalParts, maximumProposalTotal, partCost, requirementIssues, searchCatalog, storageGb } from "./catalog-proposal";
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
  timedOut?: boolean;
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

function diversityDistance(candidate: ReferenceBuild, kept: ReferenceBuild[], workload: BuildRequirements["workload"]): number {
  if (!kept.length) return 1;
  let minDiff = Infinity;
  for (const ref of kept) {
    let diff = 0;
    const candGpu = candidate.parts.gpu?.skuId || 0;
    const refGpu = ref.parts.gpu?.skuId || 0;
    const candCpu = candidate.parts.cpu?.skuId || 0;
    const refCpu = ref.parts.cpu?.skuId || 0;
    const candBoard = candidate.parts.mainboard?.skuId || 0;
    const refBoard = ref.parts.mainboard?.skuId || 0;
    if (candGpu !== refGpu) diff += workload === "gaming" || workload === "editing" ? 3 : 2;
    if (candCpu !== refCpu) diff += 2;
    if (candBoard !== refBoard) diff += 1;
    if (Math.abs(candidate.total - ref.total) >= 1_000_000) diff += 1;
    minDiff = Math.min(minDiff, diff);
  }
  return minDiff;
}

export function packWholeReferences(
  candidates: ReferenceBuild[],
  maxUniqueSkus = 32,
  budget?: number,
  workload: BuildRequirements["workload"] = "general"
): {
  pool: CatalogPart[];
  skuIds: Set<number>;
  references: ReferenceBuild[];
} {
  if (!candidates.length) {
    return { pool: [], skuIds: new Set(), references: [] };
  }

  const remaining = [...candidates];
  if (typeof budget === "number") {
    const withinIdx = remaining.findIndex(r => r.total <= budget);
    if (withinIdx > 0) {
      const [within] = remaining.splice(withinIdx, 1);
      remaining.unshift(within);
    }
  }

  const poolMap = new Map<number, CatalogPart>();
  const selectedRefs: ReferenceBuild[] = [];

  // Always anchor with the top-ranked reference
  const anchor = remaining.shift()!;
  for (const part of Object.values(anchor.parts).slice(0, maxUniqueSkus)) {
    poolMap.set(part.skuId, { ...part, quantity: undefined });
  }
  selectedRefs.push(anchor);

  // Greedily add diverse references that fit inside maxUniqueSkus
  while (remaining.length && poolMap.size < maxUniqueSkus) {
    let bestIdx = -1;
    let bestMetric = -Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const ref = remaining[i];
      const refParts = Object.values(ref.parts);
      const delta = refParts.filter(p => !poolMap.has(p.skuId));
      if (poolMap.size + delta.length > maxUniqueSkus) continue;
      const div = diversityDistance(ref, selectedRefs, workload);
      const metric = div * 10 - delta.length * 0.25 + ref.score * 0.1;
      if (metric > bestMetric) {
        bestMetric = metric;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) break;
    const [chosen] = remaining.splice(bestIdx, 1);
    for (const part of Object.values(chosen.parts)) {
      if (!poolMap.has(part.skuId)) {
        poolMap.set(part.skuId, { ...part, quantity: undefined });
      }
    }
    selectedRefs.push(chosen);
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
  deadlineAt?: number;
}): PoolResult {
  const {
    inventory,
    searchableInventory,
    requirements,
    weights,
    rules,
    reportFor,
    maxUniqueSkus = 32,
    deadlineAt = Infinity
  } = params;

  const budget = requirements.budget;
  const maximum = maximumProposalTotal(budget);

  const searchDeadline = deadlineAt - 75;
  const collectFrom = (
    from: CatalogPart[], searchBudget: number, lowestCost: boolean, broaden: boolean,
    graphics = requirements.graphics, cutoff = searchDeadline
  ): ReferenceBuild[] => {
    const stopSearch = () => performance.now() >= cutoff;
    if (stopSearch()) return [];
    const limits: BuildRequirements = { ...requirements, graphics, budget: lowestCost ? Number.MAX_SAFE_INTEGER : searchBudget };
    const states = searchCatalog(from, limits, weights, rules, lowestCost, broaden, stopSearch);
    if (lowestCost || searchBudget > budget) {
      states.sort((a, b) => a.total - b.total || b.score - a.score);
    }

    const valid: ReferenceBuild[] = [];
    const seenSig = new Set<string>();

    for (const state of states) {
      if (valid.length >= 24 || performance.now() >= deadlineAt) break;
      if (requirementIssues(state.parts, limits).length) continue;
      const report = reportFor(state.parts);
      if (!report.compatible) continue;

      const sig = referenceSignature(state.parts);
      if (seenSig.has(sig)) continue;
      seenSig.add(sig);

      const score = state.score - report.summary.warningCount * 0.1 - report.summary.advisoryCount * 0.015;
      const chars = buildCharacteristics(state.parts, requirements, report);
      valid.push({
        referenceId: `ref-${valid.length + 1}`,
        label: chars.label,
        parts: state.parts,
        total: state.total,
        score,
        report,
        strengths: chars.strengths,
        tradeoffs: chars.tradeoffs,
        warnings: chars.warnings
      });
    }
    return valid;
  };

  const officeCanUseIntegrated = requirements.workload === "office" && requirements.graphics === "either" && requirements.priority !== "gpu";
  let candidates = officeCanUseIntegrated ? collectFrom(searchableInventory, budget, false, false, "integrated") : [];
  if (!candidates.length) candidates = collectFrom(searchableInventory, budget, false, false);
  if (!candidates.length && searchableInventory.length !== inventory.length) {
    candidates = collectFrom(inventory, budget, false, false);
  }
  if (!candidates.length) {
    candidates = collectFrom(inventory, budget, false, true);
  }

  // Spend only a short extra pass on GPU diversity when the workload benefits from it.
  const foundGpuSkus = new Set(candidates.map(c => c.parts.gpu?.skuId).filter((id): id is number => Boolean(id)));
  const availableGpus = inventory.filter(p => p.categoryName.toUpperCase() === "GPU");
  const gpuMatters = requirements.graphics === "discrete" || requirements.priority === "gpu" ||
    requirements.workload === "gaming" || requirements.workload === "editing" || requirements.workload === "ai";
  if (gpuMatters && candidates.length > 0 && foundGpuSkus.size <= 1 && availableGpus.length > 1 && requirements.graphics !== "integrated") {
    const altInventory = inventory.filter(p => p.categoryName.toUpperCase() !== "GPU" || !foundGpuSkus.has(p.skuId));
    const altCandidates = collectFrom(altInventory, budget, false, false, "discrete", Math.min(searchDeadline, performance.now() + 350));
    const seenSig = new Set(candidates.map(c => referenceSignature(c.parts)));
    for (const alt of altCandidates) {
      const sig = referenceSignature(alt.parts);
      if (!seenSig.has(sig)) {
        seenSig.add(sig);
        candidates.push(alt);
      }
    }
  }

  let closestOutsideBudgetTotal: number | null = null;
  if (!candidates.length) {
    const marginCandidates = collectFrom(inventory, maximum, false, true);
    if (marginCandidates.length) {
      candidates = marginCandidates;
    } else {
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
      closestOutsideBudgetTotal,
      timedOut: performance.now() >= searchDeadline
    };
  }

  const packed = packWholeReferences(candidates, maxUniqueSkus, budget, requirements.workload);
  packed.references.forEach((r, idx) => { r.referenceId = `ref-${idx + 1}`; });

  return {
    ...packed,
    closestOutsideBudgetTotal
  };
}

function matchesExpandablePreference(parts: ProposalParts, pref: ExpandablePreference): boolean {
  if (pref.kind === "reserve_ram_slot") {
    const slots = Number(parts.mainboard?.specs?.ram_slots?.match(/\d+/)?.[0] || 0);
    const layout = parts.ram ? readRamLayout(parts.ram) : null;
    const sticks = layout ? layout.sticks * (parts.ram.quantity ?? 1) : 0;
    return slots > 0 && sticks > 0 && sticks < slots;
  }
  if (pref.kind === "more_ram") {
    const target = Number(pref.value || 16);
    const layout = parts.ram ? readRamLayout(parts.ram) : null;
    return (layout ? layout.capacity * (parts.ram.quantity ?? 1) : 0) >= target;
  }
  if (pref.kind === "more_storage") {
    const target = Number(pref.value || 1000);
    return Boolean(parts.storage && storageGb(parts.storage) >= target);
  }
  if (pref.kind === "prefer_gpu_brand") {
    const brand = String(pref.value || "").toLowerCase();
    if (!parts.gpu) return false;
    if (brand === "nvidia") return /\b(?:nvidia|geforce|rtx|gtx|quadro)\b/i.test(parts.gpu.name);
    if (brand === "amd") return /\b(?:amd|radeon|rx)\b/i.test(parts.gpu.name);
    if (brand === "intel") return /\b(?:intel|arc)\b/i.test(parts.gpu.name);
  }
  if (pref.kind === "dual_hdmi") {
    const out = parts.gpu || parts.mainboard;
    return Number(out?.specs?.hdmi_outputs || 0) >= 2;
  }
  return false;
}

export function isPreferenceAlreadySatisfied(references: ReferenceBuild[], pref: ExpandablePreference): boolean {
  return references.some(ref => matchesExpandablePreference(ref.parts, pref));
}

export function expandPoolForPreferences(params: {
  requestedPreferences: ExpandablePreference[];
  currentPool: CatalogPart[];
  currentReferences: ReferenceBuild[];
  inventory: CatalogPart[];
  requirements: BuildRequirements;
  weights: Record<string, number>;
  rules: SearchRules;
  reportFor: (parts: ProposalParts) => CompatibilityReportLike;
  maxAddedSkus?: number;
  maxTotalSkus?: number;
  deadlineAt?: number;
}): {
  addedSkus: CatalogPart[];
  updatedPool: CatalogPart[];
  updatedReferences: ReferenceBuild[];
  addedCount: number;
  acceptedGapIds: string[];
  rejectedGapReasons: Record<string, string>;
} {
  const {
    requestedPreferences,
    currentPool,
    currentReferences,
    inventory,
    requirements,
    weights,
    rules,
    reportFor,
    maxAddedSkus = 16,
    maxTotalSkus = 48,
    deadlineAt = Infinity
  } = params;

  const poolMap = new Map<number, CatalogPart>(currentPool.map(p => [p.skuId, p]));
  const updatedRefs = [...currentReferences];
  const addedSkus: CatalogPart[] = [];
  const acceptedGapIds: string[] = [];
  const rejectedGapReasons: Record<string, string> = {};
  const shouldStop = () => performance.now() >= deadlineAt;

  for (const pref of requestedPreferences) {
    if (shouldStop()) break;
    if (addedSkus.length >= maxAddedSkus || poolMap.size >= maxTotalSkus) {
      rejectedGapReasons[pref.id] = "Đã đạt giới hạn SKU bổ sung.";
      continue;
    }
    if (isPreferenceAlreadySatisfied(updatedRefs, pref)) {
      rejectedGapReasons[pref.id] = "Pool hiện tại đã có cấu hình đáp ứng.";
      continue;
    }

    const adjustedReqs: BuildRequirements = { ...requirements };
    if (pref.kind === "reserve_ram_slot") adjustedReqs.keepRamSlot = true;
    else if (pref.kind === "more_ram") adjustedReqs.minRam = Math.max(adjustedReqs.minRam, Number(pref.value || 16));
    else if (pref.kind === "more_storage") adjustedReqs.minStorage = Math.max(adjustedReqs.minStorage, Number(pref.value || 1000));
    else if (pref.kind === "prefer_gpu_brand") {
      adjustedReqs.gpuBrand = pref.value as BuildRequirements["gpuBrand"];
      adjustedReqs.graphics = "discrete";
    } else if (pref.kind === "dual_hdmi") {
      adjustedReqs.minHdmi = Math.max(adjustedReqs.minHdmi || 0, 2);
    }

    const states = searchCatalog(inventory, adjustedReqs, weights, rules, false, true, shouldStop);
    let addedForPref = false;
    for (const state of states) {
      if (shouldStop() || addedSkus.length >= maxAddedSkus || poolMap.size >= maxTotalSkus) break;
      if (requirementIssues(state.parts, adjustedReqs).length) continue;
      const report = reportFor(state.parts);
      if (!report.compatible) continue;
      if (!matchesExpandablePreference(state.parts, pref)) continue;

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
      addedForPref = true;
      break;
    }

    if (addedForPref) {
      acceptedGapIds.push(pref.id);
    } else {
      rejectedGapReasons[pref.id] = "Kho không có thêm tổ hợp hợp lệ đáp ứng điều kiện này trong ngân sách.";
    }
  }

  return {
    addedSkus,
    updatedPool: [...poolMap.values()],
    updatedReferences: updatedRefs,
    addedCount: addedSkus.length,
    acceptedGapIds,
    rejectedGapReasons
  };
}
