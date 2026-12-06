import React, { useEffect, useRef, useState } from "react";
import { findSpec, formatCurrency, getProductPrice, getProductName, getRamSticksPerUnit, getVariantId, getSpecBag } from "./pcBuilderUtils";

import { resolveProductImage } from "../../utils/productImage";
import { SPEC_ALIASES } from "./pcBuilderConstants";

const PARTS = {
  cpu: ["Bộ xử lý", "Chạy ứng dụng và xử lý công việc trên máy.", "🔲"],
  gpu: ["Card đồ họa", "Vẽ hình trong game và hỗ trợ phần mềm đồ họa.", "🎮"],
  mainboard: ["Bo mạch chủ", "Kết nối các linh kiện và thiết bị của bạn.", "🔌"],
  ram: ["Bộ nhớ RAM", "Giữ các ứng dụng đang mở để bạn chuyển việc dễ dàng.", "⚡"],
  storage: ["Ổ lưu trữ", "Chứa hệ điều hành, ứng dụng và tệp của bạn.", "💾"],
  storage_2: ["Ổ lưu trữ phụ", "Bổ sung chỗ lưu tệp.", "💽"],
  psu: ["Bộ nguồn", "Cấp điện ổn định cho cả hệ thống.", "🔋"],
  case: ["Vỏ máy", "Chứa, bảo vệ linh kiện và tối ưu luồng gió.", "📦"],
  cooling: ["Tản nhiệt", "Giữ bộ xử lý mát mẻ khi làm việc tải nặng.", "❄️"],
  monitor: ["Màn hình", "Hiển thị hình ảnh từ máy tính.", "🖥️"]
};
const PURPOSES = { gaming: "Chơi game", office: "Học tập và làm việc", editing: "Chỉnh ảnh và dựng video", ai: "Lập trình và chạy AI" };
const PRIORITIES = {
  gaming: ["gpu", "Card đồ họa xử lý hình ảnh trong game."],
  office: ["ram", "Bộ nhớ giúp giữ nhiều tab, bảng tính và ứng dụng cùng mở."],
  editing: ["cpu", "Bộ xử lý đảm nhiệm nhiều công đoạn chỉnh sửa và xuất video."],
  ai: ["gpu", "Card đồ họa có thể hỗ trợ chạy mô hình AI ngay trên máy."]
};
const OPTIONS = { bestValue: "Cân bằng", bestPerformance: "Ưu tiên hiệu năng", budgetSafe: "Tiết kiệm" };
const RULES = { socket: "Bộ xử lý và bo mạch chủ", ram: "Loại bộ nhớ", psu: "Công suất nguồn", gpu_clearance: "Khoảng trống cho card đồ họa", radiator_fit: "Kích thước tản nhiệt", cooler_height: "Chiều cao tản nhiệt", ram_slots: "Số khe bộ nhớ", psu_connectors: "Đầu cấp điện", storage_m2: "Khe ổ lưu trữ", case_form_factor: "Kích thước bo mạch và vỏ máy" };
const money = value => formatCurrency(value) + " ₫";

function FormattedAiAdvice({ text, isStreaming = false }) {
  if (!text) return null;

  // Loại bỏ các khối json codeblock (cả khối đã đóng và khối đang streaming dở dang)
  const cleanText = text
    .replace(/[ \t]*\[R\d+(?:\s*,\s*R\d+)*\]/gi, "")
    .replace(/```json[\s\S]*?```/g, "")
    .replace(/```json[\s\S]*$/g, "")
    .replace(/```[\s\S]*?```/g, "")
    .replace(/```[\s\S]*$/g, "")
    .trim();
  const lines = cleanText.split("\n");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
      {lines.map((line, lIdx) => {
        // Nhận diện heading trước khi loại bỏ ký tự #
        const headingMatch = line.match(/^(#{1,6})\s*(.*)$/);
        let trimmed = (headingMatch ? headingMatch[2] : line).replace(/#{1,6}\s*/g, "").trim();
        if (!trimmed) return <div key={lIdx} style={{ height: "4px" }} />;

        // Chuẩn hóa loại bỏ tiền tố pipe | nếu có
        trimmed = trimmed.replace(/^\|\s*/, "");

        // Kiểm tra xem có phải Section Header (kể cả có tiền tố bullet • hoặc dấu sao *1. ...)
        const sectionHeaderMatch = trimmed.match(/^(?:•\s*|\*\s*|\-\s*)?\*?\*?\s*(\d+\.\s+[A-ZĐ\s\(\)\/\-]+)\*?\*?:?$/);
        const isSectionHeader = Boolean(sectionHeaderMatch);

        let rawContent = "";
        let isBullet = false;

        if (isSectionHeader) {
          rawContent = sectionHeaderMatch[1].replace(/^\*+/, "").replace(/\*+$/, "").trim();
        } else if (headingMatch) {
          rawContent = headingMatch[2];
        } else {
          isBullet = !/^\*{2}/.test(trimmed) && /^([-*]\s+|•\s*)/.test(trimmed);
          rawContent = isBullet ? trimmed.replace(/^([-*]\s+|•\s*)/, "") : trimmed;
        }

        // Làm sạch asterisks mồ côi (ví dụ `*1.` hoặc `**` ở cuối)
        rawContent = rawContent.replace(/^\*([^*])/, "$1").replace(/([^*])\*$/, "$1");

        // Xử lý in đậm **text**
        const parts = [];
        const boldRegex = /\*\*(.*?)\*\*/g;
        let lastIndex = 0;
        let match;

        while ((match = boldRegex.exec(rawContent)) !== null) {
          if (match.index > lastIndex) {
            parts.push(rawContent.substring(lastIndex, match.index));
          }
          parts.push(
            <strong key={match.index} style={{ color: "#0f172a", fontWeight: 700 }}>
              {match[1]}
            </strong>
          );
          lastIndex = boldRegex.lastIndex;
        }
        if (lastIndex < rawContent.length) {
          const remaining = rawContent.substring(lastIndex);
          // Triệt tiêu ký tự ** sót lại nếu đang streaming dở dang hoặc lỗi cú pháp
          parts.push(remaining.replace(/^\*+/, "").replace(/\*+$/, ""));
        }

        const content = parts.length > 0 ? parts : rawContent;

        // Render Section Header đẹp mắt
        if (isSectionHeader) {
          return (
            <div key={lIdx} style={{ marginTop: "14px", marginBottom: "4px", display: "flex", alignItems: "center", gap: "8px" }}>
              <span style={{ width: "4px", height: "16px", background: "#2563eb", borderRadius: "2px", display: "inline-block" }} />
              <h4 style={{ margin: 0, fontSize: "14px", fontWeight: 800, color: "#1e3a8a" }}>
                {content}
              </h4>
            </div>
          );
        }

        // Render Heading đẹp mắt không dính ký tự #
        if (headingMatch) {
          const level = headingMatch[1].length;
          if (level <= 2) {
            return (
              <div key={lIdx} style={{ marginTop: "12px", marginBottom: "4px", display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ width: "4px", height: "18px", background: "#2563eb", borderRadius: "2px", display: "inline-block" }} />
                <h4 style={{ margin: 0, fontSize: "14.5px", fontWeight: 800, color: "#0f172a" }}>
                  {content}
                </h4>
              </div>
            );
          } else {
            return (
              <div key={lIdx} style={{ marginTop: "8px", marginBottom: "2px" }}>
                <h5 style={{ margin: 0, fontSize: "13.5px", fontWeight: 700, color: "#1e40af" }}>
                  {content}
                </h5>
              </div>
            );
          }
        }

        // Render Bullet Point
        if (isBullet) {
          return (
            <div
              key={lIdx}
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: "8px",
                paddingLeft: "6px"
              }}
            >
              <span style={{ color: "#2563eb", fontSize: "14px", lineHeight: "1.4" }}>•</span>
              <span style={{ flex: 1, fontSize: "13px", color: "#334155", lineHeight: "1.6" }}>
                {content}
              </span>
            </div>
          );
        }

        return (
          <p
            key={lIdx}
            style={{
              margin: 0,
              fontSize: "13px",
              color: "#334155",
              lineHeight: "1.65"
            }}
          >
            {content}
          </p>
        );
      })}
      {isStreaming && (
        <span
          style={{
            display: "inline-block",
            color: "#2563eb",
            fontWeight: 800,
            fontSize: "14px",
            animation: "pulse 0.8s infinite"
          }}
        >
          ▌
        </span>
      )}
    </div>
  );
}

export default function AiBuildProposalModal({ isOpen, proposalData, ...props }) {
  return isOpen && proposalData ? <Proposal key={proposalData.requestId} proposal={proposalData} {...props} /> : null;
}

function Proposal({ proposal, selectedItems = {}, onClose, onApplyBuild, onEditRequirements, onRetry, onClarify, isApplying }) {
  const dialog = useRef(null);
  const [tab, setTab] = useState("bestValue");
  const [ramOption, setRamOption] = useState(null);
  const [singleRamOption, setSingleRamOption] = useState(null);
  const [verifiedRamChoice, setVerifiedRamChoice] = useState(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  const candidates = Object.entries(proposal.candidates || {}).filter(([, value]) => value);
  const key = candidates.some(([id]) => id === tab) ? tab : candidates[0]?.[0];
  const candidate = proposal.candidates?.[key] || proposal;
  const source = candidate.components || [];
  const proposedItems = Array.isArray(source) ? source : Object.entries(source).map(([type, item]) => ({ type, ...item }));
  const recommendation = candidate.ramRecommendation;
  const verifiedRamOptions = candidate.ramOptions || [];
  const alternateRam = verifiedRamChoice?.candidate === key ? verifiedRamOptions[verifiedRamChoice?.index] : null;
  const chosenRamIndex = alternateRam ? verifiedRamChoice.index : 0;
  const useSingle = recommendation && singleRamOption && singleRamOption.candidate === key;
  const proposedRam = proposedItems.find(item => (item.componentType || item.type)?.toLowerCase() === "ram");
  const recommendedRamCost = recommendation && proposedRam ? getProductPrice(proposedRam.product || proposedRam) * (proposedRam.quantity || 1) : 0;
  const singlePriceDiff = recommendation ? Number(recommendation.single.price) - recommendedRamCost : 0;
  const items = useSingle || alternateRam ? proposedItems.map(item => item === proposedRam
    ? { type: "ram", componentType: "ram", product: alternateRam?.item || recommendation.single, quantity: alternateRam?.quantity ?? 1 }
    : item) : proposedItems;
  const rows = items.map(item => {
    const type = String(item.componentType || item.type || "").toLowerCase();
    const product = item.product || item;
    const sku = getVariantId(item) || item.skuId || product.skuId || product.variantId || product.sku_id;
    const quantity = Number(item.quantity ?? 1);
    const price = Number(item.unitPrice ?? item.variant?.price ?? item.price ?? getProductPrice(product));
    return { type, product, sku, quantity, price, item };
  });
  const ram = rows.find(row => row.type === "ram");
  const board = rows.find(row => row.type === "mainboard");
  const boardSlots = Number.parseInt(findSpec(board?.product, SPEC_ALIASES.ramSlots), 10);
  const stock = Number(ram?.item.variant?.stock ?? ram?.item.variant?.stock_quantity ?? ram?.product.stock ?? ram?.product.stock_quantity);
  const compatibilityReport = alternateRam?.compatibilityReport || candidate.compatibilityReport;
  const checks = compatibilityReport?.checks || proposal.checks || [];
  const ramType = findSpec(ram?.product, SPEC_ALIASES.ramType).match(/DDR\d/i)?.[0].toUpperCase();
  const boardRamType = findSpec(board?.product, SPEC_ALIASES.ramType).match(/DDR\d/i)?.[0].toUpperCase();
  const ramCheck = checks.find(check => check.key === "ram");
  const singleStick = ram && getRamSticksPerUnit(ram.product) === 1;
  const canChooseRam = Boolean(!candidate.requirements && !recommendation && ram?.sku && ram.price > 0 && stock >= 2 && boardSlots >= 2 && ramType &&
    ramType === boardRamType && ramCheck?.ok !== false && singleStick && [1, 2].includes(ram.quantity));
  const ramQuantityNote = !singleStick ? "" : !Number.isFinite(boardSlots)
    ? "Cần xác nhận số khe trên bo mạch trước khi đề xuất hai thanh RAM."
    : boardSlots === 1 ? "Bo mạch này có một khe RAM."
    : Number.isFinite(stock) && stock < 2 ? "Kho hiện chưa đủ hai thanh cùng mẫu."
    : "";
  const originalRamQuantity = ram?.quantity;
  const ramQuantity = canChooseRam && ramOption?.candidate === key && ramOption?.sku === ram.sku ? ramOption.quantity : originalRamQuantity;
  const quotedTotal = alternateRam?.totalPrice ?? (candidate.totalPrice > 0 ? Number(candidate.totalPrice) + (useSingle ? singlePriceDiff : 0) :
    rows.reduce((sum, row) => sum + row.price * row.quantity, 0));
  const total = ramQuantity === originalRamQuantity ? quotedTotal : quotedTotal + (ramQuantity - originalRamQuantity) * ram.price;
  const oneStickTotal = canChooseRam ? quotedTotal - (originalRamQuantity - 1) * ram.price : null;
  const budget = Number(proposal.targetBudget);
  const ramSize = canChooseRam ? getProductName(ram.product).match(/1\s*[x×]\s*(\d+)\s*GB\b|\b(\d+)\s*GB\b/i) : null;
  const stickGb = Number(ramSize?.[1] || ramSize?.[2]);
  if (canChooseRam) ram.quantity = ramQuantity;
  for (const row of rows) {
    const { type, sku, quantity } = row;
    const previous = selectedItems[type];
    let change = "Thêm";
    if (previous) {
      change = sku && Number(sku) === Number(getVariantId(previous))
        ? Number(previous.quantity ?? 1) === quantity ? "Giữ" : "Đổi số lượng"
        : sku ? "Thay" : "Đối chiếu khi áp dụng";
    }
    row.change = change;
  }
  const hasBuild = Object.values(selectedItems).some(Boolean);
  const removed = Object.keys(selectedItems).filter(type => selectedItems[type] && !rows.some(row => row.type === type));
  const changedRam = Boolean(alternateRam && chosenRamIndex !== 0) || useSingle || ramQuantity !== originalRamQuantity;
  const chosenCandidate = changedRam ? {
    ...candidate, totalPrice: total, compatibilityReport,
    components: rows.map(row => ({ ...row.item, quantity: row.quantity }))
  } : candidate;
  const issues = checks.filter(check => check.applicable !== false && check.ok === false);
  const priority = PRIORITIES[proposal.useCase];
  const priorityPart = rows.find(row => row.type === priority?.[0]);
  const busy = proposal.isStreaming;
  const ready = !busy && rows.length > 0;
  const ragSources = Array.isArray(proposal.sources) ? proposal.sources : [];
  const overage = candidate.requirements ? Math.max(0, total - budget) : 0;
  const limit = candidate.maximumProposalTotal ?? budget;
  const blocked = proposal.quoteExpired || compatibilityReport?.compatible === false || issues.some(check => check.severity === "BLOCKER") ||
    (candidate.requirements && (compatibilityReport?.compatible !== true || total > limit));
  const purpose = PURPOSES[proposal.useCase] || proposal.requestText || proposal.useCase || "Nhu cầu của bạn";
  const budgetPct = budget > 0 ? Math.min(115, Math.round((total / budget) * 100)) : 0;
  const passedCount = checks.filter(check => check.applicable !== false && check.ok !== false).length;
  const evaluatedCount = checks.filter(check => check.applicable !== false).length;
  const hasAnyRamSwitcher = verifiedRamOptions.length > 1 || Boolean(recommendation) || canChooseRam;

  return (
    <dialog ref={dialog} className="pc-proposal" aria-labelledby="pc-proposal-title"
      onCancel={event => { event.preventDefault(); if (!isApplying) onClose(); }}>
      <header className="pc-proposal__head">
        <div>
          <div className="pc-proposal__eyebrow">
            <span className="pc-proposal__ai-pill">✨ AI Đề Xuất Từ Kho Thật</span>
            <small>{purpose}</small>
          </div>
          <h2 id="pc-proposal-title">Cấu hình đề xuất cho bạn</h2>
          {ready && proposal.source === "catalog_rules" && <small>Đề xuất theo quy tắc và danh mục sản phẩm</small>}
        </div>
        <button type="button" className="pc-proposal__close" aria-label="Đóng đề xuất" onClick={onClose} disabled={isApplying}>×</button>
      </header>
      <div className="pc-proposal__body">
        {candidates.length > 1 && <div className="pc-proposal__options" aria-label="Chọn phương án">
          {candidates.map(([id, value]) => <button type="button" key={id} aria-pressed={id === key} disabled={isApplying} onClick={() => setTab(id)}>
            {OPTIONS[id] || value.label || id} {value.totalPrice > 0 && " · " + money(value.totalPrice)}
          </button>)}
        </div>}
        {ready ? <>
          {overage > 0 && <div className="pc-proposal__notice" role="status">
            <strong>{candidate.totalPrice > budget
              ? `Với ngân sách ${money(budget)}, chúng tôi chưa tìm thấy cấu hình đáp ứng đủ yêu cầu của bạn.`
              : "Phương án RAM bạn vừa chọn làm tăng tổng giá bộ máy."}</strong>
            <p>Cấu hình này có giá {money(total)}, vượt ngân sách {money(overage)} ({(overage / budget * 100).toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%).
              {" "}{total <= limit ? "Bạn có muốn áp dụng cấu hình này không?" : "Mức vượt trên 10%. Hãy chọn lại RAM hoặc chỉnh ngân sách."}</p>
          </div>}
          <section className="pc-proposal__overview" aria-label="Tóm tắt đề xuất">
            <div className="pc-proposal__kpi">
              <span className="pc-proposal__kpi-label">Tổng giá bộ máy · {rows.length} loại linh kiện</span>
              <strong>{money(total)}</strong>
              {budget > 0 && (
                <div className="pc-proposal__budget-bar" aria-hidden="true">
                  <div
                    className={`pc-proposal__budget-fill${total > budget ? " is-over" : ""}`}
                    style={{ width: `${Math.min(100, Math.max(8, budgetPct))}%` }}
                  />
                </div>
              )}
              {budget > 0 && !overage && <p className={total > budget ? "over-budget" : ""}>{total === budget ? "Vừa đủ ngân sách" :
                (total < budget ? "Tiết kiệm " : "Vượt ") + money(Math.abs(total - budget))} so với ngân sách {money(budget)} ({budgetPct}%).</p>}
            </div>
            <div className="pc-proposal__meta">
              <div className="pc-proposal__badges">
                <span className={`pc-proposal__badge ${blocked ? "pc-proposal__badge--error" : issues.length > 0 ? "pc-proposal__badge--warn" : "pc-proposal__badge--ok"}`}>
                  {blocked ? "❌ Có lỗi tương thích" : issues.length > 0 ? `⚠️ ${issues.length} lưu ý nhỏ` : `✅ Tương thích chuẩn${evaluatedCount > 0 ? ` (${passedCount}/${evaluatedCount})` : ""}`}
                </span>
                {hasAnyRamSwitcher && <span className="pc-proposal__badge pc-proposal__badge--info">⚡ Có tùy chọn đổi RAM</span>}
              </div>
              <span className="pc-proposal__kpi-label">Nhu cầu của bạn</span>
              <b>{proposal.requestText || purpose}</b>
              <p>{rows.some(row => row.type === "monitor") ? "Giá đã gồm màn hình trong danh sách." : "Giá gồm trọn bộ thân máy (chưa gồm màn hình). Có thể đổi từng món sau khi áp dụng."}</p>
            </div>
          </section>
          {verifiedRamOptions.length > 1 && <fieldset className="pc-proposal__ram">
            <legend>Phương án RAM cùng dung lượng</legend>
            <div>{verifiedRamOptions.map(({ item, quantity, totalPrice }, index) => {
              const sticks = getRamSticksPerUnit(item) * quantity;
              const kit = getProductName(item).match(/\b\d+\s*[x×]\s*(\d+)\s*(?:GB|G)\b/i);
              const perStick = kit?.[1] || getProductName(item).match(/\b(\d+)\s*(?:GB|G)\b/i)?.[1];
              return <button type="button" key={`${item.skuId}:${quantity}`} aria-pressed={chosenRamIndex === index} disabled={isApplying}
                onClick={() => setVerifiedRamChoice({ candidate: key, index })}>
                <strong>{sticks} × {perStick} GB{index === 0 ? " · Hệ thống đề xuất" : ""}</strong>
                <span>{money(item.price * quantity)} tiền RAM · Tổng bộ {money(totalPrice)}</span>
                {Number.isFinite(boardSlots) && <span>Còn {boardSlots - sticks} khe RAM{totalPrice > budget ? " · Vượt " + money(totalPrice - budget) : ""}</span>}
              </button>;
            })}</div>
            <p>💡 Hai thanh cùng dung lượng chạy Dual-Channel tối ưu băng thông. Một thanh để trống khe giúp nâng cấp dễ dàng sau này.</p>
          </fieldset>}
          {recommendation && <fieldset className="pc-proposal__ram">
            <legend>Phương án RAM cùng dung lượng</legend>
            <div>
              <button type="button" aria-pressed={!useSingle} disabled={isApplying} onClick={() => setSingleRamOption(null)}>
                <strong>2 × {recommendation.capacity / 2} GB · Hệ thống đề xuất</strong>
                <span>Tổng bộ máy {money(Number(candidate.totalPrice))}</span>
              </button>
              <button type="button" aria-pressed={Boolean(useSingle)} disabled={isApplying} onClick={() => setSingleRamOption({ candidate: key })}>
                <strong>1 × {recommendation.capacity} GB</strong>
                <span>Tổng bộ máy {money(Number(candidate.totalPrice) + singlePriceDiff)}</span>
              </button>
            </div>
            <p>💡 Hai thanh cùng dung lượng chạy Dual-Channel. Một thanh giúp để dành khe nâng cấp.</p>
          </fieldset>}
          {canChooseRam && (
            <fieldset className="pc-proposal__ram">
              <legend>Số thanh RAM</legend>
              <div>
                {[1, 2].map(quantity => (
                  <button type="button" key={quantity} aria-pressed={ramQuantity === quantity} disabled={isApplying}
                    onClick={() => setRamOption({ candidate: key, sku: ram.sku, quantity })}>
                    <strong>{quantity} thanh{stickGb > 0 ? " · " + stickGb * quantity + " GB" : ""}</strong>
                    <span>Tổng bộ máy {money(oneStickTotal + (quantity - 1) * ram.price)}</span>
                  </button>
                ))}
              </div>
              <p>{budget > 0 && oneStickTotal + ram.price > budget
                ? "Hai thanh sẽ vượt ngân sách " + money(oneStickTotal + ram.price - budget) + "."
                : "Cân nhắc hai thanh nếu thường mở nhiều ứng dụng cùng lúc. Thêm " + money(ram.price) + "."}</p>
            </fieldset>
          )}
          {priorityPart && total > 0 && <p className="pc-proposal__priority"><strong>{priority[1]}</strong>{" "}
            Bộ máy dành {money(priorityPart.price * priorityPart.quantity)} cho linh kiện này
            {" "}({Math.round(priorityPart.price * priorityPart.quantity / total * 100)}% tổng giá).</p>}
          {issues.length > 0 && <div className="pc-proposal__notice" role="status">
            <strong>Có {issues.length} điểm cần xem lại trước khi chọn.</strong>
            <ul>{issues.map(c => <li key={c.key}>{c.explanation?.short || RULES[c.key] || c.label || c.key}{c.explanation?.suggestion && " " + c.explanation.suggestion}</li>)}</ul>
          </div>}
          <div className="pc-proposal__section-head">
            <h3>Danh sách linh kiện trong bộ máy</h3>
            <span className="pc-proposal__section-tip">100% sản phẩm thật còn tồn kho PC Mall</span>
          </div>
          <div className="pc-proposal__table"><table>
            <thead><tr><th>Linh kiện</th><th>Mẫu được chọn</th><th>Thành tiền</th>{hasBuild && <th>Thay đổi</th>}</tr></thead>
            <tbody>{rows.map(row => {
              const partInfo = PARTS[row.type];
              const thumb = resolveProductImage(row.product, { category: row.type });
              return <tr key={row.type}>
                <th scope="row">
                  <span className="pc-proposal__slot-badge">
                    <span aria-hidden="true">{partInfo?.[2] || "🔧"}</span>
                    <span>{partInfo?.[0] || row.type}</span>
                  </span>
                </th>
                <td>
                  <div className="pc-proposal__part-cell">
                    {thumb && (
                      <img
                        src={thumb}
                        alt=""
                        className="pc-proposal__part-thumb"
                        loading="lazy"
                        onError={event => { event.currentTarget.style.display = "none"; }}
                      />
                    )}
                    <div className="pc-proposal__part-info">
                      <div className="pc-proposal__part-title">
                        <b>{getProductName(row.product)}</b>
                        {row.quantity > 1 && <span className="pc-proposal__qty-pill">× {row.quantity}</span>}
                      </div>
                      <small>{row.type === "ram" && getRamSticksPerUnit(row.product) > 1
                        ? `Bộ gồm ${getRamSticksPerUnit(row.product)} thanh RAM` : partInfo?.[1]}</small>
                      {row.type === "ram" && ramQuantityNote && <small className="pc-proposal__ram-note">{ramQuantityNote}</small>}
                    </div>
                  </div>
                </td>
                <td className="pc-proposal__price-cell">
                  <span className="pc-proposal__price-main">{money(row.price * row.quantity)}</span>
                  {row.quantity > 1 && <small>{money(row.price)} / cái</small>}
                </td>
                {hasBuild && <td><span className={`pc-proposal__change-tag pc-proposal__change-tag--${row.change === "Giữ" ? "keep" : "swap"}`}>{row.change}</span></td>}
              </tr>;
            })}</tbody>
          </table></div>
          {hasBuild && removed.length > 0 && <p className="pc-proposal__notice">Sẽ bỏ khỏi cấu hình hiện tại: {removed.map(type => PARTS[type]?.[0] || type).join(", ")}.</p>}
          {proposal.aiAdvice && <details className="pc-proposal__advice" open><summary>💡 Vì sao AI chọn các linh kiện này?</summary>
            {changedRam && <p className="pc-proposal__ram-note">Phần giải thích dưới đây dùng số lượng RAM ban đầu.</p>}
            <div className="pc-proposal__advice-body"><FormattedAiAdvice text={proposal.aiAdvice} /></div></details>}
          <section className="proposal-evidence" aria-label="Cơ sở đề xuất"><h3>🔍 Cơ sở đề xuất & Đối chiếu kỹ thuật</h3>
            <details><summary>Thông số và mã linh kiện</summary>
              <ul className="proposal-spec-list">{rows.map(row => {
                const name = getProductName(row.product);
                const image = resolveProductImage(row.product, { allowCategoryFallback: false });
                return <li key={row.type}>
                  <div className="proposal-spec-photo">
                    {image && <img key={image} src={image} alt="" loading="lazy" onError={event => { event.currentTarget.hidden = true; }} />}
                    <span>Chưa có ảnh</span>
                  </div>
                  <div><strong>{name}</strong> · SKU {row.sku || "chưa xác định"}
                    <p>{Object.entries(getSpecBag(row.product)).map(([k,v]) => k + " = " + v).join(" · ") || "Chưa có thông số chi tiết."}</p>
                  </div>
                </li>;
              })}</ul>
            </details>
            <details><summary>Kiểm tra tương thích ({passedCount}/{evaluatedCount || checks.length})</summary>
              {checks.length ? checks.map(c => <p key={c.key} className="proposal-check-item">
                <strong>{c.explanation?.short || RULES[c.key] || c.label || c.key}</strong> · <span className="proposal-rule-tag">{c.ruleId}</span><br />
                {c.key === "ram_slots" && changedRam && !alternateRam ? `${ramQuantity} thanh / ${boardSlots} khe RAM` : c.detail}
              </p>) :
                <p>Chưa có kết quả kiểm tra cho phương án này.</p>}</details>
            <details open={ragSources.length > 0}><summary>Tài liệu tham chiếu từ RAG ({ragSources.length})</summary>
              {ragSources.length ? ragSources.map((doc, idx) => {
                const meta = doc?.metadata || {};
                const title = meta.title || meta.name || meta.label || meta.filename || doc?.id || `Tài liệu #${idx + 1}`;
                const tag = meta.rule_id || meta.doc_type || meta.category || "RAG";
                const snippet = String(doc?.text || "").trim();
                return <div key={doc?.id || `${title}-${idx}`} className="proposal-check-item">
                  <strong>{title}</strong> · <span className="proposal-rule-tag">{tag}</span>
                  {snippet && <p className="proposal-rag-snippet">{snippet.length > 360 ? `${snippet.slice(0, 360)}…` : snippet}</p>}
                </div>;
              }) :
                <p>Chưa có tài liệu RAG tham chiếu cho phương án này.</p>}
            </details>
          </section>
        </> : !busy && proposal.status === "needs_clarification" && proposal.clarification ? (
          <div className="pc-proposal__waiting" role="status">
            <div className="pc-proposal__waiting-orb" aria-hidden="true">❓</div>
            <h3>Cần bạn xác nhận thêm một ý</h3>
            <p>{proposal.clarification.question}</p>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "14px", width: "100%", maxWidth: "420px" }}>
              {(proposal.clarification.options || []).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className="pc-proposal__secondary"
                  style={{ textAlign: "left", padding: "10px 14px" }}
                  onClick={() => onClarify?.(proposal.clarification.topic, opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        ) : <div className="pc-proposal__waiting" role={proposal.status === "error" ? "alert" : "status"}>
          <div className="pc-proposal__waiting-orb" aria-hidden="true">{busy ? "⚙️" : "💡"}</div>
          <h3>{busy ? (
            proposal.progressStage === "selecting" ? "Đang chọn cấu hình…" :
            proposal.progressStage === "retrying" ? "Đang kiểm tra lại phương án…" :
            "Đang tìm linh kiện phù hợp…"
          ) : "Chưa tạo được cấu hình"}</h3>
          <p>{busy ? "Hệ thống đang kiểm tra tồn kho, độ tương thích phần cứng và phương án RAM tối ưu." : proposal.message || "Bạn có thể quay lại nhu cầu để thử lại."}</p>
        </div>}
      </div>
      {proposal.applyError && <p role="alert" className="proposal-apply-error">{proposal.applyError}</p>}
      <footer className="pc-proposal__footer">
        <div className="pc-proposal__footer-left">
          <button type="button" className="pc-proposal__secondary" disabled={isApplying} onClick={onEditRequirements}>Chỉnh nhu cầu</button>
          {proposal.retryProfile && !busy && <button type="button" className="pc-proposal__secondary" onClick={onRetry}>Thử tạo lại đề xuất</button>}
        </div>
        <div className="pc-proposal__footer-right">
          {ready && <small>{hasBuild ? "Áp dụng sẽ thay toàn bộ danh sách đang lắp." : "Bạn vẫn có thể đổi từng linh kiện sau khi áp dụng."}</small>}
          {ready && <button type="button" className="pc-proposal__apply" disabled={blocked || isApplying}
            onClick={() => onApplyBuild(overage ? { ...chosenCandidate, acceptedTotal: total } : chosenCandidate)}>
            {isApplying ? "Đang áp dụng…" : overage ? `Áp dụng và vượt ${money(overage)}` : hasBuild ? "Thay cấu hình hiện tại" : "Áp dụng cấu hình"}</button>}
        </div>
      </footer>
    </dialog>
  );
}
