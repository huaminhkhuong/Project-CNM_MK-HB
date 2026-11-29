import { useCallback, useEffect, useState } from "react";

import { AdminAlerts, AdminPage, useAdminToast } from "../../components/admin/AdminUi";
import { approvePaymentProof, getAdminPaymentOrders, refundOrderPayment } from "../../services/order.service";
import { formatAdminNumber, getAdminErrorMessage } from "../../utils/adminUi";
import "../../styles/admin-ai-studio.css";
import "../../styles/admin-catalog-studio.css";

const API_ORIGIN = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/api\/?$/, "");
const PAGE_SIZE = 12;

const QUICK_REJECTION_REASONS = [
  "Ảnh biên lai mờ, không rõ mã giao dịch",
  "Số tiền chuyển khoản không khớp giá trị đơn hàng",
  "Sai nội dung chuyển khoản / không tìm thấy giao dịch"
];

const EMPTY_SUMMARY = {
  total: 0,
  awaitingApprovalCount: 0,
  partialCount: 0,
  overpaidCount: 0,
  refundPendingCount: 0,
  refundQueueCount: 0,
  refundedCount: 0,
  paidCount: 0,
  rejectedCount: 0,
  otherCount: 0,
  totalCollectedAmount: 0,
  totalRefundDueAmount: 0
};

function resolveUploadUrl(path) {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_ORIGIN}${path.startsWith("/") ? path : `/${path}`}`;
}

function getRawPaymentStatus(order) {
  return String(order?.payment_status || order?.paymentStatus || "").toUpperCase();
}

function getRawOrderStatus(order) {
  return String(order?.status || "").toUpperCase();
}

function getFinalAmount(order) {
  return Math.round(Number(order?.final_amount ?? order?.finalAmount ?? order?.total_amount ?? 0));
}

function getPaidAmount(order) {
  return Math.max(0, Math.round(Number(order?.paidAmount ?? order?.paid_amount ?? 0)));
}

function getOverpaidAmount(order) {
  return Math.max(0, Math.round(Number(order?.overpaidAmount ?? order?.overpaid_amount ?? Math.max(0, getPaidAmount(order) - getFinalAmount(order)))));
}

function getRefundDueAmount(order) {
  if (order?.refundDueAmount !== undefined && order?.refundDueAmount !== null) {
    return Math.max(0, Math.round(Number(order.refundDueAmount)));
  }
  const status = getRawPaymentStatus(order);
  const orderStatus = getRawOrderStatus(order);
  const paid = getPaidAmount(order);
  const overpaid = getOverpaidAmount(order);
  if (status === "REFUND_PENDING" || (orderStatus === "CANCELED" && paid > 0 && status !== "REFUNDED")) {
    return paid;
  }
  if (status === "PAID" && overpaid > 0) {
    return overpaid;
  }
  return 0;
}

function isAwaitingApproval(order) {
  const status = getRawPaymentStatus(order);
  return status === "AWAITING_ADMIN_CONFIRMATION" || status === "PENDING_VERIFICATION";
}

function isPartiallyPaid(order) {
  const status = getRawPaymentStatus(order);
  const orderStatus = getRawOrderStatus(order);
  const paid = getPaidAmount(order);
  const expected = getFinalAmount(order);
  return orderStatus === "PENDING" && status !== "PAID" && paid > 0 && paid < expected;
}

function getPaymentStatusMeta(order) {
  const status = getRawPaymentStatus(order);
  const overpaid = getOverpaidAmount(order);
  const refundDue = getRefundDueAmount(order);

  if (status === "REFUND_PENDING" || (getRawOrderStatus(order) === "CANCELED" && refundDue > 0)) {
    return { label: "Chờ hoàn tiền", bg: "#fef2f2", color: "#b91c1c", border: "#fca5a5", dot: "#dc2626" };
  }
  if (status === "REFUNDED") {
    return { label: "Đã hoàn tiền", bg: "#f0fdfa", color: "#0f766e", border: "#99f6e4", dot: "#14b8a6" };
  }
  if (status === "PAID" && overpaid > 0) {
    return { label: "Đã TT • Chuyển dư", bg: "#fff7ed", color: "#c2410c", border: "#fdba74", dot: "#ea580c" };
  }
  if (status === "PAID") {
    return { label: "Đã thanh toán", bg: "#ecfdf5", color: "#047857", border: "#a7f3d0", dot: "#10b981" };
  }
  if (isPartiallyPaid(order)) {
    return { label: "Chuyển thiếu (1 phần)", bg: "#fffbeb", color: "#b45309", border: "#fcd34d", dot: "#f59e0b" };
  }
  if (status === "REJECTED") {
    return { label: "Đã từ chối", bg: "#fef2f2", color: "#b91c1c", border: "#fecaca", dot: "#ef4444" };
  }
  if (isAwaitingApproval(order)) {
    return { label: "Chờ admin xác nhận", bg: "#fffbeb", color: "#b45309", border: "#fde68a", dot: "#f59e0b" };
  }
  if (status === "PENDING_GATEWAY" || status === "PENDING") {
    return { label: "Chờ chuyển khoản QR", bg: "#eff6ff", color: "#1d4ed8", border: "#bfdbfe", dot: "#3b82f6" };
  }
  if (status === "EXPIRED") {
    return { label: "Hết hạn thanh toán", bg: "#f1f5f9", color: "#475569", border: "#cbd5e1", dot: "#94a3b8" };
  }
  return { label: status || "Chưa cập nhật", bg: "#f1f5f9", color: "#475569", border: "#cbd5e1", dot: "#94a3b8" };
}

function formatCurrency(value) {
  return Number(value || 0).toLocaleString("vi-VN");
}

function formatDateTime(dateStr) {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleString("vi-VN");
}

const PAYMENT_METHOD_FILTER_OPTIONS = [
  { value: "BANK_TRANSFER", label: "Chuyển khoản VietQR (SePay)" },
  { value: "ALL", label: "Tất cả phương thức" },
  { value: "VNPAY", label: "Cổng thanh toán VNPay" },
  { value: "COD", label: "Thanh toán khi nhận hàng (COD)" }
];

function getMethodBadgeLabel(method) {
  const m = String(method || "").toUpperCase();
  if (m === "BANK_TRANSFER") return "VietQR";
  if (m === "VNPAY") return "VNPay";
  if (m === "MOMO") return "MoMo";
  return m || "COD";
}

export function AdminPaymentApprovalPage() {
  const [orders, setOrders] = useState([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [paymentMethodFilter, setPaymentMethodFilter] = useState("BANK_TRANSFER");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [searchKeyword, setSearchKeyword] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [refundReference, setRefundReference] = useState("");
  const [refundNote, setRefundNote] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [zoomUrl, setZoomUrl] = useState(null);

  useAdminToast(successMessage, () => setSuccessMessage(""));

  // Debounce server-side search keyword
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchKeyword.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchKeyword]);

  const loadPendingPayments = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMessage("");
      const payload = await getAdminPaymentOrders({
        page,
        limit: PAGE_SIZE,
        paymentMethod: paymentMethodFilter,
        reconciliation: statusFilter,
        ...(debouncedSearch ? { search: debouncedSearch } : {})
      });
      setOrders(Array.isArray(payload?.data) ? payload.data : []);
      setPagination(
        payload?.pagination || {
          page,
          limit: PAGE_SIZE,
          total: Array.isArray(payload?.data) ? payload.data.length : 0,
          totalPages: 1
        }
      );
      if (payload?.summary) {
        setSummary({ ...EMPTY_SUMMARY, ...payload.summary });
      }
    } catch (error) {
      setErrorMessage(getAdminErrorMessage(error, "Không thể tải danh sách giao dịch thanh toán."));
    } finally {
      setLoading(false);
    }
  }, [page, paymentMethodFilter, statusFilter, debouncedSearch]);

  useEffect(() => {
    loadPendingPayments();
  }, [loadPendingPayments]);

  function handleSelectFilter(nextFilter) {
    setStatusFilter(nextFilter);
    setPage(1);
  }

  function handleOpenDetail(order) {
    setSelectedOrder(order);
    setRejectionReason("");
    setRefundReference("");
    setRefundNote("");
  }

  async function handleApprove(orderId, approved) {
    if (!approved && !rejectionReason.trim()) {
      alert("Vui lòng nhập lý do từ chối minh chứng thanh toán.");
      return;
    }
    if (!confirm(approved ? "Xác nhận duyệt thanh toán cho đơn hàng này?" : "Xác nhận từ chối minh chứng thanh toán này?")) return;

    try {
      setActionLoading(true);
      setErrorMessage("");
      setSuccessMessage("");
      await approvePaymentProof(orderId, {
        approved,
        rejectionReason: approved ? null : rejectionReason.trim() || "Minh chứng thanh toán không hợp lệ"
      });
      setSuccessMessage(approved ? `Đã duyệt thanh toán cho đơn #${orderId} thành công!` : `Đã từ chối minh chứng đơn #${orderId}.`);
      await loadPendingPayments();
      setSelectedOrder(null);
      setRejectionReason("");
    } catch (error) {
      setErrorMessage(getAdminErrorMessage(error, "Không thể xử lý thanh toán."));
    } finally {
      setActionLoading(false);
    }
  }

  async function handleConfirmRefund(order) {
    const due = getRefundDueAmount(order);
    const isOverpaid = getRawPaymentStatus(order) === "PAID" && getOverpaidAmount(order) > 0;
    const confirmText = isOverpaid
      ? `Xác nhận đã hoàn trả phần tiền chuyển dư ${formatCurrency(due)} đ cho đơn #${order.id}?`
      : `Xác nhận đã hoàn trả ${formatCurrency(due)} đ cho đơn #${order.id} và chuyển trạng thái sang ĐÃ HOÀN TIỀN?`;
    if (!confirm(confirmText)) return;

    try {
      setActionLoading(true);
      setErrorMessage("");
      setSuccessMessage("");
      const res = await refundOrderPayment(order.id, {
        refundAmount: due > 0 ? due : undefined,
        refundReference: refundReference.trim() || undefined,
        note: refundNote.trim() || undefined
      });
      setSuccessMessage(res?.message || `Đã xác nhận hoàn tiền cho đơn #${order.id}.`);
      await loadPendingPayments();
      setSelectedOrder(null);
      setRefundReference("");
      setRefundNote("");
    } catch (error) {
      setErrorMessage(getAdminErrorMessage(error, "Không thể xác nhận hoàn tiền."));
    } finally {
      setActionLoading(false);
    }
  }

  const selectedProofUrl = selectedOrder
    ? resolveUploadUrl(
        selectedOrder.payment_proof ||
          selectedOrder.paymentProof ||
          selectedOrder.proof_image_url ||
          selectedOrder.proofImageUrl
      )
    : "";
  const selectedRefundDue = selectedOrder ? getRefundDueAmount(selectedOrder) : 0;
  const selectedPaid = selectedOrder ? getPaidAmount(selectedOrder) : 0;
  const selectedFinal = selectedOrder ? getFinalAmount(selectedOrder) : 0;
  const selectedOverpaid = selectedOrder ? getOverpaidAmount(selectedOrder) : 0;

  return (
    <AdminPage>
      <div className="cat-studio-shell">
        {/* ==================== EXECUTIVE PAYMENT RECONCILIATION HERO ==================== */}
        <section className="ai-studio-hero">
          <div className="ai-studio-hero-top">
            <div>
              <div className="ai-studio-hero-badges">
                <span
                  className="ai-studio-live-pill"
                  style={
                    summary.refundQueueCount > 0 || summary.awaitingApprovalCount > 0
                      ? { background: "rgba(245,158,11,0.18)", borderColor: "rgba(251,191,36,0.45)", color: "#fcd34d" }
                      : undefined
                  }
                >
                  <span
                    className="ai-studio-live-dot"
                    style={summary.refundQueueCount > 0 ? { background: "#f87171" } : summary.awaitingApprovalCount > 0 ? { background: "#fbbf24" } : undefined}
                  />
                  {summary.refundQueueCount > 0
                    ? `${summary.refundQueueCount} Đơn Cần Xử Lý Hoàn Tiền`
                    : summary.awaitingApprovalCount > 0
                      ? `${summary.awaitingApprovalCount} Minh Chứng Chờ Duyệt`
                      : "SePay VietQR & Reconciliation Center"}
                </span>
                <span className="ai-studio-tech-pill">Phân Trang Server-Side • Đối Soát Chuyển Thiếu & Hoàn Tiền</span>
              </div>
              <h1 className="ai-studio-hero-title">Trung Tâm Đối Soát & Kiểm Duyệt Thanh Toán</h1>
              <p className="ai-studio-hero-desc">
                Theo dõi giao dịch SePay VietQR tự động, kiểm duyệt biên lai thủ công, xử lý đơn chuyển khoản nhiều đợt và xác nhận hoàn tiền cho các ca chuyển muộn hoặc chuyển dư.
              </p>
            </div>

            <button
              type="button"
              className="ai-studio-hero-cta"
              onClick={loadPendingPayments}
              disabled={loading}
            >
              <svg className={loading ? "ai-studio-spin" : ""} width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
                <path d="M21 3v5h-5" />
              </svg>
              <span>{loading ? "Đang tải..." : "Làm Mới Giao Dịch"}</span>
            </button>
          </div>

          <div className="ai-studio-kpi-grid">
            <div className="ai-studio-kpi" style={{ "--kpi-accent": "#38bdf8" }}>
              <div className="ai-studio-kpi-head">
                <span className="ai-studio-kpi-label">Tổng giao dịch</span>
                <span className="ai-studio-kpi-icon">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><rect x="2" y="5" width="20" height="14" rx="2" /><line x1="2" y1="10" x2="22" y2="10" /></svg>
                </span>
              </div>
              <div className="ai-studio-kpi-value">{formatAdminNumber(summary.total)}</div>
              <div className="ai-studio-kpi-hint">
                {PAYMENT_METHOD_FILTER_OPTIONS.find((opt) => opt.value === paymentMethodFilter)?.label || paymentMethodFilter}
              </div>
            </div>

            <div className="ai-studio-kpi" style={{ "--kpi-accent": "#fbbf24" }}>
              <div className="ai-studio-kpi-head">
                <span className="ai-studio-kpi-label">Chờ duyệt / Chuyển thiếu</span>
                <span className="ai-studio-kpi-icon">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
                </span>
              </div>
              <div className="ai-studio-kpi-value" style={{ color: summary.awaitingApprovalCount + summary.partialCount > 0 ? "#fcd34d" : "#6ee7b7" }}>
                {formatAdminNumber(summary.awaitingApprovalCount)}
              </div>
              <div className="ai-studio-kpi-hint">
                {summary.partialCount > 0 ? `+ ${summary.partialCount} đơn chuyển thiếu 1 phần` : "Cần Admin đối soát biên lai"}
              </div>
            </div>

            <div className="ai-studio-kpi" style={{ "--kpi-accent": "#34d399" }}>
              <div className="ai-studio-kpi-head">
                <span className="ai-studio-kpi-label">Đã thanh toán</span>
                <span className="ai-studio-kpi-icon">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><polyline points="20 6 9 17 4 12" /></svg>
                </span>
              </div>
              <div className="ai-studio-kpi-value" style={{ color: "#6ee7b7" }}>{formatAdminNumber(summary.paidCount)}</div>
              <div className="ai-studio-kpi-hint">Tổng thu: {formatCurrency(summary.totalCollectedAmount)} đ</div>
            </div>

            <div className="ai-studio-kpi" style={{ "--kpi-accent": "#f87171" }}>
              <div className="ai-studio-kpi-head">
                <span className="ai-studio-kpi-label">Chờ hoàn tiền / Chuyển dư</span>
                <span className="ai-studio-kpi-icon">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M3 7v6h6" /><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" /></svg>
                </span>
              </div>
              <div className="ai-studio-kpi-value" style={{ color: summary.refundQueueCount > 0 ? "#fca5a5" : "#e2e8f0" }}>
                {formatAdminNumber(summary.refundQueueCount)}
              </div>
              <div className="ai-studio-kpi-hint">
                {summary.totalRefundDueAmount > 0
                  ? `Cần hoàn: ${formatCurrency(summary.totalRefundDueAmount)} đ`
                  : `Đã hoàn: ${summary.refundedCount} đơn`}
              </div>
            </div>
          </div>
        </section>

        <AdminAlerts errorMessage={errorMessage} successMessage={successMessage} />

        {/* ==================== SERVER-PAGINATED PAYMENT RECONCILIATION TABLE ==================== */}
        <section className="ai-studio-panel">
          <div className="ai-studio-panel-head">
            <div className="ai-studio-panel-title-wrap">
              <span className="ai-studio-panel-icon" style={{ background: "#ecfdf5", color: "#059669", border: "1px solid #bbf7d0" }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><rect x="2" y="5" width="20" height="14" rx="2" /><line x1="2" y1="10" x2="22" y2="10" /></svg>
              </span>
              <div>
                <h3 className="ai-studio-panel-title">
                  Danh Sách Giao Dịch Chuyển Khoản{" "}
                  <span style={{ fontSize: 12, fontWeight: 700, padding: "2px 9px", borderRadius: 999, background: "#eff6ff", color: "#1d4ed8", marginLeft: 4 }}>
                    {pagination.total} đơn
                  </span>
                </h3>
                <p className="ai-studio-panel-sub">Lọc & phân trang trực tiếp trên server — hỗ trợ tìm theo mã đơn, tên/email khách hoặc mã GD ngân hàng</p>
              </div>
            </div>
          </div>

          <div className="cat-toolbar">
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", width: "100%" }}>
              <div className="cat-search-wrap" style={{ flex: "1 1 280px" }}>
                <svg className="cat-search-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input
                  className="cat-input cat-input--search"
                  value={searchKeyword}
                  onChange={(e) => setSearchKeyword(e.target.value)}
                  placeholder="Tìm theo mã đơn (#877), khách hàng hoặc mã GD (FT...)..."
                />
              </div>
              <select
                className="cat-input"
                aria-label="Lọc theo phương thức thanh toán"
                value={paymentMethodFilter}
                onChange={(e) => {
                  setPaymentMethodFilter(e.target.value);
                  setPage(1);
                }}
                style={{ width: "auto", minWidth: 220, fontWeight: 700 }}
              >
                {PAYMENT_METHOD_FILTER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {[
                { id: "ALL", label: `Tất cả (${summary.total})` },
                { id: "AWAITING_APPROVAL", label: `Chờ duyệt (${summary.awaitingApprovalCount})` },
                { id: "PARTIAL", label: `Chuyển thiếu (${summary.partialCount})` },
                { id: "REFUND_QUEUE", label: `Chờ hoàn / Dư (${summary.refundQueueCount})`, urgent: summary.refundQueueCount > 0 },
                { id: "PAID", label: `Đã thanh toán (${summary.paidCount})` },
                { id: "REFUNDED", label: `Đã hoàn tiền (${summary.refundedCount})` },
                { id: "REJECTED", label: `Đã từ chối (${summary.rejectedCount})` },
                { id: "OTHER", label: `Chờ chuyển / Hết hạn (${summary.otherCount})` }
              ].map((tab) => {
                const active = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSelectFilter(tab.id)}
                    style={{
                      padding: "7px 12px",
                      borderRadius: 999,
                      border: active
                        ? "1px solid #0f172a"
                        : tab.urgent
                          ? "1px solid #fca5a5"
                          : "1px solid #e2e8f0",
                      background: active ? "#0f172a" : tab.urgent ? "#fef2f2" : "#ffffff",
                      color: active ? "#ffffff" : tab.urgent ? "#b91c1c" : "#475569",
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: "pointer"
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {loading ? (
            <div style={{ padding: "56px 24px", textAlign: "center", color: "#64748b", fontSize: 13.5 }}>
              Đang tải danh sách giao dịch chuyển khoản...
            </div>
          ) : orders.length === 0 ? (
            <div style={{ padding: "56px 24px", textAlign: "center", color: "#64748b" }}>
              <div style={{
                width: 52,
                height: 52,
                margin: "0 auto 12px",
                borderRadius: 14,
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#94a3b8"
              }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="2" y="5" width="20" height="14" rx="2" /><line x1="2" y1="10" x2="22" y2="10" /></svg>
              </div>
              <strong style={{ display: "block", fontSize: 15, color: "#0f172a", marginBottom: 4 }}>
                Không có thanh toán nào trong mục này
              </strong>
              <span style={{ fontSize: 13 }}>Thử chuyển bộ lọc hoặc từ khóa tìm kiếm khác.</span>
            </div>
          ) : (
            <>
              <div className="cat-table-scroll">
                <table className="cat-table">
                  <thead>
                    <tr>
                      <th>Mã Đơn / Mã GD</th>
                      <th>Khách Hàng</th>
                      <th>Giá Trị / Đã Nhận</th>
                      <th>Trạng Thái</th>
                      <th>Thời Gian Tạo</th>
                      <th style={{ textAlign: "right" }}>Hành Động</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((order) => {
                      const meta = getPaymentStatusMeta(order);
                      const awaiting = isAwaitingApproval(order);
                      const partial = isPartiallyPaid(order);
                      const finalAmt = getFinalAmount(order);
                      const paidAmt = getPaidAmount(order);
                      const overpaidAmt = getOverpaidAmount(order);
                      const refundDue = getRefundDueAmount(order);
                      const customerName = order.customer?.fullName || order.user?.fullName || order.user?.full_name || "Khách vãng lai";

                      return (
                        <tr key={order.id}>
                          <td>
                            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                              <span style={{
                                fontFamily: "ui-monospace, monospace",
                                fontSize: 13,
                                fontWeight: 800,
                                color: "#0f172a",
                                background: "#f1f5f9",
                                padding: "4px 9px",
                                borderRadius: 7,
                                border: "1px solid #e2e8f0"
                              }}>
                                #{order.id}
                              </span>
                              <span style={{
                                fontSize: 10.5,
                                fontWeight: 800,
                                color: "#475569",
                                background: "#f8fafc",
                                padding: "2px 7px",
                                borderRadius: 999,
                                border: "1px solid #e2e8f0"
                              }}>
                                {getMethodBadgeLabel(order.payment_method || order.paymentMethod)}
                              </span>
                            </div>
                            {order.transactionCode ? (
                              <div style={{ fontSize: 11, color: "#64748b", fontFamily: "ui-monospace, monospace", marginTop: 4 }}>
                                {order.transactionCode}
                              </div>
                            ) : null}
                          </td>

                          <td>
                            <div style={{ fontWeight: 700, color: "#0f172a", fontSize: 13.5 }}>{customerName}</div>
                            {(order.customer?.email || order.user?.email) && (
                              <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 1 }}>
                                {order.customer?.email || order.user?.email}
                              </div>
                            )}
                          </td>

                          <td style={{ whiteSpace: "nowrap" }}>
                            <strong style={{ fontSize: 14.5, color: "#0f172a", fontVariantNumeric: "tabular-nums" }}>
                              {formatCurrency(finalAmt)} đ
                            </strong>
                            {partial ? (
                              <div style={{ fontSize: 11.5, color: "#b45309", fontWeight: 700, marginTop: 2 }}>
                                Đã nhận {formatCurrency(paidAmt)} đ (thiếu {formatCurrency(finalAmt - paidAmt)} đ)
                              </div>
                            ) : refundDue > 0 && getRawPaymentStatus(order) === "PAID" && overpaidAmt > 0 ? (
                              <div style={{ fontSize: 11.5, color: "#c2410c", fontWeight: 700, marginTop: 2 }}>
                                Đã nhận {formatCurrency(paidAmt)} đ (dư +{formatCurrency(overpaidAmt)} đ)
                              </div>
                            ) : refundDue > 0 ? (
                              <div style={{ fontSize: 11.5, color: "#dc2626", fontWeight: 700, marginTop: 2 }}>
                                Chờ hoàn: {formatCurrency(refundDue)} đ
                              </div>
                            ) : null}
                          </td>

                          <td>
                            <span
                              className="cat-status-pill"
                              style={{ background: meta.bg, color: meta.color, border: `1px solid ${meta.border}` }}
                            >
                              <span style={{ width: 6, height: 6, borderRadius: "50%", background: meta.dot }} />
                              <span>{meta.label}</span>
                            </span>
                          </td>

                          <td style={{ fontSize: 12.5, color: "#475569", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                            {formatDateTime(order.created_at || order.createdAt)}
                          </td>

                          <td style={{ textAlign: "right" }}>
                            <button
                              type="button"
                              disabled={actionLoading}
                              onClick={() => handleOpenDetail(order)}
                              className={refundDue > 0 || awaiting ? "cat-btn-dark" : "ai-action-btn ai-action-btn--ghost"}
                              style={
                                refundDue > 0
                                  ? { background: "linear-gradient(135deg, #dc2626, #ea580c)", padding: "7px 14px", fontSize: 12.5 }
                                  : awaiting
                                    ? { background: "linear-gradient(135deg, #2563eb, #4f46e5)", padding: "7px 14px", fontSize: 12.5 }
                                    : undefined
                              }
                            >
                              {refundDue > 0 ? "Xử lý hoàn tiền" : awaiting ? "Kiểm duyệt ngay" : "Xem chi tiết"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Server-Side Pagination Controls */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "14px 20px", borderTop: "1px solid #e2e8f0", flexWrap: "wrap" }}>
                <div style={{ fontSize: 13, color: "#475569", fontWeight: 600 }}>
                  Trang <strong>{pagination.page}</strong> / <strong>{pagination.totalPages}</strong> · Tổng <strong>{pagination.total}</strong> giao dịch
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    disabled={loading || pagination.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="ai-action-btn ai-action-btn--ghost"
                    style={{ padding: "7px 14px", fontSize: 12.5, opacity: pagination.page <= 1 ? 0.5 : 1 }}
                  >
                    ← Trang trước
                  </button>
                  <button
                    type="button"
                    disabled={loading || pagination.page >= pagination.totalPages}
                    onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                    className="ai-action-btn ai-action-btn--ghost"
                    style={{ padding: "7px 14px", fontSize: 12.5, opacity: pagination.page >= pagination.totalPages ? 0.5 : 1 }}
                  >
                    Trang sau →
                  </button>
                </div>
              </div>
            </>
          )}
        </section>

        {/* ==================== PAYMENT VERIFICATION & REFUND MODAL ==================== */}
        {selectedOrder && (
          <div className="ai-modal-backdrop" onClick={() => setSelectedOrder(null)}>
            <div className="ai-chunk-modal" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
              <div className="ai-chunk-modal-head">
                <div>
                  <span style={{ fontSize: 10.5, fontWeight: 700, padding: "2px 9px", borderRadius: 999, background: "rgba(56,189,248,0.18)", color: "#7dd3fc", letterSpacing: "0.05em", textTransform: "uppercase" }}>
                    Payment Reconciliation & Verification
                  </span>
                  <h3 style={{ margin: "6px 0 0", fontSize: 19, fontWeight: 800, color: "#ffffff" }}>
                    Chi Tiết Thanh Toán Đơn #{selectedOrder.id}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  style={{
                    background: "rgba(255,255,255,0.1)",
                    border: "1px solid rgba(255,255,255,0.18)",
                    borderRadius: 10,
                    width: 34,
                    height: 34,
                    cursor: "pointer",
                    fontSize: 15,
                    color: "#e2e8f0"
                  }}
                >
                  ✕
                </button>
              </div>

              <div style={{ padding: "20px 24px", overflowY: "auto", flex: 1, display: "flex", flexDirection: "column", gap: 16 }}>
                {/* Summary Grid */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <div style={{ padding: "11px 14px", borderRadius: 10, background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Khách hàng</div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: "#0f172a", marginTop: 3 }}>
                      {selectedOrder.customer?.fullName || selectedOrder.user?.fullName || selectedOrder.user?.full_name || "—"}
                    </div>
                  </div>
                  <div style={{ padding: "11px 14px", borderRadius: 10, background: "#eff6ff", border: "1px solid #bfdbfe" }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: "#1d4ed8", textTransform: "uppercase" }}>Giá trị đơn / Đã nhận</div>
                    <div style={{ fontSize: 15, fontWeight: 800, color: "#1d4ed8", marginTop: 2, fontVariantNumeric: "tabular-nums" }}>
                      {formatCurrency(selectedFinal)} đ
                      {selectedPaid > 0 ? (
                        <span style={{ fontSize: 12.5, fontWeight: 700, color: selectedPaid >= selectedFinal ? "#047857" : "#b45309", marginLeft: 6 }}>
                          (Nhận: {formatCurrency(selectedPaid)} đ)
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div style={{ padding: "11px 14px", borderRadius: 10, background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Mã giao dịch ngân hàng</div>
                    <div style={{ fontSize: 13, fontWeight: 700, fontFamily: "ui-monospace, monospace", color: "#334155", marginTop: 3 }}>
                      {selectedOrder.transactionCode || "Chưa có mã GD"}
                    </div>
                  </div>
                  <div style={{ padding: "11px 14px", borderRadius: 10, background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase", marginBottom: 4 }}>Trạng thái</div>
                    {(() => {
                      const m = getPaymentStatusMeta(selectedOrder);
                      return (
                        <span className="cat-status-pill" style={{ background: m.bg, color: m.color, border: `1px solid ${m.border}` }}>
                          <span style={{ width: 6, height: 6, borderRadius: "50%", background: m.dot }} />
                          <span>{m.label}</span>
                        </span>
                      );
                    })()}
                  </div>
                </div>

                {selectedOrder.paymentNote ? (
                  <div style={{ padding: "11px 14px", borderRadius: 10, background: "#f8fafc", border: "1px solid #e2e8f0", fontSize: 12.5, color: "#334155", lineHeight: 1.5 }}>
                    <strong style={{ color: "#0f172a" }}>Ghi chú đối soát:</strong> {selectedOrder.paymentNote}
                  </div>
                ) : null}

                {/* Refund Resolution Panel (Late Transfer or Overpayment Excess) */}
                {selectedRefundDue > 0 ? (
                  <div style={{ padding: 16, borderRadius: 12, background: "#fef2f2", border: "1.5px solid #fca5a5", display: "flex", flexDirection: "column", gap: 10 }}>
                    <div style={{ fontSize: 14, fontWeight: 800, color: "#991b1b" }}>
                      {getRawPaymentStatus(selectedOrder) === "PAID" && selectedOverpaid > 0
                        ? `⚠️ Đơn hàng chuyển dư ${formatCurrency(selectedOverpaid)} đ — Xác nhận hoàn phần dư`
                        : `⚠️ Chuyển khoản muộn sau khi hủy/hết hạn — Cần hoàn ${formatCurrency(selectedRefundDue)} đ`}
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                      <div>
                        <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#7f1d1d", marginBottom: 4 }}>
                          Mã GD hoàn tiền (tuỳ chọn)
                        </label>
                        <input
                          type="text"
                          className="cat-input"
                          value={refundReference}
                          onChange={(e) => setRefundReference(e.target.value)}
                          placeholder="VD: FT261129REFUND01"
                        />
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#7f1d1d", marginBottom: 4 }}>
                          Ghi chú hoàn tiền
                        </label>
                        <input
                          type="text"
                          className="cat-input"
                          value={refundNote}
                          onChange={(e) => setRefundNote(e.target.value)}
                          placeholder="VD: Đã chuyển khoản hoàn về STK khách"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleConfirmRefund(selectedOrder)}
                      style={{
                        padding: "11px 18px",
                        borderRadius: 11,
                        border: "none",
                        background: "linear-gradient(135deg, #0f766e, #059669)",
                        color: "#ffffff",
                        fontWeight: 800,
                        fontSize: 13.5,
                        cursor: actionLoading ? "not-allowed" : "pointer"
                      }}
                    >
                      {actionLoading
                        ? "Đang ghi nhận..."
                        : `✓ Xác Nhận Đã Hoàn ${formatCurrency(selectedRefundDue)} đ`}
                    </button>
                  </div>
                ) : null}

                {/* Proof Image Viewer */}
                {selectedProofUrl ? (
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                      <strong style={{ fontSize: 13.5, color: "#0f172a" }}>Ảnh biên lai chuyển khoản</strong>
                      <button
                        type="button"
                        className="ai-action-btn ai-action-btn--ghost"
                        style={{ padding: "4px 10px", fontSize: 11.5 }}
                        onClick={() => setZoomUrl(selectedProofUrl)}
                      >
                        Phóng to toàn màn hình ↗
                      </button>
                    </div>
                    <div
                      style={{
                        border: "1px solid #e2e8f0",
                        borderRadius: 14,
                        overflow: "hidden",
                        cursor: "zoom-in",
                        position: "relative",
                        background: "#0f172a"
                      }}
                      onClick={() => setZoomUrl(selectedProofUrl)}
                    >
                      <img
                        src={selectedProofUrl}
                        alt="Bằng chứng thanh toán"
                        style={{ width: "100%", maxHeight: 340, objectFit: "contain", display: "block" }}
                      />
                    </div>
                  </div>
                ) : (
                  <div style={{ padding: "14px 16px", background: "#f8fafc", borderRadius: 12, border: "1px solid #e2e8f0", color: "#475569", fontSize: 12.5 }}>
                    <strong style={{ display: "block", fontSize: 13, color: "#0f172a", marginBottom: 2 }}>Giao dịch SePay VietQR tự động (không kèm ảnh biên lai)</strong>
                    Hệ thống tự động đối soát trực tiếp qua sao kê ngân hàng SePay.
                  </div>
                )}

                {/* Approval / Rejection Controls */}
                {isAwaitingApproval(selectedOrder) && (
                  <div style={{ padding: 16, borderRadius: 12, background: "#f8fafc", border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: 12 }}>
                    <div>
                      <label style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                        Lý do từ chối (bắt buộc nếu từ chối minh chứng):
                      </label>
                      <input
                        type="text"
                        className="cat-input"
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        placeholder="Nhập lý do cụ thể gửi tới khách hàng..."
                      />
                      <div className="cat-warranty-presets">
                        {QUICK_REJECTION_REASONS.map((reason) => (
                          <button
                            key={reason}
                            type="button"
                            className="cat-warranty-chip"
                            onClick={() => setRejectionReason(reason)}
                          >
                            {reason}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: 10 }}>
                      <button
                        type="button"
                        onClick={() => handleApprove(selectedOrder.id, true)}
                        disabled={actionLoading}
                        style={{
                          flex: 1,
                          padding: "11px 18px",
                          borderRadius: 11,
                          border: "none",
                          background: "linear-gradient(135deg, #059669, #10b981)",
                          color: "#ffffff",
                          fontWeight: 800,
                          fontSize: 13.5,
                          cursor: actionLoading ? "not-allowed" : "pointer"
                        }}
                      >
                        {actionLoading ? "Đang xử lý..." : "✓ Duyệt Thanh Toán"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApprove(selectedOrder.id, false)}
                        disabled={actionLoading}
                        style={{
                          flex: 1,
                          padding: "11px 18px",
                          borderRadius: 11,
                          border: "1px solid #fca5a5",
                          background: "#fef2f2",
                          color: "#b91c1c",
                          fontWeight: 800,
                          fontSize: 13.5,
                          cursor: actionLoading ? "not-allowed" : "pointer"
                        }}
                      >
                        {actionLoading ? "Đang xử lý..." : "✕ Từ Chối Minh Chứng"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Fullscreen Zoom Preview Lightbox */}
        {zoomUrl && (
          <div
            className="ai-modal-backdrop"
            style={{ zIndex: 10000, cursor: "zoom-out" }}
            onClick={() => setZoomUrl(null)}
          >
            <div style={{ position: "relative", maxWidth: "90vw", maxHeight: "90vh" }} onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setZoomUrl(null)}
                style={{
                  position: "absolute",
                  top: -14,
                  right: -14,
                  background: "#ef4444",
                  color: "#fff",
                  border: "none",
                  borderRadius: "50%",
                  width: 34,
                  height: 34,
                  fontSize: 18,
                  fontWeight: 800,
                  cursor: "pointer",
                  boxShadow: "0 4px 14px rgba(0,0,0,0.4)"
                }}
                title="Đóng"
              >
                ✕
              </button>
              <img
                src={zoomUrl}
                alt="Biên lai phóng to"
                style={{ maxWidth: "100%", maxHeight: "85vh", borderRadius: 16, boxShadow: "0 25px 50px -12px rgba(0,0,0,0.5)", objectFit: "contain", background: "#fff" }}
              />
            </div>
          </div>
        )}
      </div>
    </AdminPage>
  );
}
