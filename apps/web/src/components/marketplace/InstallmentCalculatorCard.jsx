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
      style={{
        padding: compact ? "14px 16px" : "16px 18px",
        borderRadius: 16,
        background: "linear-gradient(135deg, #f8fafc 0%, #eef2ff 100%)",
        border: "1px solid #c7d2fe",
        display: "grid",
        gap: compact ? 10 : 12
      }}
    >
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
          <strong style={{ fontSize: compact ? 13 : 14, color: "#1e1b4b" }}>
            Qua thẻ tín dụng (Visa / Mastercard / JCB)
          </strong>
        </div>
        <span style={{ fontSize: 11.5, fontWeight: 750, color: "#4338ca" }}>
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
              style={{
                padding: compact ? "7px 6px" : "8px 10px",
                borderRadius: 11,
                border: active ? "1.5px solid #4f46e5" : "1px solid #cbd5e1",
                background: active ? "#4f46e5" : "#ffffff",
                color: active ? "#ffffff" : "#334155",
                cursor: "pointer",
                textAlign: "center",
                display: "grid",
                gap: 2,
                transition: "all 0.15s ease"
              }}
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
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
          gap: 10,
          padding: "11px 13px",
          borderRadius: 12,
          background: "#ffffff",
          border: "1px solid #e0e7ff"
        }}
      >
        <div>
          <div style={{ fontSize: 11, color: "#64748b", fontWeight: 700 }}>Góp mỗi tháng</div>
          <div style={{ fontSize: compact ? 16 : 18, fontWeight: 950, color: "#4338ca", fontVariantNumeric: "tabular-nums", marginTop: 2 }}>
            {formatCurrency(activePlan.monthlyAmount)} đ
          </div>
        </div>
        <div>
          <div style={{ fontSize: 11, color: "#64748b", fontWeight: 700 }}>Lãi suất / Chênh lệch</div>
          <div style={{ fontSize: 14, fontWeight: 850, color: "#059669", marginTop: 4 }}>
            0% · 0 đ
          </div>
        </div>
        <div>
          <div style={{ fontSize: 11, color: "#64748b", fontWeight: 700 }}>Tổng thanh toán ({activePlan.months} kỳ)</div>
          <div style={{ fontSize: 14, fontWeight: 850, color: "#0f172a", fontVariantNumeric: "tabular-nums", marginTop: 4 }}>
            {formatCurrency(activePlan.totalPayable)} đ
          </div>
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span style={{ fontSize: 11.5, color: "#475569", lineHeight: 1.45 }}>
          Hỗ trợ 25+ ngân hàng: {SUPPORTED_BANKS.slice(0, compact ? 5 : 8).join(", ")}...
        </span>
        {typeof onSelectVnpay === "function" && !isVnpaySelected ? (
          <button
            type="button"
            onClick={onSelectVnpay}
            style={{
              padding: "6px 12px",
              borderRadius: 9,
              border: "1px solid #4f46e5",
              background: "#ffffff",
              color: "#4338ca",
              fontSize: 12,
              fontWeight: 800,
              cursor: "pointer",
              whiteSpace: "nowrap"
            }}
          >
            Chọn VNPay trả góp thẻ →
          </button>
        ) : null}
      </div>
    </div>
  );
}

