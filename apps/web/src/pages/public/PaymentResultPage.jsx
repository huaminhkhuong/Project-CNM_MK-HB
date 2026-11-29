import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";

import { useAuth } from "../../hooks/useAuth";
import { createVnpayUrl, getOrderDetail, switchOrderPaymentMethod } from "../../services/order.service";
import { routeConfig } from "../../routes/routeConfig";
import { PAYMENT_STATUS_META } from "../../utils/orderStatus";
import { resolveProductImage } from "../../utils/productImage";

const CheckCircleIcon = () => (
  <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

const AlertCircleIcon = () => (
  <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="8" x2="12" y2="12" />
    <line x1="12" y1="16" x2="12.01" y2="16" />
  </svg>
);

const CopyIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="9" width="13" height="13" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

const PrinterIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="6 9 6 2 18 2 18 9" />
    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
    <rect x="6" y="14" width="12" height="8" />
  </svg>
);

function formatCurrency(value) {
  return Number(value || 0).toLocaleString("vi-VN");
}

function formatDateTime(value) {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    });
  } catch {
    return String(value);
  }
}

function getMethodLabel(method) {
  const normalized = String(method || "").toUpperCase();
  if (normalized === "BANK_TRANSFER") return "Chuyển khoản VietQR (SePay)";
  if (normalized === "VNPAY") return "Cổng thanh toán VNPay";
  if (normalized === "MOMO") return "Ví điện tử MoMo";
  if (normalized === "COD") return "Thanh toán khi nhận hàng (COD)";
  return normalized || "—";
}

function getErrorMessage(error, fallbackMessage) {
  if (axios.isAxiosError(error)) {
    return error.response?.data?.message || fallbackMessage;
  }
  return error?.message || fallbackMessage;
}

function getReasonMessage(reason) {
  const normalized = String(reason || "").trim().toLowerCase();
  if (!normalized) return "";
  if (normalized === "invalid_signature") {
    return "Chữ ký xác thực từ cổng thanh toán không hợp lệ. Giao dịch không được ghi nhận để đảm bảo an toàn.";
  }
  if (normalized === "invalid_amount") {
    return "Số tiền thanh toán không khớp với giá trị đơn hàng. Vui lòng liên hệ bộ phận hỗ trợ PC Mall.";
  }
  if (normalized === "user_cancelled" || normalized === "vnpay_24") {
    return "Bạn đã hủy giao dịch thanh toán. Đơn hàng vẫn đang chờ thanh toán và bạn có thể thử lại hoặc đổi phương thức bất cứ lúc nào.";
  }
  if (normalized === "order_canceled") {
    return "Đơn hàng đã bị hủy hoặc đã hết hạn thanh toán.";
  }
  if (normalized === "order_not_found") {
    return "Không tìm thấy đơn hàng tương ứng trên hệ thống.";
  }
  if (normalized.startsWith("vnpay_")) {
    const code = normalized.replace("vnpay_", "").toUpperCase();
    return `Giao dịch VNPay chưa hoàn tất (Mã phản hồi: ${code}). Bạn có thể thử thanh toán lại hoặc đổi sang VietQR / COD.`;
  }
  return `Lý do: ${reason}`;
}

export function PaymentResultPage() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [searchParams] = useSearchParams();
  const success = searchParams.get("success") === "true";
  const orderId = searchParams.get("orderId");
  const reason = searchParams.get("reason");
  const methodParam = String(searchParams.get("method") || "").toUpperCase();
  const reasonMessage = getReasonMessage(reason);

  const [orderSummary, setOrderSummary] = useState(null);
  const [copiedTx, setCopiedTx] = useState(false);
  const [payLoading, setPayLoading] = useState(false);
  const [switchLoadingMethod, setSwitchLoadingMethod] = useState("");
  const [payError, setPayError] = useState("");

  useEffect(() => {
    if (!orderId || !isAuthenticated) return undefined;
    let active = true;
    getOrderDetail(orderId)
      .then((res) => {
        if (!active) return;
        const data = res?.data?.data || res?.data || res;
        if (data && data.id) {
          setOrderSummary(data);
        }
      })
      .catch(() => {
        // Non-blocking: still display result from query params
      });
    return () => {
      active = false;
    };
  }, [orderId, isAuthenticated]);

  const resolvedMethod = String(orderSummary?.payment_method || orderSummary?.paymentMethod || methodParam || "").toUpperCase();
  const resolvedAmount = Number(orderSummary?.final_amount ?? orderSummary?.finalAmount ?? orderSummary?.total_amount ?? 0);
  const resolvedPaymentStatus = String(orderSummary?.payment_status || orderSummary?.paymentStatus || (success ? "PAID" : "")).toUpperCase();
  const paymentStatusLabel = PAYMENT_STATUS_META[resolvedPaymentStatus]?.label || (success ? "Đã thanh toán" : "Chưa hoàn tất");
  const transactionCode = orderSummary?.transactionCode || orderSummary?.transaction_code || null;
  const orderItems = Array.isArray(orderSummary?.OrderItem || orderSummary?.items)
    ? orderSummary.OrderItem || orderSummary.items
    : [];

  async function handleCopyTransactionCode() {
    if (!transactionCode) return;
    try {
      await navigator.clipboard.writeText(String(transactionCode));
      setCopiedTx(true);
      window.setTimeout(() => setCopiedTx(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleRetryPay() {
    if (!orderId) return;
    if (resolvedMethod === "BANK_TRANSFER") {
      navigate(routeConfig.public.paymentVietQr.replace(":orderId", String(orderId)));
      return;
    }
    try {
      setPayLoading(true);
      setPayError("");
      const urlRes = await createVnpayUrl(orderId, {});
      const urlData = urlRes?.data?.data || urlRes?.data || urlRes;
      if (urlData?.paymentUrl) {
        window.location.href = urlData.paymentUrl;
        return;
      }
      throw new Error("Không lấy được liên kết thanh toán");
    } catch (error) {
      setPayError(getErrorMessage(error, "Không thể mở lại cổng thanh toán"));
      setPayLoading(false);
    }
  }

  async function handleSwitchMethod(nextMethod) {
    if (!orderId) return;
    try {
      setSwitchLoadingMethod(nextMethod);
      setPayError("");
      await switchOrderPaymentMethod(orderId, nextMethod);
      if (nextMethod === "BANK_TRANSFER") {
        navigate(routeConfig.public.paymentVietQr.replace(":orderId", String(orderId)));
        return;
      }
      navigate(routeConfig.public.orderDetail.replace(":orderId", String(orderId)), {
        state: {
          switchMethodMessage:
            nextMethod === "COD"
              ? "Đã chuyển đơn hàng sang Thanh toán khi nhận hàng (COD)."
              : "Đã cập nhật phương thức thanh toán thành công."
        }
      });
    } catch (error) {
      setPayError(getErrorMessage(error, "Không thể đổi phương thức thanh toán cho đơn hàng này"));
      setSwitchLoadingMethod("");
    }
  }

  if (!orderId) {
    return (
      <div style={{ maxWidth: 760, margin: "28px auto", padding: "0 16px", display: "grid", gap: 20 }}>
        <section
          style={{
            padding: "30px 28px",
            borderRadius: 28,
            background: "linear-gradient(135deg, #fef2f2, #fff7ed)",
            border: "1px solid #fecaca",
            boxShadow: "0 16px 36px rgba(15, 23, 42, 0.06)",
            display: "flex",
            gap: 18,
            alignItems: "flex-start"
          }}
        >
          <div style={{ width: 56, height: 56, borderRadius: 16, background: "#fee2e2", color: "#dc2626", display: "grid", placeItems: "center", flexShrink: 0 }}>
            <AlertCircleIcon />
          </div>
          <div>
            <h1 style={{ margin: "0 0 8px", fontSize: 30, lineHeight: 1.15, letterSpacing: "-0.03em", color: "#991b1b" }}>
              Thanh toán chưa hoàn tất
            </h1>
            <p style={{ margin: 0, color: "#64748b", fontSize: 15.5, lineHeight: 1.6 }}>
              {reasonMessage || "Không tìm thấy thông tin mã đơn hàng từ cổng thanh toán. Vui lòng kiểm tra trạng thái trong danh sách đơn hàng của bạn."}
            </p>
          </div>
        </section>

        <section style={{ display: "flex", gap: 12, flexWrap: "wrap", padding: 22, borderRadius: 22, background: "#ffffff", border: "1px solid #e2e8f0" }}>
          <Link to="/orders" style={{ padding: "12px 20px", borderRadius: 14, background: "#2563eb", color: "#fff", fontWeight: 750, textDecoration: "none" }}>
            Danh sách đơn hàng
          </Link>
          <Link to="/" style={{ padding: "12px 20px", borderRadius: 14, border: "1px solid #cbd5e1", background: "#fff", fontWeight: 750, textDecoration: "none", color: "#0f172a" }}>
            Về trang chủ
          </Link>
        </section>
      </div>
    );
  }

  const canRetry =
    !success &&
    resolvedPaymentStatus !== "PAID" &&
    !["order_canceled", "order_not_found"].includes(String(reason || "").toLowerCase());

  return (
    <div style={{ maxWidth: 820, margin: "24px auto", padding: "0 16px 40px", display: "grid", gap: 20 }}>
      <style>{`
        @keyframes rcPop {
          0% { transform: scale(0.72); opacity: 0; }
          70% { transform: scale(1.06); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
        .rc-badge-icon {
          animation: rcPop 0.45s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        @media print {
          .no-print { display: none !important; }
        }
      `}</style>

      {/* Digital Receipt Card */}
      <article
        style={{
          borderRadius: 28,
          background: "#ffffff",
          border: `1px solid ${success ? "#a7f3d0" : "#fecaca"}`,
          boxShadow: "0 22px 48px -24px rgba(15, 23, 42, 0.25)",
          overflow: "hidden"
        }}
      >
        {/* Top Receipt Hero */}
        <header
          style={{
            padding: "32px 28px 28px",
            background: success
              ? "radial-gradient(circle at top right, rgba(16,185,129,0.22), transparent 55%), linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)"
              : "linear-gradient(135deg, #fef2f2 0%, #fff7ed 100%)",
            textAlign: "center",
            display: "grid",
            justifyItems: "center",
            gap: 10,
            borderBottom: `1px dashed ${success ? "#6ee7b7" : "#fca5a5"}`
          }}
        >
          <div
            className="rc-badge-icon"
            style={{
              width: 68,
              height: 68,
              borderRadius: "50%",
              background: success ? "#059669" : "#dc2626",
              color: "#ffffff",
              display: "grid",
              placeItems: "center",
              boxShadow: success
                ? "0 0 0 10px rgba(16, 185, 129, 0.16), 0 12px 24px rgba(5, 150, 105, 0.3)"
                : "0 0 0 10px rgba(239, 68, 68, 0.14), 0 12px 24px rgba(220, 38, 38, 0.25)"
            }}
          >
            {success ? <CheckCircleIcon /> : <AlertCircleIcon />}
          </div>

          <div style={{ fontSize: 11.5, fontWeight: 900, textTransform: "uppercase", letterSpacing: "0.1em", color: success ? "#047857" : "#b91c1c" }}>
            {success ? "Biên lai điện tử PC Mall" : "Thông báo giao dịch thanh toán"}
          </div>

          <h1 style={{ margin: 0, fontSize: 30, letterSpacing: "-0.03em", color: success ? "#064e3b" : "#991b1b" }}>
            {success ? "Thanh toán thành công" : "Thanh toán chưa hoàn tất"}
          </h1>

          {resolvedAmount > 0 ? (
            <div style={{ fontSize: 32, fontWeight: 950, color: success ? "#059669" : "#0f172a", fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em" }}>
              {formatCurrency(resolvedAmount)} đ
            </div>
          ) : null}

          <p style={{ margin: 0, maxWidth: 560, color: success ? "#065f46" : "#7f1d1d", fontSize: 14.5, lineHeight: 1.55 }}>
            {success
              ? resolvedMethod === "BANK_TRANSFER"
                ? "Giao dịch chuyển khoản VietQR đã được SePay xác nhận tự động. Đơn hàng đang được chuẩn bị và xuất kho."
                : "Đơn hàng của bạn đã được ghi nhận thanh toán thành công và đang chuyển sang xử lý."
              : (reasonMessage || "Giao dịch chưa hoàn tất. Bạn có thể thử thanh toán lại hoặc đổi phương thức thanh toán ngay bên dưới.")}
          </p>
        </header>

        {/* Receipt Body */}
        <div style={{ padding: "24px 28px 28px", display: "grid", gap: 18 }}>
          {/* Structured Metadata Grid */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}>
            <div style={{ padding: "12px 14px", borderRadius: 14, background: "#f8fafc", border: "1px solid #e2e8f0" }}>
              <div style={{ fontSize: 11.5, fontWeight: 750, color: "#64748b" }}>Mã đơn hàng</div>
              <div style={{ fontSize: 18, fontWeight: 900, color: "#0f172a", fontFamily: "ui-monospace, monospace", marginTop: 3 }}>
                #{orderId}
              </div>
            </div>
            <div style={{ padding: "12px 14px", borderRadius: 14, background: "#f8fafc", border: "1px solid #e2e8f0" }}>
              <div style={{ fontSize: 11.5, fontWeight: 750, color: "#64748b" }}>Phương thức</div>
              <div style={{ fontSize: 14, fontWeight: 800, color: "#0f172a", marginTop: 5 }}>
                {getMethodLabel(resolvedMethod)}
              </div>
            </div>
            <div style={{ padding: "12px 14px", borderRadius: 14, background: "#f8fafc", border: "1px solid #e2e8f0" }}>
              <div style={{ fontSize: 11.5, fontWeight: 750, color: "#64748b" }}>Trạng thái</div>
              <div style={{ fontSize: 14, fontWeight: 850, color: success ? "#047857" : "#b91c1c", marginTop: 5 }}>
                {paymentStatusLabel}
              </div>
            </div>
            {orderSummary?.created_at || orderSummary?.createdAt ? (
              <div style={{ padding: "12px 14px", borderRadius: 14, background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                <div style={{ fontSize: 11.5, fontWeight: 750, color: "#64748b" }}>Thời gian đặt</div>
                <div style={{ fontSize: 13.5, fontWeight: 750, color: "#334155", marginTop: 5 }}>
                  {formatDateTime(orderSummary.created_at || orderSummary.createdAt)}
                </div>
              </div>
            ) : null}
          </div>

          {/* Bank / Gateway Transaction Code */}
          {transactionCode ? (
            <div style={{ padding: "12px 16px", borderRadius: 14, background: "#f0fdf4", border: "1px solid #bbf7d0", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontSize: 11.5, fontWeight: 750, color: "#15803d" }}>Mã giao dịch ngân hàng / cổng thanh toán</div>
                <strong style={{ fontSize: 15, fontFamily: "ui-monospace, monospace", color: "#065f46" }}>
                  {transactionCode}
                </strong>
              </div>
              <button
                type="button"
                className="no-print"
                onClick={handleCopyTransactionCode}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "7px 12px",
                  borderRadius: 10,
                  border: "1px solid #86efac",
                  background: copiedTx ? "#059669" : "#ffffff",
                  color: copiedTx ? "#ffffff" : "#047857",
                  fontSize: 12,
                  fontWeight: 800,
                  cursor: "pointer"
                }}
              >
                <CopyIcon /> {copiedTx ? "Đã sao chép" : "Sao chép mã GD"}
              </button>
            </div>
          ) : null}

          {/* Purchased Items Snapshot */}
          {orderItems.length > 0 ? (
            <div style={{ borderTop: "1px dashed #e2e8f0", paddingTop: 14, display: "grid", gap: 10 }}>
              <div style={{ fontSize: 12.5, fontWeight: 850, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                Sản phẩm trong đơn ({orderItems.length})
              </div>
              {orderItems.slice(0, 4).map((item) => {
                const name = item.name_snapshot || item.nameSnapshot || item.productName || "Sản phẩm";
                const qty = Number(item.quantity || 1);
                const lineTotal = Number(item.line_total || item.lineTotal || Number(item.unit_price || 0) * qty);
                const imgUrl = item.ProductSku?.image_url || item.imageUrl || null;
                return (
                  <div
                    key={item.id || `${name}-${qty}`}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      padding: "8px 10px",
                      borderRadius: 12,
                      background: "#f8fafc",
                      border: "1px solid #f1f5f9"
                    }}
                  >
                    {imgUrl ? (
                      <img
                        src={resolveProductImage({ image_url: imgUrl, name })}
                        alt={name}
                        style={{ width: 42, height: 42, objectFit: "contain", borderRadius: 8, background: "#fff", border: "1px solid #e2e8f0", flexShrink: 0 }}
                      />
                    ) : null}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 750, color: "#0f172a", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {name}
                      </div>
                      <div style={{ fontSize: 12, color: "#64748b", fontWeight: 650 }}>Số lượng: ×{qty}</div>
                    </div>
                    <strong style={{ fontSize: 13.5, color: "#0f172a", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                      {formatCurrency(lineTotal)} đ
                    </strong>
                  </div>
                );
              })}
              {orderItems.length > 4 ? (
                <div style={{ fontSize: 12.5, color: "#64748b", fontWeight: 700 }}>
                  + {orderItems.length - 4} sản phẩm khác (xem đầy đủ trong Chi tiết đơn hàng)
                </div>
              ) : null}
            </div>
          ) : null}

          {payError ? (
            <div className="no-print" style={{ padding: "12px 16px", borderRadius: 12, background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontWeight: 750, fontSize: 13.5 }}>
              {payError}
            </div>
          ) : null}

          {/* Action Bar */}
          <div className="no-print" style={{ display: "flex", gap: 10, flexWrap: "wrap", paddingTop: 6, borderTop: "1px solid #f1f5f9" }}>
            <Link
              to={routeConfig.public.orderDetail.replace(":orderId", String(orderId))}
              style={{ padding: "12px 20px", borderRadius: 14, background: "#0f172a", color: "#fff", fontWeight: 800, textDecoration: "none", fontSize: 14 }}
            >
              Theo dõi đơn hàng
            </Link>
            {success ? (
              <button
                type="button"
                onClick={() => window.print()}
                style={{ padding: "12px 18px", borderRadius: 14, border: "1px solid #cbd5e1", background: "#fff", color: "#0f172a", fontWeight: 800, cursor: "pointer", fontSize: 14, display: "inline-flex", alignItems: "center", gap: 7 }}
              >
                <PrinterIcon /> In biên nhận (PDF)
              </button>
            ) : null}
            <Link
              to="/orders"
              style={{ padding: "12px 20px", borderRadius: 14, border: "1px solid #cbd5e1", background: "#fff", fontWeight: 750, textDecoration: "none", color: "#334155", fontSize: 14 }}
            >
              Danh sách đơn hàng
            </Link>

            {canRetry ? (
              <>
                <button
                  type="button"
                  disabled={payLoading || Boolean(switchLoadingMethod)}
                  onClick={handleRetryPay}
                  style={{ padding: "12px 20px", borderRadius: 14, border: "none", background: "linear-gradient(135deg, #2563eb, #1d4ed8)", color: "#fff", fontWeight: 800, cursor: "pointer", fontSize: 14 }}
                >
                  {payLoading ? "Đang mở..." : "Thử thanh toán lại"}
                </button>
                {resolvedMethod !== "BANK_TRANSFER" ? (
                  <button
                    type="button"
                    disabled={payLoading || Boolean(switchLoadingMethod)}
                    onClick={() => handleSwitchMethod("BANK_TRANSFER")}
                    style={{ padding: "12px 20px", borderRadius: 14, border: "1px solid #bfdbfe", background: "#eff6ff", color: "#1d4ed8", fontWeight: 800, cursor: "pointer", fontSize: 14 }}
                  >
                    {switchLoadingMethod === "BANK_TRANSFER" ? "Đang chuyển..." : "Đổi sang VietQR tự động"}
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={payLoading || Boolean(switchLoadingMethod)}
                  onClick={() => handleSwitchMethod("COD")}
                  style={{ padding: "12px 20px", borderRadius: 14, border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a", fontWeight: 800, cursor: "pointer", fontSize: 14 }}
                >
                  {switchLoadingMethod === "COD" ? "Đang chuyển..." : "Đổi sang COD"}
                </button>
              </>
            ) : null}
          </div>
        </div>
      </article>
    </div>
  );
}
