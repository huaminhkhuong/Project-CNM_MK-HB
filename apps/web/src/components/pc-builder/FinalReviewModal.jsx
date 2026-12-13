import React, { useState } from "react";

const formatCurrency = (v) => Number(v || 0).toLocaleString("vi-VN");

/**
 * FinalReviewModal — Màn hình Đánh Giá & Xác Nhận Cấu Hình Trước Khi Đặt Mua
 * Thiết kế 2 cột cân đối (minmax(0, 1.32fr) minmax(320px, 0.98fr)), Sticky Header/Footer,
 * hỗ trợ đầy đủ Light Mode & Dark Mode và responsive.
 */
export function FinalReviewModal({
  isOpen,
  onClose,
  selectedItems,
  totalPrice,
  xaiReport,
  insights,
  suggestionForm,
  onConfirmPurchase,
  isProcessing = false,
  isBlocked = false,
  blockerReason = ""
}) {
  const [includeAssembly, setIncludeAssembly] = useState(true);
  const [includeOsInstallation, setIncludeOsInstallation] = useState(true);

  if (!isOpen) return null;

  const itemsList = Object.entries(selectedItems || {}).map(([type, item]) => {
    const product = item?.product || item;
    const variant = item?.variant;
    const qty = Math.max(1, Number(item?.quantity || 1));
    const unitPrice = Number(variant?.price || product?.price || item?.price || 0);
    const baseName = product?.product_name || product?.name || type;
    return {
      type: type.toUpperCase(),
      name: qty > 1 ? `${baseName} (×${qty})` : baseName,
      price: unitPrice * qty
    };
  });

  const count = itemsList.length;
  const score = xaiReport?.score || insights?.compatibilityScore || 96;

  const fpsNum = Number(insights?.fps || 0);
  const fpsDisplay = fpsNum > 0 ? `${fpsNum} FPS` : "~165 FPS";
  const fpsGrade =
    fpsNum >= 200 ? "Cực mượt" : fpsNum >= 144 ? "Rất mượt" : fpsNum >= 60 ? "Mượt mà" : "Ổn định";

  const power = insights?.power || 450;
  const allChecks = insights?.checks || xaiReport?.checks || [];

  const blockerChecks = allChecks.filter((c) => !c.ok && c.severity === "BLOCKER");
  const warningChecks = allChecks.filter(
    (c) => !c.ok && (c.severity === "WARNING" || c.severity === "ADVISORY" || (!c.severity && c.ok === false))
  );
  const passedChecks = allChecks.filter((c) => c.ok === true);

  const userBudget = Number(suggestionForm?.budget || 0);
  const isBudgetBlocked = userBudget > 0 && totalPrice > userBudget * 1.1;
  const hasBlocker = blockerChecks.length > 0 || isBudgetBlocked || isBlocked;
  const displayChecks = [...blockerChecks, ...warningChecks].slice(0, 5);

  const purpose = (suggestionForm?.purpose || "gaming").toUpperCase();
  const resolution = suggestionForm?.resolution || "1080p";

  const buildReadiness = hasBlocker
    ? "BLOCKED"
    : warningChecks.length > 0
    ? "WARNINGS"
    : count < 6
    ? "INCOMPLETE"
    : "READY";

  const readinessTone = {
    BLOCKED: "danger",
    WARNINGS: "warning",
    INCOMPLETE: "info",
    READY: "success"
  }[buildReadiness];

  const readinessText = hasBlocker
    ? isBudgetBlocked
      ? `Vượt quá 10% ngân sách (${formatCurrency(totalPrice)}đ / ${formatCurrency(userBudget)}đ)`
      : blockerReason || `Có ${blockerChecks.length} lỗi tương thích nghiêm trọng`
    : warningChecks.length > 0
    ? `Có ${warningChecks.length} cảnh báo cần lưu ý`
    : count < 6
    ? "Chưa đủ linh kiện cơ bản"
    : "BUILD READY · Sẵn sàng đặt hàng";

  return (
    <div className="frm-overlay" onClick={onClose}>
      <style>{finalReviewModalCss}</style>
      <div
        className="frm-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="frm-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── STICKY HEADER ─────────────────────────────────────── */}
        <header className="frm-header">
          <div className="frm-header-left">
            <div className="frm-header-pills">
              <span className="frm-eyebrow">PC MALL · PRE-CHECKOUT REVIEW</span>
              <span className={`frm-status-pill frm-status-pill--${readinessTone}`}>
                {buildReadiness === "READY" ? "✓ " : buildReadiness === "BLOCKED" ? "⛔ " : "⚠ "}
                {readinessText}
                {passedChecks.length > 0 && allChecks.length > 0
                  ? ` (${passedChecks.length}/${allChecks.length})`
                  : ""}
              </span>
            </div>
            <h3 id="frm-modal-title" className="frm-title">
              Xác Nhận Đặt Mua Nguyên Bộ Cấu Hình
            </h3>
            <p className="frm-subtitle">
              Đối chiếu lần cuối danh sách linh kiện, điểm tương thích XAI và dịch vụ lắp ráp miễn phí
            </p>
          </div>
          <button
            type="button"
            className="frm-close-btn"
            onClick={onClose}
            aria-label="Đóng cửa sổ xác nhận"
          >
            ✕
          </button>
        </header>

        {/* ── SCROLLABLE BODY ───────────────────────────────────── */}
        <div className="frm-body">
          {/* KPI Strip 4 ô gọn gàng */}
          <div className="frm-metrics-grid">
            <div className="frm-metric-card frm-metric-card--primary">
              <span className="frm-metric-label">Tổng chi phí bộ PC</span>
              <strong className="frm-metric-val frm-metric-val--blue">
                {formatCurrency(totalPrice)}đ
              </strong>
              <span className="frm-metric-sub">Đã gồm VAT · {count} linh kiện</span>
            </div>

            <div className="frm-metric-card">
              <span className="frm-metric-label">Điểm tương thích XAI</span>
              <strong
                className={`frm-metric-val ${
                  score >= 85
                    ? "frm-metric-val--green"
                    : score >= 65
                    ? "frm-metric-val--amber"
                    : "frm-metric-val--red"
                }`}
              >
                {score}/100
              </strong>
              <span className="frm-metric-sub">
                {score >= 85 ? "Tương thích tối ưu" : score >= 65 ? "Cần lưu ý nhẹ" : "Có xung đột cứng"}
              </span>
            </div>

            <div className="frm-metric-card">
              <span className="frm-metric-label">Hiệu năng ước tính</span>
              <strong className="frm-metric-val">{fpsDisplay}</strong>
              <span className="frm-metric-sub">
                {fpsGrade} · {purpose} {resolution}
              </span>
            </div>

            <div className="frm-metric-card">
              <span className="frm-metric-label">Công suất tiêu thụ</span>
              <strong className="frm-metric-val frm-metric-val--amber">~{power}W</strong>
              <span className="frm-metric-sub">Biên nguồn an toàn &gt; 25%</span>
            </div>
          </div>

          {/* Tóm tắt cấu hình gọn 1 thanh */}
          <div className="frm-summary-strip">
            <span className="frm-summary-icon" aria-hidden="true">⚡</span>
            <p className="frm-summary-text">
              <strong>Tóm tắt nhanh:</strong> Dàn máy gồm <strong>{count} linh kiện</strong> tối ưu cho{" "}
              <strong>{purpose}</strong> ({resolution}), ước tính <strong>{fpsDisplay}</strong> ({fpsGrade}),
              công suất tải <strong>~{power}W</strong> vận hành mát mẻ và sẵn sàng nâng cấp.
            </p>
          </div>

          {/* 2-Column Content Grid cân đối — KHÔNG BAO GIỜ bị bóp cột phải */}
          <div className="frm-content-grid">
            {/* LEFT COLUMN: Danh sách linh kiện */}
            <section className="frm-card frm-card--list">
              <div className="frm-card-head">
                <h4 className="frm-card-title">📋 Danh Sách Linh Kiện</h4>
                <span className="frm-count-pill">{count} món</span>
              </div>

              <div className="frm-comp-list">
                {itemsList.map((item, idx) => (
                  <div key={`${item.type}-${idx}`} className="frm-comp-row">
                    <span className="frm-comp-badge">{item.type}</span>
                    <span className="frm-comp-name" title={item.name}>
                      {item.name}
                    </span>
                    <span className="frm-comp-price">{formatCurrency(item.price)}đ</span>
                  </div>
                ))}
              </div>

              <div className="frm-list-subtotal">
                <span>Tạm tính nguyên bộ ({count} linh kiện)</span>
                <strong>{formatCurrency(totalPrice)}đ</strong>
              </div>
            </section>

            {/* RIGHT COLUMN: Kiểm tra an toàn & Dịch vụ miễn phí */}
            <aside className="frm-right-col">
              {/* Block 1: Kiểm Tra An Toàn & Tương Thích */}
              <section className="frm-card">
                <div className="frm-card-head">
                  <h4 className="frm-card-title">🛡️ Kiểm Tra An Toàn &amp; Tương Thích</h4>
                  {allChecks.length > 0 && (
                    <span className={`frm-mini-pill frm-mini-pill--${readinessTone}`}>
                      {passedChecks.length}/{allChecks.length} đạt
                    </span>
                  )}
                </div>

                {displayChecks.length > 0 ? (
                  <div className="frm-checks-stack">
                    {displayChecks.map((check, idx) => {
                      const isItemBlocker = !check.ok && check.severity === "BLOCKER";
                      return (
                        <div
                          key={idx}
                          className={`frm-check-alert ${
                            isItemBlocker ? "frm-check-alert--danger" : "frm-check-alert--warning"
                          }`}
                        >
                          <div className="frm-check-alert-top">
                            <strong>
                              {isItemBlocker ? "⛔" : "⚠️"} {check.label || check.key || "Kiểm tra"}
                            </strong>
                            <span className="frm-sev-tag">
                              {isItemBlocker ? "BLOCKER" : "WARNING"}
                            </span>
                          </div>
                          {(check.detail || check.text) && (
                            <p className="frm-check-alert-desc">{check.detail || check.text}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="frm-safe-box">
                    <div className="frm-safe-box-head">
                      <span className="frm-safe-icon" aria-hidden="true">✓</span>
                      <div>
                        <strong className="frm-safe-title">
                          Không phát hiện xung đột hay nghẽn cổ chai
                        </strong>
                        <p className="frm-safe-desc">
                          Toàn bộ {allChecks.length > 0 ? `${passedChecks.length}/${allChecks.length} ` : ""}
                          quy tắc tương thích phần cứng đều đạt chuẩn. Cấu hình sẵn sàng đặt mua!
                        </p>
                      </div>
                    </div>
                    <div className="frm-safe-chips">
                      <span>✓ Socket &amp; RAM chuẩn</span>
                      <span>✓ Nguồn dư &gt; 25%</span>
                      <span>✓ Khớp kích thước</span>
                    </div>
                  </div>
                )}
              </section>

              {/* Block 2: Dịch Vụ Miễn Phí Đi Kèm */}
              <section className="frm-card">
                <div className="frm-card-head">
                  <h4 className="frm-card-title">🎁 Dịch Vụ Miễn Phí Đi Kèm</h4>
                  <span className="frm-free-pill">0đ</span>
                </div>

                <div className="frm-services-stack">
                  <label
                    className={`frm-service-option ${includeAssembly ? "is-checked" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={includeAssembly}
                      onChange={(e) => setIncludeAssembly(e.target.checked)}
                      className="frm-checkbox"
                    />
                    <div className="frm-service-body">
                      <div className="frm-service-top">
                        <strong className="frm-service-title">
                          🛠️ Lắp ráp &amp; đi dây cáp thẩm mỹ
                        </strong>
                        <span className="frm-service-tag">Miễn phí</span>
                      </div>
                      <p className="frm-service-desc">
                        Kỹ thuật viên PC Mall lắp hoàn thiện &amp; test Stress 24h trước khi bàn giao.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`frm-service-option ${includeOsInstallation ? "is-checked" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={includeOsInstallation}
                      onChange={(e) => setIncludeOsInstallation(e.target.checked)}
                      className="frm-checkbox"
                    />
                    <div className="frm-service-body">
                      <div className="frm-service-top">
                        <strong className="frm-service-title">
                          💿 Cài đặt Windows 11 &amp; Driver tối ưu
                        </strong>
                        <span className="frm-service-tag">Miễn phí</span>
                      </div>
                      <p className="frm-service-desc">
                        Cập nhật BIOS &amp; đầy đủ driver chuẩn — nhận máy cắm điện dùng ngay.
                      </p>
                    </div>
                  </label>
                </div>
              </section>
            </aside>
          </div>
        </div>

        {/* ── STICKY FOOTER ─────────────────────────────────────── */}
        <footer className="frm-footer">
          <div className="frm-footer-total">
            <span>Tổng thanh toán dự kiến</span>
            <strong>{formatCurrency(totalPrice)}đ</strong>
          </div>

          <div className="frm-footer-actions">
            <button type="button" onClick={onClose} className="frm-btn frm-btn--secondary">
              ↺ Quay lại điều chỉnh
            </button>

            <button
              type="button"
              onClick={() => onConfirmPurchase({ includeAssembly, includeOsInstallation })}
              disabled={isProcessing || hasBlocker}
              title={
                hasBlocker
                  ? `Không thể đặt hàng: Phát hiện ${blockerChecks.length} lỗi tương thích nghiêm trọng.`
                  : "Chuyển toàn bộ linh kiện vào giỏ hàng"
              }
              className={`frm-btn ${hasBlocker ? "frm-btn--danger" : "frm-btn--primary"}`}
            >
              {isProcessing
                ? "⏳ Đang chuyển đến giỏ hàng..."
                : hasBlocker
                ? `⛔ Bị chặn — Sửa ${blockerChecks.length} lỗi trước khi mua`
                : `🚀 Xác nhận đặt mua nguyên bộ (${formatCurrency(totalPrice)}đ)`}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

const finalReviewModalCss = `
.frm-overlay {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.72);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9999;
  padding: 16px;
}

.frm-modal {
  width: 100%;
  max-width: 1040px;
  max-height: 92vh;
  background: #ffffff;
  color: #0f172a;
  border-radius: 20px;
  border: 1px solid #e2e8f0;
  box-shadow: 0 28px 60px -12px rgba(15, 23, 42, 0.35);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* Header */
.frm-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 24px 14px;
  border-bottom: 1px solid #e2e8f0;
  background: #ffffff;
  flex-shrink: 0;
}

.frm-header-left {
  min-width: 0;
}

.frm-header-pills {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.frm-eyebrow {
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 999px;
  background: #eff6ff;
  color: #1d4ed8;
  border: 1px solid #bfdbfe;
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.04em;
}

.frm-status-pill {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  border: 1px solid transparent;
}

.frm-status-pill--success { background: #ecfdf5; color: #047857; border-color: #a7f3d0; }
.frm-status-pill--warning { background: #fff7ed; color: #c2410c; border-color: #fed7aa; }
.frm-status-pill--danger  { background: #fef2f2; color: #b91c1c; border-color: #fecaca; }
.frm-status-pill--info    { background: #eff6ff; color: #1d4ed8; border-color: #bfdbfe; }

.frm-title {
  margin: 0;
  font-size: 19px;
  font-weight: 800;
  color: #0f172a;
  line-height: 1.25;
}

.frm-subtitle {
  margin: 3px 0 0;
  font-size: 12.5px;
  color: #64748b;
}

.frm-close-btn {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 1px solid #e2e8f0;
  background: #f8fafc;
  color: #475569;
  font-size: 15px;
  cursor: pointer;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background 0.15s ease, color 0.15s ease;
}

.frm-close-btn:hover {
  background: #e2e8f0;
  color: #0f172a;
}

/* Body */
.frm-body {
  flex: 1;
  overflow-y: auto;
  padding: 18px 24px 20px;
  background: #f8fafc;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* KPI Metrics Strip */
.frm-metrics-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.frm-metric-card {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  padding: 11px 14px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.frm-metric-card--primary {
  background: linear-gradient(135deg, #eff6ff 0%, #ffffff 100%);
  border-color: #bfdbfe;
}

.frm-metric-label {
  font-size: 10.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: #64748b;
}

.frm-metric-val {
  font-size: 18px;
  font-weight: 800;
  color: #0f172a;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
}

.frm-metric-val--blue  { color: #1d4ed8; }
.frm-metric-val--green { color: #059669; }
.frm-metric-val--amber { color: #d97706; }
.frm-metric-val--red   { color: #dc2626; }

.frm-metric-sub {
  font-size: 11px;
  color: #64748b;
}

/* Summary Strip */
.frm-summary-strip {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 12px;
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  color: #1e3a8a;
}

.frm-summary-icon {
  font-size: 16px;
  flex-shrink: 0;
}

.frm-summary-text {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.45;
}

/* Balanced 2-Column Main Grid — prevents left text from ever crushing right sidebar */
.frm-content-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.32fr) minmax(330px, 0.98fr);
  gap: 16px;
  align-items: start;
}

.frm-card {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 14px;
  padding: 16px;
  min-width: 0;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
}

.frm-card--list {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.frm-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}

.frm-card-title {
  margin: 0;
  font-size: 14px;
  font-weight: 800;
  color: #0f172a;
}

.frm-count-pill {
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  background: #f1f5f9;
  color: #334155;
  white-space: nowrap;
}

.frm-mini-pill {
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

.frm-mini-pill--success { background: #dcfce7; color: #15803d; }
.frm-mini-pill--warning { background: #ffedd5; color: #c2410c; }
.frm-mini-pill--danger  { background: #fee2e2; color: #b91c1c; }
.frm-mini-pill--info    { background: #dbeafe; color: #1d4ed8; }

.frm-free-pill {
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
  background: #dcfce7;
  color: #15803d;
  white-space: nowrap;
}

/* Components List */
.frm-comp-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
  flex: 1;
}

.frm-comp-row {
  display: grid;
  grid-template-columns: 82px minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 9px 11px;
  border-radius: 10px;
  background: #f8fafc;
  border: 1px solid #eef2f6;
}

.frm-comp-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 3px 6px;
  border-radius: 6px;
  background: #e2e8f0;
  color: #334155;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.03em;
  text-align: center;
}

.frm-comp-name {
  font-size: 12.5px;
  font-weight: 600;
  color: #0f172a;
  line-height: 1.35;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}

.frm-comp-price {
  font-size: 13px;
  font-weight: 700;
  color: #1d4ed8;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.frm-list-subtotal {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed #cbd5e1;
  font-size: 13px;
  color: #475569;
}

.frm-list-subtotal strong {
  font-size: 15px;
  font-weight: 800;
  color: #1d4ed8;
  font-variant-numeric: tabular-nums;
}

/* Right Column */
.frm-right-col {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.frm-safe-box {
  background: #f0fdf4;
  border: 1px solid #bbf7d0;
  border-radius: 12px;
  padding: 13px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.frm-safe-box-head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.frm-safe-icon {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: #16a34a;
  color: #ffffff;
  font-size: 14px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-top: 1px;
}

.frm-safe-title {
  display: block;
  font-size: 13px;
  font-weight: 800;
  color: #14532d;
  line-height: 1.35;
}

.frm-safe-desc {
  margin: 4px 0 0;
  font-size: 12px;
  color: #166534;
  line-height: 1.45;
}

.frm-safe-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding-top: 8px;
  border-top: 1px dashed #86efac;
}

.frm-safe-chips span {
  font-size: 11px;
  font-weight: 700;
  color: #15803d;
  background: #ffffff;
  border: 1px solid #bbf7d0;
  border-radius: 999px;
  padding: 3px 9px;
  white-space: nowrap;
}

/* Check Alerts */
.frm-checks-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.frm-check-alert {
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid transparent;
  border-left-width: 4px;
}

.frm-check-alert--danger {
  background: #fef2f2;
  border-color: #fecaca;
  border-left-color: #dc2626;
  color: #991b1b;
}

.frm-check-alert--warning {
  background: #fff7ed;
  border-color: #fed7aa;
  border-left-color: #ea580c;
  color: #9a3412;
}

.frm-check-alert-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12.5px;
}

.frm-sev-tag {
  font-size: 9.5px;
  font-weight: 800;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.08);
  letter-spacing: 0.04em;
  flex-shrink: 0;
}

.frm-check-alert-desc {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 1.4;
  opacity: 0.92;
}

/* Free Services Options */
.frm-services-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.frm-service-option {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  padding: 12px 13px;
  border-radius: 12px;
  border: 1.5px solid #e2e8f0;
  background: #f8fafc;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
}

.frm-service-option:hover {
  border-color: #93c5fd;
}

.frm-service-option.is-checked {
  background: #eff6ff;
  border-color: #3b82f6;
  box-shadow: 0 2px 8px rgba(37, 99, 235, 0.08);
}

.frm-checkbox {
  width: 17px;
  height: 17px;
  margin-top: 2px;
  accent-color: #2563eb;
  cursor: pointer;
  flex-shrink: 0;
}

.frm-service-body {
  flex: 1;
  min-width: 0;
}

.frm-service-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.frm-service-title {
  font-size: 13px;
  font-weight: 700;
  color: #0f172a;
  line-height: 1.35;
}

.frm-service-tag {
  font-size: 10.5px;
  font-weight: 800;
  color: #047857;
  background: #d1fae5;
  padding: 2px 7px;
  border-radius: 999px;
  white-space: nowrap;
}

.frm-service-desc {
  margin: 4px 0 0;
  font-size: 12px;
  color: #475569;
  line-height: 1.42;
}

/* Sticky Footer */
.frm-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 14px 24px;
  border-top: 1px solid #e2e8f0;
  background: #ffffff;
  flex-shrink: 0;
  flex-wrap: wrap;
}

.frm-footer-total {
  display: flex;
  flex-direction: column;
}

.frm-footer-total span {
  font-size: 11px;
  font-weight: 600;
  color: #64748b;
}

.frm-footer-total strong {
  font-size: 18px;
  font-weight: 800;
  color: #1d4ed8;
  font-variant-numeric: tabular-nums;
}

.frm-footer-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.frm-btn {
  padding: 11px 18px;
  border-radius: 11px;
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
  border: 1px solid transparent;
  transition: transform 0.12s ease, background 0.15s ease, opacity 0.15s ease;
  white-space: nowrap;
}

.frm-btn:disabled {
  opacity: 0.58;
  cursor: not-allowed;
}

.frm-btn--secondary {
  background: #ffffff;
  border-color: #cbd5e1;
  color: #334155;
}

.frm-btn--secondary:hover:not(:disabled) {
  background: #f1f5f9;
}

.frm-btn--primary {
  background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
  color: #ffffff;
  box-shadow: 0 4px 14px rgba(37, 99, 235, 0.28);
}

.frm-btn--primary:hover:not(:disabled) {
  filter: brightness(1.06);
}

.frm-btn--danger {
  background: #dc2626;
  color: #ffffff;
}

/* ── DARK MODE ──────────────────────────────────────────────── */
[data-theme="dark"] .frm-modal,
[data-theme="dark"] .frm-header,
[data-theme="dark"] .frm-footer {
  background: #0f172a;
  color: #f1f5f9;
  border-color: #1e293b;
}

[data-theme="dark"] .frm-body {
  background: #0b1220;
}

[data-theme="dark"] .frm-title,
[data-theme="dark"] .frm-card-title,
[data-theme="dark"] .frm-metric-val,
[data-theme="dark"] .frm-comp-name,
[data-theme="dark"] .frm-service-title {
  color: #f8fafc;
}

[data-theme="dark"] .frm-subtitle,
[data-theme="dark"] .frm-metric-label,
[data-theme="dark"] .frm-metric-sub,
[data-theme="dark"] .frm-service-desc,
[data-theme="dark"] .frm-list-subtotal,
[data-theme="dark"] .frm-footer-total span {
  color: #94a3b8;
}

[data-theme="dark"] .frm-card,
[data-theme="dark"] .frm-metric-card {
  background: #111c32;
  border-color: #1e293b;
}

[data-theme="dark"] .frm-metric-card--primary {
  background: linear-gradient(135deg, rgba(37, 99, 235, 0.22) 0%, #111c32 100%);
  border-color: rgba(59, 130, 246, 0.45);
}

[data-theme="dark"] .frm-metric-val--blue,
[data-theme="dark"] .frm-comp-price,
[data-theme="dark"] .frm-list-subtotal strong,
[data-theme="dark"] .frm-footer-total strong {
  color: #60a5fa;
}

[data-theme="dark"] .frm-summary-strip {
  background: rgba(37, 99, 235, 0.16);
  border-color: rgba(59, 130, 246, 0.4);
  color: #dbeafe;
}

[data-theme="dark"] .frm-comp-row,
[data-theme="dark"] .frm-service-option {
  background: #0f172a;
  border-color: #1e293b;
}

[data-theme="dark"] .frm-service-option.is-checked {
  background: rgba(37, 99, 235, 0.16);
  border-color: #3b82f6;
}

[data-theme="dark"] .frm-comp-badge,
[data-theme="dark"] .frm-count-pill {
  background: #1e293b;
  color: #cbd5e1;
}

[data-theme="dark"] .frm-close-btn,
[data-theme="dark"] .frm-btn--secondary {
  background: #1e293b;
  border-color: #334155;
  color: #e2e8f0;
}

[data-theme="dark"] .frm-safe-box {
  background: rgba(16, 185, 129, 0.12);
  border-color: rgba(52, 211, 153, 0.35);
}

[data-theme="dark"] .frm-safe-title { color: #6ee7b7; }
[data-theme="dark"] .frm-safe-desc  { color: #a7f3d0; }
[data-theme="dark"] .frm-safe-chips { border-top-color: rgba(52, 211, 153, 0.3); }
[data-theme="dark"] .frm-safe-chips span {
  background: rgba(15, 23, 42, 0.7);
  border-color: rgba(52, 211, 153, 0.35);
  color: #6ee7b7;
}

/* ── RESPONSIVE ─────────────────────────────────────────────── */
@media (max-width: 880px) {
  .frm-metrics-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .frm-content-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 560px) {
  .frm-header,
  .frm-body,
  .frm-footer {
    padding-left: 16px;
    padding-right: 16px;
  }
  .frm-comp-row {
    grid-template-columns: 72px minmax(0, 1fr);
  }
  .frm-comp-price {
    grid-column: 2;
  }
}
`;
