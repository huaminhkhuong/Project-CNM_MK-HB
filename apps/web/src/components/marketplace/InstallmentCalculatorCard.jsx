import { useMemo, useState } from "react";

import { INSTALLMENT_MIN_AMOUNT, calculateInstallmentPlans } from "../../utils/orderExtras";

function formatCurrency(value) {
  return Number(value || 0).toLocaleString("vi-VN");
}

const SUPPORTED_BANKS = ["Vietcombank", "Techcombank", "VPBank", "VIB", "Sacombank", "MBBank", "ACB", "TPBank", "HSBC", "Shinhan"];

/**
 * Transparent 0% Credit Card Installment Estimator (GearVN / CellphoneS / Phong Vu style).
 * Renders automatically for amounts >= 3,000,000 VND.
 */
export function InstallmentCalculatorCard({
  amount,
  compact = false,
  isVnpaySelected = false,
  onSelectVnpay = null
}) {
  const plans = useMemo(() => calculateInstallmentPlans(amount), [amount]);
  const [selectedMonths, setSelectedMonths] = useState(12);

  if (plans.length === 0) {
    return null;
  }

  const activePlan = plans.find((p) => p.months === selectedMonths) || plans[plans.length - 1];

  return (
    <div
      className={`inst-calc-card ${compact ? "inst-calc-card--compact" : ""}`}
    >
      <style>{`
        .inst-calc-card {
          padding: 16px 18px;
          border-radius: 16px;
          background: linear-gradient(135deg, #f8fafc 0%, #eef2ff 100%);
          border: 1px solid #c7d2fe;
          display: grid;
          gap: 12px;
        }
        .inst-calc-card--compact {
          padding: 14px 16px;
          gap: 10px;
        }
        .inst-calc-card__title {
          font-size: 14px;
          color: #1e1b4b;
        }
        .inst-calc-card--compact .inst-calc-card__title {
          font-size: 13px;
        }
        .inst-calc-card__min {
          font-size: 11.5px;
          font-weight: 700;
          color: #4338ca;
        }
        .inst-calc-card__tenor {
          padding: 8px 10px;
          border-radius: 11px;
          border: 1px solid #cbd5e1;
          background: #ffffff;
          color: #334155;
          cursor: pointer;
          text-align: center;
          display: grid;
          gap: 2px;
          transition: all 0.15s ease;
        }
        .inst-calc-card--compact .inst-calc-card__tenor {
          padding: 7px 6px;
        }
        .inst-calc-card__tenor.is-active {
          border: 1.5px solid #4f46e5;
          background: #4f46e5;
          color: #ffffff;
        }
        .inst-calc-card__summary {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
          gap: 10px;
          padding: 11px 13px;
          border-radius: 12px;
          background: #ffffff;
          border: 1px solid #e0e7ff;
        }
        .inst-calc-card__label {
          font-size: 11px;
          color: #64748b;
          font-weight: 700;
        }
        .inst-calc-card__monthly {
          font-size: 18px;
          font-weight: 900;
          color: #4338ca;
          font-variant-numeric: tabular-nums;
          margin-top: 2px;
        }
        .inst-calc-card--compact .inst-calc-card__monthly {
          font-size: 16px;
        }
        .inst-calc-card__rate {
          font-size: 14px;
          font-weight: 800;
          color: #059669;
          margin-top: 4px;
        }
        .inst-calc-card__total {
          font-size: 14px;
          font-weight: 800;
          color: #0f172a;
          font-variant-numeric: tabular-nums;
          margin-top: 4px;
        }
        .inst-calc-card__banks {
          font-size: 11.5px;
          color: #475569;
          line-height: 1.45;
        }
        .inst-calc-card__vnpay {
          padding: 6px 12px;
          border-radius: 9px;
          border: 1px solid #4f46e5;
          background: #ffffff;
          color: #4338ca;
          font-size: 12px;
          font-weight: 800;
          cursor: pointer;
          white-space: nowrap;
        }
        [data-theme="dark"] .inst-calc-card {
          background: linear-gradient(145deg, rgba(49, 46, 129, 0.28) 0%, rgba(15, 23, 42, 0.92) 100%);
          border-color: rgba(129, 140, 248, 0.34);
        }
        [data-theme="dark"] .inst-calc-card__title {
          color: #f8fafc;
        }
        [data-theme="dark"] .inst-calc-card__min {
          color: #a5b4fc;
        }
        [data-theme="dark"] .inst-calc-card__tenor {
          background: #0b1220;
          border-color: rgba(148, 163, 184, 0.3);
          color: #cbd5e1;
        }
        [data-theme="dark"] .inst-calc-card__tenor.is-active {
          background: #4f46e5;
          border-color: #818cf8;
          color: #ffffff;
        }
        [data-theme="dark"] .inst-calc-card__summary {
          background: #0b1220;
          border-color: rgba(129, 140, 248, 0.25);
        }
        [data-theme="dark"] .inst-calc-card__label {
          color: #94a3b8;
        }
        [data-theme="dark"] .inst-calc-card__monthly {
          color: #818cf8;
        }
        [data-theme="dark"] .inst-calc-card__rate {
          color: #34d399;
        }
        [data-theme="dark"] .inst-calc-card__total {
          color: #f8fafc;
        }
        [data-theme="dark"] .inst-calc-card__banks {
          color: #cbd5e1;
        }
        [data-theme="dark"] .inst-calc-card__vnpay {
          background: rgba(79, 70, 229, 0.22);
          border-color: #818cf8;
          color: #c7d2fe;
        }
      `}</style>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span
            style={{
              padding: "3px 9px",
              borderRadius: 999,
              background: "linear-gradient(135deg, #4f46e5, #2563eb)",
              color: "#ffffff",
              fontSize: 10.5,
              fontWeight: 900,
              letterSpacing: "0.04em",
              textTransform: "uppercase"
            }}
          >
            Trả góp 0%
          </span>
          <strong className="inst-calc-card__title">
            Qua thẻ tín dụng (Visa / Mastercard / JCB)
          </strong>
        </div>
        <span className="inst-calc-card__min">
          Áp dụng đơn từ {formatCurrency(INSTALLMENT_MIN_AMOUNT)} đ
        </span>
      </div>

      {/* Tenor selector pills */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 6 }}>
        {plans.map((plan) => {
          const active = plan.months === activePlan.months;
          return (
            <button
              key={plan.months}
              type="button"
              onClick={() => setSelectedMonths(plan.months)}
              className={`inst-calc-card__tenor ${active ? "is-active" : ""}`}
            >
              <span style={{ fontSize: 12, fontWeight: 850 }}>{plan.months} tháng</span>
              {!compact ? (
                <span style={{ fontSize: 10.5, fontWeight: 700, opacity: active ? 0.92 : 0.72 }}>
                  0% lãi suất
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Active plan summary */}
      <div className="inst-calc-card__summary">
        <div>
          <div className="inst-calc-card__label">Góp mỗi tháng</div>
          <div className="inst-calc-card__monthly">
            {formatCurrency(activePlan.monthlyAmount)} đ
          </div>
        </div>
        <div>
          <div className="inst-calc-card__label">Lãi suất / Chênh lệch</div>
          <div className="inst-calc-card__rate">
            0% · 0 đ
          </div>
        </div>
        <div>
          <div className="inst-calc-card__label">Tổng thanh toán ({activePlan.months} kỳ)</div>
          <div className="inst-calc-card__total">
            {formatCurrency(activePlan.totalPayable)} đ
          </div>
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span className="inst-calc-card__banks">
          Hỗ trợ 25+ ngân hàng: {SUPPORTED_BANKS.slice(0, compact ? 5 : 8).join(", ")}...
        </span>
        {typeof onSelectVnpay === "function" && !isVnpaySelected ? (
          <button
            type="button"
            onClick={onSelectVnpay}
            className="inst-calc-card__vnpay"
          >
            Chọn VNPay trả góp thẻ →
          </button>
        ) : null}
      </div>
    </div>
  );
}

