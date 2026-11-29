import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import axios from "axios";

import { useAuth } from "../../hooks/useAuth";
import {
  createVnpayUrl,
  getSepayOrderPaymentInfo,
  switchOrderPaymentMethod,
  uploadPaymentReceipt
} from "../../services/order.service";
import { subscribeToOrderEvents } from "../../services/order-events.service";
import { routeConfig } from "../../routes/routeConfig";

const CheckCircleIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

const AlertTriangleIcon = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
    <line x1="12" y1="9" x2="12" y2="13" />
    <line x1="12" y1="17" x2="12.01" y2="17" />
  </svg>
);

const RefreshIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
  </svg>
);

const ClockIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </svg>
);

const DownloadIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);

const UploadIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="17 8 12 3 7 8" />
    <line x1="12" y1="3" x2="12" y2="15" />
  </svg>
);

const CopyIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="9" width="13" height="13" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

function formatCurrency(value) {
  return Number(value || 0).toLocaleString("vi-VN");
}

function formatCountdown(remainingMs) {
  const safeSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function VietQrPaymentPage() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [paymentInfo, setPaymentInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [copiedField, setCopiedField] = useState("");
  const [qrSrc, setQrSrc] = useState("");
  const [remainingMs, setRemainingMs] = useState(null);
  const [downloadingQr, setDownloadingQr] = useState(false);
  const [switchingMethod, setSwitchingMethod] = useState("");
  const [switchError, setSwitchError] = useState("");
  const [showManualUpload, setShowManualUpload] = useState(false);
  const [proofFile, setProofFile] = useState(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [uploadFeedback, setUploadFeedback] = useState({ type: "", message: "" });
  const lastPrimaryQrUrlRef = useRef("");

  const loadPaymentInfo = useCallback(
    async ({ silent = false } = {}) => {
      if (!orderId) return;
      try {
        if (!silent) setLoading(true);
        const res = await getSepayOrderPaymentInfo(orderId);
        const data = res?.data?.data || res?.data || res;
        setPaymentInfo(data);
        setErrorMessage("");
        const nextPrimaryQr = data?.qrUrl || "";
        if (nextPrimaryQr && nextPrimaryQr !== lastPrimaryQrUrlRef.current) {
          lastPrimaryQrUrlRef.current = nextPrimaryQr;
          setQrSrc(nextPrimaryQr);
        } else if (!nextPrimaryQr && data?.fallbackQrUrl) {
          setQrSrc((prev) => prev || data.fallbackQrUrl);
        }

        if (String(data?.paymentStatus || "").toUpperCase() === "PAID") {
          window.setTimeout(() => {
            navigate(`/payment/result?success=true&orderId=${encodeURIComponent(String(orderId))}&method=BANK_TRANSFER`, {
              replace: true
            });
          }, 900);
        }
      } catch (error) {
        if (!silent) {
          const msg = axios.isAxiosError(error)
            ? error.response?.data?.message || "Không thể tải thông tin thanh toán VietQR"
            : error?.message || "Không thể tải thông tin thanh toán VietQR";
          setErrorMessage(msg);
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [orderId, navigate]
  );

  useEffect(() => {
    if (!isAuthenticated || !orderId) {
      setLoading(false);
      return;
    }
    loadPaymentInfo({ silent: false });
  }, [isAuthenticated, orderId, loadPaymentInfo]);

  // Realtime SSE + 3s polling fallback until PAID or CANCELED/EXPIRED
  useEffect(() => {
    if (!isAuthenticated || !orderId) return undefined;
    const status = String(paymentInfo?.orderStatus || "").toUpperCase();
    const payStatus = String(paymentInfo?.paymentStatus || "").toUpperCase();
    if (payStatus === "PAID" || status === "CANCELED" || payStatus === "EXPIRED") {
      return undefined;
    }

    const unsubscribe = subscribeToOrderEvents((event) => {
      if (!event?.orderId || String(event.orderId) === String(orderId)) {
        loadPaymentInfo({ silent: true });
      }
    });

    const intervalId = window.setInterval(() => {
      loadPaymentInfo({ silent: true });
    }, 3000);

    return () => {
      unsubscribe();
      window.clearInterval(intervalId);
    };
  }, [isAuthenticated, orderId, paymentInfo?.orderStatus, paymentInfo?.paymentStatus, loadPaymentInfo]);

  // Live countdown timer
  useEffect(() => {
    if (!paymentInfo?.expiresAt) return undefined;
    const expiresAtMs = new Date(paymentInfo.expiresAt).getTime();
    if (!Number.isFinite(expiresAtMs)) return undefined;

    const tick = () => {
      setRemainingMs(Math.max(0, expiresAtMs - Date.now()));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [paymentInfo?.expiresAt]);

  async function handleCopy(field, value) {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(String(value));
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = String(value);
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
    setCopiedField(field);
    window.setTimeout(() => {
      setCopiedField((prev) => (prev === field ? "" : prev));
    }, 2000);
  }

  async function handleDownloadQr() {
    const activeUrl = qrSrc || paymentInfo?.qrUrl || paymentInfo?.fallbackQrUrl;
    if (!activeUrl) return;
    try {
      setDownloadingQr(true);
      const response = await fetch(activeUrl);
      if (!response.ok) throw new Error("download_failed");
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = `PCMall-VietQR-Order-${orderId}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
    } catch {
      // Fallback: open QR image directly in new tab so user can long-press/save on mobile
      window.open(activeUrl, "_blank", "noopener,noreferrer");
    } finally {
      setDownloadingQr(false);
    }
  }

  async function handleSwitchMethod(nextMethod) {
    if (!orderId) return;
    try {
      setSwitchingMethod(nextMethod);
      setSwitchError("");
      await switchOrderPaymentMethod(orderId, nextMethod);
      if (nextMethod === "VNPAY") {
        try {
          const urlRes = await createVnpayUrl(orderId, {});
          const urlData = urlRes?.data?.data || urlRes?.data || urlRes;
          if (urlData?.paymentUrl) {
            window.location.href = urlData.paymentUrl;
            return;
          }
        } catch {
          // Fallback to order detail where user can retry VNPay
        }
        navigate(routeConfig.public.orderDetail.replace(":orderId", String(orderId)), {
          replace: true,
          state: { switchMethodMessage: "Đã chuyển phương thức sang VNPay. Bạn có thể bấm 'Thanh toán VNPay ngay'." }
        });
        return;
      }
      navigate(routeConfig.public.orderDetail.replace(":orderId", String(orderId)), {
        replace: true,
        state: { switchMethodMessage: "Đã chuyển đơn hàng sang Thanh toán khi nhận hàng (COD)." }
      });
    } catch (error) {
      const msg = axios.isAxiosError(error)
        ? error.response?.data?.message || "Không thể đổi phương thức thanh toán"
        : error?.message || "Không thể đổi phương thức thanh toán";
      setSwitchError(msg);
      setSwitchingMethod("");
    }
  }

  async function handleManualProofUpload(e) {
    e.preventDefault();
    if (!orderId || !proofFile) return;
    try {
      setUploadingProof(true);
      setUploadFeedback({ type: "", message: "" });
      await uploadPaymentReceipt(orderId, proofFile);
      setProofFile(null);
      setUploadFeedback({
        type: "success",
        message: "Đã gửi ảnh biên lai chuyển khoản thành công! Bộ phận kế toán PC Mall sẽ kiểm duyệt trong giây lát."
      });
      await loadPaymentInfo({ silent: true });
    } catch (error) {
      const msg = axios.isAxiosError(error)
        ? error.response?.data?.message || "Không thể tải lên ảnh biên lai"
        : error?.message || "Không thể tải lên ảnh biên lai";
      setUploadFeedback({ type: "error", message: msg });
    } finally {
      setUploadingProof(false);
    }
  }

  if (!isAuthenticated) {
    return (
      <div style={{ maxWidth: 640, margin: "40px auto", padding: 32, borderRadius: 24, background: "#fff", border: "1px solid #e2e8f0", textAlign: "center" }}>
        <h2 style={{ margin: "0 0 12px" }}>Cần đăng nhập</h2>
        <p style={{ color: "#64748b", marginBottom: 20 }}>Vui lòng đăng nhập để xem mã QR thanh toán cho đơn hàng của bạn.</p>
        <Link to={routeConfig.public.login} style={{ padding: "12px 24px", borderRadius: 12, background: "#2563eb", color: "#fff", textDecoration: "none", fontWeight: 700 }}>
          Đăng nhập
        </Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div style={{ maxWidth: 880, margin: "40px auto", padding: 40, borderRadius: 24, background: "#fff", border: "1px solid #e2e8f0", textAlign: "center", fontWeight: 700, color: "#475569" }}>
        Đang khởi tạo mã VietQR thanh toán tự động cho đơn hàng #{orderId}...
      </div>
    );
  }

  if (errorMessage || !paymentInfo) {
    return (
      <div style={{ maxWidth: 680, margin: "40px auto", display: "grid", gap: 16 }}>
        <div style={{ padding: 24, borderRadius: 20, background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontWeight: 700 }}>
          {errorMessage || "Không tìm thấy thông tin thanh toán cho đơn hàng này."}
        </div>
        <div style={{ display: "flex", gap: 12 }}>
          <Link to={routeConfig.public.orders} style={{ padding: "12px 20px", borderRadius: 12, background: "#2563eb", color: "#fff", textDecoration: "none", fontWeight: 700 }}>
            Về danh sách đơn hàng
          </Link>
        </div>
      </div>
    );
  }

  const normalizedOrderStatus = String(paymentInfo.orderStatus || "").toUpperCase();
  const normalizedPaymentStatus = String(paymentInfo.paymentStatus || "").toUpperCase();
  const isPaid = normalizedPaymentStatus === "PAID";
  const isCanceledOrExpired = normalizedOrderStatus === "CANCELED" || normalizedPaymentStatus === "EXPIRED";
  const totalAmount = Math.round(Number(paymentInfo.amount || 0));
  const paidAmount = Math.max(0, Math.round(Number(paymentInfo.paidAmount || 0)));
  const remainingAmount =
    paymentInfo.remainingAmount !== undefined && paymentInfo.remainingAmount !== null
      ? Math.max(0, Math.round(Number(paymentInfo.remainingAmount)))
      : Math.max(0, totalAmount - paidAmount);
  const overpaidAmount = Math.max(0, Math.round(Number(paymentInfo.overpaidAmount || 0)));
  const receivedTransactions = Array.isArray(paymentInfo.receivedTransactions) ? paymentInfo.receivedTransactions : [];
  const partialTransfersCount = Math.max(receivedTransactions.length, Number(paymentInfo.partialTransfersCount || 0));
  const isPartiallyPaid = Boolean(paymentInfo.isPartiallyPaid) || (!isPaid && paidAmount > 0 && remainingAmount > 0);
  const transferableAmount = isPartiallyPaid ? remainingAmount : totalAmount;
  const progressPercent = totalAmount > 0 ? Math.min(100, Math.round((paidAmount / totalAmount) * 100)) : 0;

  const totalTimeoutMs = Math.max(1, Number(paymentInfo.timeoutMinutes || 30)) * 60 * 1000;
  const countdownRatio = remainingMs !== null ? Math.max(0, Math.min(100, (remainingMs / totalTimeoutMs) * 100)) : 100;
  const isCountdownUrgent = remainingMs !== null && remainingMs <= 5 * 60 * 1000;
  const isCountdownWarning = remainingMs !== null && !isCountdownUrgent && remainingMs <= 10 * 60 * 1000;
  const countdownAccent = isCountdownUrgent ? "#f87171" : isCountdownWarning ? "#fbbf24" : "#34d399";
  const canSwitchMethodHere = !isPaid && !isCanceledOrExpired && !isPartiallyPaid && paidAmount <= 0;

  return (
    <div style={{ maxWidth: 1020, margin: "24px auto", padding: "0 16px 40px", display: "grid", gap: 22 }}>
      <style>{`
        @keyframes sepayPulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.45; transform: scale(0.86); }
        }
        .vqr-frame {
          position: relative;
          padding: 16px;
          border-radius: 22px;
          background: #ffffff;
          border: 1.5px solid #dbeafe;
          box-shadow: 0 14px 30px -18px rgba(37, 99, 235, 0.35);
        }
        .vqr-corner {
          position: absolute;
          width: 18px;
          height: 18px;
          border-color: #2563eb;
          border-style: solid;
          pointer-events: none;
        }
        .vqr-corner--tl { top: 8px; left: 8px; border-width: 3px 0 0 3px; border-radius: 6px 0 0 0; }
        .vqr-corner--tr { top: 8px; right: 8px; border-width: 3px 3px 0 0; border-radius: 0 6px 0 0; }
        .vqr-corner--bl { bottom: 8px; left: 8px; border-width: 0 0 3px 3px; border-radius: 0 0 0 6px; }
        .vqr-corner--br { bottom: 8px; right: 8px; border-width: 0 3px 3px 0; border-radius: 0 0 6px 0; }
      `}</style>

      {/* Banking-Grade Header Banner */}
      <section
        style={{
          padding: "26px 30px",
          borderRadius: 26,
          background: isPaid
            ? "linear-gradient(135deg, #ecfdf5, #d1fae5)"
            : isCanceledOrExpired
              ? "linear-gradient(135deg, #fef2f2, #fee2e2)"
              : "linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)",
          color: isPaid ? "#065f46" : isCanceledOrExpired ? "#991b1b" : "#fff",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 20,
          flexWrap: "wrap",
          boxShadow: "0 18px 40px -18px rgba(15, 23, 42, 0.45)"
        }}
      >
        <div style={{ display: "grid", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ padding: "3px 10px", borderRadius: 999, background: isPaid || isCanceledOrExpired ? "rgba(15,23,42,0.08)" : "rgba(56,189,248,0.2)", color: isPaid ? "#065f46" : isCanceledOrExpired ? "#991b1b" : "#7dd3fc", fontSize: 11, fontWeight: 900, letterSpacing: "0.05em" }}>
              VietQR
            </span>
            <span style={{ padding: "3px 10px", borderRadius: 999, background: isPaid || isCanceledOrExpired ? "rgba(15,23,42,0.08)" : "rgba(255,255,255,0.14)", fontSize: 11, fontWeight: 850 }}>
              Napas 247
            </span>
            <span style={{ fontSize: 11.5, fontWeight: 750, opacity: 0.85 }}>
              SePay Auto-Reconciliation 24/7
            </span>
          </div>
          <h1 style={{ margin: 0, fontSize: 28, letterSpacing: "-0.03em", lineHeight: 1.2 }}>
            {isPaid
              ? `Đã thanh toán đơn hàng #${paymentInfo.orderId}`
              : isCanceledOrExpired
                ? `Đơn hàng #${paymentInfo.orderId} đã hủy / hết hạn`
                : `Quét mã VietQR thanh toán đơn #${paymentInfo.orderId}`}
          </h1>
          <div style={{ fontSize: 13.5, opacity: 0.9, maxWidth: 620, lineHeight: 1.55 }}>
            {isPaid
              ? "Hệ thống đã nhận tiền từ ngân hàng và tự động duyệt đơn. Đang chuyển sang biên lai xác nhận..."
              : isCanceledOrExpired
                ? "Phiên thanh toán cho đơn hàng này đã kết thúc. Vui lòng không chuyển khoản vào mã QR này."
                : "Tiền vào tài khoản sẽ được SePay tự động đối soát và duyệt đơn trong 2–5 giây — không cần gửi ảnh biên lai."}
          </div>
        </div>

        {!isPaid && !isCanceledOrExpired && remainingMs !== null ? (
          <div
            style={{
              padding: "14px 20px",
              borderRadius: 18,
              background: isCountdownUrgent ? "rgba(239, 68, 68, 0.22)" : "rgba(255,255,255,0.1)",
              border: `1px solid ${isCountdownUrgent ? "rgba(248,113,113,0.6)" : "rgba(255,255,255,0.2)"}`,
              textAlign: "center",
              minWidth: 168,
              display: "grid",
              gap: 6
            }}
          >
            <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", opacity: 0.85, fontWeight: 800 }}>
              {isCountdownUrgent ? "Sắp hết hạn giữ đơn" : "Thời gian giữ đơn"}
            </div>
            <div style={{ fontSize: 28, fontWeight: 900, fontFamily: "ui-monospace, monospace", color: countdownAccent, lineHeight: 1 }}>
              {formatCountdown(remainingMs)}
            </div>
            <div style={{ height: 5, borderRadius: 999, background: "rgba(255,255,255,0.18)", overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${countdownRatio}%`, background: countdownAccent, borderRadius: 999, transition: "width 0.8s linear" }} />
            </div>
          </div>
        ) : null}
      </section>

      {isPaid ? (
        <section style={{ padding: 28, borderRadius: 24, background: "#fff", border: "1px solid #a7f3d0", display: "grid", gap: 14 }}>
          <div style={{ fontSize: 20, fontWeight: 850, color: "#047857", display: "inline-flex", alignItems: "center", gap: 9 }}>
            <CheckCircleIcon /> Giao dịch đã được xác nhận tự động
          </div>
          {paymentInfo.transactionCode ? (
            <div style={{ fontSize: 14, color: "#334155" }}>
              Mã giao dịch ngân hàng: <strong style={{ fontFamily: "ui-monospace, monospace" }}>{paymentInfo.transactionCode}</strong>
            </div>
          ) : null}
          {overpaidAmount > 0 ? (
            <div style={{ padding: "12px 14px", borderRadius: 12, background: "#fffbeb", border: "1px solid #fcd34d", color: "#92400e", fontSize: 13.5, fontWeight: 650 }}>
              Hệ thống ghi nhận tổng số tiền chuyển vào là <strong>{formatCurrency(paidAmount)} VND</strong> (dư <strong>{formatCurrency(overpaidAmount)} VND</strong>). Bộ phận kế toán PC Mall sẽ kiểm tra và hỗ trợ hoàn phần tiền dư.
            </div>
          ) : null}
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <Link
              to={routeConfig.public.orderDetail.replace(":orderId", String(paymentInfo.orderId))}
              style={{ padding: "12px 20px", borderRadius: 12, background: "#059669", color: "#fff", textDecoration: "none", fontWeight: 750 }}
            >
              Xem chi tiết đơn hàng
            </Link>
            <Link
              to={routeConfig.public.orders}
              style={{ padding: "12px 20px", borderRadius: 12, border: "1px solid #cbd5e1", background: "#fff", color: "#0f172a", textDecoration: "none", fontWeight: 750 }}
            >
              Danh sách đơn hàng
            </Link>
          </div>
        </section>
      ) : isCanceledOrExpired ? (
        <section style={{ padding: 28, borderRadius: 24, background: "#fff", border: "1px solid #fecaca", display: "grid", gap: 14 }}>
          <div style={{ color: "#991b1b", fontWeight: 750, lineHeight: 1.55 }}>
            Đơn hàng này đã bị hủy hoặc quá hạn thanh toán ({paymentInfo.timeoutMinutes} phút). Tồn kho đã được hoàn trả. Nếu bạn lỡ chuyển khoản muộn, hệ thống sẽ tự động ghi nhận vào danh sách Chờ hoàn tiền.
          </div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <Link to={routeConfig.public.orders} style={{ padding: "12px 20px", borderRadius: 12, background: "#2563eb", color: "#fff", textDecoration: "none", fontWeight: 750 }}>
              Quay lại danh sách đơn hàng
            </Link>
          </div>
        </section>
      ) : (
        <section style={{ display: "grid", gap: 22, gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", alignItems: "start" }}>
          {/* Left: Dynamic VietQR + Mobile Download */}
          <div style={{ padding: 26, borderRadius: 24, background: "#fff", border: "1px solid #e2e8f0", boxShadow: "0 14px 32px -22px rgba(15, 23, 42, 0.25)", display: "grid", justifyItems: "center", gap: 16 }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 14px", borderRadius: 999, background: "#eff6ff", border: "1px solid #bfdbfe", color: "#1d4ed8", fontSize: 12.5, fontWeight: 800 }}>
              <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#2563eb", animation: "sepayPulse 1.5s ease-in-out infinite" }} />
              Đang lắng nghe giao dịch ngân hàng...
            </div>

            <div className="vqr-frame">
              <span className="vqr-corner vqr-corner--tl" />
              <span className="vqr-corner vqr-corner--tr" />
              <span className="vqr-corner vqr-corner--bl" />
              <span className="vqr-corner vqr-corner--br" />
              <img
                src={qrSrc || paymentInfo.qrUrl}
                alt={`Mã VietQR thanh toán đơn hàng #${paymentInfo.orderId}`}
                onError={(e) => {
                  if (paymentInfo.fallbackQrUrl && e.currentTarget.src !== paymentInfo.fallbackQrUrl) {
                    e.currentTarget.src = paymentInfo.fallbackQrUrl;
                  }
                }}
                style={{ width: 276, maxWidth: "100%", display: "block", borderRadius: 10, background: "#fff" }}
              />
            </div>

            <button
              type="button"
              onClick={handleDownloadQr}
              disabled={downloadingQr}
              style={{
                width: "100%",
                maxWidth: 308,
                padding: "11px 16px",
                borderRadius: 13,
                border: "1px solid #bfdbfe",
                background: "#eff6ff",
                color: "#1d4ed8",
                fontWeight: 800,
                fontSize: 13.5,
                cursor: downloadingQr ? "wait" : "pointer",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8
              }}
            >
              <DownloadIcon />
              {downloadingQr ? "Đang tải mã QR..." : "Tải ảnh mã QR (dùng trên điện thoại)"}
            </button>

            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 6 }}>
              {["MBBank", "Vietcombank", "Techcombank", "ACB", "BIDV", "VPBank", "TPBank"].map((b) => (
                <span key={b} style={{ fontSize: 11, fontWeight: 750, color: "#475569", background: "#f8fafc", border: "1px solid #e2e8f0", padding: "3px 8px", borderRadius: 999 }}>
                  {b}
                </span>
              ))}
            </div>

            <div style={{ fontSize: 12.5, color: "#64748b", textAlign: "center", lineHeight: 1.55 }}>
              Nếu dùng điện thoại, bấm <strong>Tải ảnh mã QR</strong> rồi mở App ngân hàng chọn <em>Quét QR → Chọn ảnh từ thư viện</em>.
            </div>
          </div>

          {/* Right: Transfer Details, Multi-Transfer History & Quick Switch */}
          <div style={{ padding: 26, borderRadius: 24, background: "#fff", border: "1px solid #e2e8f0", boxShadow: "0 14px 32px -22px rgba(15, 23, 42, 0.25)", display: "grid", gap: 15 }}>
            <h2 style={{ margin: 0, fontSize: 19, fontWeight: 900, color: "#0f172a" }}>Thông tin chuyển khoản chính xác</h2>

            {isPartiallyPaid ? (
              <div style={{ padding: "14px 16px", borderRadius: 16, background: "#fffbeb", border: "1.5px solid #f59e0b", display: "grid", gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 13.5, fontWeight: 850, color: "#92400e", display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <ClockIcon /> Đã nhận chuyển khoản một phần ({partialTransfersCount || 1} đợt)
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 850, color: "#b45309", background: "#fef3c7", padding: "3px 9px", borderRadius: 999 }}>
                    {progressPercent}%
                  </span>
                </div>
                <div style={{ height: 8, borderRadius: 999, background: "#fde68a", overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${progressPercent}%`, background: "linear-gradient(90deg, #f59e0b, #10b981)", borderRadius: 999, transition: "width 0.35s ease" }} />
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: 8, fontSize: 12.5 }}>
                  <div>
                    <div style={{ color: "#78350f" }}>Đã nhận</div>
                    <strong style={{ color: "#047857", fontSize: 14 }}>{formatCurrency(paidAmount)} đ</strong>
                  </div>
                  <div>
                    <div style={{ color: "#78350f" }}>Tổng đơn hàng</div>
                    <strong style={{ color: "#0f172a", fontSize: 14 }}>{formatCurrency(totalAmount)} đ</strong>
                  </div>
                  <div>
                    <div style={{ color: "#78350f" }}>Còn cần chuyển</div>
                    <strong style={{ color: "#dc2626", fontSize: 14 }}>{formatCurrency(remainingAmount)} đ</strong>
                  </div>
                </div>
                <div style={{ fontSize: 12.5, color: "#78350f", lineHeight: 1.5 }}>
                  Mã VietQR bên trái đã tự động cập nhật sang đúng số tiền còn thiếu. Bạn chỉ cần quét lại hoặc chuyển bổ sung <strong>{formatCurrency(remainingAmount)} đ</strong> với cùng nội dung <strong>{paymentInfo.transferContent}</strong>.
                </div>
              </div>
            ) : paymentInfo.paymentNote && String(paymentInfo.paymentNote).includes("nhận thiếu") ? (
              <div style={{ padding: "12px 14px", borderRadius: 14, background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
                <AlertTriangleIcon /> <span>{paymentInfo.paymentNote}</span>
              </div>
            ) : null}

            {/* Received partial transfers ledger */}
            {receivedTransactions.length > 0 ? (
              <div style={{ padding: "12px 14px", borderRadius: 14, background: "#f8fafc", border: "1px solid #e2e8f0", display: "grid", gap: 8 }}>
                <div style={{ fontSize: 12, fontWeight: 850, color: "#334155", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  Lịch sử giao dịch đã nhận ({receivedTransactions.length})
                </div>
                {receivedTransactions.map((tx, idx) => (
                  <div
                    key={`${tx.sepayId || tx.ref || idx}`}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                      padding: "8px 10px",
                      borderRadius: 10,
                      background: "#ffffff",
                      border: "1px solid #e2e8f0",
                      fontSize: 12.5
                    }}
                  >
                    <div>
                      <strong style={{ color: "#0f172a" }}>Đợt #{idx + 1} · {tx.gateway || "VietQR"}</strong>
                      <div style={{ fontSize: 11.5, color: "#64748b", fontFamily: "ui-monospace, monospace" }}>
                        {tx.ref || tx.sepayId || "—"} {tx.at ? `• ${tx.at}` : ""}
                      </div>
                    </div>
                    <strong style={{ color: "#059669", fontVariantNumeric: "tabular-nums" }}>
                      +{formatCurrency(tx.amount)} đ
                    </strong>
                  </div>
                ))}
              </div>
            ) : null}

            <div style={{ display: "grid", gap: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "11px 14px", borderRadius: 14, background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                <div>
                  <div style={{ fontSize: 11.5, color: "#64748b", fontWeight: 700 }}>Ngân hàng &amp; Chủ tài khoản</div>
                  <div style={{ fontWeight: 800, color: "#0f172a", marginTop: 2, fontSize: 14 }}>
                    {paymentInfo.bankName} ({paymentInfo.bankCode}) · {paymentInfo.accountHolder}
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "11px 14px", borderRadius: 14, background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                <div>
                  <div style={{ fontSize: 11.5, color: "#64748b", fontWeight: 700 }}>Số tài khoản</div>
                  <div style={{ fontWeight: 900, fontSize: 18, color: "#1d4ed8", fontFamily: "ui-monospace, monospace", marginTop: 2 }}>
                    {paymentInfo.accountNumber}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy("accountNumber", paymentInfo.accountNumber)}
                  style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "8px 12px", borderRadius: 10, border: "1px solid #cbd5e1", background: copiedField === "accountNumber" ? "#dcfce7" : "#fff", color: copiedField === "accountNumber" ? "#166534" : "#0f172a", fontWeight: 750, fontSize: 12, cursor: "pointer" }}
                >
                  <CopyIcon /> {copiedField === "accountNumber" ? "Đã chép" : "Sao chép"}
                </button>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "11px 14px", borderRadius: 14, background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                <div>
                  <div style={{ fontSize: 11.5, color: "#64748b", fontWeight: 700 }}>
                    {isPartiallyPaid ? "Số tiền cần chuyển bổ sung" : "Số tiền cần chuyển"}
                  </div>
                  <div style={{ fontWeight: 900, fontSize: 20, color: "#dc2626", marginTop: 2, fontVariantNumeric: "tabular-nums" }}>
                    {formatCurrency(transferableAmount)} VND
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy("amount", String(transferableAmount))}
                  style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "8px 12px", borderRadius: 10, border: "1px solid #cbd5e1", background: copiedField === "amount" ? "#dcfce7" : "#fff", color: copiedField === "amount" ? "#166534" : "#0f172a", fontWeight: 750, fontSize: 12, cursor: "pointer" }}
                >
                  <CopyIcon /> {copiedField === "amount" ? "Đã chép" : "Sao chép"}
                </button>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "13px 15px", borderRadius: 14, background: "#fffbeb", border: "1.5px solid #fcd34d" }}>
                <div>
                  <div style={{ fontSize: 11.5, color: "#92400e", fontWeight: 800 }}>Nội dung chuyển khoản (Giữ nguyên chính xác)</div>
                  <div style={{ fontWeight: 900, fontSize: 20, color: "#b45309", fontFamily: "ui-monospace, monospace", marginTop: 2 }}>
                    {paymentInfo.transferContent}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy("transferContent", paymentInfo.transferContent)}
                  style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "8px 12px", borderRadius: 10, border: "1px solid #f59e0b", background: copiedField === "transferContent" ? "#dcfce7" : "#fff", color: copiedField === "transferContent" ? "#166534" : "#b45309", fontWeight: 800, fontSize: 12, cursor: "pointer" }}
                >
                  <CopyIcon /> {copiedField === "transferContent" ? "Đã chép" : "Sao chép"}
                </button>
              </div>
            </div>

            {/* Primary Actions */}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 2 }}>
              <button
                type="button"
                onClick={() => loadPaymentInfo({ silent: false })}
                style={{ padding: "10px 16px", borderRadius: 12, border: "1px solid #2563eb", background: "#eff6ff", color: "#1d4ed8", fontWeight: 800, fontSize: 13, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 7 }}
              >
                <RefreshIcon /> Kiểm tra lại trạng thái
              </button>
              <Link
                to={routeConfig.public.orderDetail.replace(":orderId", String(paymentInfo.orderId))}
                style={{ padding: "10px 16px", borderRadius: 12, border: "1px solid #cbd5e1", background: "#fff", color: "#334155", textDecoration: "none", fontWeight: 750, fontSize: 13 }}
              >
                Chi tiết đơn hàng
              </Link>
              <Link
                to={routeConfig.public.orders}
                style={{ padding: "10px 16px", borderRadius: 12, border: "1px solid #cbd5e1", background: "#fff", color: "#334155", textDecoration: "none", fontWeight: 750, fontSize: 13 }}
              >
                Đơn hàng của tôi
              </Link>
            </div>

            {/* Quick Switch Payment Method right on QR screen (when unpaid & no partial transfer yet) */}
            {canSwitchMethodHere ? (
              <div style={{ borderTop: "1px dashed #e2e8f0", paddingTop: 12, display: "grid", gap: 8 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: "#64748b" }}>
                  Muốn thanh toán bằng cách khác?
                </div>
                {switchError ? (
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: "#b91c1c" }}>{switchError}</div>
                ) : null}
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    disabled={Boolean(switchingMethod)}
                    onClick={() => handleSwitchMethod("VNPAY")}
                    style={{ padding: "8px 14px", borderRadius: 10, border: "1px solid #c7d2fe", background: "#eef2ff", color: "#4338ca", fontSize: 12.5, fontWeight: 800, cursor: "pointer" }}
                  >
                    {switchingMethod === "VNPAY" ? "Đang chuyển..." : "Đổi sang cổng VNPay"}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(switchingMethod)}
                    onClick={() => handleSwitchMethod("COD")}
                    style={{ padding: "8px 14px", borderRadius: 10, border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a", fontSize: 12.5, fontWeight: 800, cursor: "pointer" }}
                  >
                    {switchingMethod === "COD" ? "Đang chuyển..." : "Đổi sang COD (Nhận hàng trả tiền)"}
                  </button>
                </div>
              </div>
            ) : null}

            {/* Collapsible Manual Receipt Fallback */}
            <div style={{ borderTop: "1px dashed #e2e8f0", paddingTop: 12, display: "grid", gap: 10 }}>
              <button
                type="button"
                onClick={() => setShowManualUpload((v) => !v)}
                style={{
                  background: "transparent",
                  border: "none",
                  padding: 0,
                  color: "#475569",
                  fontSize: 12.5,
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  justifySelf: "start"
                }}
              >
                <UploadIcon />
                {showManualUpload
                  ? "Ẩn khung gửi biên lai dự phòng"
                  : "Đã chuyển khoản quá 2 phút chưa tự duyệt? Gửi ảnh biên lai dự phòng"}
              </button>

              {normalizedPaymentStatus === "AWAITING_ADMIN_CONFIRMATION" ? (
                <div style={{ padding: "10px 12px", borderRadius: 12, background: "#eff6ff", border: "1px solid #bfdbfe", color: "#1d4ed8", fontSize: 12.5, fontWeight: 700 }}>
                  Hệ thống đã nhận ảnh biên lai của bạn và đang chờ kế toán xác minh (vẫn tiếp tục đối soát tự động qua SePay).
                </div>
              ) : null}

              {uploadFeedback.message ? (
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: 12,
                    background: uploadFeedback.type === "success" ? "#ecfdf5" : "#fef2f2",
                    border: `1px solid ${uploadFeedback.type === "success" ? "#a7f3d0" : "#fecaca"}`,
                    color: uploadFeedback.type === "success" ? "#047857" : "#b91c1c",
                    fontSize: 12.5,
                    fontWeight: 700
                  }}
                >
                  {uploadFeedback.message}
                </div>
              ) : null}

              {showManualUpload ? (
                <form onSubmit={handleManualProofUpload} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", padding: 12, borderRadius: 14, background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/gif,image/webp"
                    onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                    style={{ flex: "1 1 200px", fontSize: 12.5 }}
                  />
                  <button
                    type="submit"
                    disabled={!proofFile || uploadingProof}
                    style={{
                      padding: "9px 14px",
                      borderRadius: 10,
                      border: "none",
                      background: !proofFile || uploadingProof ? "#94a3b8" : "#0f172a",
                      color: "#fff",
                      fontSize: 12.5,
                      fontWeight: 750,
                      cursor: !proofFile || uploadingProof ? "not-allowed" : "pointer"
                    }}
                  >
                    {uploadingProof ? "Đang tải lên..." : "Gửi biên lai xác minh"}
                  </button>
                </form>
              ) : null}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
