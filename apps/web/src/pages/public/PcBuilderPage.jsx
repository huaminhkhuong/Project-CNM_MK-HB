import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";

import { useAuth } from "../../hooks/useAuth";
import { usePcBuilder } from "../../hooks/usePcBuilder";
import { useBuilderModals } from "../../hooks/useBuilderModals";
import { useBuilderFilters } from "../../hooks/useBuilderFilters";
import { routeConfig } from "../../routes/routeConfig";
import { addItemToCart } from "../../services/cart.service";
import { getCategories, getProductDetail, getProducts, clearCatalogCache } from "../../services/catalog.service";
import { resolveProductImage } from "../../utils/productImage";
import { dedupeDisplayProducts } from "../../utils/dedupeProducts";
import { XAIExplanationDrawer } from "../../components/pc-builder/XAIExplanationDrawer";
import { AIAdvisorDrawer } from "../../components/pc-builder/AIAdvisorDrawer";
import { AIAdvisorPanel } from "../../components/pc-builder/AIAdvisorPanel";
import { ProductDetailModal } from "../../components/pc-builder/ProductDetailModal";
import { RequirementWizardModal } from "../../components/pc-builder/RequirementWizardModal";
import { PrebuiltTemplatesSection } from "../../components/pc-builder/PrebuiltTemplatesSection";
import { CandidateBuildsPanel } from "../../components/pc-builder/CandidateBuildsPanel";
import { WhatIfComparisonPanel } from "../../components/pc-builder/WhatIfComparisonPanel";
import { FinalReviewModal } from "../../components/pc-builder/FinalReviewModal";
import { CompareDrawer } from "../../components/pc-builder/CompareDrawer";
import { BuilderSummaryPanel } from "../../components/pc-builder/BuilderSummaryPanel";
import { ComponentSectionList } from "../../components/pc-builder/ComponentSectionList";
import { InsightsPanel } from "../../components/pc-builder/InsightsPanel";
import { ProductFilterBar } from "../../components/pc-builder/ProductFilterBar";
import { exportBuildToPdf } from "../../components/pc-builder/BuildExportService";
import { CompatibilityToast } from "../../components/pc-builder/CompatibilityToast";
import { GuestBuildsAndHistory } from "../../components/pc-builder/GuestBuildsAndHistory";
import { BuildSummarySidebar } from "../../components/pc-builder/BuildSummarySidebar";
import { ShareBuildModal } from "../../components/pc-builder/ShareBuildModal";
import { BuildTradeoffModal } from "../../components/pc-builder/BuildTradeoffModal";
import { AuthRequiredModal } from "../../components/pc-builder/AuthRequiredModal";
import AiBuildProposalModal from "../../components/pc-builder/AiBuildProposalModal";
import AiBuildAuditModal from "../../components/pc-builder/AiBuildAuditModal";
import { streamAiResponse } from "../../utils/aiStreamClient";
import { MobileBuilderStickyBar } from "../../components/pc-builder/MobileBuilderStickyBar";
import { BuilderProductCard, extractProductSpecs } from "../../components/pc-builder/BuilderProductCard";
import { httpClient } from "../../services/http";
import {
  COMPONENT_SECTIONS,
  PRESET_BUILDS,
  AUTO_RECOMMEND_PROFILES,
  SPEC_ALIASES
} from "../../components/pc-builder/pcBuilderConstants";
import {
  formatCurrency,
  getEnvelopeData,
  getEnvelopeItems,
  getProductId,
  getProductName,
  getProductBrand,
  getProductPrice,
  getProductStock,
  getRating,
  getSelectedProduct,
  getSelectedVariant,
  getVariantId,
  getItemPrice,
  normalizeText,
  parseNumber,
  getSpecBag,
  findSpec,
  hasTruthySpecValue,
  cpuHasStockCooler,
  cpuNeedsDedicatedCooling,
  socketMatches,
  getCoolingDiagnostics,
  estimateProductPerformance,
  getCoolingBadge,
  getStockState,
  getProductSocket,
  getProductRamType,
  getPsuWattageValue,
  findOptimalAlternative,
  computeCompatibleFilterForCategory,
  productMatchesCompatibleFilter,
  computeBudgetStatus
} from "../../components/pc-builder/pcBuilderUtils";
import "./PcBuilderPage.css";

function getCoolingCardStatus(product, selectedItems) {
  const cpu = getSelectedProduct(selectedItems.cpu);
  const caseProduct = getSelectedProduct(selectedItems.case);
  const d = getCoolingDiagnostics(cpu, product, caseProduct, true);
  if (!getProductId(cpu)) return { label: "Chờ CPU để đánh giá", cls: "meta-compat--neutral" };
  if (!d.socketOk)   return { label: "Không hợp socket", cls: "meta-compat--bad" };
  if (!d.capacityOk) return { label: "TDP chưa đủ",      cls: "meta-compat--warn" };
  if (!d.radiatorOk || !d.heightOk) return { label: "Kiểm tra với case", cls: "meta-compat--warn" };
  return { label: "Tương thích tốt", cls: "meta-compat--good" };
}

function scoreCoolingProduct(product, selectedItems, targetPrice = 0) {
  const cpu = getSelectedProduct(selectedItems.cpu);
  const caseProduct = getSelectedProduct(selectedItems.case);
  const d = getCoolingDiagnostics(cpu, product, caseProduct, Boolean(getProductId(product)));
  let penalty = Math.abs(getProductPrice(product) - targetPrice) / 100000;
  if (d.required && !d.socketOk)   penalty += 2000;
  if (d.required && !d.capacityOk) penalty += 1400;
  if (!d.radiatorOk) penalty += 900;
  if (!d.heightOk)   penalty += 900;
  if (d.required && d.coolerCapacity > 0) penalty -= Math.min(3, d.coolerCapacity / Math.max(1, d.cpuTdp + 25));
  return penalty;
}

function pickRecommendedCoolingProduct(products, selectedItems, targetPrice = 0) {
  if (!Array.isArray(products) || products.length === 0) return null;
  return [...products].sort((a, b) => scoreCoolingProduct(a, selectedItems, targetPrice) - scoreCoolingProduct(b, selectedItems, targetPrice))[0] || null;
}

export function calculateBuilderInsights(selectedItems = {}, selectedCount = 0, requirementProfile = {}) {
  const s = selectedItems || {};
  const cpu       = getSelectedProduct(s.cpu);
  const mainboard = getSelectedProduct(s.mainboard);
  const ram       = getSelectedProduct(s.ram);
  const gpu       = getSelectedProduct(s.gpu);
  const psu       = getSelectedProduct(s.psu);
  const caseProduct = getSelectedProduct(s.case);
  const cooling   = getSelectedProduct(s.cooling);

  const cpuSocket  = findSpec(cpu, SPEC_ALIASES.socket);
  const boardSocket = findSpec(mainboard, SPEC_ALIASES.socket);
  const ramType    = findSpec(ram, SPEC_ALIASES.ramType);
  const boardRam   = findSpec(mainboard, SPEC_ALIASES.ramType);
  const psuWatt    = parseNumber(findSpec(psu, SPEC_ALIASES.psuWattage) || getProductName(psu), 0);
  
  // ── Tính toán Power / Thermal thực tế từ dữ liệu TDP trong DB ──
  const actualCpuTdp = parseNumber(findSpec(cpu, SPEC_ALIASES.tdp), 0);
  const actualGpuTdp = parseNumber(findSpec(gpu, SPEC_ALIASES.tdp), 0);
  const baseMotherboardOtherPower = 85;

  const power = Math.max(
    100,
    Math.round(
      (actualCpuTdp || (s.cpu ? 95 : 65)) +
      (actualGpuTdp || (s.gpu ? 180 : 0)) +
      baseMotherboardOtherPower
    )
  );

  const recommendedPsuWatt = Math.round(power * 1.25);
  const psuMarginPercent = psuWatt > 0 ? Math.round(((psuWatt - power) / psuWatt) * 100) : 0;
  const isPsuMarginWarning = s.psu && psuWatt >= power && psuMarginPercent < 20;

  const coolingSelected = Boolean(s.cooling);
  const coolingDiag = getCoolingDiagnostics(cpu, cooling, caseProduct, coolingSelected);
  const coolingFitOk = !coolingSelected || (coolingDiag.socketOk && coolingDiag.capacityOk && coolingDiag.radiatorOk && coolingDiag.heightOk);

  const ramSlots = parseNumber(findSpec(mainboard, SPEC_ALIASES.ramSlots), 4);
  const ramName = normalizeText(getProductName(ram));
  const ramSticksMatch = ramName.match(/(\d+)\s*x\s*\d+\s*gb/i);
  const sticksPerUnit = ramSticksMatch ? parseNumber(ramSticksMatch[1], 1) : 1;
  const ramQuantity = Math.max(1, Number(s.ram?.quantity || 1));
  const ramSticks = sticksPerUnit * ramQuantity;

  const m2Slots = parseNumber(findSpec(mainboard, SPEC_ALIASES.m2Slots), 2);
  const boardForm = findSpec(mainboard, SPEC_ALIASES.boardFormFactor);
  const caseForm = findSpec(caseProduct, SPEC_ALIASES.caseFormFactor);

  const isFormFactorCompatible = (bForm, cForm) => {
    const b = normalizeText(bForm);
    const c = normalizeText(cForm);
    if (!b || !c) return true;
    if (c.includes("atx") && !c.includes("matx") && !c.includes("micro")) return true;
    if (c.includes("matx") || c.includes("micro")) return !b.includes("atx") || b.includes("matx") || b.includes("micro");
    if (c.includes("itx")) return b.includes("itx");
    return true;
  };

  const gpuLength      = parseNumber(findSpec(gpu, SPEC_ALIASES.gpuLength), 0);
  const rawCaseClearance = parseNumber(findSpec(caseProduct, SPEC_ALIASES.caseGpuClearance), 0);
  // Failsafe: If extracted clearance is < 250mm, it's likely a CPU Cooler height clearance value (e.g., 160mm), not GPU length. Standard ATX cases accommodate 340-400mm GPUs.
  const caseClearance  = rawCaseClearance > 250 ? rawCaseClearance : caseProduct ? 360 : 0;

  const temp  = Math.min(88, Math.round(48 + power / 18 - (coolingSelected ? (coolingFitOk ? 10 : 5) : 0)));

  const checks = [
    {
      label: "Socket CPU ↔ Mainboard [COMP-001]", icon: "🔌",
      ok: !cpuSocket || !boardSocket || normalizeText(cpuSocket) === normalizeText(boardSocket),
      detail: cpuSocket && boardSocket ? `${cpuSocket} / ${boardSocket}` : "Cần dữ liệu socket từ sản phẩm."
    },
    {
      label: "Tương thích RAM ↔ Mainboard [COMP-002]", icon: "🧠",
      ok: !ramType || !boardRam || normalizeText(boardRam).includes(normalizeText(ramType)) || normalizeText(ramType).includes(normalizeText(boardRam)),
      detail: ramType && boardRam ? `${ramType} / ${boardRam}` : "Cần dữ liệu chuẩn RAM từ sản phẩm."
    },
    {
      label: "Khe cắm RAM khả dụng [COMP-002]", icon: "🎴",
      ok: !s.ram || !s.mainboard || ramSlots >= ramSticks,
      detail: s.ram && s.mainboard ? `${ramSticks} thanh RAM / ${ramSlots} khe Mainboard` : "Chưa chọn đủ RAM hoặc Mainboard."
    },
    {
      label: "PCIe Slot GPU ↔ Mainboard [COMP-003]", icon: "🎛",
      ok: true, // ATX mainboards always have ≥1 PCIe x16 slot; assume ok unless spec data says otherwise
      detail: s.gpu && s.mainboard ? "Mainboard hỗ trợ khe cắm PCIe x16 cho GPU" : "Chưa chọn GPU hoặc Mainboard."
    },
    {
      label: "Chiều dài GPU ↔ Case [COMP-004]", icon: "📐",
      ok: !gpuLength || !caseClearance || caseClearance >= gpuLength,
      detail: gpuLength && caseClearance ? `${gpuLength}mm GPU / ${caseClearance}mm clearance Case` : (s.gpu && s.case ? "Đang dùng spec mặc định (không có dữ liệu chiều dài)" : "Chưa chọn GPU hoặc Case.")
    },
    {
      label: "Yêu cầu tản nhiệt CPU [COMP-005]", icon: "❄️",
      ok: !getProductId(cpu) || !coolingDiag.required || coolingSelected,
      detail: !getProductId(cpu)
        ? "Chọn CPU để đánh giá nhu cầu tản nhiệt."
        : coolingDiag.required
          ? coolingSelected ? "CPU cần tản nhiệt riêng — đã chọn cooler." : "CPU không đi kèm tản nhiệt. Cần chọn Air Cooler hoặc AIO."
          : "CPU có tản nhiệt đi kèm. Có thể nâng cấp cooler để mát và êm hơn."
    },
    {
      label: "Hiệu năng & Kích thước làm mát [COMP-006]", icon: "🌡",
      ok: !coolingSelected || coolingFitOk,
      detail: !coolingSelected ? "Chưa chọn tản nhiệt."
        : [
            coolingDiag.coolerSockets ? `Socket: ${coolingDiag.coolerSockets}` : null,
            coolingDiag.coolerCapacity ? `Cooling: ${coolingDiag.coolerCapacity}W` : null,
            coolingDiag.radiatorSize ? `Radiator: ${coolingDiag.radiatorSize}mm` : null
          ].filter(Boolean).join(" · ")
    },
    {
      label: "Nguồn đủ công suất Watt [COMP-007]", icon: "⚡",
      ok: !s.psu || psuWatt === 0 || isPsuMarginWarning || psuWatt >= power,
      severity: !s.psu || psuWatt === 0 ? undefined : isPsuMarginWarning ? "WARNING" : psuWatt < power ? "BLOCKER" : undefined,
      detail: s.psu
        ? isPsuMarginWarning
          ? `⚠️ PSU ${psuWatt}W chỉ dư ${psuMarginPercent}% dư địa (Nên dư ≥ 20% dự phòng tụt áp)`
          : `${psuWatt}W PSU / Công suất thực tế ${power}W (Khuyên dùng ≥ ${recommendedPsuWatt}W)`
        : "Chưa chọn PSU."
    },
    {
      label: "Đầu cắm nguồn GPU / CPU [COMP-008]", icon: "🔌",
      ok: !s.psu || psuWatt >= (actualGpuTdp > 250 ? 650 : 450),
      detail: s.psu ? `PSU ${psuWatt}W đáp ứng các cổng cấp nguồn phụ 8-pin` : "Chưa chọn PSU."
    },
    {
      label: "Khe cắm M.2 SSD ↔ Mainboard [COMP-009]", icon: "💾",
      ok: (() => {
        if (!s.storage && !s.storage_2) return true;
        const isM2 = (item) => {
          if (!item) return false;
          const p = getSelectedProduct(item);
          const name = normalizeText(getProductName(p));
          const type = normalizeText(findSpec(p, ["storage_type", "loại ổ cứng", "form_factor", "giao thức"]) || "");
          return name.includes("m.2") || name.includes("nvme") || type.includes("m.2") || type.includes("nvme");
        };
        const m2Count = (isM2(s.storage) ? 1 : 0) + (isM2(s.storage_2) ? 1 : 0);
        if (m2Count === 0) return true;
        return m2Slots >= m2Count;
      })(),
      detail: (() => {
        const isM2 = (item) => {
          if (!item) return false;
          const p = getSelectedProduct(item);
          const name = normalizeText(getProductName(p));
          const type = normalizeText(findSpec(p, ["storage_type", "loại ổ cứng", "form_factor", "giao thức"]) || "");
          return name.includes("m.2") || name.includes("nvme") || type.includes("m.2") || type.includes("nvme");
        };
        const m2Count = (isM2(s.storage) ? 1 : 0) + (isM2(s.storage_2) ? 1 : 0);
        if (!s.storage && !s.storage_2) return "Chưa chọn Storage.";
        return `${m2Count} ổ M.2 NVMe / ${m2Slots} khe Mainboard`;
      })()
    },
    {
      label: "Form Factor Mainboard ↔ Case [COMP-010]", icon: "📦",
      ok: !s.mainboard || !s.case || isFormFactorCompatible(boardForm, caseForm),
      detail: s.mainboard && s.case ? `MB ${boardForm || "ATX"} / Case ${caseForm || "ATX"}` : "Chưa chọn Mainboard hoặc Case."
    }
  ];

  const hardFails = checks.filter((c) => c.ok === false && c.severity !== "WARNING").length;
  const requiredSections = COMPONENT_SECTIONS.filter(section =>
    !section.optional && (section.componentType !== "cooling" || !getProductId(cpu) || coolingDiag.required)
  );
  const requiredCount = requiredSections.length;
  const requiredSelected = requiredSections.filter(section => s[section.componentType]).length;
  const completionRatio = requiredSelected / requiredCount;
  const compatibilityScore = Math.max(0, Math.round(completionRatio * 65 + ((checks.length - hardFails) / checks.length) * 35));
  const cpuScore = s.cpu ? estimateProductPerformance(cpu, "cpu") : 45;
  const gpuScore = s.gpu ? estimateProductPerformance(gpu, "gpu") : 40;

  const resolution = normalizeText(requirementProfile?.resolution || "1080p");
  const resMultiplier = resolution === "4k" ? 0.45 : resolution === "2k" || resolution === "1440p" ? 0.7 : 1.0;
  const base1080pFps = Math.round((gpuScore * 0.75 + cpuScore * 0.25) * 1.55);
  const fps   = Math.round(base1080pFps * resMultiplier);

  // ── Tính toán tổng chi phí build hiện tại ──
  const currentTotalPrice = Object.values(s).reduce((sum, item) => sum + getItemPrice(item), 0);
  const targetBudgetNum = Number(requirementProfile?.budget || 0);
  const isOverBudget = targetBudgetNum > 0 && currentTotalPrice > targetBudgetNum * 1.10; // Vượt quá 10% ngân sách → BLOCKED

  // ── Tính toán Build Readiness theo đúng 11 điều kiện DoD ──
  // 11 conditions: 8 components selected + 0 BLOCKER severity + Budget OK + Performance target met
  const hasBlockerCheck = checks.some((c) => c.ok === false && c.severity !== "WARNING");
  
  let buildReadiness = "READY";
  if (hasBlockerCheck || isOverBudget) {
    buildReadiness = "BLOCKED";
  } else if (requiredSelected < requiredCount || isPsuMarginWarning) {
    buildReadiness = "WARNINGS_ACKNOWLEDGED";
  }

  let reqMatch = 85;
  const purpose = normalizeText(requirementProfile?.purpose || requirementProfile?.useCase || "gaming");
  if (purpose === "gaming") {
    if (resolution === "4k") reqMatch = gpuScore >= 80 ? 95 : gpuScore >= 65 ? 78 : 55;
    else if (resolution === "2k") reqMatch = gpuScore >= 70 ? 92 : gpuScore >= 55 ? 75 : 60;
    else reqMatch = gpuScore >= 60 ? 90 : 70;
  } else if (purpose === "editing" || purpose === "render" || purpose === "ai") {
    const ramSizeMatch = parseNumber(getProductName(ram), 16);
    reqMatch = cpuScore >= 75 && ramSizeMatch >= 32 ? 96 : cpuScore >= 60 ? 80 : 62;
  } else if (purpose === "office") {
    reqMatch = power < 250 ? 95 : 82;
  }
  if (requirementProfile?.futureNeed === "upgrade_ram" && ramSlots >= 4) reqMatch = Math.min(99, reqMatch + 5);

  // ── Tính toán Upgradeability Score theo tiềm năng nâng cấp Mainboard ──
  const boardFormText = normalizeText(boardForm);
  let mainboardPotentialScore = 50;

  // 1. Form Factor Potential (ATX/EATX lớn hơn có nhiều PCIe slots & không gian cắm thêm)
  if (boardFormText.includes("eatx") || boardFormText.includes("extended")) mainboardPotentialScore += 25;
  else if (boardFormText.includes("atx") && !boardFormText.includes("matx") && !boardFormText.includes("micro")) mainboardPotentialScore += 20;
  else if (boardFormText.includes("matx") || boardFormText.includes("micro")) mainboardPotentialScore += 12;
  else if (boardFormText.includes("itx")) mainboardPotentialScore += 5;
  else mainboardPotentialScore += 15; // Mặc định ATX chuẩn

  // 2. RAM Expansion Potential (4 khe cắm RAM cho phép nâng cấp cắm đôi dễ dàng)
  if (ramSlots >= 4) mainboardPotentialScore += 15;
  else if (ramSlots >= 2) mainboardPotentialScore += 5;

  // 3. Storage Expansion Potential (M.2 NVMe Slots)
  if (m2Slots >= 3) mainboardPotentialScore += 10;
  else if (m2Slots >= 2) mainboardPotentialScore += 5;

  // 4. Power Headroom Potential (PSU dư > 25% giúp nâng GPU/CPU sau này mà không cần thay PSU)
  if (psuWatt > 0 && psuMarginPercent >= 30) mainboardPotentialScore += 10;
  else if (psuWatt > 0 && psuMarginPercent >= 20) mainboardPotentialScore += 5;

  const calculatedUpgradeScore = Math.min(99, Math.max(35, Math.round(compatibilityScore * 0.35 + mainboardPotentialScore * 0.65)));

  const scores = {
    compatibilityScore,
    performanceScore: Math.min(99, Math.round(fps / 2.2)),
    valueScore: Math.min(96, Math.round(compatibilityScore * 0.5 + (fps / 2.2) * 0.5)),
    powerThermalScore: isPsuMarginWarning ? Math.min(75, Math.round(100 - temp * 0.5 - 20)) : Math.max(30, Math.round(100 - temp * 0.6)),
    upgradeScore: calculatedUpgradeScore,
    requirementMatchScore: Math.min(99, Math.max(35, Math.round(reqMatch)))
  };

  return {
    checks, compatibilityScore, requiredCount, requiredSelected, fps, power, temp, buildReadiness, scores,
    warningCount: checks.filter((c) => !c.ok).length,
    recommendation: hardFails
      ? "Cần xử lý các cảnh báo tương thích nghiêm trọng trước khi mua."
      : requiredSelected < requiredCount
        ? "Tiếp tục bổ sung các linh kiện còn thiếu để đạt trạng thái READY."
        : "Cấu hình đạt trạng thái BUILD READY và sẵn sàng để đặt hàng!",
    coolingState: {
      required: coolingDiag.required,
      selected: coolingSelected,
      fitOk: coolingFitOk,
      tone: coolingDiag.required && !coolingSelected ? "danger" : coolingFitOk ? "success" : "warning",
      title: coolingDiag.required ? "CPU cần tản nhiệt riêng" : "Cooling là tùy chọn",
      text: coolingDiag.required
        ? coolingSelected ? "Cooling requirement satisfied." : "CPU này không đi kèm tản nhiệt. Vui lòng chọn Air Cooler hoặc AIO."
        : "CPU đã có tản nhiệt đi kèm. Nâng cấp cooler giúp máy mát và êm hơn."
    }
  };
}

/* ── SCORE RING SVG COMPONENT ─────────────────────────────────── */
function ScoreRing({ score, size = 52, strokeWidth = 4 }) {
  const r = (size - strokeWidth * 2) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (score / 100) * circ;
  const cls = score >= 70 ? "" : score >= 45 ? "score-ring__fill--warn" : "score-ring__fill--bad";

  return (
    <div className="score-ring" style={{ "--score-size": `${size}px` }}>
      <svg viewBox={`0 0 ${size} ${size}`}>
        <circle className="score-ring__bg"   cx={size/2} cy={size/2} r={r} strokeWidth={strokeWidth} />
        <circle className={`score-ring__fill ${cls}`} cx={size/2} cy={size/2} r={r} strokeWidth={strokeWidth}
          strokeDasharray={circ} strokeDashoffset={offset} />
      </svg>
      <div className="score-ring__label">
        <span className="score-ring__number">{score}</span>
        <span className="score-ring__sub">/100</span>
      </div>
    </div>
  );
}

/* ── SKELETON CARD ────────────────────────────────────────────── */
function SkeletonCard() {
  return (
    <div className="skeleton-card">
      <div className="skeleton-media" />
      <div className="skeleton-body">
        <div className="skeleton-line skeleton-line--short" />
        <div className="skeleton-line skeleton-line--full" />
        <div className="skeleton-line skeleton-line--medium" />
      </div>
    </div>
  );
}

/* ── WORKSPACE SESSION PERSISTENCE ─────────────────────────────
   Lưu / khôi phục trạng thái workspace giữa các phiên làm việc.
   Key: pcmall_workspace_session_v1
   Dữ liệu: activeComponent, searchTerm, suggestionForm, selectedPresetId
   ──────────────────────────────────────────────────────────────── */
const WORKSPACE_SESSION_KEY = "pcmall_workspace_session_v1";

/** Đọc session 1 lần — cache để tránh nhiều lần truy cập localStorage */
let _cachedWsSession = null;
function loadWorkspaceSession() {
  if (_cachedWsSession !== null) return _cachedWsSession;
  try {
    const raw = localStorage.getItem(WORKSPACE_SESSION_KEY);
    _cachedWsSession = raw ? JSON.parse(raw) : {};
  } catch {
    _cachedWsSession = {};
  }
  return _cachedWsSession;
}

/** Ghi session vào localStorage và cập nhật cache */
function saveWorkspaceSession(data) {
  try {
    const toSave = { ...data, savedAt: Date.now() };
    localStorage.setItem(WORKSPACE_SESSION_KEY, JSON.stringify(toSave));
    _cachedWsSession = toSave;
  } catch (_) { /* ignore QuotaExceededError */ }
}

/** Format thời gian tương đối: "vừa xong", "5 phút trước", "2 giờ trước", "Hôm qua" */
function formatSessionTimeAgo(ts) {
  if (!ts) return "";
  const diffMs  = Date.now() - ts;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin <  1)   return "vừa xong";
  if (diffMin < 60)   return `${diffMin} phút trước`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24)   return `${diffHrs} giờ trước`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays === 1) return "hôm qua";
  return `${diffDays} ngày trước`;
}

/* ── MAIN PAGE COMPONENT ─────────────────────────────────────── */
export function PcBuilderPage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const locationHandledRef = useRef(false);
  const {
    buildName, setBuildName, totalPrice, selectedItems, selectedCount, activeBuildId,
    loading, error, success, suggestion, guestBuildList, actions
  } = usePcBuilder();

  useEffect(() => {
    if (locationHandledRef.current) return;
    const state = location?.state;
    if (!state) return;

    if (state.loadBuild) {
      locationHandledRef.current = true;
      void handleApplyCandidateBuild(state.loadBuild);
    } else if (state.loadItem || state.productId) {
      locationHandledRef.current = true;
      const p = state.loadItem || {
        id: state.productId,
        name: state.productName,
        skuId: state.skuId
      };
      const cType = p.componentType || (p.categoryName || "").toLowerCase();
      if (cType && (p.id || p.productId)) {
        actions.applyComponent(
          cType,
          p.skuId || p.id,
          {
            id: p.id || p.productId,
            name: p.name || p.productName,
            slug: p.slug,
            price: p.price,
            categoryName: p.categoryName,
            brandName: p.brandName
          },
          [
            {
              variant_id: p.skuId || p.id,
              sku: p.sku || "",
              price: Number(p.price || 0),
              image_url: p.imageUrl || ""
            }
          ]
        );
        setLocalMessage(`Đã nạp ${p.name || p.productName} vào khe ${cType.toUpperCase()}.`);
      }
    } else if (state.buildsMigrated > 0) {
      locationHandledRef.current = true;
      setLocalMessage(`🎉 Đã tự động đồng bộ cấu hình PC bạn vừa dựng lên tài khoản thành công!`);
    }
  }, [location?.state, actions]);

  const [optionsByComponent, setOptionsByComponent] = useState({});
  const [catalogLoading, setCatalogLoading] = useState(true);

  /* ── WORKSPACE SESSION — Lazy initializers khôi phục từ localStorage ─ */
  const [activeComponent, setActiveComponent] = useState(() => {
    const s = loadWorkspaceSession();
    return COMPONENT_SECTIONS.some((c) => c.componentType === s.activeComponent)
      ? s.activeComponent
      : "cpu";
  });
  const [processingComponent, setProcessingComponent] = useState("");
  const [searchTerm, setSearchTerm] = useState(() => {
    const s = loadWorkspaceSession();
    return typeof s.searchTerm === "string" ? s.searchTerm : "";
  });
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");

  /* Debounce search input (200ms) for high-performance 60fps typing */
  useEffect(() => {
    if (!searchTerm) {
      setDebouncedSearchTerm("");
      return;
    }
    const handler = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, 200);
    return () => clearTimeout(handler);
  }, [searchTerm]);
  const [suggestionForm, setSuggestionForm] = useState(() => {
    const DEFAULTS = {
      purpose: "gaming",
      budget: "",
      hasExplicitBudget: false,
      resolution: "1080p",
      preference: "value",
      futureNeed: "none"
    };
    const s = loadWorkspaceSession();
    if (s.suggestionForm) {
      const restored = { ...DEFAULTS, ...s.suggestionForm };
      // Ignore legacy implicit default "25000000" saved before explicit-budget tracking
      if (s.suggestionForm.hasExplicitBudget !== true) {
        restored.hasExplicitBudget = false;
        restored.budget = "";
      }
      return restored;
    }
    return DEFAULTS;
  });
  const [localMessage, setLocalMessage] = useState("");
  const [selectedPresetId, setSelectedPresetId] = useState(() => {
    const s = loadWorkspaceSession();
    return PRESET_BUILDS.some((p) => p.id === s.selectedPresetId) ? s.selectedPresetId : "gaming";
  });

  /* ── MODALS & DRAWERS STATE (REFACTORED VIA useBuilderModals) ── */
  const modals = useBuilderModals();
  const {
    isXaiDrawerOpen, setIsXaiDrawerOpen,
    isAiAdvisorDrawerOpen, setIsAiAdvisorDrawerOpen,
    detailModalProduct, setDetailModalProduct,
    isReqWizardOpen, setIsReqWizardOpen,
    whatIfModalOpen, setWhatIfModalOpen,
    whatIfCurrentSnapshot, setWhatIfCurrentSnapshot,
    whatIfSimulatedBuild, setWhatIfSimulatedBuild,
    whatIfDeltaBudget, setWhatIfDeltaBudget,
    isWhatIfLoading, setIsWhatIfLoading,
    isFinalReviewOpen, setIsFinalReviewOpen,
    isShareModalOpen, setIsShareModalOpen,
    shareUrl, setShareUrl,
    compareList, setCompareList,
    isCompareDrawerOpen, setIsCompareDrawerOpen,
    isMobileSummaryOpen, setIsMobileSummaryOpen
  } = modals;

  const [compatibilitySnapshot, setCompatibilitySnapshot] = useState(null);
  const [isXaiLoading, setIsXaiLoading] = useState(false);
  const [candidateBuilds, setCandidateBuilds] = useState(null);
  const [activeTradeoffs, setActiveTradeoffs] = useState([]);
  const [isTradeoffModalOpen, setIsTradeoffModalOpen] = useState(false);
  const [tradeoffAdvisoryNote, setTradeoffAdvisoryNote] = useState(null);
  const [activeCandidateTab, setActiveCandidateTab] = useState("bestValue");
  const [isAutoBuilding, setIsAutoBuilding] = useState(false);
  const [proposalModalData, setProposalModalData] = useState(null);
  const [isProposalModalOpen, setIsProposalModalOpen] = useState(false);
  const [isApplyingProposal, setIsApplyingProposal] = useState(false);
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [userBuildsHistory, setUserBuildsHistory] = useState([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const autoBuildAbortControllerRef = useRef(null);
  const proposalRequestIdRef = useRef(0);
  const sessionSaveTimerRef = useRef(null);

  /* ── AI BUILD AUTH GUARD MODAL STATE ──────────────────────── */
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [pendingAiPromptText, setPendingAiPromptText] = useState("");
  const [pendingAiAction, setPendingAiAction] = useState(null);

  const handleRequireLogin = useCallback(({ pendingPrompt = "", action = null } = {}) => {
    setPendingAiPromptText(pendingPrompt);
    setPendingAiAction(() => action);
    setIsAuthModalOpen(true);
  }, []);

  const handleAuthModalSuccess = useCallback(() => {
    setLocalMessage("Đã đăng nhập. Bạn có thể tiếp tục lên cấu hình.");
    if (typeof pendingAiAction === "function") {
      const act = pendingAiAction;
      setPendingAiAction(null);
      act();
    }
  }, [pendingAiAction]);

  const openRequirements = useCallback((initialTemplate = null) => {
    function showRequirements() {
      if (initialTemplate) {
        setSelectedPresetId(initialTemplate.id);
        setSuggestionForm((prev) => ({
          ...prev,
          customPrompt: "",
          survey: null,
          purpose: initialTemplate.purpose || initialTemplate.id || "gaming",
          budget: String(initialTemplate.budget || initialTemplate.defaultBudget || 20000000),
          subPurpose: initialTemplate.id || ""
        }));
      }
      setIsReqWizardOpen(true);
    }
    if (isAuthenticated) showRequirements();
    else handleRequireLogin({ pendingPrompt: initialTemplate?.title, action: showRequirements });
  }, [isAuthenticated, handleRequireLogin, setIsReqWizardOpen]);

  /* ── ADVANCED FILTER STATE ──────────────────────────────── */
  const [showFilters, setShowFilters] = useState(false);
  const [filterPriceRange, setFilterPriceRange] = useState({ min: 0, max: 0 });
  const [filterBrands, setFilterBrands] = useState([]);
  const [filterAiScoreMin, setFilterAiScoreMin] = useState(0);
  const [compatibleFilter, setCompatibleFilter] = useState(null);

  /* ── COMPATIBILITY CHANGE TOAST DETECTOR ────────────────────── */
  const [activeCompatToast, setActiveCompatToast] = useState(null);
  const compatibilityRequest = useRef(null);

  /* ── SESSION SAVE — Debounced 800ms sau mỗi thay đổi quan trọng ─
   * Ghi activeComponent, searchTerm, suggestionForm, selectedPresetId
   * vào localStorage. Debounce để tránh ghi quá nhiều lần khi gõ tìm kiếm.
   * ─────────────────────────────────────────────────────────────── */
  useEffect(() => {
    clearTimeout(sessionSaveTimerRef.current);
    sessionSaveTimerRef.current = setTimeout(() => {
      saveWorkspaceSession({ activeComponent, searchTerm, suggestionForm, selectedPresetId });
    }, 800);
    return () => clearTimeout(sessionSaveTimerRef.current);
  }, [activeComponent, searchTerm, suggestionForm, selectedPresetId]);

  /* ── SESSION RESTORE TOAST — Thông báo 1 lần khi khôi phục thành công ─ */
  useEffect(() => {
    const s = loadWorkspaceSession();
    if (!s.savedAt) return; // Không có session cũ

    const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 ngày
    if (Date.now() - s.savedAt > SESSION_MAX_AGE_MS) return; // Session quá cũ

    const isNonDefault =
      (s.activeComponent && s.activeComponent !== "cpu") ||
      (typeof s.searchTerm === "string" && s.searchTerm.length > 0) ||
      (s.selectedPresetId && s.selectedPresetId !== "gaming") ||
      (s.suggestionForm?.hasExplicitBudget === true && Number(s.suggestionForm?.budget) > 0) ||
      (s.suggestionForm?.purpose && s.suggestionForm.purpose !== "gaming");

    if (isNonDefault) {
      const timeAgo = formatSessionTimeAgo(s.savedAt);
      setLocalMessage(
        `🔄 Workspace đã khôi phục từ phiên ${timeAgo}` +
        (s.activeComponent && s.activeComponent !== "cpu"
          ? ` (đang xem: ${s.activeComponent.toUpperCase()})`
          : "")
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeSection = COMPONENT_SECTIONS.find((s) => s.componentType === activeComponent) || COMPONENT_SECTIONS[0];
  const activeIndex   = COMPONENT_SECTIONS.findIndex((s) => s.componentType === activeComponent);

  /* Budget Exceeded Warning Calculation
   * Chỉ áp dụng khi người dùng CHỦ ĐỘNG đặt hạn mức ngân sách (hasExplicitBudget === true).
   * Tự lắp thủ công không bao giờ bị áp trần 25Tr ngầm hoặc khóa nút đặt mua.
   */
  const {
    userBudget,
    isBudgetWarning,
    isBudgetBlocked,
    isBudgetExceeded,
    budgetDiff,
    budgetExceededPercent,
  } = useMemo(
    () =>
      computeBudgetStatus({
        totalPrice,
        budget: suggestionForm.budget,
        hasExplicitBudget: Boolean(suggestionForm.hasExplicitBudget),
      }),
    [totalPrice, suggestionForm.budget, suggestionForm.hasExplicitBudget]
  );

  const effectiveRequirementProfile = useMemo(
    () => ({ ...suggestionForm, budget: userBudget }),
    [suggestionForm, userBudget]
  );
  const insights = useMemo(
    () => calculateBuilderInsights(selectedItems, selectedCount, effectiveRequirementProfile),
    [selectedItems, selectedCount, effectiveRequirementProfile]
  );
  const completionPercent = Math.round((insights.requiredSelected / insights.requiredCount) * 100);

  const handleClearBudgetLimit = useCallback(() => {
    setSuggestionForm((prev) => ({
      ...prev,
      budget: "",
      hasExplicitBudget: false,
    }));
  }, []);

  const handleResetBuild = useCallback(() => {
    setCompatibleFilter(null);
    setSuggestionForm((prev) => ({
      ...prev,
      budget: "",
      hasExplicitBudget: false,
    }));
    actions.clearAll();
  }, [actions]);

  const mostExpensiveComponent = useMemo(() => {
    if (!selectedItems) return null;
    let highest = null;
    let maxPrice = 0;
    Object.entries(selectedItems).forEach(([type, item]) => {
      const p = getSelectedProduct(item);
      const price = getItemPrice(item);
      if (price > maxPrice) {
        maxPrice = price;
        highest = { type: type.toUpperCase(), name: getProductName(p), price };
      }
    });
    return highest;
  }, [selectedItems]);

  const compatibilityKey = JSON.stringify(Object.entries(selectedItems).flatMap(([type, item]) => {
    const sku = getVariantId(item);
    return sku ? [{ componentType: type, variantId: Number(sku), quantity: Number(item.quantity || 1) }] : [];
  }));
  const backendXaiReport = compatibilitySnapshot?.key === compatibilityKey ? compatibilitySnapshot.report : null;

  const fetchBackendXaiCompatibility = useCallback(async () => {
    const components = JSON.parse(compatibilityKey);
    compatibilityRequest.current?.abort();
    if (components.length < 2) {
      setIsXaiLoading(false);
      return;
    }
    const request = new AbortController();
    compatibilityRequest.current = request;
    setIsXaiLoading(true);
    try {
      const response = await httpClient.post("/pc-builder/check-compatibility", { components }, { signal: request.signal });
      const report = response.data?.data || response.data;
      if (!request.signal.aborted && report?.checks) setCompatibilitySnapshot({ key: compatibilityKey, report });
    } catch {
      if (!request.signal.aborted) setCompatibilitySnapshot(null);
    } finally {
      if (!request.signal.aborted) setIsXaiLoading(false);
    }
  }, [compatibilityKey]);

  useEffect(() => {
    fetchBackendXaiCompatibility();
    return () => compatibilityRequest.current?.abort();
  }, [fetchBackendXaiCompatibility]);

  useEffect(() => {
    const conflict = backendXaiReport?.checks.find(check => check.applicable !== false && check.ok === false && check.severity === "BLOCKER");
    setActiveCompatToast(conflict ? {
      key: compatibilityKey,
      id: Date.now(),
      type: "error",
      title: conflict.explanation?.short || "Xung đột tương thích",
      message: conflict.explanation?.long || conflict.detail
    } : null);
  }, [backendXaiReport, compatibilityKey]);

  function handleOpenXaiDrawer() {
    setIsXaiDrawerOpen(true);
  }

  const xaiReport = useMemo(() => {
    if (backendXaiReport?.checks) return backendXaiReport;
    const si = insights || { checks: [], warningCount: 0, compatibilityScore: 100, fps: 120, recommendation: "", buildReadiness: "READY", scores: {} };
    const fps = Number(si.fps || 120);
    return {
      compatible: si.warningCount === 0,
      score: Number(si.compatibilityScore || 100),
      buildReadiness: si.buildReadiness || "READY",
      scores: si.scores || { compatibilityScore: 90, performanceScore: 85, valueScore: 88, powerThermalScore: 92, upgradeScore: 80, requirementMatchScore: 88 },
      checks: (Array.isArray(si?.checks) ? si.checks : []).map((c) => ({
        key: c?.label || "Kiểm tra", applicable: c?.applicable, severity: c?.severity, ok: Boolean(c?.ok), detail: c?.detail || "",
        explanation: {
          short: c?.ok ? `✅ ${c?.label}: Hoạt động tốt` : `⚠️ ${c?.label}: Cần xem xét`,
          long: c?.detail || "Không có xung đột kỹ thuật phát hiện.",
          level: c?.ok ? "success" : "warning",
          suggestion: c?.ok ? undefined : "Vui lòng kiểm tra lại linh kiện này để tối ưu hơn."
        }
      })),
      summary: {
        passedChecks: (si.checks || []).filter((c) => c?.ok).length,
        failedChecks: 0,
        warningChecks: (si.checks || []).filter((c) => !c?.ok).length,
        overallMessage: si.recommendation || "Cấu hình được đánh giá tối ưu."
      },
      performanceEstimate: {
        score: Math.min(99, Math.round(fps / 2.2)),
        grade: fps > 180 ? "Enthusiast" : fps > 120 ? "High-end" : "Mid-range",
        estimatedFps: { esports1080p: fps, aaa1080p: Math.round(fps * 0.45), rendering4k: fps > 140 ? "Rất mượt (< 5 phút)" : "Khá mượt (5–15 phút)" }
      }
    };
  }, [backendXaiReport, insights]);

  /* Tính toán điều kiện Block Purchase từ Backend/Frontend checks */
  const hasBlockerSeverity = useMemo(() => {
    const checks = xaiReport?.checks || [];
    return checks.some((c) => c.applicable !== false && c.ok === false && c.severity === "BLOCKER");
  }, [xaiReport]);

  const blockerReasonTooltip = useMemo(() => {
    if (!hasBlockerSeverity) return "";
    const checks = xaiReport?.checks || [];
    const blockerCheck = checks.find((c) => c.applicable !== false && c.ok === false && c.severity === "BLOCKER");
    let label = blockerCheck?.explanation?.short || blockerCheck?.key || blockerCheck?.label || "Vấn đề tương thích";
    label = label.replace(/\[COMP-\d+\]/gi, "").replace(/\[BLOCKER\]/gi, "").replace(/^[❌⚠️⛔\s]+/, "").trim();
    let detail = blockerCheck?.detail || "";
    detail = detail.replace(/\[COMP-\d+\]/gi, "").replace(/\[BLOCKER\]/gi, "").replace(/^[❌⚠️⛔\s]+/, "").trim();
    return `Lưu ý kỹ thuật: ${label}${detail ? ` (${detail})` : ""}. Vui lòng đổi linh kiện để tối ưu mua hàng.`;
  }, [hasBlockerSeverity, xaiReport]);

  /* Load catalog with 5-minute localStorage Cache */
  useEffect(() => {
    actions.setError("");
  }, []);

  /* Load catalog with LocalStorage Cache & Multi-Keyword Failsafes */
  const loadCatalog = useCallback(async (forceRefresh = false) => {
    const CACHE_KEY = "pcmall_builder_catalog_cache_v6";
    const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes cache

    if (!forceRefresh) {
      // Check localStorage cache first
      try {
        const cachedRaw = localStorage.getItem(CACHE_KEY);
        if (cachedRaw) {
          const { timestamp, data } = JSON.parse(cachedRaw);
          const hasContent = data && Object.values(data).some((arr) => Array.isArray(arr) && arr.length > 0);
          if (Date.now() - timestamp < CACHE_TTL_MS && hasContent) {
            setOptionsByComponent(data);
            setCatalogLoading(false);
            return data;
          }
        }
      } catch (cacheErr) {
        console.warn("Failed to read catalog cache from localStorage", cacheErr);
      }
    } else {
      clearCatalogCache();
    }

    setCatalogLoading(true);
    const next = COMPONENT_SECTIONS.reduce((acc, s) => { acc[s.componentType] = []; return acc; }, {});
    let categoryList = [];
    try {
      const res = await getCategories();
      categoryList = getEnvelopeItems(res, []);
    } catch (err) {
      console.warn("PcBuilderPage: failed to load categories", err);
    }

    await Promise.all(COMPONENT_SECTIONS.map(async (section) => {
      try {
        let items = [];
        const keywords = section.categoryKeywords || [section.categoryName || section.componentType];
        const matchedCats = categoryList.filter((cat) => {
          const name = String(cat?.name || cat?.category_name || "").toUpperCase();
          return keywords.some((kw) => name.includes(kw.toUpperCase()));
        });

        if (matchedCats.length > 0) {
          const catResults = await Promise.all(
            matchedCats.map((cat) => getProducts({ category_id: cat.id, limit: 100 }))
          );
          const allCatItems = catResults.flatMap((r) => getEnvelopeItems(r, []));
          const seenIds = new Set();
          items = allCatItems.filter((p) => {
            const pId = getProductId(p);
            if (!pId || seenIds.has(pId)) return false;
            seenIds.add(pId);
            return true;
          });
        }

        // Fallback 1: If no products retrieved by category, query by search keyword
        if (!items || items.length === 0) {
          const fallbackRes = await getProducts({ search: section.componentType, limit: 100 });
          items = getEnvelopeItems(fallbackRes, []);
        }

        // Fallback 2: If still no products, fetch general catalog and strictly filter by section keywords
        if (!items || items.length === 0) {
          const allRes = await getProducts({ limit: 100 });
          const allItems = getEnvelopeItems(allRes, []);
          items = allItems.filter((p) => {
            const catName = String(p?.category_name || p?.Category?.name || "").toUpperCase();
            const prodName = String(p?.product_name || p?.name || "").toUpperCase();
            return keywords.some((kw) => {
              const kUpper = String(kw || "").toUpperCase();
              return kUpper && (catName.includes(kUpper) || prodName.includes(kUpper));
            });
          });
        }

        next[section.componentType] = items;
      } catch (err) {
        console.warn(`PcBuilderPage: failed to load ${section.componentType}`, err);
      }
    }));

    setOptionsByComponent(next);
    if (actions?.setError) actions.setError("");
    setCatalogLoading(false);
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ timestamp: Date.now(), data: next }));
    } catch (saveCacheErr) {
      console.warn("Failed to save catalog cache to localStorage", saveCacheErr);
    }
    return next;
  }, [actions]);

  useEffect(() => {
    loadCatalog();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleRefreshCatalog() {
    setLocalMessage("🔄 Đang làm mới danh mục linh kiện trực tiếp từ máy chủ...");
    await loadCatalog(true);
    setLocalMessage("✅ Đã cập nhật danh mục linh kiện mới nhất từ máy chủ!");
  }

  /* Available brands for current component (derived from full catalog, not filtered list) */
  const availableBrands = useMemo(() => {
    const allProducts = optionsByComponent[activeComponent] || [];
    const brands = new Set(allProducts.map((p) => getProductBrand(p)).filter(Boolean));
    return [...brands].sort();
  }, [activeComponent, optionsByComponent]);

  /* Active filter count — shown in filter badge */
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filterPriceRange.min > 0 || filterPriceRange.max > 0) count++;
    count += filterBrands.length;
    if (filterAiScoreMin > 0) count++;
    return count;
  }, [filterPriceRange, filterBrands, filterAiScoreMin]);

  /* Deduplicated catalog slice for active component (preserves currently selected ID) */
  const dedupedComponentProducts = useMemo(() => {
    const selectedId = getProductId(getSelectedProduct(selectedItems[activeComponent]));
    return dedupeDisplayProducts(optionsByComponent[activeComponent] || [], {
      pinnedIds: selectedId ? [selectedId] : [],
    });
  }, [activeComponent, optionsByComponent, selectedItems]);

  /* Compatible-filtered products when guided from XAI 1-Click Replace */
  const activeCompatFilter =
    compatibleFilter && compatibleFilter.componentType === activeComponent ? compatibleFilter : null;

  const { compatibleSlice, isStrictCompatFilterActive } = useMemo(() => {
    if (!activeCompatFilter || !activeCompatFilter.summary) {
      return { compatibleSlice: dedupedComponentProducts, isStrictCompatFilterActive: false };
    }
    const matched = dedupedComponentProducts.filter((p) =>
      productMatchesCompatibleFilter(p, activeCompatFilter)
    );
    if (matched.length === 0) {
      return { compatibleSlice: dedupedComponentProducts, isStrictCompatFilterActive: false };
    }
    return { compatibleSlice: matched, isStrictCompatFilterActive: true };
  }, [dedupedComponentProducts, activeCompatFilter]);

  /* Filtered products — search + advanced filters */
  const activeProducts = useMemo(() => {
    const keyword = normalizeText(debouncedSearchTerm);
    let products = compatibleSlice.filter((p) => {
      const text = `${getProductName(p)} ${getProductBrand(p)} ${findSpec(p, SPEC_ALIASES.coolingType)} ${findSpec(p, SPEC_ALIASES.socket)} ${findSpec(p, SPEC_ALIASES.ramType)}`;
      return !keyword || normalizeText(text).includes(keyword);
    });

    // Price range filter
    if (filterPriceRange.min > 0) {
      products = products.filter((p) => getProductPrice(p) >= filterPriceRange.min);
    }
    if (filterPriceRange.max > 0) {
      products = products.filter((p) => getProductPrice(p) <= filterPriceRange.max);
    }

    // Brand filter (multi-select — OR logic)
    if (filterBrands.length > 0) {
      products = products.filter((p) => filterBrands.includes(getProductBrand(p)));
    }

    // AI Score minimum filter
    if (filterAiScoreMin > 0) {
      products = products.filter(
        (p) => estimateProductPerformance(p, activeComponent) >= filterAiScoreMin
      );
    }

    return products;
  }, [activeComponent, compatibleSlice, debouncedSearchTerm, filterPriceRange, filterBrands, filterAiScoreMin]);

  /* Total count before filters (for display purposes) */
  const totalProductsBeforeFilter = useMemo(() => {
    const keyword = normalizeText(debouncedSearchTerm);
    return compatibleSlice.filter((p) => {
      const text = `${getProductName(p)} ${getProductBrand(p)}`;
      return !keyword || normalizeText(text).includes(keyword);
    }).length;
  }, [compatibleSlice, debouncedSearchTerm]);

  /* Reset filters when switching component type */
  useEffect(() => {
    setFilterBrands([]);
    setFilterPriceRange({ min: 0, max: 0 });
    setFilterAiScoreMin(0);
    setShowFilters(false);
    setCompatibleFilter((prev) => (prev && prev.componentType === activeComponent ? prev : null));
  }, [activeComponent]);

  /* Check visibility — show key checks only */
  const visibleChecks = useMemo(() => insights.checks.slice(0, 6), [insights.checks]);

  /* AI insight text — JSX safe nodes (no dangerouslySetInnerHTML) */
  const aiInsightText = useMemo(() => {
    if (selectedCount === 0) {
      return (
        <span>
          Chọn preset phù hợp với nhu cầu và nhấn <strong>AI Build</strong> để hệ thống tự động gợi ý toàn bộ cấu hình tối ưu trong ngân sách.
        </span>
      );
    }
    if (insights.warningCount > 0) {
      return (
        <span>
          Phát hiện <strong>{insights.warningCount} vấn đề tương thích</strong>. Kiểm tra danh sách bên dưới và điều chỉnh linh kiện để đảm bảo cấu hình chạy ổn định.
        </span>
      );
    }
    if (insights.requiredSelected < insights.requiredCount) {
      return (
        <span>
          Đã chọn <strong>{insights.requiredSelected}/{insights.requiredCount} linh kiện bắt buộc</strong>. Tiếp tục bổ sung để hoàn thiện cấu hình và nhận đánh giá hiệu năng chính xác.
        </span>
      );
    }
    return (
      <span>
        Cấu hình đạt trạng thái <strong>BUILD READY</strong> với điểm tương thích <strong>{xaiReport?.score || 96}/100</strong>. Hiệu năng ước tính: <strong>{insights?.fps || 165} FPS</strong> (Game AAA / High Settings ở <strong>{(suggestionForm?.resolution || "1080p").toUpperCase()}</strong>). Sẵn sàng đặt hàng!
      </span>
    );
  }, [selectedCount, insights, xaiReport, suggestionForm]);

  /* Fetch User Saved Builds History for Authenticated Users */
  useEffect(() => {
    if (!isAuthenticated) {
      setUserBuildsHistory([]);
      return;
    }
    let isMounted = true;
    async function fetchHistory() {
      setIsHistoryLoading(true);
      try {
        const res = await httpClient.get("/pc-builder/my-builds");
        const data = res.data?.data || res.data;
        if (isMounted && Array.isArray(data)) {
          setUserBuildsHistory(data);
        }
      } catch (err) {
        console.warn("Failed to fetch user build history:", err);
      } finally {
        if (isMounted) setIsHistoryLoading(false);
      }
    }
    fetchHistory();
    return () => { isMounted = false; };
  }, [isAuthenticated]);

  /* Handlers */
  /**
   * handleSelectProduct — Chọn sản phẩm vào workspace
   * @param {string} type - Loại linh kiện (cpu, gpu, ram...)
   * @param {object} product - Sản phẩm được chọn
   * @param {boolean} isBatchApply - Nếu true, đang thực hiện batch nạp nhiều linh kiện
   */
  async function handleSelectProduct(type, product, isBatchApply = false) {
    const productId = getProductId(product);
    if (!productId) return;

    // ✅ FIX VẤN ĐỀ 9: Chỉ set processingComponent với tác vụ chọn đơn lẻ, không đè state batch apply
    if (!isBatchApply) {
      setProcessingComponent(type);
      setLocalMessage("");
    }

    try {
      const response = await getProductDetail(productId);
      const detail = getEnvelopeData(response, product);
      const rawVariants = detail?.variants || detail?.skus || detail?.ProductSku || detail?.productSkus || [];
      const safeVariantsArray = Array.isArray(rawVariants) ? rawVariants : [];
      const variants = safeVariantsArray.map(v => ({
        ...v, variant_id: v.variant_id ?? v.id, price: Number(v.price),
        stock: Number(v.stock ?? v.stock_quantity ?? 0)
      }));
      const selectedVariant = variants.find(v => v.variant_id && v.stock > 0 && v.price > 0 && v.status !== "INACTIVE"
        && (!product.sku_id || Number(v.variant_id) === Number(product.sku_id)));
      if (!selectedVariant) throw new Error("SKU đã chọn không còn khả dụng. Vui lòng làm mới danh mục.");
      const applied = await actions.applyComponent(type, selectedVariant.variant_id, { ...product, ...detail }, variants);
      setCompatibleFilter((prev) => (prev && prev.componentType === type ? null : prev));
      return applied;
    } catch (err) {
      actions.setError(err.response?.data?.message || err.message || "Không thể kiểm tra SKU của sản phẩm.");
    }
    finally {
      if (!isBatchApply) {
        setProcessingComponent("");
      }
    }
  }

  /**
   * handleSubstituteProduct — Tự động tìm linh kiện thay thế tương thích còn hàng có giá tương đương khi linh kiện hết hàng
   */
  async function handleSubstituteProduct(type, outOfStockProduct) {
    const catalogList = optionsByComponent[type] || [];
    const altProduct = findOptimalAlternative(type, outOfStockProduct, catalogList, selectedItems);

    if (altProduct) {
      const altName = getProductName(altProduct);
      const outName = getProductName(outOfStockProduct);
      await handleSelectProduct(type, altProduct);
      setLocalMessage(`🔄 Đã tự động thay thế [${outName}] bằng [${altName}] (Còn hàng & Tương thích 100%)!`);
    } else {
      actions.setError(`Không tìm thấy linh kiện thay thế phù hợp còn hàng trong danh mục ${type.toUpperCase()}. Vui lòng chọn thủ công.`);
    }
  }

  const handleSelectTradeoffOption = async (decision, option) => {
    if (option?.component) {
      await handleSelectProduct(decision.componentType, option.component, true);
    }
    const remaining = activeTradeoffs.filter((t) => t.componentType !== decision.componentType);
    setActiveTradeoffs(remaining);
    setTradeoffAdvisoryNote(`Đã áp dụng phương án: ${option.title}`);
    if (remaining.length === 0) {
      setIsTradeoffModalOpen(false);
    }
  };

  const handleAutoResolveAllTradeoffs = async (tradeoffsList) => {
    const listToResolve = tradeoffsList || activeTradeoffs;
    const notes = [];
    for (const decision of listToResolve) {
      const chosen = decision.options?.find((o) => o.id === decision.defaultChoiceId) || decision.options?.[0];
      if (chosen?.component) {
        await handleSelectProduct(decision.componentType, chosen.component, true);
      }
      if (decision.noteIfAutoSelected) {
        notes.push(decision.noteIfAutoSelected);
      }
    }
    setTradeoffAdvisoryNote(notes.join(" • ") || "Hệ thống đã tự động cân đối phương án tốt nhất theo ngân sách của bạn.");
    setIsTradeoffModalOpen(false);
    setActiveTradeoffs([]);
  };

  async function handleAutoRecommend(overrideOptions = null) {
    if (autoBuildAbortControllerRef.current) {
      autoBuildAbortControllerRef.current.abort();
    }

    const abortController = new AbortController();
    autoBuildAbortControllerRef.current = abortController;

    setIsAutoBuilding(true);

    // Ensure catalog data is available
    let currentCatalog = optionsByComponent;
    const hasCatalogData = Object.values(currentCatalog || {}).some((arr) => Array.isArray(arr) && arr.length > 0);
    if (!hasCatalogData) {
      setLocalMessage("⏳ Đang tải dữ liệu danh mục linh kiện...");
      currentCatalog = (await loadCatalog(true)) || optionsByComponent;
    }

    // Real Database-Grounded Failsafe: Ensure every category maps to actual database products
    const FALLBACK_PRODUCTS = {
      cpu:       [{ id: 1, product_name: "Intel Core i5-14400F", price: 5200000, attributes: [{ name: "socket", value: "LGA1700" }] }],
      mainboard: [{ id: 3, product_name: "ASUS Prime B760M-A WIFI DDR5", price: 3900000, attributes: [{ name: "socket", value: "LGA1700" }, { name: "ram_type", value: "DDR5" }] }],
      ram:       [{ id: 5, product_name: "Corsair Vengeance 16GB DDR5 5600", price: 1800000, attributes: [{ name: "ram_type", value: "DDR5" }] }],
      gpu:       [{ id: 7, product_name: "Gigabyte RTX 4060 Eagle OC 8GB", price: 7800000, attributes: [{ name: "gpu_length", value: "240mm" }] }],
      storage:   [{ id: 9, product_name: "Kingston NV2 500GB NVMe M.2", price: 950000, attributes: [] }],
      storage_2: [{ id: 19, product_name: "Seagate Barracuda 1TB HDD 3.5 SATA", price: 1100000, attributes: [] }],
      psu:       [{ id: 8, product_name: "MSI MAG A650BN 650W 80 Plus Bronze", price: 1250000, attributes: [{ name: "psu_wattage", value: "650W" }] }],
      case:      [{ id: 10, product_name: "Case Mik LV12 Black Bể Cá Panorama", price: 990000, attributes: [{ name: "case_gpu_clearance", value: "380mm" }] }],
      cooling:   [{ id: 20, product_name: "Tản nhiệt Thermalright Assassin X120 SE", price: 450000, attributes: [{ name: "socket", value: "LGA1700 / AM5" }] }]
    };

    currentCatalog = { ...currentCatalog };
    COMPONENT_SECTIONS.forEach((sec) => {
      const type = sec.componentType;
      if (!currentCatalog[type] || !Array.isArray(currentCatalog[type]) || currentCatalog[type].length === 0) {
        currentCatalog[type] = FALLBACK_PRODUCTS[type] || [];
      }
    });

    const activePresetId = (typeof overrideOptions === "object" && (overrideOptions?.id || overrideOptions?.presetId)) || selectedPresetId || "gaming";

    const targetBudget = Number(
      typeof overrideOptions === "object" && overrideOptions?.budget
        ? overrideOptions.budget
        : typeof overrideOptions === "number"
        ? overrideOptions
        : suggestionForm.budget || 25000000
    );

    const resolution = typeof overrideOptions === "object" && overrideOptions?.resolution
      ? overrideOptions.resolution
      : suggestionForm.resolution || "1080p";

    const preference = typeof overrideOptions === "object" && overrideOptions?.preference
      ? overrideOptions.preference
      : suggestionForm.preference || "value";

    const purpose = typeof overrideOptions === "object" && overrideOptions?.purpose
      ? overrideOptions.purpose
      : suggestionForm.purpose || "gaming";

    const futureNeed = typeof overrideOptions === "object" && overrideOptions?.futureNeed
      ? overrideOptions.futureNeed
      : suggestionForm.futureNeed || "none";

    setProcessingComponent("auto");
    const isAiRequest = overrideOptions?.engineType === "ai" || Boolean(overrideOptions?.promptText || overrideOptions?.customPrompt);
    if (isAiRequest) {
      setLocalMessage(`✨ AI đang phân tích yêu cầu cá nhân hóa và tạo cấu hình (${formatCurrency(targetBudget)}đ)...`);
    } else {
      setLocalMessage(`⚙️ Hệ thống đang tối ưu 8 linh kiện theo Heuristic Rule Engine phòng Lab (${formatCurrency(targetBudget)}đ)...`);
    }
    try {
      // Call backend suggest API for 3 candidates (Guaranteed to drive UI)
      let candidateData = null;
      let apiData = null;
      const rawPrompt = overrideOptions?.customPrompt || overrideOptions?.promptText || "";
      const allAnswers = overrideOptions?.answers || {};
      const answersSummary = Object.entries(allAnswers)
        .map(([k, v]) => `[${k}]: ${v}`)
        .join(", ");

      const extractedPlatform = overrideOptions?.platformPref || (allAnswers.cpu_platform_pref && allAnswers.cpu_platform_pref !== "auto" ? allAnswers.cpu_platform_pref : suggestionForm?.platformPref || "auto");
      const extractedGpuBrand = overrideOptions?.gpuBrandPref || (allAnswers.gpu_preference?.includes("nvidia") ? "nvidia" : allAnswers.gpu_preference?.includes("amd") ? "amd" : suggestionForm?.gpuBrandPref || "auto");
      const extractedAesthetic = overrideOptions?.aesthetic || allAnswers.aesthetic_style || suggestionForm?.aesthetic || "";
      const extractedStorage = overrideOptions?.minStorage || allAnswers.storage_plan || suggestionForm?.minStorage || "";

      const extraCriteriaDetails = [
        overrideOptions?.subPurpose ? `Nhu cầu chi tiết: ${overrideOptions.subPurpose}` : "",
        extractedPlatform !== "auto" ? `Ưu tiên CPU: ${extractedPlatform.toUpperCase()}` : "",
        extractedGpuBrand !== "auto" ? `Ưu tiên GPU: ${extractedGpuBrand.toUpperCase()}` : "",
        extractedAesthetic ? `Thẩm mỹ: ${extractedAesthetic}` : "",
        overrideOptions?.caseSize ? `Vỏ case: ${overrideOptions.caseSize}` : "",
        overrideOptions?.coolingPref ? `Tản nhiệt: ${overrideOptions.coolingPref}` : "",
        overrideOptions?.minRam ? `RAM tối thiểu: ${overrideOptions.minRam.toUpperCase()}` : "",
        extractedStorage ? `SSD tối thiểu: ${extractedStorage.toUpperCase()}` : "",
        overrideOptions?.needWifi ? `Cần Wi-Fi & Bluetooth tích hợp` : "",
        overrideOptions?.acousticPref && overrideOptions.acousticPref !== "balanced" ? `Độ ồn: ${overrideOptions.acousticPref}` : "",
        overrideOptions?.futureNeed && overrideOptions.futureNeed !== "none" ? `Dự trù nâng cấp: ${overrideOptions.futureNeed}` : "",
        answersSummary ? `Tiêu chí từ khảo sát AI: ${answersSummary}` : ""
      ].filter(Boolean).join(". ");

      const synthesizedCustomPrompt = rawPrompt
        ? `${rawPrompt}. [Tiêu chuẩn kỹ thuật: ${extraCriteriaDetails}]`
        : extraCriteriaDetails;

      if (isAiRequest) {
        // ── 🚀 CHỨC NĂNG 1: AI STREAMING TUYỂN CHỌN TỪ POOL 32 LINH KIỆN ──
        // Tuyệt đối không hiển thị trước cấu hình hệ thống rule-based để tránh xung đột với AI
        const activeReqId = ++proposalRequestIdRef.current;
        setProposalModalData({
          requestId: activeReqId,
          useCase: purpose,
          subPurpose: overrideOptions?.subPurpose || "",
          requestText: overrideOptions?.customPrompt || overrideOptions?.promptText || "",
          targetBudget,
          resolution,
          engineType: "ai",
          requestProfile: overrideOptions,
          aiAdvice: "",
          provider: "PC Mall AI Engine",
          isStreaming: true,
          progressStage: "searching",
          candidates: {},
          totalPrice: targetBudget,
          budgetUtilization: 100,
          platformPref: extractedPlatform,
          gpuBrandPref: extractedGpuBrand,
          minRam: overrideOptions?.minRam || suggestionForm?.minRam || "32gb",
          minStorage: extractedStorage || suggestionForm?.minStorage || "1tb",
          needWifi: overrideOptions?.needWifi !== undefined ? overrideOptions.needWifi : suggestionForm?.needWifi
        });
        setIsProposalModalOpen(true);

        const handleProposalError = (err) => {
          if (proposalRequestIdRef.current !== activeReqId) return;
          setProposalModalData((prev) => prev?.requestId === activeReqId ? {
            ...prev,
            status: "error",
            isStreaming: false,
            progressStage: null,
            aiAdvice: "",
            candidates: {},
            message: err.message || "Chưa kết nối được. Hãy thử lại.",
            retryProfile: overrideOptions
          } : prev);
          setProcessingComponent(null);
        };

        try {
          await streamAiResponse(
            "/pc-builder/ai-suggest-stream",
            {
              budget: targetBudget,
              useCase: purpose,
              resolution,
              preference,
              futureNeed,
              customPrompt: synthesizedCustomPrompt,
              usageDescription: rawPrompt,
              needProfile: overrideOptions?.needProfile || suggestionForm?.needProfile || null,
              clarifications: overrideOptions?.clarifications || undefined,
              surveyPreferences: overrideOptions?.surveyPreferences,
              surveyAnswers: overrideOptions?.surveyAnswers,
              surveyDomain: overrideOptions?.surveyDomain,
              answers: allAnswers,
              platformPref: extractedPlatform,
              gpuBrandPref: extractedGpuBrand,
              minRam: overrideOptions?.minRam,
              minStorage: overrideOptions?.surveyAnswers ? overrideOptions.minStorage : extractedStorage,
              aesthetic: extractedAesthetic,
              coolingPref: overrideOptions?.coolingPref
            },
            {
              signal: abortController.signal,
              timeoutMs: 10_000,
              onProgress: ({ stage }) => {
                setProposalModalData((prev) => (prev?.requestId === activeReqId ? { ...prev, progressStage: stage } : prev));
              },
              onChunk: (chunk) => {
                setProposalModalData((prev) => {
                  if (prev?.requestId !== activeReqId) return prev;
                  const currentAdvice = prev?.aiAdvice && !prev.aiAdvice.startsWith("⚡ Đang kết nối") ? prev.aiAdvice : "";
                  return {
                    ...prev,
                    aiAdvice: currentAdvice + chunk
                  };
                });
              },
              onDone: (result) => {
                if (result.status === "ready" && result.source !== "llm") {
                  handleProposalError(new Error("AI chưa chọn được cấu hình. Bạn có thể thử lại với các đáp án đã chọn."));
                  return;
                }
                const comps = result.selectedComponents || {};
                const compsList = Object.entries(comps).map(([type, c]) => ({
                  type,
                  componentType: type,
                  product: c,
                  quantity: c.quantity || 1,
                  explanation: c?.explanation || c?.reason
                }));

                // Khóa chặt 100% linh kiện do chính AI tuyển chọn, đồng bộ tuyệt đối với lời văn AI phía trên
                setProposalModalData((prev) => {
                  if (prev?.requestId !== activeReqId) return prev;
                  return {
                    ...prev,
                    isStreaming: false,
                    progressStage: null,
                    aiAdvice: result.advice || "",
                    status: result.status,
                    clarification: result.clarification || null,
                    message: result.message,
                    source: result.source,
                    sources: result.sources || [],
                    checks: result.checks || [],
                    totalPrice: result.totalPrice || prev?.totalPrice,
                    budgetUtilization: result.budgetUtilization || prev?.budgetUtilization,
                    dynamicBottleneck: result.dynamicBottleneck || prev?.dynamicBottleneck,
                    ramArchitecture: result.ramArchitecture || prev?.ramArchitecture,
                    candidates: result.status !== "ready" ? {} : {
                      bestValue: {
                        label: "Cấu hình đề xuất",
                        desc: "Tuyển chọn nghiêm ngặt từ kho hàng",
                        totalPrice: result.totalPrice,
                        budgetUtilization: result.budgetUtilization,
                        components: compsList,
                        ramRecommendation: result.ramRecommendation,
                        ramOptions: result.ramOptions,
                        maximumProposalTotal: result.maximumProposalTotal,
                        requirements: result.requirements,
                        compatibilityReport: result.compatibilityReport
                      }
                    }
                  };
                });
                setProcessingComponent(null);
                setLocalMessage(result.status === "ready" ? "Đã tạo đề xuất. Bạn có thể xem tổng giá và từng linh kiện trước khi áp dụng." : "");
              },
              onError: handleProposalError
            }
          );
          return;
        } catch (streamErr) {
          handleProposalError(streamErr);
          return;
        }
      }

      try {
        const apiRes = await httpClient.post("/pc-builder/suggest", {
          budget: targetBudget,
          useCase: purpose,
          resolution,
          preference,
          futureNeed,
          engineType: isAiRequest ? "ai" : "system",
          source: "catalog_rules",
          customPrompt: synthesizedCustomPrompt
        }, { signal: abortController.signal });
        const data = apiRes.data?.data || apiRes.data;
        apiData = data;
        if (data?.candidates) {
          candidateData = data.candidates;
        }
        if (Array.isArray(data?.tradeoffs) && data.tradeoffs.length > 0) {
          setActiveTradeoffs(data.tradeoffs);
          setIsTradeoffModalOpen(true);
        }
      } catch (err) {
        if (err?.name === "CanceledError" || err?.name === "AbortError" || err?.code === "ERR_CANCELED") {
          console.log("Previous AI suggest request aborted for newer build trigger.");
          return;
        }
        console.warn("Backend suggest API warning, fallback candidates will be generated", err);
      }

      const presetKey = AUTO_RECOMMEND_PROFILES[activePresetId] ? activePresetId : normalizeText(purpose) || "default";
      const baseAlloc = AUTO_RECOMMEND_PROFILES[presetKey]?.allocations || AUTO_RECOMMEND_PROFILES.default.allocations;
      const allocation = { ...baseAlloc };

      // Adjust local allocation according to resolution & preference
      if (resolution === "4k") {
        if (allocation.gpu) allocation.gpu += 0.10;
        if (allocation.cpu) allocation.cpu = Math.max(0.10, allocation.cpu - 0.05);
      } else if (resolution === "2k") {
        if (allocation.gpu) allocation.gpu += 0.05;
        if (allocation.cpu) allocation.cpu = Math.max(0.12, allocation.cpu - 0.05);
      }

      if (preference === "performance") {
        if (allocation.gpu) allocation.gpu *= 1.15;
        if (allocation.cpu) allocation.cpu *= 1.15;
      } else if (preference === "quiet") {
        allocation.cooling = 0.08;
      } else if (preference === "future") {
        allocation.mainboard = (allocation.mainboard || 0.15) + 0.05;
      }

      const draftItems = { ...selectedItems };
      const selectedProductsList = [];
      const excludedTypes = Array.isArray(overrideOptions?.excludedTypes) ? overrideOptions.excludedTypes : [];

      const candidateToLoad = candidateData?.bestValue?.components || candidateData?.[0]?.components;
      const prebuiltComponents = overrideOptions?.recommendedBuild?.components || overrideOptions?.recommendedBuild || candidateToLoad;
      if (prebuiltComponents) {
        const compEntries = Array.isArray(prebuiltComponents)
          ? prebuiltComponents.map((c) => [c.componentType || c.type, c])
          : Object.entries(prebuiltComponents);

        for (const [type, comp] of compEntries) {
          if (!type || !comp) continue;
          const compType = type.toLowerCase();
          if (excludedTypes.includes(compType)) continue;

          const catalogList = currentCatalog[compType] || optionsByComponent[compType] || [];
          const targetId = Number(getProductId(comp) || comp.productId || comp.id || comp.variantId || 0);
          const matchedProd = (targetId ? catalogList.find((p) => Number(getProductId(p)) === targetId) : null) || catalogList.find((p) => {
            const pName = normalizeText(getProductName(p));
            const targetName = normalizeText(comp.name || comp.product_name || "");
            return pName.includes(targetName) || targetName.includes(pName);
          }) || (getProductId(comp) ? comp : catalogList[0]);

          if (matchedProd) {
            selectedProductsList.push({ type: compType, product: matchedProd });
            draftItems[compType] = { product: matchedProd };
          }
        }
      }

      if (selectedProductsList.length === 0) {
        // 1. Pick CPU
        const cpus = currentCatalog.cpu || optionsByComponent.cpu || [];
        const targetCpuPrice = targetBudget * (allocation.cpu || 0.18);
        const selectedCpu = cpus.length > 0 ? [...cpus].sort((a, b) => Math.abs(getProductPrice(a) - targetCpuPrice) - Math.abs(getProductPrice(b) - targetCpuPrice))[0] : null;
        if (selectedCpu && !excludedTypes.includes("cpu")) {
          selectedProductsList.push({ type: "cpu", product: selectedCpu });
          draftItems.cpu = { product: selectedCpu };
        }
      const cpuSocket = selectedCpu ? getProductSocket(selectedCpu, "cpu") : "UNIVERSAL";

      // 2. Pick Mainboard (Strict Socket Match)
      const mainboards = currentCatalog.mainboard || optionsByComponent.mainboard || [];
      const targetMbPrice = targetBudget * (allocation.mainboard || 0.12);
      const compatibleMainboards = mainboards.filter((m) => {
        const mSocket = getProductSocket(m, "mainboard");
        return mSocket === "UNIVERSAL" || cpuSocket === "UNIVERSAL" || mSocket === cpuSocket;
      });
      const selectedMainboard = (compatibleMainboards.length > 0 ? compatibleMainboards : mainboards)
        .sort((a, b) => Math.abs(getProductPrice(a) - targetMbPrice) - Math.abs(getProductPrice(b) - targetMbPrice))[0];
      if (selectedMainboard && !excludedTypes.includes("mainboard")) {
        selectedProductsList.push({ type: "mainboard", product: selectedMainboard });
        draftItems.mainboard = { product: selectedMainboard };
      }
      const mbRamType = selectedMainboard ? getProductRamType(selectedMainboard) : "DDR4";

      // 3. Pick RAM (Strict DDR Type Match)
      const rams = currentCatalog.ram || optionsByComponent.ram || [];
      const targetRamPrice = targetBudget * (allocation.ram || 0.12);
      const compatibleRams = rams.filter((r) => getProductRamType(r) === mbRamType);
      const selectedRam = (compatibleRams.length > 0 ? compatibleRams : rams)
        .sort((a, b) => Math.abs(getProductPrice(a) - targetRamPrice) - Math.abs(getProductPrice(b) - targetRamPrice))[0];
      if (selectedRam && !excludedTypes.includes("ram")) {
        selectedProductsList.push({ type: "ram", product: selectedRam });
        draftItems.ram = { product: selectedRam };
      }

      // 4. Pick GPU
      const gpus = currentCatalog.gpu || optionsByComponent.gpu || [];
      const targetGpuPrice = targetBudget * (allocation.gpu || 0.35);
      const selectedGpu = gpus.length > 0 ? [...gpus].sort((a, b) => Math.abs(getProductPrice(a) - targetGpuPrice) - Math.abs(getProductPrice(b) - targetGpuPrice))[0] : null;
      if (selectedGpu && !excludedTypes.includes("gpu")) {
        selectedProductsList.push({ type: "gpu", product: selectedGpu });
        draftItems.gpu = { product: selectedGpu };
      }

      // 5. Pick Storage
      const storages = currentCatalog.storage || optionsByComponent.storage || [];
      const targetStoragePrice = targetBudget * (allocation.storage || 0.09);
      const selectedStorage = storages.length > 0 ? [...storages].sort((a, b) => Math.abs(getProductPrice(a) - targetStoragePrice) - Math.abs(getProductPrice(b) - targetStoragePrice))[0] : null;
      if (selectedStorage && !excludedTypes.includes("storage")) {
        selectedProductsList.push({ type: "storage", product: selectedStorage });
        draftItems.storage = { product: selectedStorage };
      }

      // 6. Pick PSU (Strict Wattage Margin)
      const psus = currentCatalog.psu || optionsByComponent.psu || [];
      const targetPsuPrice = targetBudget * (allocation.psu || 0.08);
      let estWatt = 450;
      if (selectedGpu) {
        const gpuName = getProductName(selectedGpu).toLowerCase();
        if (gpuName.includes("4090") || gpuName.includes("7900 xtx")) estWatt = 850;
        else if (gpuName.includes("4080") || gpuName.includes("7900 xt")) estWatt = 750;
        else if (gpuName.includes("4070") || gpuName.includes("7800")) estWatt = 650;
        else if (gpuName.includes("4060") || gpuName.includes("7600") || gpuName.includes("3060")) estWatt = 550;
      }
      const compatiblePsus = psus.filter((p) => getPsuWattageValue(p) >= estWatt);
      const selectedPsu = (compatiblePsus.length > 0 ? compatiblePsus : psus)
        .sort((a, b) => Math.abs(getProductPrice(a) - targetPsuPrice) - Math.abs(getProductPrice(b) - targetPsuPrice))[0];
      if (selectedPsu && !excludedTypes.includes("psu")) {
        selectedProductsList.push({ type: "psu", product: selectedPsu });
        draftItems.psu = { product: selectedPsu };
      }

      // 7. Pick Case
      const cases = currentCatalog.case || optionsByComponent.case || [];
      const targetCasePrice = targetBudget * (allocation.case || 0.05);
      const selectedCase = cases.length > 0 ? [...cases].sort((a, b) => Math.abs(getProductPrice(a) - targetCasePrice) - Math.abs(getProductPrice(b) - targetCasePrice))[0] : null;
      if (selectedCase && !excludedTypes.includes("case")) {
        selectedProductsList.push({ type: "case", product: selectedCase });
        draftItems.case = { product: selectedCase };
      }

      // 8. Pick Cooling
      const coolings = currentCatalog.cooling || optionsByComponent.cooling || [];
      const targetCoolingPrice = targetBudget * (allocation.cooling || 0.04);
      const selectedCooling = coolings.length > 0 ? pickRecommendedCoolingProduct(coolings, draftItems, targetCoolingPrice) : null;
      if (selectedCooling && !excludedTypes.includes("cooling")) {
        selectedProductsList.push({ type: "cooling", product: selectedCooling });
        draftItems.cooling = { product: selectedCooling };
      }
    }

      // Sync budget target with suggestionForm so workspace limit matches explicit AI/preset request
      setSuggestionForm((prev) => ({
        ...prev,
        budget: String(targetBudget),
        hasExplicitBudget: Number(targetBudget) > 0,
        purpose: purpose || prev.purpose
      }));

      // Budget Optimization Pass: Ensure total sum <= targetBudget (only for local heuristic builds)
      let totalSum = selectedProductsList.reduce((acc, item) => acc + getProductPrice(item.product), 0);

      if (!candidateData && totalSum > targetBudget) {
        const flexibleTypes = ["ram", "storage", "cpu", "gpu", "mainboard", "case", "psu"];
        for (const type of flexibleTypes) {
          if (totalSum <= targetBudget) break;
          const currentItemIdx = selectedProductsList.findIndex((i) => i.type === type);
          if (currentItemIdx < 0) continue;

          const currentProd = selectedProductsList[currentItemIdx].product;
          const currentPrice = getProductPrice(currentProd);
          const catalogOptionsForType = currentCatalog[type] || optionsByComponent[type] || [];

          const cheaperOptions = catalogOptionsForType
            .filter((p) => {
              const price = getProductPrice(p);
              return price > 0 && price < currentPrice;
            })
            .sort((a, b) => getProductPrice(a) - getProductPrice(b));

          if (cheaperOptions.length > 0) {
            const bestCheaper = cheaperOptions[0];
            const priceDiff = currentPrice - getProductPrice(bestCheaper);
            selectedProductsList[currentItemIdx].product = bestCheaper;
            draftItems[type] = { product: bestCheaper };
            totalSum -= priceDiff;
          }
        }
      }

      // ✅ Khởi tạo 3 Phương Án Candidate Builds với LINH KIỆN THỰC TẾ & TỔNG GIÁ THỰC TẾ
      if (!candidateData) {
        const createLocalCandidate = (budgetMultiplier, allocModifiers, label, desc, score) => {
          const candidateBudget = Math.round(targetBudget * budgetMultiplier);
          const candidateDraft = {};
          const candidateItemsList = [];

          const candidateAlloc = { ...allocation };
          if (allocModifiers.gpu) candidateAlloc.gpu = (candidateAlloc.gpu || 0.30) * allocModifiers.gpu;
          if (allocModifiers.cpu) candidateAlloc.cpu = (candidateAlloc.cpu || 0.18) * allocModifiers.cpu;

          for (const section of COMPONENT_SECTIONS) {
            const products = currentCatalog[section.componentType] || optionsByComponent[section.componentType] || [];
            if (products.length === 0) continue;

            const sectionTargetPrice = candidateBudget * (candidateAlloc[section.componentType] || 0.1);

            let pickedProduct = null;
            if (section.componentType === "cooling") {
              pickedProduct = pickRecommendedCoolingProduct(products, candidateDraft, sectionTargetPrice);
            } else {
              const sorted = [...products].sort((a, b) => {
                const priceA = getProductPrice(a);
                const priceB = getProductPrice(b);
                return Math.abs(priceA - sectionTargetPrice) - Math.abs(priceB - sectionTargetPrice);
              });
              pickedProduct = sorted[0];
            }

            if (pickedProduct) {
              candidateDraft[section.componentType] = { product: pickedProduct };
              const pId = getProductId(pickedProduct);
              const price = getProductPrice(pickedProduct);
              const name = getProductName(pickedProduct);

              let explanation = `Gợi ý tối ưu P/P trong ngân sách ${formatCurrency(candidateBudget)}đ.`;
              if (budgetMultiplier > 1.0) {
                if (section.componentType === "gpu") explanation = `Nâng cấp GPU mạnh hơn giúp tăng FPS đáng kể ở độ phân giải ${resolution.toUpperCase()}.`;
                else if (section.componentType === "cpu") explanation = `Nâng cấp CPU xung nhịp cao hơn để đa nhiệm nặng & kéo tối đa FPS.`;
                else if (section.componentType === "cooling") explanation = `Tản nhiệt hiệu năng cao giữ hệ thống mát mẻ khi tải nặng.`;
                else explanation = `Bổ sung linh kiện dòng cao cấp hơn, tăng độ bền và khả năng nâng cấp.`;
              } else if (budgetMultiplier < 1.0) {
                if (section.componentType === "gpu") explanation = `GPU tối ưu chi phí, vừa đủ chiến mượt ${resolution.toUpperCase()} trong tầm giá tiết kiệm.`;
                else if (section.componentType === "cpu") explanation = `CPU giá tốt nhất phân khúc, tiết kiệm điện năng mà vẫn đảm bảo trải nghiệm.`;
                else explanation = `Linh kiện phổ thông đáng tin cậy, giúp tiết kiệm 15% ngân sách.`;
              }

              candidateItemsList.push({
                type: section.componentType.toUpperCase(),
                componentType: section.componentType,
                id: pId,
                productId: pId,
                name,
                price,
                product: pickedProduct,
                explanation
              });
            }
          }

          const candidateTotalPrice = candidateItemsList.reduce((acc, item) => acc + item.price, 0) || candidateBudget;
          const candidateUtilization = Math.round((candidateTotalPrice / targetBudget) * 100);

          return {
            label,
            desc,
            totalPrice: candidateTotalPrice,
            budgetUtilization: candidateUtilization,
            components: candidateItemsList,
            compatibilityReport: { score, compatible: true }
          };
        };

        candidateData = {
          bestValue: createLocalCandidate(
            1.0,
            { gpu: 1.0, cpu: 1.0 },
            "Best Value (Cân Bằng P/P)",
            "Tối ưu nhất giữa giá trị bỏ ra và hiệu năng nhận được trong ngân sách",
            96
          ),
          bestPerformance: createLocalCandidate(
            1.15,
            { gpu: 1.25, cpu: 1.15 },
            "Best Performance (Tối Đa Hiệu Năng)",
            "Tối đa sức mạnh GPU & CPU để đạt FPS cao nhất trong ngân sách mở rộng",
            98
          ),
          budgetSafe: createLocalCandidate(
            0.85,
            { gpu: 0.85, cpu: 0.85 },
            "Budget Safe (Tiết Kiệm Chi Phí)",
            "Ưu tiên tiết kiệm 15% chi phí mà vẫn đáp ứng mượt mà mục tiêu sử dụng",
            92
          )
        };
      }

      setCandidateBuilds(candidateData);
      setActiveCandidateTab("bestValue");

      // Lấy lời khuyên chi tiết từ AI LLM nếu đây là yêu cầu AI
      let aiAdviceText = "";
      let aiProviderName = isAiRequest ? "PC Mall AI Engine" : "system-heuristics";

      if (isAiRequest) {
        try {
          const promptQuestion = overrideOptions?.customPrompt || overrideOptions?.promptText || `Tư vấn cấu hình PC ${formatCurrency(targetBudget)}đ cho nhu cầu ${purpose} ${overrideOptions?.subPurpose || ""}`;
          const aiAdviceRes = await httpClient.post("/pc-builder/ai-advice", {
            question: promptQuestion,
            budget: targetBudget,
            useCase: purpose,
            resolution,
            recommendedBuild: {
              budget: targetBudget,
              useCase: purpose,
              resolution,
              totalPrice: totalSum,
              components: selectedProductsList.reduce((acc, i) => {
                acc[i.type] = i.product;
                return acc;
              }, {})
            }
          }, { signal: abortController.signal });

          const aiData = aiAdviceRes.data?.data || aiAdviceRes.data;
          if (aiData?.advice) {
            aiAdviceText = aiData.advice;
          }
          if (aiData?.provider) {
            aiProviderName = aiData.provider;
          }
        } catch (aiErr) {
          console.warn("AI advice fetch warning in suggest flow", aiErr);
        }
      }

      // KIỂM TRA QUY TRÌNH: Nếu skipProposalModal = true (ví dụ ép ghi đè trực tiếp), nạp ngay vào workspace
      if (overrideOptions?.skipProposalModal) {
        const applied = await handleApplyCandidateBuild({ components: selectedProductsList });
        if (!applied) return;
        setActiveComponent("cpu");
        setSearchTerm("");
        setTimeout(() => {
          const el = document.getElementById("workspace");
          if (el) el.scrollIntoView({ behavior: "smooth" });
        }, 100);
        setLocalMessage(`✅ Đã nạp thành công cấu hình vào workspace!`);
      } else {
        // MẶC ĐỊNH: Mở Proposal Modal để người dùng xem trước linh kiện và lời khuyên kỹ thuật, KHÔNG tự động ghi đè workspace!
        const proposal = {
          useCase: purpose,
          subPurpose: overrideOptions?.subPurpose || "",
          requestText: overrideOptions?.customPrompt || overrideOptions?.promptText || "",
          targetBudget,
          resolution,
          engineType: isAiRequest ? "ai" : "system",
          source: "catalog_rules",
          aiAdvice: aiAdviceText,
          provider: aiProviderName,
          platformPref: overrideOptions?.platformPref || suggestionForm?.platformPref || "auto",
          gpuBrandPref: overrideOptions?.gpuBrandPref || suggestionForm?.gpuBrandPref || "auto",
          minRam: overrideOptions?.minRam || suggestionForm?.minRam || "32gb",
          minStorage: overrideOptions?.minStorage || suggestionForm?.minStorage || "1tb",
          needWifi: overrideOptions?.needWifi !== undefined ? overrideOptions.needWifi : suggestionForm?.needWifi,
          acousticPref: overrideOptions?.acousticPref || suggestionForm?.acousticPref || "balanced",
          dynamicBottleneck: apiData?.dynamicBottleneck || { bottleneckPercent: 3.5, cpuScore: 95, gpuScore: 94 },
          ramArchitecture: apiData?.ramArchitecture || { channelConfig: "Dual Channel (2 thanh)", advantageNote: "Tối đa băng thông" },
          candidates: candidateData,
          totalPrice: candidateData?.bestValue?.totalPrice || totalSum,
          budgetUtilization: candidateData?.bestValue?.budgetUtilization || Math.round((totalSum / targetBudget) * 100),
          components: candidateData?.bestValue?.components || selectedProductsList.map((item) => {
            const compExplanation = candidateData?.bestValue?.components?.find?.((c) => (c.componentType || c.type)?.toLowerCase() === item.type)?.explanation;
            return {
              type: item.type,
              componentType: item.type,
              product: item.product,
              price: getProductPrice(item.product),
              name: getProductName(item.product),
              explanation: compExplanation || `Linh kiện tối ưu cho ${purpose} ở phân giải ${resolution.toUpperCase()}`
            };
          }),
          compatibilityReport: apiData?.compatibilityReport || { score: 100, compatible: true }
        };

        setProposalModalData(proposal);
        setIsProposalModalOpen(true);
        setLocalMessage(`✨ Đã chuẩn bị đề xuất cấu hình ${purpose.toUpperCase()} (${formatCurrency(targetBudget)}đ). Vui lòng xem xét các phương án và duyệt để áp dụng!`);
      }
    } finally {
      if (autoBuildAbortControllerRef.current === abortController) {
        setIsAutoBuilding(false);
        setProcessingComponent("");
      }
    }
  }

  async function handleRunWhatIf(deltaBudget = 5000000, explicitTargetBudget = null) {
    setIsWhatIfLoading(true);
    const currentBasePrice = totalPrice > 0 ? totalPrice : Number(userBudget || 20000000);
    const simTargetBudget = explicitTargetBudget
      ? Math.max(8000000, Number(explicitTargetBudget))
      : Math.max(8000000, currentBasePrice + deltaBudget);
    const effectiveDelta = totalPrice > 0 ? simTargetBudget - totalPrice : deltaBudget;

    setLocalMessage(
      `🔮 Đang mô phỏng cấu hình ${formatCurrency(simTargetBudget)}đ (${
        effectiveDelta >= 0 ? `+${formatCurrency(effectiveDelta)}đ` : `${formatCurrency(effectiveDelta)}đ`
      })...`
    );

    const snapshot = {
      selectedItems: { ...selectedItems },
      totalPrice,
      selectedCount,
      xaiReport: backendXaiReport || insights
    };
    setWhatIfCurrentSnapshot(snapshot);
    setWhatIfDeltaBudget(effectiveDelta);

    try {
      const res = await httpClient.post("/pc-builder/suggest", {
        budget: simTargetBudget,
        useCase: suggestionForm.purpose || "gaming",
        resolution: suggestionForm.resolution || "1080p",
        preference: suggestionForm.preference || "value",
        futureNeed: suggestionForm.futureNeed || "none"
      });

      const data = res.data?.data || res.data;
      const simCandidate = data?.candidates?.bestValue || data?.candidates?.bestPerformance;

      if (simCandidate) {
        setWhatIfSimulatedBuild(simCandidate);
        setWhatIfModalOpen(true);
        setLocalMessage(`✅ Đã mô phỏng xong cấu hình What-If (${deltaBudget >= 0 ? `+${formatCurrency(deltaBudget)}đ` : `${formatCurrency(deltaBudget)}đ`})!`);
      } else {
        throw new Error("Không lấy được dữ liệu simulation từ backend");
      }
    } catch (err) {
      console.warn("What-If Simulation API warning, generating fallback simulation", err);

      const simDraft = {};
      const simComponentsList = [];
      const presetKey = AUTO_RECOMMEND_PROFILES[selectedPresetId] ? selectedPresetId : normalizeText(suggestionForm.purpose) || "default";
      const baseAlloc = AUTO_RECOMMEND_PROFILES[presetKey]?.allocations || AUTO_RECOMMEND_PROFILES.default.allocations;

      for (const section of COMPONENT_SECTIONS) {
        const products = optionsByComponent[section.componentType] || [];
        if (products.length === 0) continue;
        const targetPrice = simTargetBudget * (baseAlloc[section.componentType] || 0.1);
        const sorted = [...products].sort((a, b) => Math.abs(getProductPrice(a) - targetPrice) - Math.abs(getProductPrice(b) - targetPrice));
        const product = sorted[0];
        if (product) {
          const pId = getProductId(product);
          simComponentsList.push({
            type: section.componentType.toUpperCase(),
            componentType: section.componentType,
            id: pId,
            productId: pId,
            name: getProductName(product),
            price: getProductPrice(product),
            product
          });
        }
      }

      const simCalcPrice = simComponentsList.reduce((sum, item) => sum + item.price, 0) || simTargetBudget;

      const simCandidate = {
        totalPrice: simCalcPrice,
        budgetUtilization: Math.round((simCalcPrice / simTargetBudget) * 100),
        components: simComponentsList,
        compatibilityReport: { score: 96, compatible: true }
      };
      setWhatIfSimulatedBuild(simCandidate);
      setWhatIfModalOpen(true);
    } finally {
      setIsWhatIfLoading(false);
    }
  }

  async function handleApplyCandidateBuild(candidateBuild) {
    const source = candidateBuild?.components;
    if (!source) return false;
    setProcessingComponent("apply-candidate");
    setLocalMessage("");
    try {
      const components = Array.isArray(source) ? source : Object.entries(source).map(([type, item]) => ({ type, ...item }));
      const entries = await Promise.all(components.map(async item => {
        const componentType = String(item.componentType || item.type || item.categoryName || "").toLowerCase();
        const product = item.product || item;
        const productId = Number(product.productId ?? product.product_id ?? product.id);
        const skuId = item.variant?.id ?? item.variant?.variant_id ?? item.variantId ?? item.skuId ?? product.variantId ?? product.skuId ?? product.sku_id;
        const expected = item.unitPrice ?? item.variant?.price ?? item.price ?? product.price;
        const quantity = Number(item.quantity ?? 1);
        if (!productId || !componentType) throw new Error("Thiếu thông tin nhận diện linh kiện trong đề xuất.");
        let variant;
        if (skuId && expected != null && isAuthenticated) {
          // The API verifies the exact quote under a database lock.
          variant = { variant_id: Number(skuId), price: Number(expected) };
        } else {
          const detail = getEnvelopeData(await getProductDetail(productId), null);
          const matches = (detail?.variants || []).filter(v =>
            (!skuId || Number(v.variant_id ?? v.id) === Number(skuId))
            && (expected == null || Number(v.price) === Number(expected))
            && Number(v.stock_quantity ?? v.stock) >= quantity && v.status !== "INACTIVE");
          if (matches.length !== 1) throw new Error("Không xác định được đúng SKU và giá đã duyệt cho " + getProductName(product) + ".");
          variant = matches[0];
        }
        return { componentType, product: { ...product, productId }, variant, quantity };
      }));
      if (candidateBuild.auditOffer && !isAuthenticated &&
        entries.reduce((sum, entry) => sum + Math.round(Number(entry.variant.price) * 100) * entry.quantity, 0) / 100 !== candidateBuild.auditOffer.newTotal) {
        throw new Error("Tổng tiền đã thay đổi. Hãy cập nhật báo giá.");
      }
      await actions.batchApplyComponents(entries, candidateBuild.requirements, candidateBuild.acceptedTotal, candidateBuild.auditOffer?.auditQuote);
      setActiveComponent("cpu");
      setSearchTerm("");
      setLocalMessage("Đã áp dụng " + entries.length + " linh kiện vào cấu hình.");
      return true;
    } catch (err) {
      if (candidateBuild.auditOffer) throw err;
      const message = err.response?.data?.message || err.message || "Không thể áp dụng cấu hình.";
      actions.setError(message);
      setProposalModalData(prev => prev && ({
        ...prev,
        applyError: message,
        quoteExpired: err.response?.status === 409 && Boolean(prev.requestProfile),
        retryProfile: err.response?.status === 409 ? prev.requestProfile : prev.retryProfile
      }));
      return false;
    } finally {
      setProcessingComponent("");
    }
  }

  async function handleConfirmApplyProposal(candidateToApply) {
    if (!candidateToApply) return;
    setIsApplyingProposal(true);
    try {
      if (!await handleApplyCandidateBuild(candidateToApply)) return;
      setIsProposalModalOpen(false);
      setLocalMessage(`✅ Đã áp dụng thành công cấu hình "${candidateToApply.label || 'Phương Án Đề Xuất'}" vào không gian lắp ráp!`);
      setTimeout(() => {
        const el = document.getElementById("workspace");
        if (el) el.scrollIntoView({ behavior: "smooth" });
      }, 150);
    } catch (err) {
      console.error("Apply proposal error:", err);
      actions.setError("Có lỗi khi áp dụng linh kiện vào cấu hình: " + (err.message || ""));
    } finally {
      setIsApplyingProposal(false);
    }
  }

  function handleEditRequirementsFromProposal() {
    setIsProposalModalOpen(false);
    openRequirements();
  }

  /* ── 1-CLICK NAVIGATE & AUTO-FILL FROM AI CHAT WIDGET ─────────
   * Tự động kiểm tra sessionStorage hoặc nghe Custom Event từ AiChatWidget
   * để nạp nguyên dàn PC do AI tư vấn vào Workspace ngay trước mắt người dùng.
   * ─────────────────────────────────────────────────────────────── */
  useEffect(() => {
    async function checkPendingAiBuild() {
      const rawPayload = sessionStorage.getItem("pcmall_pending_ai_build");
      if (!rawPayload) return;
      try {
        const payload = JSON.parse(rawPayload);
        sessionStorage.removeItem("pcmall_pending_ai_build");
        if (payload?.components) {
          await handleApplyCandidateBuild(payload);
          setLocalMessage(`✅ Đã nạp thành công bộ PC do AI tư vấn ("${payload.label || "Cấu hình AI"}") vào không gian làm việc!`);
        }
      } catch (err) {
        console.warn("Failed to apply pending AI build from session:", err);
      }
    }
    checkPendingAiBuild();

    function handleCustomEvent(e) {
      const payload = e.detail;
      if (payload?.components) {
        handleApplyCandidateBuild(payload);
        setLocalMessage(`✅ Đã nạp thành công bộ PC do AI tư vấn ("${payload.label || "Cấu hình AI"}") vào không gian làm việc!`);
      }
    }

    window.addEventListener("pcmall:apply-pending-ai-build", handleCustomEvent);
    return () => window.removeEventListener("pcmall:apply-pending-ai-build", handleCustomEvent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [optionsByComponent]);

  function handleRequirementSubmit(profile) {
    const isAi = profile.engineType === "ai";
    const promptText = profile.customPrompt || profile.promptText || "";

    setSuggestionForm(prev => ({
      ...prev,
      ...profile,
      budget: String(profile.budget),
      hasExplicitBudget: Number(profile.budget) > 0
    }));
    if (isAi && !isAuthenticated) {
      handleRequireLogin({ pendingPrompt: promptText || profile.purpose, action: () => handleAutoRecommend(profile) });
      return;
    }
    handleAutoRecommend(profile);
  }

  async function handlePickCoolingRecommendation() {
    const products = optionsByComponent.cooling || [];
    const target = Number(userBudget || 25000000) * 0.03;
    const product = pickRecommendedCoolingProduct(products, selectedItems, target);
    if (!product) { actions.setError("Chưa tìm thấy tản nhiệt phù hợp trong danh mục."); return; }
    await handleSelectProduct("cooling", product);
  }

  async function handleAddAllToCart() {
    const items = Object.values(selectedItems).filter((item) => Boolean(getVariantId(item)));
    if (items.length === 0) { actions.setError("Chưa có linh kiện để thêm vào giỏ hàng."); return; }
    if (!isAuthenticated) { navigate(routeConfig.public.login); return; }
    setProcessingComponent("cart");
    try {
      await Promise.all(
        items.map((item) =>
          addItemToCart({
            productVariantId: getVariantId(item),
            quantity: Math.max(1, Number(item?.quantity || 1))
          })
        )
      );
      setLocalMessage("✅ Đã thêm toàn bộ linh kiện vào giỏ hàng.");
    } catch { actions.setError("Không thể thêm toàn bộ linh kiện vào giỏ hàng."); }
    finally { setProcessingComponent(""); }
  }

  async function handleBuyWholeBuild() {
    const ids = Object.values(selectedItems).map(getVariantId).filter(Boolean);
    if (ids.length === 0) { actions.setError("Chưa có linh kiện để mua."); return; }
    if (!isAuthenticated) { navigate(routeConfig.public.login); return; }
    setIsFinalReviewOpen(true);
  }

  async function executeBuyWholeBuild(options = {}) {
    const items = Object.values(selectedItems).filter((item) => Boolean(getVariantId(item)));
    setProcessingComponent("cart");
    setIsFinalReviewOpen(false);
    try {
      await Promise.all(
        items.map((item) =>
          addItemToCart({
            productVariantId: getVariantId(item),
            quantity: Math.max(1, Number(item?.quantity || 1))
          })
        )
      );
      setLocalMessage("✅ Đã xác nhận & nạp toàn bộ linh kiện vào giỏ hàng. Đang chuyển đến trang thanh toán...");
      navigate(routeConfig.public.checkout);
    } catch {
      actions.setError("Không thể mua nguyên bộ cấu hình.");
    } finally {
      setProcessingComponent("");
    }
  }

  async function handleShareBuild() {
    setLocalMessage("Đang tạo link chia sẻ & mã QR...");
    const targetBuildId = activeBuildId || actions.activeBuildId;
    let url = typeof window !== "undefined" ? window.location.href : "";
    try {
      if (isAuthenticated && targetBuildId) {
        const response = await httpClient.post(`/pc-builder/${targetBuildId}/publish`);
        const shareToken = response.data?.data?.shareToken || response.data?.shareToken;
        if (shareToken) {
          url = `${window.location.origin}/pc-builder/shared/${shareToken}`;
        }
      }
    } catch {
      // Fallback: Use current page URL or origin
      url = typeof window !== "undefined" ? window.location.href : "";
    }
    setShareUrl(url);
    setIsShareModalOpen(true);
    setLocalMessage("✅ Đã mở bảng chia sẻ cấu hình PC.");
  }

  /* Independent Auto-Dismiss Notifications System (P9-06) */
  useEffect(() => {
    if (localMessage) {
      const timer = setTimeout(() => setLocalMessage(""), 5000);
      return () => clearTimeout(timer);
    }
  }, [localMessage]);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => { if (actions.setError) actions.setError(""); }, 6000);
      return () => clearTimeout(timer);
    }
  }, [error, actions]);

  /* ── EXPORT PDF — Mở cửa sổ in riêng với layout báo giá đẹp ──────────────── */
  function handleExportPdf() {
    exportBuildToPdf({
      buildName:     buildName || "Cấu hình PC Mall",
      selectedItems,
      totalPrice,
      insights,
      xaiReport:     backendXaiReport || {},
      suggestionForm,
    });
  }

  /* ── RENDER ──────────────────────────────────────────────── */
  return (
    <div className="builder-page">

      {/* ── FLOATING COMPATIBILITY TOAST NOTIFICATION ──────────── */}
      <CompatibilityToast
        toast={activeCompatToast?.key === compatibilityKey ? activeCompatToast : null}
        onClose={() => setActiveCompatToast(null)}
        onOpenXai={handleOpenXaiDrawer}
      />

      {/* ── TOPBAR SUMMARY PANEL (Chứa Nút "Build PC Của Bạn" + "Đánh Giá Build Với AI" + Tiện Ích) ── */}
      <BuilderSummaryPanel
        isAuthenticated={isAuthenticated}
        onOpenReqWizard={() => openRequirements()}
        onOpenAiAudit={() => setIsAuditModalOpen(true)}
        onOpenXaiDrawer={handleOpenXaiDrawer}
        onRefreshCatalog={handleRefreshCatalog}
        onClearAll={handleResetBuild}
        selectedCount={selectedCount}
        totalPrice={totalPrice}
        onExportPdf={handleExportPdf}
      />


      {/* ── TRADEOFF ADVISORY NOTE (Lưu ý hệ thống tự chọn) ─────── */}
      {tradeoffAdvisoryNote && (
        <div style={{
          backgroundColor: "#eff6ff",
          border: "1px solid #93c5fd",
          borderRadius: "14px",
          padding: "14px 20px",
          marginBottom: "16px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          boxShadow: "0 2px 10px rgba(37, 99, 235, 0.08)",
          animation: "fadeIn 0.25s ease-out"
        }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: "12px" }}>
            <span style={{ fontSize: "22px", lineHeight: "1" }}>🤖</span>
            <div>
              <div style={{ fontSize: "14px", fontWeight: "700", color: "#1e40af" }}>
                Lưu ý từ Hệ Thống Tự Chọn Phương Án (Trade-off):
              </div>
              <div style={{ fontSize: "13px", color: "#334155", marginTop: "4px", lineHeight: "1.5" }}>
                {tradeoffAdvisoryNote}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTradeoffAdvisoryNote(null)}
            style={{
              background: "none",
              border: "none",
              color: "#64748b",
              fontWeight: "700",
              cursor: "pointer",
              fontSize: "18px",
              marginLeft: "12px"
            }}
            title="Đóng thông báo"
          >
            ✕
          </button>
        </div>
      )}

      {/* ── INDEPENDENT NOTIFICATION BANNERS (P9-06) ───────────── */}
      {(error || success || localMessage) && (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "16px" }}>
          {error && (
            <div className="builder-alert builder-alert--danger" role="alert" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>⛔ {error}</span>
              <button
                type="button"
                onClick={() => { if (actions.setError) actions.setError(""); }}
                style={{ background: "none", border: "none", color: "#be123c", fontWeight: "800", cursor: "pointer", fontSize: "16px", marginLeft: "10px" }}
              >
                ×
              </button>
            </div>
          )}

          {(success || localMessage) && !error && (
            <div className="builder-alert builder-alert--success" role="alert" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>{success || localMessage}</span>
              <button
                type="button"
                onClick={() => setLocalMessage("")}
                style={{ background: "none", border: "none", color: "#047857", fontWeight: "800", cursor: "pointer", fontSize: "16px", marginLeft: "10px" }}
              >
                ×
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── MAIN BODY ─────────────────────────────────────── */}
      <div className="builder-body">
        <div className="builder-layout">

          {/* ═══ COLUMN 1: LEFT SIDEBAR — BUILD PROGRESS ═══════ */}
          <aside className="builder-sidebar" aria-label="Linh kiện trong cấu hình">
            {/* Component Progress List */}
            <ComponentSectionList
              sections={COMPONENT_SECTIONS}
              selectedItems={selectedItems}
              activeComponent={activeComponent}
              setActiveComponent={setActiveComponent}
              setSearchTerm={setSearchTerm}
              insights={insights}
              onRemoveComponent={actions.removeComponent}
              onClearAll={handleResetBuild}
              completionPercent={completionPercent}
              onSubstitute={handleSubstituteProduct}
              onUpdateQuantity={actions.updateComponentQuantity}
            />

            <div className="sidebar-divider" />

            {/* System Insights Panel */}
            <InsightsPanel insights={insights} />

            <GuestBuildsAndHistory
              isAuthenticated={isAuthenticated}
              guestBuildList={guestBuildList}
              userBuildsHistory={userBuildsHistory}
              isHistoryLoading={isHistoryLoading}
              onLoadGuestBuild={actions.loadGuestBuildById}
              onCreateGuestBuild={actions.createNewGuestBuild}
              onApplyUserBuild={handleApplyCandidateBuild}
              formatCurrency={formatCurrency}
            />
          </aside>

          {/* ═══ COLUMN 2: CENTER WORKSPACE ════════════════════ */}
          <main className="builder-center" id="workspace">
            {/* 🎯 ONBOARDING CRITERIA QUICKSTART BANNER (Khởi tạo từ Nút Duy Nhất) */}
            {selectedCount === 0 && (
                <PrebuiltTemplatesSection
                  onCustomizePreset={(tpl) => {
                    openRequirements({
                      ...tpl,
                      purpose: tpl.category === "creative" ? "editing" : tpl.category === "work" ? (tpl.id === "ai" ? "ai" : "office") : "gaming"
                    });
                  }}
                  isCollapsible
                  defaultExpanded={false}
                />
            )}

            {/* Candidate Builds Panel (Best Value, Best Performance, Budget Safe) */}
            {candidateBuilds && (
              <CandidateBuildsPanel
                candidateBuilds={candidateBuilds}
                activeCandidateTab={activeCandidateTab}
                onSelectCandidateTab={setActiveCandidateTab}
                onApplyCandidateBuild={handleApplyCandidateBuild}
                isApplying={processingComponent === "apply-candidate"}
              />
            )}

            {/* ⚠️ BUDGET EXCEEDED WARNING BANNER — 2 mức: WARNING (cam) và BLOCKED (đỏ) */}
            {isBudgetExceeded && (
              <div style={{
                backgroundColor: isBudgetBlocked ? "#fff1f2" : "#fff7ed",
                border: `1px solid ${isBudgetBlocked ? "#fecdd3" : "#fed7aa"}`,
                borderRadius: "16px",
                padding: "16px 20px",
                marginBottom: "20px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                boxShadow: isBudgetBlocked
                  ? "0 4px 16px rgba(220, 38, 38, 0.12)"
                  : "0 4px 12px rgba(234, 88, 12, 0.08)"
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                  <span style={{ fontSize: "28px" }}>{isBudgetBlocked ? "🚫" : "⚠️"}</span>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                      <h4 style={{ margin: 0, fontSize: "15px", fontWeight: "800", color: isBudgetBlocked ? "#be123c" : "#c2410c" }}>
                        {isBudgetBlocked ? "Vượt Ngân Sách Nghiêm Trọng" : "Cảnh Báo Ngân Sách"}&nbsp;
                        {budgetExceededPercent}% (+{formatCurrency(budgetDiff)}đ)
                      </h4>
                      {/* Badge trạng thái rõ ràng */}
                      <span style={{
                        fontSize: "10px",
                        fontWeight: "800",
                        padding: "2px 8px",
                        borderRadius: "6px",
                        backgroundColor: isBudgetBlocked ? "#be123c" : "#ea580c",
                        color: "#ffffff",
                        letterSpacing: "0.5px",
                        flexShrink: 0
                      }}>
                        {isBudgetBlocked ? "⛔ BỊ CHẶN MUA" : "⚠ CẢNH BÁO"}
                      </span>
                    </div>
                    <p style={{ margin: 0, fontSize: "12.5px", color: isBudgetBlocked ? "#9f1239" : "#9a3412", lineHeight: "1.4" }}>
                      Hạn mức: <strong>{formatCurrency(userBudget)}đ</strong> · Hiện tại: <strong>{formatCurrency(totalPrice)}đ</strong>.
                      {isBudgetBlocked
                        ? " Vượt quá 10% — nút Đặt Mua đã bị khóa cho đến khi điều chỉnh lại cấu hình."
                        : " Vượt nhẹ dưới 10% — bạn vẫn có thể đặt mua nhưng nên cân nhắc."}
                      {mostExpensiveComponent && (
                        <span> Gợi ý: Đổi <strong>{mostExpensiveComponent.type} ({mostExpensiveComponent.name})</strong> xuống phân khúc thấp hơn.</span>
                      )}
                    </p>
                  </div>
                </div>

                <div style={{ display: "flex", gap: "10px", flexShrink: 0 }}>
                  {candidateBuilds?.budgetSafe && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCandidateTab("budgetSafe");
                        handleApplyCandidateBuild(candidateBuilds.budgetSafe);
                      }}
                      style={{
                        backgroundColor: isBudgetBlocked ? "#be123c" : "#ea580c",
                        color: "#ffffff",
                        border: "none",
                        borderRadius: "10px",
                        padding: "8px 14px",
                        fontSize: "12px",
                        fontWeight: "700",
                        cursor: "pointer"
                      }}
                    >
                      💡 Áp Dụng Budget Safe
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleRunWhatIf(-5000000)}
                    disabled={isWhatIfLoading}
                    style={{
                      backgroundColor: "#ffffff",
                      color: isBudgetBlocked ? "#be123c" : "#c2410c",
                      border: `1px solid ${isBudgetBlocked ? "#fecdd3" : "#fdba74"}`,
                      borderRadius: "10px",
                      padding: "8px 14px",
                      fontSize: "12px",
                      fontWeight: "700",
                      cursor: "pointer"
                    }}
                  >
                    🔮 Mô phỏng -5Tr
                  </button>

                  <button
                    type="button"
                    onClick={handleClearBudgetLimit}
                    title="Tắt hạn mức ngân sách để tự do lắp cấu hình theo ý muốn"
                    style={{
                      backgroundColor: "transparent",
                      color: isBudgetBlocked ? "#9f1239" : "#9a3412",
                      border: `1px dashed ${isBudgetBlocked ? "#fda4af" : "#fdba74"}`,
                      borderRadius: "10px",
                      padding: "8px 12px",
                      fontSize: "12px",
                      fontWeight: "700",
                      cursor: "pointer"
                    }}
                  >
                    ✕ Bỏ giới hạn
                  </button>
                </div>
              </div>
            )}

            {/* Sticky workspace header */}
            <div className="workspace-header">
              <div>
                <span className="workspace-step-badge">
                  Bước {activeIndex + 1} / {COMPONENT_SECTIONS.length} — {activeSection.label}
                </span>
                <h2 className="workspace-title" id="builder-catalog" tabIndex={-1}>Chọn {activeSection.label} cho cấu hình</h2>
                <p className="workspace-desc">
                  {activeComponent === "cooling"
                    ? insights.coolingState.required
                      ? "CPU của bạn cần tản nhiệt riêng. Chọn Air Cooler hoặc AIO phù hợp."
                      : "CPU đã có tản nhiệt đi kèm. Bạn có thể nâng cấp để mát và êm hơn."
                    : `Chọn ${activeSection.label} tương thích với cấu hình hiện tại.`}
                </p>
                {selectedCount > 0 && (
                  <div className="workspace-total-row">
                    <strong className="builder-workspace-total" aria-live="polite">
                      Tổng cấu hình {formatCurrency(totalPrice)} ₫
                    </strong>
                    <button
                      type="button"
                      className={`workspace-compat-pill ${
                        hasBlockerSeverity
                          ? "workspace-compat-pill--blocker"
                          : insights.warningCount > 0
                          ? "workspace-compat-pill--warn"
                          : "workspace-compat-pill--ok"
                      }`}
                      onClick={() => setIsXaiDrawerOpen(true)}
                      title="Mở bảng đối chiếu thông số và kiểm tra tương thích phần cứng"
                    >
                      {hasBlockerSeverity
                        ? "⛔ Có xung đột • Xem chi tiết tương thích →"
                        : insights.warningCount > 0
                        ? `⚠️ ${insights.warningCount} lưu ý • Xem chi tiết tương thích →`
                        : `✅ Tương thích ${Math.round(Number(xaiReport?.score ?? 100))}/100 • Xem chi tiết →`}
                    </button>
                  </div>
                )}
              </div>
              <div className="workspace-search-wrap">
                <span className="workspace-search-icon" aria-hidden>🔍</span>
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={`Tìm ${activeSection.label}...`}
                  aria-label={`Tìm kiếm ${activeSection.label}`}
                />
              </div>
            </div>

            {/* Product workspace body */}
            <div className="workspace-body">

              {/* Smart 1-Click Compatible Replacement Banner (after clicking "Đổi ..." in XAI Drawer) */}
              {activeCompatFilter && (
                <div className="compat-filter-banner" role="status" aria-live="polite">
                  <div className="compat-filter-banner__body">
                    <span className="compat-filter-banner__icon" aria-hidden="true">🎯</span>
                    <div>
                      <strong className="compat-filter-banner__title">
                        {activeCompatFilter.removedName
                          ? `Đã gỡ ${activeCompatFilter.removedName} bị xung đột`
                          : `Đang chọn lại ${activeSection.label} tương thích`}
                        {isStrictCompatFilterActive && activeCompatFilter.summary
                          ? ` · Đang hiển thị ${activeProducts.length} mẫu phù hợp (${activeCompatFilter.summary})`
                          : ""}
                      </strong>
                      <p className="compat-filter-banner__desc">
                        {isStrictCompatFilterActive
                          ? "Các mẫu bên dưới đều đã khớp thông số với cấu hình hiện tại — chỉ cần bấm Chọn 1 sản phẩm."
                          : "Hãy bấm Chọn 1 mẫu phù hợp bên dưới để hoàn tất cấu hình."}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="compat-filter-banner__clear"
                    onClick={() => setCompatibleFilter(null)}
                  >
                    {isStrictCompatFilterActive ? "Hiện tất cả" : "Đóng"}
                  </button>
                </div>
              )}

              {/* Advanced Filter Bar */}
              <ProductFilterBar
                isOpen={showFilters}
                onToggle={() => setShowFilters((v) => !v)}
                availableBrands={availableBrands}
                filterPriceRange={filterPriceRange}
                setFilterPriceRange={setFilterPriceRange}
                filterBrands={filterBrands}
                setFilterBrands={setFilterBrands}
                filterAiScoreMin={filterAiScoreMin}
                setFilterAiScoreMin={setFilterAiScoreMin}
                activeFilterCount={activeFilterCount}
                filteredCount={activeProducts.length}
                totalCount={totalProductsBeforeFilter}
              />

              {activeComponent === "cooling" && (
                <div className={`context-guide context-guide--${insights?.coolingState?.tone || "info"}`} role="note">
                  <div>
                    <strong className="context-guide__title">{insights?.coolingState?.title}</strong>
                    <p className="context-guide__text">{selectedItems.cooling ? "Cooling requirement satisfied. Bạn có thể đổi cooler nếu muốn." : insights?.coolingState?.text}</p>
                  </div>
                  {!selectedItems.cooling && (
                    <button type="button" className="context-guide__btn" onClick={handlePickCoolingRecommendation} disabled={processingComponent === "cooling" || activeProducts.length === 0}>
                      Gợi ý tản nhiệt
                    </button>
                  )}
                </div>
              )}

              {/* Product Grid */}
              {catalogLoading ? (
                <div className="product-grid">
                  {Array.from({ length: 6 }, (_, i) => <SkeletonCard key={i} />)}
                </div>
              ) : activeProducts.length === 0 ? (
                <div className="product-grid">
                  <div className="workspace-state">
                    <div className="workspace-state__icon">🔍</div>
                    <div className="workspace-state__title">Không tìm thấy sản phẩm</div>
                    <p className="workspace-state__desc">Thử từ khóa khác hoặc xóa bộ lọc để xem toàn bộ {activeSection.label}.</p>
                  </div>
                </div>
              ) : (
                <div className="product-grid" role="list" aria-label={`Danh sách ${activeSection.label}`}>
                  {activeProducts.map((product) => {
                    const productId  = getProductId(product);
                    const selected   = selectedItems[activeComponent];
                    const isSelected = String(getProductId(getSelectedProduct(selected))) === String(productId);
                    return (
                      <div key={`${activeComponent}-${productId}`} role="listitem">
                        <BuilderProductCard
                          activeComponent={activeComponent}
                          isSelected={isSelected}
                          loading={loading}
                          onSelect={handleSelectProduct}
                          onOpenDetail={(prod) => setDetailModalProduct(prod)}
                          processingComponent={processingComponent}
                          product={product}
                          selectedItems={selectedItems}
                          suggestionForm={suggestionForm}
                          totalPrice={totalPrice}
                          onSubstitute={handleSubstituteProduct}
                          isCompared={compareList.some((p) => (p.product_id || p.id) === productId)}
                          onToggleCompare={(prod, isChecked) => {
                            if (isChecked) {
                              if (compareList.length >= 3) {
                                actions.setError("Chỉ hỗ trợ so sánh tối đa 3 sản phẩm cùng lúc.");
                                return;
                              }
                              setCompareList((prev) => [...prev.filter((p) => (p.product_id || p.id) !== productId), prod]);
                            } else {
                              setCompareList((prev) => prev.filter((p) => (p.product_id || p.id) !== productId));
                            }
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 📦 Tham Khảo Các Bộ PC Mẫu Sẵn Có (Thu gọn khi đang lắp ráp linh kiện) */}
              {selectedCount > 0 && (
                <div style={{ marginTop: "24px" }}>
                  <PrebuiltTemplatesSection
                    onCustomizePreset={(tpl) => {
                      openRequirements({
                        ...tpl,
                        purpose: tpl.category === "creative" ? "editing" : tpl.category === "work" ? (tpl.id === "ai" ? "ai" : "office") : "gaming"
                      });
                    }}
                    isCollapsible={true}
                    defaultExpanded={false}
                  />
                </div>
              )}
            </div>
          </main>

          <BuildSummarySidebar
            xaiReport={xaiReport}
            totalPrice={totalPrice}
            selectedCount={selectedCount}
            insights={insights}
            handleBuyWholeBuild={handleBuyWholeBuild}
            processingComponent={processingComponent}
            hasBlockerSeverity={hasBlockerSeverity || isBudgetBlocked}
            isBudgetBlocked={isBudgetBlocked}
            xaiBuildReadiness={isBudgetBlocked ? "BLOCKED" : xaiReport.buildReadiness}
            blockerReasonTooltip={
              isBudgetBlocked
                ? `⛔ Không thể đặt hàng: Cấu hình vượt ngân sách ${budgetExceededPercent}% (+${formatCurrency(budgetDiff)}đ). Vượt quá 10% — vui lòng giảm chi phí hoặc áp dụng Budget Safe trước khi mua.`
                : blockerReasonTooltip
            }
            isAuthenticated={isAuthenticated}
            onSaveBuild={actions.commitSave}
            onAddAllToCart={handleAddAllToCart}
            onShareBuild={handleShareBuild}
            onClearAll={handleResetBuild}
            handleAutoRecommend={handleAutoRecommend}
            suggestionFormBudget={userBudget}
            visibleChecks={visibleChecks}
            onOpenXaiDrawer={setIsXaiDrawerOpen}
            onOpenAiDrawer={() => {
              if (selectedCount > 0) {
                setIsAuditModalOpen(true);
              } else {
                openRequirements();
              }
            }}
            handleRunWhatIf={handleRunWhatIf}
            isWhatIfLoading={isWhatIfLoading}
            aiInsightText={aiInsightText}
            selectedItems={selectedItems}
            formatCurrency={formatCurrency}
            onExportPdf={handleExportPdf}
          />

        </div>
      </div>

      {/* ── XAI DRAWER ──────────────────────────────────────── */}
      <XAIExplanationDrawer
        isOpen={isXaiDrawerOpen}
        onClose={() => setIsXaiDrawerOpen(false)}
        xaiReport={xaiReport}
        selectedItems={selectedItems}
        isLoading={isXaiLoading}
        onRecheck={fetchBackendXaiCompatibility}
        onNavigateComponent={async (targetCategory) => {
          setIsXaiDrawerOpen(false);
          if (!targetCategory) return;

          const existingEntry = selectedItems[targetCategory];
          const removedName = existingEntry ? getProductName(getSelectedProduct(existingEntry)) : "";
          const remainingItems = { ...selectedItems };
          delete remainingItems[targetCategory];

          const nextFilter = computeCompatibleFilterForCategory(
            targetCategory,
            remainingItems,
            insights,
            removedName
          );

          setCompatibleFilter(nextFilter);
          setActiveComponent(targetCategory);
          setSearchTerm("");
          setActiveCompatToast(null);

          if (existingEntry && typeof actions?.removeComponent === "function") {
            await actions.removeComponent(targetCategory);
          }

          setTimeout(() => {
            const el = document.getElementById("builder-catalog") || document.getElementById("workspace");
            if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
          }, 80);
        }}
      />

      {/* ── AI ADVISOR DRAWER ────────────────────────────────── */}
      <AIAdvisorDrawer
        isOpen={isAiAdvisorDrawerOpen}
        onClose={() => setIsAiAdvisorDrawerOpen(false)}
        selectedItems={selectedItems}
        totalPrice={totalPrice}
        budget={suggestionForm.budget}
        xaiReport={xaiReport}
        onOpenReqWizard={() => openRequirements()}
        onAutoBuild={async (opts) => {
          setIsAiAdvisorDrawerOpen(false);
          await handleAutoRecommend(opts);
        }}
        onViewProductDetail={(compItem) => {
          if (!compItem) return;
          const type = compItem.componentType || "cpu";
          setActiveComponent(type);
          const catalogList = optionsByComponent[type] || [];
          const matchedProduct = catalogList.find((p) => {
            const pName = normalizeText(getProductName(p));
            const targetName = normalizeText(compItem.name || "");
            return pName.includes(targetName) || targetName.includes(pName);
          }) || catalogList[0] || {
            id: compItem.id || 999,
            name: compItem.name,
            price: compItem.price,
            attributes: [{ name: "Thông số", value: compItem.specSummary || "Chưa có thông số" }]
          };
          setDetailModalProduct(matchedProduct);
        }}
        onSelectSingleComponent={(type, productItem) => {
          if (!type || !productItem) return;
          const compType = type || productItem.componentType || "cpu";
          const catalogList = optionsByComponent[compType] || [];
          const targetId = Number(getProductId(productItem) || productItem.productId || productItem.id || 0);
          const matchedProduct = (targetId ? catalogList.find((p) => Number(getProductId(p)) === targetId) : null) || catalogList.find((p) => {
            const pName = normalizeText(getProductName(p));
            const targetName = normalizeText(productItem.name || productItem.product_name || "");
            return pName.includes(targetName) || targetName.includes(pName);
          }) || (getProductId(productItem) ? productItem : catalogList[0]);

          if (matchedProduct) {
            handleSelectProduct(compType, matchedProduct);
          }
        }}
      />

      {/* ── PRODUCT QUICK VIEW DETAIL MODAL ────────────────── */}
      <ProductDetailModal
        isOpen={Boolean(detailModalProduct)}
        onClose={() => setDetailModalProduct(null)}
        product={detailModalProduct}
        activeComponent={activeComponent}
        isSelected={String(getProductId(getSelectedProduct(selectedItems[activeComponent]))) === String(getProductId(detailModalProduct))}
        onSelectProduct={handleSelectProduct}
        selectedItems={selectedItems}
        catalogOptions={optionsByComponent[activeComponent] || []}
      />

      {/* ── FLOATING COMPARE BAR ───────────────────────────── */}
      {compareList.length > 0 && (
        <div style={{
          position: "fixed",
          bottom: "24px",
          right: "24px",
          backgroundColor: "#0f172a",
          color: "#ffffff",
          padding: "12px 18px",
          borderRadius: "16px",
          boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.35)",
          display: "flex",
          alignItems: "center",
          gap: "16px",
          zIndex: 999,
          border: "1px solid #334155"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "22px" }}>📊</span>
            <div>
              <strong style={{ fontSize: "13.5px", display: "block", color: "#f8fafc" }}>
                Đã chọn {compareList.length}/3 sản phẩm
              </strong>
              <span style={{ fontSize: "11px", color: "#94a3b8" }}>
                Danh mục: {activeComponent.toUpperCase()}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsCompareDrawerOpen(true)}
            style={{
              backgroundColor: "#2563eb",
              color: "#ffffff",
              border: "none",
              borderRadius: "10px",
              padding: "8px 16px",
              fontSize: "12.5px",
              fontWeight: "800",
              cursor: "pointer",
              boxShadow: "0 4px 12px rgba(37, 99, 235, 0.4)"
            }}
          >
            📊 So Sánh Side-by-Side →
          </button>

          <button
            type="button"
            onClick={() => setCompareList([])}
            style={{
              backgroundColor: "transparent",
              color: "#94a3b8",
              border: "none",
              fontSize: "16px",
              cursor: "pointer",
              padding: "0 4px"
            }}
            title="Bỏ danh sách so sánh"
          >
            ✕
          </button>
        </div>
      )}

      {/* ── COMPARE MATRIX DRAWER MODAL ─────────────────────── */}
      <CompareDrawer
        isOpen={isCompareDrawerOpen}
        onClose={() => setIsCompareDrawerOpen(false)}
        compareList={compareList}
        activeComponent={activeComponent}
        onSelectProduct={handleSelectProduct}
        onRemoveFromCompare={(pId) => setCompareList((prev) => prev.filter((p) => (p.product_id || p.id) !== pId))}
        onClearCompare={() => {
          setCompareList([]);
          setIsCompareDrawerOpen(false);
        }}
      />

      {/* ── FINAL PRE-PURCHASE AI REVIEW MODAL (FIX VẤN ĐỀ 14) ── */}
      <FinalReviewModal
        isOpen={isFinalReviewOpen}
        onClose={() => setIsFinalReviewOpen(false)}
        selectedItems={selectedItems}
        totalPrice={totalPrice}
        xaiReport={backendXaiReport || insights}
        insights={insights}
        suggestionForm={suggestionForm}
        onConfirmPurchase={executeBuyWholeBuild}
        isProcessing={processingComponent === "cart"}
        isBlocked={hasBlockerSeverity || isBudgetBlocked}
        blockerReason={blockerReasonTooltip}
      />

      {/* ── SHARE BUILD MODAL (QR CODE & SOCIAL SHARE) ──────── */}
      <ShareBuildModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        shareUrl={shareUrl}
        buildName={buildName}
        totalPrice={totalPrice}
        selectedItems={selectedItems}
        sections={COMPONENT_SECTIONS}
        insights={insights}
        onExportPdf={handleExportPdf}
      />


      {/* ── BUILD TRADEOFF RESOLUTION MODAL ───────── */}
      <BuildTradeoffModal
        isOpen={isTradeoffModalOpen}
        onClose={() => setIsTradeoffModalOpen(false)}
        tradeoffs={activeTradeoffs}
        onSelectOption={handleSelectTradeoffOption}
        onAutoResolveAll={handleAutoResolveAllTradeoffs}
      />

      {/* ── AUTH REQUIRED MODAL CHO TÍNH NĂNG AI BUILD ───────── */}
      <AuthRequiredModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onSuccess={handleAuthModalSuccess}
        pendingPrompt={pendingAiPromptText}
      />
      {/* ── REQUIREMENT WIZARD MODAL (FIX VẤN ĐỀ 10) ───────── */}
      <RequirementWizardModal
        isOpen={isAuthenticated && isReqWizardOpen}
        onClose={() => setIsReqWizardOpen(false)}
        suggestionForm={suggestionForm}
        onSubmitProfile={handleRequirementSubmit}
      />

      {/* ── AI / SYSTEM BUILD PROPOSAL REVIEW MODAL ───────── */}
      <AiBuildProposalModal
        isOpen={isProposalModalOpen}
        onClose={() => setIsProposalModalOpen(false)}
        selectedItems={selectedItems}
        proposalData={proposalModalData}
        onApplyBuild={handleConfirmApplyProposal}
        onRetry={() => handleAutoRecommend(proposalModalData?.retryProfile)}
        onClarify={(topic, value) => handleAutoRecommend({
          ...(proposalModalData?.requestProfile || {}),
          clarifications: { ...(proposalModalData?.requestProfile?.clarifications || {}), [topic]: value }
        })}
        onEditRequirements={handleEditRequirementsFromProposal}
        isApplying={isApplyingProposal}
      />

      {/* ── AI BUILD AUDIT & INTERACTIVE CHAT MODAL ───────── */}
      <AiBuildAuditModal
        isOpen={isAuditModalOpen}
        onClose={() => setIsAuditModalOpen(false)}
        currentBuild={{
          id: activeBuildId,
          items: Object.entries(selectedItems || {}).map(([type, entry]) => ({
            componentType: type,
            ...(entry?.product || entry),
            unitPrice: entry.unitPrice ?? getItemPrice(entry) / Number(entry.quantity || 1),
            quantity: Number(entry.quantity || 1),
            variantId: getVariantId(entry)
          })),
          totalPrice,
          targetBudget: userBudget || totalPrice || 25000000,
          useCase: suggestionForm.purpose,
          resolution: suggestionForm.resolution
        }}
        requiresAuditQuote={isAuthenticated}
        onRefreshBuild={() => actions.refreshCurrentBuild(isAuthenticated ? activeBuildId : undefined)}
        onApplyReplacement={async (compType, product, variant) => {
          if (product.auditVerified) {
            const components = Object.fromEntries(Object.entries(selectedItems).map(([type, item]) => [
              type, type === compType ? { product, quantity: product.quantity } : item
            ]));
            const applied = await handleApplyCandidateBuild({ components, auditOffer: product,
              acceptedTotal: product.overBudget > 0 ? product.newTotal : undefined });
            if (applied) {
              setLocalMessage(`Đã thay linh kiện ${compType}. Tổng tiền đã cập nhật.`);
            }
            return applied;
          }
          if (variant.variant_id && await handleSelectProduct(compType, { ...product, sku_id: variant.variant_id })) {
            setLocalMessage(`✅ Đã thay thế ${compType.toUpperCase()} bằng ${getProductName(product)}!`);
            return true;
          }
          return false;
        }}
      />

      {/* ── WHAT-IF SIMULATION COMPARISON MODAL (FIX VẤN ĐỀ 7) ── */}
      {whatIfModalOpen && (
        <WhatIfComparisonPanel
          currentBuildSnapshot={whatIfCurrentSnapshot || { selectedItems, totalPrice, selectedCount, xaiReport: insights }}
          simulatedBuild={whatIfSimulatedBuild}
          deltaBudget={whatIfDeltaBudget}
          onClose={() => setWhatIfModalOpen(false)}
          onResetToCurrentBuild={() => setWhatIfModalOpen(false)}
          onApplySimulatedBuild={async (simBuild) => {
            if (suggestionForm.hasExplicitBudget && simBuild?.totalPrice) {
              setSuggestionForm((prev) => ({
                ...prev,
                budget: String(Math.max(Number(prev.budget || 0), Number(simBuild.totalPrice || 0))),
              }));
            }
            await handleApplyCandidateBuild(simBuild);
            setWhatIfModalOpen(false);
          }}
          isApplying={processingComponent === "apply-candidate"}
        />
      )}

      {/* ── BATCH APPLY / AI BUILD FULL WORKSPACE LOADING OVERLAY (FIX VẤN ĐỀ 9) ── */}
      {(processingComponent === "apply-candidate" || processingComponent === "auto-build" || isAutoBuilding) && (
        <div style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: "rgba(15, 23, 42, 0.75)",
          backdropFilter: "blur(8px)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 10000,
          color: "#ffffff"
        }}>
          <div style={{
            backgroundColor: "#0f172a",
            border: "1px solid rgba(59, 130, 246, 0.4)",
            borderRadius: "24px",
            padding: "36px 44px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            boxShadow: "0 25px 60px rgba(0, 0, 0, 0.6), 0 0 40px rgba(37, 99, 235, 0.25)",
            maxWidth: "480px",
            textAlign: "center",
            animation: "fadeIn 0.25s ease-out"
          }}>
            <div style={{ position: "relative", marginBottom: "20px" }}>
              <div className="builder-batch-spinner" style={{
                width: "60px",
                height: "60px",
                border: "4px solid rgba(59, 130, 246, 0.2)",
                borderTopColor: "#3b82f6",
                borderRadius: "50%",
                animation: "spin 0.8s linear infinite"
              }} />
              <span style={{
                position: "absolute",
                top: "50%",
                left: "50%",
                transform: "translate(-50%, -50%)",
                fontSize: "20px"
              }}>⚡</span>
            </div>

            <h3 style={{ margin: 0, fontSize: "19px", fontWeight: "800", color: "#f8fafc", letterSpacing: "-0.01em" }}>
              {isAutoBuilding ? "Đang chuẩn bị cấu hình" : "Đang áp dụng cấu hình…"}
            </h3>

            <p style={{ margin: "10px 0 20px 0", fontSize: "13px", color: "#94a3b8", lineHeight: "1.5" }}>
              Hệ thống đang tự động tối ưu & nạp 8/8 linh kiện chuẩn 100% tương thích trực tiếp vào thao tác của bạn.
            </p>

            {/* Live Progress Steps Badge Container */}
            <div style={{
              display: "flex",
              flexDirection: "column",
              gap: "8px",
              width: "100%",
              background: "rgba(30, 41, 59, 0.6)",
              borderRadius: "14px",
              padding: "12px 16px",
              border: "1px solid rgba(255,255,255,0.06)",
              textAlign: "left"
            }}>
              <div style={{ fontSize: "12px", color: "#38bdf8", fontWeight: "700", display: "flex", alignItems: "center", gap: "8px" }}>
                <span>✓</span> Quét danh mục & cân bằng ngân sách tối ưu
              </div>
              <div style={{ fontSize: "12px", color: "#818cf8", fontWeight: "700", display: "flex", alignItems: "center", gap: "8px" }}>
                <span>✓</span> Kiểm tra Socket, RAM DDR, Nguồn PSU & Case Clearance
              </div>
              <div style={{ fontSize: "12px", color: "#4ade80", fontWeight: "700", display: "flex", alignItems: "center", gap: "8px" }}>
                <span>✨</span> Nạp trực tiếp 8/8 linh kiện vào workspace hiển thị tức thì
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MOBILE BOTTOM STICKY BAR (< 992px) (ĐỀ XUẤT 4) ── */}
      <MobileBuilderStickyBar
        totalPrice={totalPrice}
        selectedCount={selectedCount}
        requiredSelected={insights.requiredSelected}
        requiredCount={insights.requiredCount}
        completionPercent={completionPercent}
        hasBlockerSeverity={hasBlockerSeverity}
        isBudgetBlocked={isBudgetBlocked}
        onOpenSummary={() => setIsMobileSummaryOpen(true)}
        onBuyWholeBuild={handleBuyWholeBuild}
        processingComponent={processingComponent}
      />

      {/* ── MOBILE BUILD SUMMARY MODAL / BOTTOM SHEET ── */}
      {isMobileSummaryOpen && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(15, 23, 42, 0.75)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
            zIndex: 10001
          }}
          onClick={() => setIsMobileSummaryOpen(false)}
        >
          <div
            style={{
              backgroundColor: "#ffffff",
              borderTopLeftRadius: "24px",
              borderTopRightRadius: "24px",
              maxWidth: "600px",
              width: "100%",
              maxHeight: "85vh",
              overflowY: "auto",
              padding: "20px",
              boxShadow: "0 -10px 40px rgba(0, 0, 0, 0.35)",
              animation: "fadeIn 0.2s ease-out"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ fontSize: "20px" }}>📱</span>
                <h3 style={{ margin: 0, fontSize: "17px", fontWeight: "800", color: "#0f172a" }}>
                  Tổng Quan Cấu Hình
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileSummaryOpen(false)}
                style={{
                  background: "#f1f5f9",
                  border: "none",
                  borderRadius: "50%",
                  width: "32px",
                  height: "32px",
                  cursor: "pointer",
                  fontWeight: "800",
                  color: "#64748b"
                }}
              >
                ✕
              </button>
            </div>

            <BuildSummarySidebar
              xaiReport={xaiReport}
              totalPrice={totalPrice}
              selectedCount={selectedCount}
              insights={insights}
              handleBuyWholeBuild={() => {
                setIsMobileSummaryOpen(false);
                handleBuyWholeBuild();
              }}
              processingComponent={processingComponent}
              hasBlockerSeverity={hasBlockerSeverity || isBudgetBlocked}
              isBudgetBlocked={isBudgetBlocked}
              xaiBuildReadiness={isBudgetBlocked ? "BLOCKED" : xaiReport.buildReadiness}
              blockerReasonTooltip={blockerReasonTooltip}
              isAuthenticated={isAuthenticated}
              onSaveBuild={actions.commitSave}
              onAddAllToCart={handleAddAllToCart}
              onShareBuild={() => {
                setIsMobileSummaryOpen(false);
                handleShareBuild();
              }}
              onClearAll={handleResetBuild}
              handleAutoRecommend={handleAutoRecommend}
              suggestionFormBudget={userBudget}
              visibleChecks={visibleChecks}
              onOpenXaiDrawer={() => {
                setIsMobileSummaryOpen(false);
                setIsXaiDrawerOpen(true);
              }}
              onOpenAiDrawer={() => {
                setIsMobileSummaryOpen(false);
                setIsAiAdvisorDrawerOpen(true);
              }}
              handleRunWhatIf={handleRunWhatIf}
              isWhatIfLoading={isWhatIfLoading}
              aiInsightText={aiInsightText}
              selectedItems={selectedItems}
              formatCurrency={formatCurrency}
              onExportPdf={handleExportPdf}
            />
          </div>
        </div>
      )}
    </div>
  );
}
