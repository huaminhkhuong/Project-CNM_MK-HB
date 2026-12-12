import React, { useEffect, useState } from "react";
import { AIAdvisorPanel } from "./AIAdvisorPanel";
import { CompatibilityGauge, PowerMeter, CostTicker } from "./BuilderMetricsV2";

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

export function BuildSummarySidebar({
  xaiReport,
  totalPrice,
  selectedCount,
  insights,
  handleBuyWholeBuild,
  processingComponent,
  hasBlockerSeverity,
  isBudgetBlocked = false,
  xaiBuildReadiness,
  blockerReasonTooltip,
  isAuthenticated,
  onSaveBuild,
  onAddAllToCart,
  onShareBuild,
  onClearAll,
  handleAutoRecommend,
  suggestionFormBudget,
  visibleChecks = [],
  onOpenXaiDrawer,
  onOpenAiDrawer,
  handleRunWhatIf,
  isWhatIfLoading,
  aiInsightText,
  selectedItems,
  formatCurrency,
  onExportPdf,
  }) {
  const allChecks = Array.isArray(xaiReport?.checks) ? xaiReport.checks : [];
  const hardwareBlockerChecks = allChecks.filter(
    (c) => c?.applicable !== false && c?.ok === false && c?.severity === "BLOCKER"
  );
  const warningChecks = allChecks.filter(
    (c) => c?.applicable !== false && c?.ok === false && c?.severity !== "BLOCKER"
  );
  const isBlocked = Boolean(hasBlockerSeverity || xaiBuildReadiness === "BLOCKED");
  const isHardwareBlocker = hardwareBlockerChecks.length > 0 || (isBlocked && !isBudgetBlocked);
  const compatScore = Math.round(Number(xaiReport?.score ?? insights?.compatibilityScore ?? 100));
  const compatTone =
    selectedCount === 0
      ? "empty"
      : isBlocked
      ? "blocker"
      : warningChecks.length > 0
      ? "warn"
      : "ok";

  const orderButtonLabel =
    processingComponent === "cart"
      ? "⏳ Đang xử lý..."
      : isHardwareBlocker
      ? "🔒 Tạm khóa đặt mua (cần sửa xung đột)"
      : isBlocked
      ? "🔒 Tạm khóa đặt mua (vượt ngân sách)"
      : "🚀 Đặt Mua Nguyên Bộ";

  /* Interactive What-If Target Budget State */
  const WHATIF_MIN_BUDGET = 8000000;
  const whatIfMaxBudget = Math.max(80000000, Math.ceil((Number(totalPrice || 0) + 25000000) / 10000000) * 10000000);
  const whatIfBasePrice = totalPrice > 0 ? totalPrice : (Number(suggestionFormBudget) > 0 ? Number(suggestionFormBudget) : 20000000);
  const computeDefaultSimBudget = (base, hasBuild) => {
    const raw = hasBuild ? base + 5000000 : 20000000;
    const rounded = Math.round(raw / 1000000) * 1000000;
    return Math.min(whatIfMaxBudget, Math.max(WHATIF_MIN_BUDGET, rounded));
  };
  const [simTargetBudget, setSimTargetBudget] = useState(() =>
    computeDefaultSimBudget(whatIfBasePrice, totalPrice > 0)
  );
  const [simInputMillions, setSimInputMillions] = useState(() =>
    String(Math.round(computeDefaultSimBudget(whatIfBasePrice, totalPrice > 0) / 1000000))
  );

  useEffect(() => {
    const next = computeDefaultSimBudget(whatIfBasePrice, totalPrice > 0);
    setSimTargetBudget(next);
    setSimInputMillions(String(Math.round(next / 1000000)));
  }, [totalPrice]);

  const applySimBudget = (nextVnd) => {
    const clamped = Math.min(whatIfMaxBudget, Math.max(WHATIF_MIN_BUDGET, Math.round(nextVnd / 500000) * 500000));
    setSimTargetBudget(clamped);
    const millions = clamped / 1000000;
    setSimInputMillions(Number.isInteger(millions) ? String(millions) : millions.toFixed(1));
  };

  const simDelta = simTargetBudget - (totalPrice > 0 ? totalPrice : 0);
  const simDeltaMillions = Math.abs(simDelta) / 1000000;
  const formattedDeltaMillions = simDeltaMillions >= 1
    ? `${simDeltaMillions.toFixed(simDeltaMillions % 1 === 0 ? 0 : 1)}Tr`
    : `${Math.round(Math.abs(simDelta) / 1000)}k`;

  const QUICK_DELTAS = [
    { label: "-10Tr", value: -10000000 },
    { label: "-5Tr",  value: -5000000 },
    { label: "-2Tr",  value: -2000000 },
    { label: "+2Tr",  value: 2000000 },
    { label: "+5Tr",  value: 5000000 },
    { label: "+10Tr", value: 10000000 },
  ];

  return (
    <aside className="builder-summary" aria-label="Build summary">

      {/* V2 Cost Ticker — Tổng giá animated */}
      <CostTicker
        totalPrice={totalPrice}
        budget={Number(insights?.budget || suggestionFormBudget || 0)}
        componentCount={selectedCount}
      />

      {/* CTA Buttons V2 */}
      <div className="v2-summary-cta">
        <button
          type="button"
          className={`v2-btn-order ${isBlocked ? "v2-btn-order--blocked" : ""}`}
          onClick={handleBuyWholeBuild}
          disabled={processingComponent === "cart" || selectedCount === 0 || isBlocked}
          title={blockerReasonTooltip || "Đặt mua toàn bộ linh kiện đã chọn trong cấu hình"}
        >
          {orderButtonLabel}
        </button>

        <button
          type="button"
          className="v2-btn-pdf"
          onClick={() => onExportPdf ? onExportPdf() : window.print()}
          title="Xuất PDF báo giá cấu hình có logo PC Mall"
        >
          📄 Xuất PDF Báo Giá
        </button>
      </div>

      {/* Prominent Always-Visible Compatibility Status & XAI Action Card */}
      <div
        className={`compat-quick-card compat-quick-card--${compatTone}`}
        role={compatTone === "blocker" ? "alert" : "region"}
        aria-label="Trạng thái tương thích phần cứng"
      >
        <div className="compat-quick-card__header">
          <div className="compat-quick-card__title-wrap">
            <span className="compat-quick-card__icon" aria-hidden="true">
              {compatTone === "blocker" ? "⛔" : compatTone === "warn" ? "⚠️" : compatTone === "ok" ? "✅" : "🛡️"}
            </span>
            <strong className="compat-quick-card__title">
              {compatTone === "blocker"
                ? isHardwareBlocker
                  ? "Phát hiện xung đột linh kiện"
                  : "Vượt hạn mức ngân sách"
                : compatTone === "warn"
                ? `Có ${warningChecks.length} lưu ý tối ưu`
                : compatTone === "ok"
                ? `Tương thích ${compatScore}/100`
                : "Kiểm tra tương thích tự động"}
            </strong>
          </div>
          {compatTone !== "empty" && (
            <span className={`compat-quick-card__badge compat-quick-card__badge--${compatTone}`}>
              {compatTone === "blocker"
                ? isHardwareBlocker
                  ? `${Math.max(1, hardwareBlockerChecks.length)} LỖI`
                  : "BLOCKED"
                : compatTone === "warn"
                ? "CẢNH BÁO"
                : "READY"}
            </span>
          )}
        </div>

        <p className="compat-quick-card__desc">
          {compatTone === "blocker"
            ? blockerReasonTooltip || "Cấu hình đang có xung đột phần cứng. Vui lòng xem chi tiết và đổi linh kiện."
            : compatTone === "warn"
            ? warningChecks[0]?.detail || "Một số thông số cần lưu ý để hệ thống chạy ổn định hơn."
            : compatTone === "ok"
            ? `Đã kiểm tra ${selectedCount} linh kiện — chưa phát hiện xung đột Socket, RAM, PSU hay Case.`
            : "Khi bạn chọn linh kiện, hệ thống sẽ đối chiếu Socket, RAM, nguồn PSU & kích thước Case ngay tại đây."}
        </p>

        <button
          type="button"
          className={`compat-quick-card__btn compat-quick-card__btn--${compatTone}`}
          onClick={() => onOpenXaiDrawer(true)}
        >
          <span>
            {compatTone === "blocker"
              ? "🔍 Xem chi tiết tương thích & Sửa lỗi"
              : "🔍 Xem chi tiết tương thích"}
          </span>
          <span aria-hidden="true">→</span>
        </button>

        {compatTone === "blocker" && isHardwareBlocker && (
          <div className="compat-quick-card__hint">
            Bấm để xem bảng đối chiếu thông số & nút đổi linh kiện nhanh 1 chạm.
          </div>
        )}
      </div>

      {/* Secondary actions row */}
      <div className="summary-secondary-actions">
        <button type="button" className="btn-summary-action" onClick={onSaveBuild}>
          {isAuthenticated ? "💾 Lưu TK" : "💾 Lưu"}
        </button>
        <button type="button" className="btn-summary-action" onClick={onAddAllToCart} disabled={selectedCount === 0}>
          🛒 Giỏ hàng
        </button>
        <button type="button" className="btn-summary-action" onClick={onShareBuild}>
          🔗 Chia sẻ
        </button>
        {onClearAll && (
          <button
            type="button"
            className="btn-summary-action"
            onClick={onClearAll}
            disabled={selectedCount === 0}
            title="Xóa toàn bộ linh kiện đã chọn trong cấu hình"
            style={{ color: selectedCount > 0 ? "#dc2626" : "inherit" }}
          >
            🗑️ Reset
          </button>
        )}
      </div>

      {/* 🤖 AI Advisor CTA Button — Mở Slide-Over Drawer */}
      <button
        type="button"
        className="btn-ai-advisor-cta"
        onClick={onOpenAiDrawer}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "12px 16px",
          background: "linear-gradient(135deg, rgba(37,99,235,0.08), rgba(99,102,241,0.08))",
          border: "1.5px solid rgba(37,99,235,0.3)",
          borderRadius: 14,
          cursor: "pointer",
          transition: "all 0.2s ease",
          boxShadow: "0 4px 12px rgba(37,99,235,0.08)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 22 }}>🤖</span>
          <div style={{ textAlign: "left" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#1d4ed8", display: "flex", alignItems: "center", gap: 6 }}>
              Tư vấn cấu hình
            </div>
            <div style={{ fontSize: 11, color: "#64748b", marginTop: 1 }}>
              Đánh giá bộ máy và hỏi đáp
            </div>
          </div>
        </div>
        <span style={{ fontSize: 13, fontWeight: 700, color: "#1d4ed8" }}>Đánh giá →</span>
      </button>

      {/* V2 Compatibility Gauge */}
      <CompatibilityGauge
        score={xaiReport?.score ?? 100}
        issues={(xaiReport?.issues || []).map(i => i.detail || i.message || String(i)).filter(Boolean)}
        isChecking={false}
      />

      {/* Interactive What-If Budget Simulator */}
      <div className="whatif-widget">
        <div className="whatif-header">
          <span className="whatif-title">🔮 WHAT-IF SIMULATION</span>
          <span
            className={`whatif-delta-pill ${
              totalPrice === 0 || simDelta === 0
                ? "whatif-delta-pill--neutral"
                : simDelta > 0
                ? "whatif-delta-pill--up"
                : "whatif-delta-pill--down"
            }`}
          >
            {totalPrice === 0 || simDelta === 0
              ? "Mô phỏng tự chọn"
              : simDelta > 0
              ? `▲ +${formattedDeltaMillions} Nâng cấp`
              : `▼ -${formattedDeltaMillions} Tiết kiệm`}
          </span>
        </div>

        <p className="whatif-desc">
          Điều chỉnh mức ngân sách muốn thử để xem trước linh kiện &amp; FPS dự kiến:
        </p>

        {/* Direct budget input (millions VND) */}
        <div className="whatif-budget-control">
          <label htmlFor="whatif-budget-input" className="whatif-budget-label">
            Mục tiêu:
          </label>
          <div className="whatif-input-group">
            <input
              id="whatif-budget-input"
              type="number"
              min={8}
              max={Math.round(whatIfMaxBudget / 1000000)}
              step={1}
              value={simInputMillions}
              disabled={isWhatIfLoading}
              aria-label="Ngân sách mô phỏng (triệu đồng)"
              className="whatif-number-input"
              onChange={(e) => {
                const raw = e.target.value;
                setSimInputMillions(raw);
                const num = Number(raw);
                if (Number.isFinite(num) && num >= 8) {
                  setSimTargetBudget(Math.min(whatIfMaxBudget, Math.max(WHATIF_MIN_BUDGET, Math.round(num * 1000000))));
                }
              }}
              onBlur={() => {
                const num = Number(simInputMillions);
                if (!Number.isFinite(num) || num < 8) {
                  applySimBudget(WHATIF_MIN_BUDGET);
                } else {
                  applySimBudget(num * 1000000);
                }
              }}
            />
            <span className="whatif-input-unit">triệu đ</span>
          </div>
          <span className="whatif-budget-exact">
            {formatCurrency ? `${formatCurrency(simTargetBudget)}đ` : `${simTargetBudget.toLocaleString("vi-VN")}đ`}
          </span>
        </div>

        {/* Range Slider */}
        <div className="whatif-slider-wrap">
          <input
            type="range"
            min={WHATIF_MIN_BUDGET}
            max={whatIfMaxBudget}
            step={1000000}
            value={simTargetBudget}
            disabled={isWhatIfLoading}
            aria-label="Kéo chọn ngân sách mô phỏng"
            className="whatif-slider"
            onChange={(e) => applySimBudget(Number(e.target.value))}
          />
          <div className="whatif-slider-ticks" aria-hidden="true">
            <span>8Tr</span>
            <span>{Math.round((WHATIF_MIN_BUDGET + whatIfMaxBudget) / 2000000)}Tr</span>
            <span>{Math.round(whatIfMaxBudget / 1000000)}Tr</span>
          </div>
        </div>

        {/* Quick Delta Chips */}
        <div className="whatif-chips" role="group" aria-label="Điều chỉnh nhanh ngân sách">
          {QUICK_DELTAS.map((chip) => {
            const chipTarget = Math.min(
              whatIfMaxBudget,
              Math.max(WHATIF_MIN_BUDGET, Math.round((whatIfBasePrice + chip.value) / 500000) * 500000)
            );
            const isActive = Math.abs(simTargetBudget - chipTarget) < 500000;
            return (
              <button
                key={chip.label}
                type="button"
                disabled={isWhatIfLoading}
                className={`whatif-chip ${chip.value > 0 ? "whatif-chip--up" : "whatif-chip--down"} ${isActive ? "is-active" : ""}`}
                onClick={() => applySimBudget(whatIfBasePrice + chip.value)}
                title={`Đặt ngân sách mô phỏng: ${chipTarget.toLocaleString("vi-VN")}đ`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Primary Run Simulation CTA */}
        <button
          type="button"
          className="whatif-run-btn"
          disabled={isWhatIfLoading}
          onClick={() => handleRunWhatIf(simTargetBudget - whatIfBasePrice, simTargetBudget)}
        >
          {isWhatIfLoading
            ? "⏳ Đang mô phỏng cấu hình..."
            : `🚀 Mô phỏng dàn ${(simTargetBudget / 1000000).toFixed(simTargetBudget % 1000000 === 0 ? 0 : 1)}Tr →`}
        </button>
      </div>

      {/* Build Health 5-Dimensional Scorecard */}
      <div className="summary-section">
        <div className="summary-section__header">
          <span className="summary-section__title">Sức Khỏe Build (5 Scores)</span>
          <span style={{ fontSize: "10px", fontWeight: 700, color: xaiReport.compatible ? "var(--c-success)" : "var(--c-warning)" }}>
            {xaiReport.compatible ? "✓ READY" : "⚠ Sửa lỗi"}
          </span>
        </div>

        <div className="compat-score-row">
          <ScoreRing score={xaiReport.score} />
          <div className="compat-score-info">
            <h4 className="compat-score-title">Compatibility & Readiness</h4>
            <p className="compat-score-desc">{insights.recommendation}</p>
          </div>
        </div>

        {/* 5-Dimensional Scorecard Grid */}
        <div className="scorecard-grid">
          <div className="scorecard-item">
            <span className="scorecard-label">Tương thích</span>
            <span className="scorecard-val">{xaiReport.scores?.compatibilityScore ?? xaiReport.score ?? 0}%</span>
          </div>
          <div className="scorecard-item">
            <span className="scorecard-label">Hiệu năng</span>
            <span className="scorecard-val">{xaiReport.scores?.performanceScore ?? 0}%</span>
          </div>
          <div className="scorecard-item">
            <span className="scorecard-label">P/P Giá trị</span>
            <span className="scorecard-val">{xaiReport.scores?.valueScore ?? 0}%</span>
          </div>
          <div className="scorecard-item">
            <span className="scorecard-label">Điện / Tản</span>
            <span className="scorecard-val">{xaiReport.scores?.powerThermalScore ?? 0}%</span>
          </div>
          <div className="scorecard-item">
            <span className="scorecard-label">Nâng cấp</span>
            <span className="scorecard-val">{xaiReport.scores?.upgradeScore ?? 0}%</span>
          </div>
        </div>

        {/* Check items with 4-level Severity Badges */}
        <div className="compat-checks" style={{ marginTop: "10px" }}>
          {visibleChecks.map((check) => {
            const severity = check.severity || (check.ok ? "INFO" : "WARNING");
            const severityStyles = {
              BLOCKER:  { bg: "#fff1f2", color: "#be123c", border: "#fecdd3", label: "BLOCKER" },
              WARNING:  { bg: "#fff7ed", color: "#ea580c", border: "#ffedd5", label: "WARNING" },
              ADVISORY: { bg: "#fffbeb", color: "#d97706", border: "#fef3c7", label: "ADVISORY" },
              INFO:     { bg: "#f0fdf4", color: "#16a34a", border: "#bbf7d0", label: "INFO" }
            };
            const sStyle = severityStyles[severity] || severityStyles.INFO;
            const icon = check.ok ? "✓" : severity === "BLOCKER" ? "⛔" : "⚠";

            return (
              <div
                key={check.label}
                className="compat-check"
                style={{
                  backgroundColor: sStyle.bg,
                  border: `1px solid ${sStyle.border}`,
                  padding: "8px 12px",
                  borderRadius: "8px",
                  marginBottom: "6px",
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "8px"
                }}
              >
                <span className="compat-check__icon" style={{ color: sStyle.color, fontWeight: "bold" }} aria-hidden>{icon}</span>
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span className="compat-check__label" style={{ fontWeight: "700", fontSize: "12px", color: "#0f172a" }}>{check.label}</span>
                    <span style={{
                      fontSize: "10px",
                      fontWeight: "800",
                      padding: "1px 6px",
                      borderRadius: "4px",
                      backgroundColor: sStyle.color,
                      color: "#ffffff"
                    }}>
                      {sStyle.label}
                    </span>
                  </div>
                  <span className="compat-check__detail" style={{ fontSize: "11px", color: "#475569", marginTop: "2px", display: "block" }}>{check.detail}</span>
                </div>
              </div>
            );
          })}
        </div>

        <button type="button" className="btn-compat-detail" onClick={() => onOpenXaiDrawer(true)}>
          Xem chi tiết tương thích →
        </button>
      </div>

      {/* AI Insight */}
      <div className="ai-insight">
        <div className="ai-insight__header">
          <span className="ai-insight__icon">⚡</span>
          <span className="ai-insight__title">Hiệu năng ước tính</span>
        </div>
        <div className="ai-insight__text">
          {aiInsightText}
        </div>
        <div className="ai-insight__benchmark-note" style={{ fontSize: "11px", color: "#64748b", marginTop: "8px", borderTop: "1px dashed #e2e8f0", paddingTop: "6px", lineHeight: "1.4" }}>
          🎮 <em>Cơ sở FPS: Đo lường từ 3DMark TimeSpy & game AAA thiết lập High Settings ở độ phân giải tương ứng.</em>
        </div>
      </div>

    </aside>
  );
}
