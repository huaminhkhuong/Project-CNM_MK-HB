import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";

import { useAuth } from "../../hooks/useAuth";
import { useSocket } from "../../hooks/useSocket";
import { usePcBuilder } from "../../hooks/usePcBuilder";
import {
  acceptChatSession,
  closeChatSession,
  getChatQueue,
  getChatSession,
  sendChatMessage
} from "../../services/chat.service";
import { getCategories, getProducts } from "../../services/catalog.service";
import { resolveProductImage } from "../../utils/productImage";

const QUICK_REPLIES = [
  "Chào bạn, PC Mall rất vui được hỗ trợ bạn.",
  "Bạn cho mình biết ngân sách và nhu cầu sử dụng để mình tư vấn sát hơn nhé.",
  "Mình đã chuẩn bị gợi ý cấu hình và sản phẩm phù hợp, bạn xem giúp mình.",
  "Nếu bạn muốn chốt nhanh, mình có thể gửi link sản phẩm và hỗ trợ lên đơn ngay."
];

const STATUS_FILTERS = [
  { value: "all", label: "Tất cả" },
  { value: "waiting_staff", label: "Mới" },
  { value: "assigned", label: "Đang xử lý" },
  { value: "waiting_customer", label: "Chờ khách" }
];

const NOTE_STORAGE_PREFIX = "pcmall_staff_chat_note_";

function getErrorMessage(error, fallback) {
  if (axios.isAxiosError(error)) {
    return error.response?.data?.message || fallback;
  }
  return error?.message || fallback;
}

function getEnvelopeData(response, fallback) {
  if (response && typeof response === "object" && "data" in response) {
    return response.data ?? fallback;
  }
  return response ?? fallback;
}

function formatTime(value) {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

function formatDateTime(value) {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit"
  });
}

function getStatusMeta(status) {
  const normalized = String(status || "").toLowerCase();
  if (["waiting", "waiting_staff", "open"].includes(normalized)) {
    return { tone: "warning", label: "Chờ nhận" };
  }
  if (["assigned", "active"].includes(normalized)) {
    return { tone: "info", label: "Đang xử lý" };
  }
  if (normalized === "waiting_customer") {
    return { tone: "success", label: "Chờ khách" };
  }
  if (normalized === "resolved") {
    return { tone: "neutral", label: "Đã giải quyết" };
  }
  return { tone: "neutral", label: "Đã đóng" };
}

function getConversationTypeLabel(type) {
  return type === "SALES_CONSULTATION" ? "Tư vấn bán hàng" : "Hỗ trợ trực tiếp";
}

function getLastMessageText(session) {
  const last = session?.messages?.[session.messages.length - 1];
  if (session?.lastMessage) return session.lastMessage;
  if (session?.preview) return session.preview;
  if (last?.text) return last.text;
  return "Khách đang chờ nhân viên phản hồi.";
}

function Spinner() {
  return <span className="sc-spinner" aria-hidden="true" />;
}

export default function StaffChatPage() {
  const { authState } = useAuth();
  const staffName = authState?.user?.fullName || authState?.user?.email || "Nhân viên bán hàng";
  const { joinRoom, leaveRoom, on } = useSocket();

  const [sessions, setSessions] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [message, setMessage] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [queueSearch, setQueueSearch] = useState("");
  const [rightTab, setRightTab] = useState("products"); // "products" | "build" | "profile"
  const [showQuickReplies, setShowQuickReplies] = useState(false);

  const [productTitle, setProductTitle] = useState("");
  const [productUrl, setProductUrl] = useState("");
  const [productSearchQuery, setProductSearchQuery] = useState("");
  const [productSearchResults, setProductSearchResults] = useState([]);
  const [productSearchLoading, setProductSearchLoading] = useState(false);
  const [productCategories, setProductCategories] = useState([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [sendingProductId, setSendingProductId] = useState(null);
  const [productSuggestionError, setProductSuggestionError] = useState("");

  const [customerNote, setCustomerNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshingQueue, setRefreshingQueue] = useState(false);
  const [actionLoading, setActionLoading] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const messagesContainerRef = useRef(null);
  const inputRef = useRef(null);

  const {
    activeBuild,
    totalPrice,
    actions: { clearAll, refreshCurrentBuild }
  } = usePcBuilder("Tư vấn khách hàng");

  const waitingCount = useMemo(
    () =>
      sessions.filter((session) =>
        ["waiting", "waiting_staff", "open"].includes(String(session.status || "").toLowerCase())
      ).length,
    [sessions]
  );

  const filteredSessions = useMemo(() => {
    const q = queueSearch.trim().toLowerCase();
    return sessions.filter((session) => {
      const status = String(session.status || "").toLowerCase();
      if (statusFilter === "waiting_staff" && !["waiting", "waiting_staff", "open"].includes(status)) return false;
      if (statusFilter === "assigned" && !["assigned", "active"].includes(status)) return false;
      if (statusFilter === "waiting_customer" && status !== "waiting_customer") return false;
      if (q) {
        const hay = `${session.customerName || ""} ${getLastMessageText(session)} ${session.sessionId || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sessions, statusFilter, queueSearch]);

  const buildComponentEntries = useMemo(() => {
    const components = activeBuild?.components || {};
    return Object.entries(components).map(([slot, item]) => ({
      slot,
      name: item?.product?.product_name || item?.product?.name || item?.name || item?.productName || "Linh kiện",
      price: Number(item?.variant?.price || item?.price || item?.product?.price || 0),
      quantity: Math.max(1, Number(item?.quantity || 1))
    }));
  }, [activeBuild]);

  const selectedSummary = useMemo(() => {
    const computed = buildComponentEntries.reduce((sum, item) => sum + item.price * item.quantity, 0);
    return {
      count: buildComponentEntries.length,
      total: Number(totalPrice || computed || 0)
    };
  }, [buildComponentEntries, totalPrice]);

  const loadQueue = useCallback(async (manual = false) => {
    if (manual) setRefreshingQueue(true);
    try {
      const response = await getChatQueue();
      const list = getEnvelopeData(response, []);
      setSessions(Array.isArray(list) ? list : []);
    } catch (error) {
      setErrorMessage(getErrorMessage(error, "Không thể tải hàng đợi tư vấn."));
    } finally {
      setLoading(false);
      if (manual) setRefreshingQueue(false);
    }
  }, []);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  // Socket.io: Hàng đợi nhân viên real-time
  useEffect(() => {
    joinRoom("join_staff_queue", {
      staffId: authState?.user?.id,
      staffName,
      role: authState?.user?.role || "SALES_STAFF"
    });

    const offAssigned = on("staff:session_assigned", (assignedSession) => {
      setSessions((prev) => {
        const filtered = prev.filter((s) => s.sessionId !== assignedSession.sessionId && s.id !== assignedSession.id);
        return [assignedSession, ...filtered];
      });
      setActiveSession((current) => (current ? current : assignedSession));
      setSuccessMessage(`Đã nhận phiên tư vấn mới từ ${assignedSession.customerName || "khách hàng"}.`);
    });

    const offNewSession = on("queue:new_session", (newSession) => {
      setSessions((prev) => {
        const exists = prev.some((s) => s.sessionId === newSession.sessionId || s.id === newSession.id);
        if (exists) return prev;
        return [newSession, ...prev];
      });
    });

    const offQueueUpdated = on("queue:updated", ({ sessionId, status, lastMessage, updatedAt, staffName: nextStaffName }) => {
      const normalized = String(status || "").toLowerCase();
      if (normalized === "closed" || normalized === "resolved") {
        setSessions((prev) => prev.filter((s) => s.sessionId !== sessionId));
        return;
      }
      setSessions((prev) =>
        prev.map((s) =>
          s.sessionId === sessionId
            ? {
                ...s,
                status: status || s.status,
                lastMessage: lastMessage || s.lastMessage,
                updatedAt: updatedAt || s.updatedAt,
                staffName: nextStaffName || s.staffName
              }
            : s
        )
      );
    });

    return () => {
      offAssigned?.();
      offNewSession?.();
      offQueueUpdated?.();
    };
  }, [joinRoom, on, authState?.user?.id, authState?.user?.role, staffName]);

  // Socket.io: Tin nhắn real-time trong phiên đang chọn
  useEffect(() => {
    if (!activeSession?.sessionId) return undefined;

    joinRoom("join_chat", activeSession.sessionId);

    const offNewMessage = on("chat:new_message", (incoming) => {
      setActiveSession((prev) => {
        if (!prev) return prev;
        const alreadyExists = prev.messages?.some((m) => String(m.id) === String(incoming.id));
        if (alreadyExists) return prev;
        return {
          ...prev,
          messages: [...(prev.messages || []), incoming]
        };
      });
    });

    const offSessionUpdated = on("chat:session_updated", (updatedSession) => {
      setActiveSession(updatedSession);
    });

    const offSessionClosed = on("chat:session_closed", () => {
      setActiveSession((prev) => (prev ? { ...prev, status: "closed" } : prev));
      setSuccessMessage("Phiên tư vấn đã được kết thúc.");
    });

    return () => {
      offNewMessage?.();
      offSessionUpdated?.();
      offSessionClosed?.();
      leaveRoom("leave_chat", activeSession.sessionId);
    };
  }, [activeSession?.sessionId, joinRoom, leaveRoom, on]);

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;
    const distanceToBottom = container.scrollHeight - (container.scrollTop + container.clientHeight);
    if (distanceToBottom < 140 || actionLoading === "send") {
      container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
    }
  }, [activeSession?.messages, actionLoading]);

  useEffect(() => {
    if (!successMessage) return undefined;
    const timer = window.setTimeout(() => setSuccessMessage(""), 3500);
    return () => window.clearTimeout(timer);
  }, [successMessage]);

  useEffect(() => {
    if (!errorMessage) return undefined;
    const timer = window.setTimeout(() => setErrorMessage(""), 5000);
    return () => window.clearTimeout(timer);
  }, [errorMessage]);

  useEffect(() => {
    if (!activeSession?.sessionId) {
      setCustomerNote("");
      return;
    }
    setCustomerNote(window.localStorage.getItem(`${NOTE_STORAGE_PREFIX}${activeSession.sessionId}`) || "");
  }, [activeSession?.sessionId]);

  useEffect(() => {
    if (!activeSession?.sessionId) return;
    window.localStorage.setItem(`${NOTE_STORAGE_PREFIX}${activeSession.sessionId}`, customerNote);
  }, [activeSession?.sessionId, customerNote]);

  useEffect(() => {
    const handleFocus = () => {
      refreshCurrentBuild?.();
    };
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [refreshCurrentBuild]);

  // Tải danh mục sản phẩm cho tab Sản phẩm
  useEffect(() => {
    let active = true;
    getCategories()
      .then((res) => {
        if (!active) return;
        const raw = res?.data || res || [];
        const list = Array.isArray(raw) ? raw : [];
        const priority = ["CPU", "GPU", "Mainboard", "RAM", "SSD", "PSU", "Case", "Màn hình", "Cooling"];
        list.sort((a, b) => {
          const ia = priority.indexOf(a.name);
          const ib = priority.indexOf(b.name);
          return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
        });
        setProductCategories(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Tải danh sách sản phẩm đề xuất theo từ khóa / danh mục
  useEffect(() => {
    const q = productSearchQuery.trim();
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setProductSearchLoading(true);
      try {
        const params = { limit: 10 };
        if (q) params.keyword = q;
        if (selectedCategoryId) params.category_id = selectedCategoryId;
        const res = await getProducts(params);
        if (cancelled) return;
        const items = res?.data?.items || res?.items || (Array.isArray(res?.data) ? res.data : []);
        setProductSearchResults(items.slice(0, 10));
      } catch {
        if (!cancelled) setProductSearchResults([]);
      } finally {
        if (!cancelled) setProductSearchLoading(false);
      }
    }, q ? 240 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [productSearchQuery, selectedCategoryId]);

  async function handleSelectSession(session) {
    setErrorMessage("");
    const status = String(session.status || "").toLowerCase();
    if (["waiting", "waiting_staff", "open"].includes(status)) {
      try {
        setActionLoading("accept");
        const response = await acceptChatSession(session.sessionId, { staffName });
        const accepted = getEnvelopeData(response, null);
        setActiveSession(accepted);
        setSuccessMessage(`Đã nhận phiên tư vấn của ${accepted.customerName}.`);
        await loadQueue();
      } catch (error) {
        setErrorMessage(getErrorMessage(error, "Không thể nhận phiên tư vấn."));
        await loadQueue();
      } finally {
        setActionLoading("");
      }
      return;
    }

    try {
      const response = await getChatSession(session.sessionId);
      setActiveSession(getEnvelopeData(response, session));
    } catch (error) {
      setErrorMessage(getErrorMessage(error, "Bạn không có quyền xem chi tiết phiên tư vấn này."));
    }
  }

  async function handleSendMessage(buildData = null, customText = null) {
    if (!activeSession?.sessionId) return;
    const trimmed = String(customText ?? message ?? "").trim();
    if (!trimmed && !buildData) return;

    try {
      setActionLoading("send");
      await sendChatMessage(activeSession.sessionId, {
        sender: "staff",
        text: buildData
          ? buildData.productSuggestion
            ? `Gợi ý sản phẩm: ${buildData.productSuggestion.title}`
            : "Nhân viên đã gửi đề xuất cấu hình PC."
          : trimmed,
        buildData: buildData || undefined
      });
      if (!buildData && customText === null) setMessage("");
      const response = await getChatSession(activeSession.sessionId);
      setActiveSession(getEnvelopeData(response, null));
      await loadQueue();
      setSuccessMessage(buildData ? "Đã gửi đề xuất cho khách hàng." : "Đã gửi tin nhắn.");
    } catch (error) {
      setErrorMessage(getErrorMessage(error, "Không thể gửi tin nhắn."));
    } finally {
      setActionLoading("");
    }
  }

  async function handleQuickSendProduct(prod) {
    if (!activeSession?.sessionId || !prod) return;
    const prodId = prod.product_id || prod.id || prod.slug;
    const name = prod.product_name || prod.name || "Sản phẩm PC Mall";
    const price = Number(prod.price || prod.min_price || 0);
    const slugOrId = prod.slug || prod.product_id || prod.id;
    const imageUrl = resolveProductImage(prod);
    setProductSuggestionError("");
    try {
      setSendingProductId(prodId);
      setActionLoading("link");
      await handleSendMessage({
        productSuggestion: {
          productId: prod.product_id || prod.id,
          title: name,
          price,
          categoryName: prod.category_name || "",
          imageUrl,
          url: `/products/${slugOrId}`
        }
      });
    } finally {
      setSendingProductId(null);
      setActionLoading("");
    }
  }

  async function handleSendProductSuggestion() {
    const title = String(productTitle || "").trim();
    const url = String(productUrl || "").trim();
    if (!title && !url) {
      setProductSuggestionError("Vui lòng nhập tên hoặc link sản phẩm trước khi gửi.");
      return;
    }
    setProductSuggestionError("");

    try {
      setActionLoading("link");
      await handleSendMessage({
        productSuggestion: {
          title: title || "Sản phẩm PC Mall đề xuất",
          url
        }
      });
      setProductTitle("");
      setProductUrl("");
    } finally {
      setActionLoading("");
    }
  }

  async function handleCloseSession() {
    if (!activeSession?.sessionId) return;
    if (!window.confirm("Kết thúc phiên tư vấn này?")) return;

    try {
      setActionLoading("close");
      await closeChatSession(activeSession.sessionId);
      setActiveSession(null);
      setSuccessMessage("Đã kết thúc phiên tư vấn.");
      await loadQueue();
    } catch (error) {
      setErrorMessage(getErrorMessage(error, "Không thể kết thúc phiên."));
    } finally {
      setActionLoading("");
    }
  }

  async function handleShareBuild() {
    const refreshedBuild = await refreshCurrentBuild?.();
    const buildToSend = refreshedBuild?.components ? refreshedBuild : activeBuild;
    const components = buildToSend?.components || {};
    if (Object.keys(components).length === 0) {
      setRightTab("build");
      setErrorMessage("Chưa có linh kiện trong cấu hình nháp. Bấm 'Mở PC Builder' để dựng cấu hình trước.");
      return;
    }
    const computedTotal = Object.values(components).reduce(
      (sum, item) => sum + Number(item?.variant?.price || item?.price || 0) * Number(item?.quantity || 1),
      0
    );
    handleSendMessage({
      ...buildToSend,
      totalPrice: Number(buildToSend?.totalPrice || totalPrice || computedTotal || 0)
    });
  }

  function handleApplyQuickReply(text) {
    setMessage(text);
    setShowQuickReplies(false);
    inputRef.current?.focus();
  }

  const isActiveClosed = ["closed", "resolved"].includes(String(activeSession?.status || "").toLowerCase());

  return (
    <div className="sc-workspace">
      <style>{`
        .sc-workspace {
          margin-top: -12px;
          height: calc(100vh - 96px);
          min-height: 580px;
          background: #ffffff;
          border: 1px solid #dbe2ec;
          border-radius: 16px;
          box-shadow: 0 10px 30px -12px rgba(15, 23, 42, 0.08);
          display: flex;
          flex-direction: column;
          overflow: hidden;
          color: #0f172a;
        }

        /* 1. TOP WORKSPACE STATUS BAR (SLIM 50PX — NO GIANT HERO BANNER) */
        .sc-topbar {
          height: 50px;
          flex-shrink: 0;
          padding: 0 16px;
          background: #ffffff;
          border-bottom: 1px solid #e2e8f0;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }
        .sc-topbar-left {
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 0;
        }
        .sc-topbar-title {
          margin: 0;
          font-size: 14.5px;
          font-weight: 800;
          color: #0f172a;
          letter-spacing: -0.01em;
          white-space: nowrap;
        }
        .sc-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 3px 9px;
          border-radius: 999px;
          font-size: 11.5px;
          font-weight: 700;
          white-space: nowrap;
        }
        .sc-pill--online {
          background: #ecfdf5;
          color: #047857;
          border: 1px solid #a7f3d0;
        }
        .sc-pill--waiting {
          background: #fffbeb;
          color: #b45309;
          border: 1px solid #fde68a;
        }
        .sc-pill--neutral {
          background: #f1f5f9;
          color: #475569;
          border: 1px solid #e2e8f0;
        }
        .sc-topbar-right {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
        }
        .sc-toast {
          font-size: 12px;
          font-weight: 600;
          padding: 4px 10px;
          border-radius: 8px;
          max-width: 340px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .sc-toast--success {
          background: #ecfdf5;
          color: #047857;
          border: 1px solid #a7f3d0;
        }
        .sc-toast--error {
          background: #fef2f2;
          color: #b91c1c;
          border: 1px solid #fecaca;
        }
        .sc-top-link {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 6px 11px;
          border-radius: 8px;
          font-size: 12px;
          font-weight: 700;
          color: #334155;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          text-decoration: none;
          white-space: nowrap;
          transition: background 0.15s, border-color 0.15s;
        }
        .sc-top-link:hover {
          background: #eff6ff;
          border-color: #bfdbfe;
          color: #1d4ed8;
        }

        /* 2. LOCKED 3-PANE SELLER CHAT GRID */
        .sc-grid {
          flex: 1;
          min-height: 0;
          display: grid;
          grid-template-columns: 292px minmax(0, 1fr) 356px;
          overflow: hidden;
        }

        /* ── COLUMN 1: LEFT CONVERSATION LIST ── */
        .sc-queue {
          display: flex;
          flex-direction: column;
          min-height: 0;
          border-right: 1px solid #e2e8f0;
          background: #ffffff;
        }
        .sc-queue-controls {
          padding: 12px;
          border-bottom: 1px solid #f1f5f9;
          display: grid;
          gap: 10px;
          flex-shrink: 0;
        }
        .sc-search-row {
          display: flex;
          gap: 6px;
          align-items: center;
        }
        .sc-input {
          width: 100%;
          height: 36px;
          padding: 0 11px;
          border-radius: 9px;
          border: 1px solid #dbe2ec;
          background: #f8fafc;
          font-size: 12.5px;
          color: #0f172a;
          outline: none;
          transition: border-color 0.15s, background 0.15s;
        }
        .sc-input:focus {
          border-color: #2563eb;
          background: #ffffff;
        }
        .sc-icon-btn {
          width: 36px;
          height: 36px;
          flex-shrink: 0;
          border-radius: 9px;
          border: 1px solid #dbe2ec;
          background: #f8fafc;
          color: #475569;
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
          display: grid;
          place-items: center;
        }
        .sc-icon-btn:hover {
          background: #eff6ff;
          border-color: #bfdbfe;
          color: #1d4ed8;
        }
        .sc-filter-bar {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 4px;
          background: #f1f5f9;
          padding: 3px;
          border-radius: 9px;
        }
        .sc-filter-btn {
          border: none;
          background: transparent;
          color: #475569;
          font-size: 11px;
          font-weight: 700;
          padding: 6px 2px;
          border-radius: 7px;
          cursor: pointer;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          transition: all 0.15s;
        }
        .sc-filter-btn--active {
          background: #ffffff;
          color: #1d4ed8;
          box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
        }
        .sc-queue-list {
          flex: 1;
          min-height: 0;
          overflow-y: auto;
          padding: 6px;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .sc-conv-item {
          width: 100%;
          text-align: left;
          padding: 10px 10px 10px 12px;
          border-radius: 10px;
          border: 1px solid transparent;
          border-left: 3px solid transparent;
          background: #ffffff;
          cursor: pointer;
          display: flex;
          gap: 10px;
          align-items: flex-start;
          transition: background 0.15s, border-color 0.15s;
        }
        .sc-conv-item:hover {
          background: #f8fafc;
        }
        .sc-conv-item--active {
          background: #eff6ff;
          border-color: #dbeafe;
          border-left-color: #2563eb;
        }
        .sc-conv-avatar {
          width: 38px;
          height: 38px;
          border-radius: 50%;
          background: linear-gradient(135deg, #2563eb, #3b82f6);
          color: #ffffff;
          font-size: 14px;
          font-weight: 800;
          display: grid;
          place-items: center;
          flex-shrink: 0;
          position: relative;
        }
        .sc-conv-dot {
          position: absolute;
          bottom: 0;
          right: 0;
          width: 10px;
          height: 10px;
          border-radius: 50%;
          border: 2px solid #ffffff;
        }
        .sc-conv-body {
          min-width: 0;
          flex: 1;
          display: grid;
          gap: 3px;
        }
        .sc-conv-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 6px;
        }
        .sc-conv-name {
          font-size: 13px;
          font-weight: 700;
          color: #0f172a;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .sc-conv-time {
          font-size: 10.5px;
          color: #94a3b8;
          white-space: nowrap;
          flex-shrink: 0;
        }
        .sc-conv-preview {
          font-size: 12px;
          color: #64748b;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .sc-status-tag {
          display: inline-flex;
          align-items: center;
          padding: 2px 7px;
          border-radius: 999px;
          font-size: 10.5px;
          font-weight: 700;
          white-space: nowrap;
        }
        .sc-status-tag--warning { background: #fef3c7; color: #b45309; }
        .sc-status-tag--info { background: #dbeafe; color: #1d4ed8; }
        .sc-status-tag--success { background: #dcfce7; color: #15803d; }
        .sc-status-tag--neutral { background: #f1f5f9; color: #64748b; }

        /* ── COLUMN 2: CENTER LIVE CHAT ── */
        .sc-main {
          display: flex;
          flex-direction: column;
          min-width: 0;
          min-height: 0;
          background: #f4f6fa;
        }
        .sc-chat-head {
          height: 60px;
          flex-shrink: 0;
          padding: 0 18px;
          background: #ffffff;
          border-bottom: 1px solid #e2e8f0;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }
        .sc-chat-customer {
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 0;
        }
        .sc-chat-customer h3 {
          margin: 0;
          font-size: 14.5px;
          font-weight: 800;
          color: #0f172a;
          display: flex;
          align-items: center;
          gap: 8px;
          white-space: nowrap;
        }
        .sc-chat-sub {
          margin: 2px 0 0;
          font-size: 11.5px;
          color: #64748b;
          display: flex;
          align-items: center;
          gap: 6px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .sc-chat-head-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
        }
        .sc-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          padding: 7px 13px;
          border-radius: 9px;
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
          border: 1px solid transparent;
          text-decoration: none;
          white-space: nowrap;
          transition: all 0.15s;
        }
        .sc-btn:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }
        .sc-btn--primary {
          background: #2563eb;
          color: #ffffff;
        }
        .sc-btn--primary:hover:not(:disabled) {
          background: #1d4ed8;
        }
        .sc-btn--secondary {
          background: #ffffff;
          color: #334155;
          border-color: #cbd5e1;
        }
        .sc-btn--secondary:hover:not(:disabled) {
          background: #f8fafc;
          border-color: #94a3b8;
        }
        .sc-btn--danger {
          background: #fef2f2;
          color: #dc2626;
          border-color: #fecaca;
        }
        .sc-btn--danger:hover:not(:disabled) {
          background: #fee2e2;
        }
        .sc-btn--success {
          background: #059669;
          color: #ffffff;
        }
        .sc-btn--success:hover:not(:disabled) {
          background: #047857;
        }

        /* MESSAGE FEED */
        .sc-messages {
          flex: 1;
          min-height: 0;
          overflow-y: auto;
          padding: 16px 20px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .sc-briefing {
          background: #ffffff;
          border: 1px solid #bfdbfe;
          border-radius: 14px;
          overflow: hidden;
          box-shadow: 0 4px 14px rgba(37, 99, 235, 0.06);
          max-width: 96%;
          align-self: center;
          width: 100%;
        }
        .sc-briefing-head {
          padding: 9px 14px;
          background: linear-gradient(90deg, #1d4ed8 0%, #2563eb 100%);
          color: #ffffff;
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .sc-briefing-badge {
          background: rgba(255, 255, 255, 0.18);
          padding: 2px 8px;
          border-radius: 999px;
          font-size: 10.5px;
          font-weight: 800;
        }
        .sc-briefing-title {
          font-size: 11.5px;
          font-weight: 800;
          letter-spacing: 0.02em;
        }
        .sc-briefing-body {
          padding: 12px 15px;
          font-size: 12.5px;
          line-height: 1.55;
          color: #1e293b;
        }
        .sc-system-pill {
          align-self: center;
          max-width: 82%;
          padding: 5px 12px;
          border-radius: 999px;
          background: #e2e8f0;
          color: #475569;
          font-size: 11.5px;
          font-weight: 600;
          text-align: center;
        }
        .sc-msg-row {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
        }
        .sc-msg-row--staff {
          align-items: flex-end;
        }
        .sc-bubble {
          max-width: 78%;
          padding: 10px 14px;
          border-radius: 14px;
          background: #ffffff;
          color: #0f172a;
          border: 1px solid #e2e8f0;
          box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
          font-size: 13.5px;
          line-height: 1.5;
        }
        .sc-msg-row--staff .sc-bubble {
          background: #2563eb;
          color: #ffffff;
          border-color: #2563eb;
        }
        .sc-bubble p {
          margin: 0;
          white-space: pre-wrap;
          word-break: break-word;
        }
        .sc-bubble time {
          display: block;
          margin-top: 5px;
          font-size: 10.5px;
          opacity: 0.7;
          text-align: right;
        }
        .sc-rich-card {
          margin-top: 8px;
          padding: 10px;
          border-radius: 10px;
          background: #ffffff;
          color: #0f172a;
          border: 1px solid #dbe2ec;
        }

        /* COMPOSER DOCK */
        .sc-composer-dock {
          flex-shrink: 0;
          background: #ffffff;
          border-top: 1px solid #e2e8f0;
          position: relative;
        }
        .sc-quick-popover {
          padding: 10px 14px;
          background: #f8fafc;
          border-bottom: 1px solid #e2e8f0;
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        .sc-quick-chip {
          text-align: left;
          padding: 6px 10px;
          border-radius: 9px;
          border: 1px solid #dbe2ec;
          background: #ffffff;
          color: #334155;
          font-size: 12px;
          font-weight: 500;
          cursor: pointer;
          transition: all 0.15s;
        }
        .sc-quick-chip:hover {
          border-color: #2563eb;
          background: #eff6ff;
          color: #1d4ed8;
        }
        .sc-composer-toolbar {
          padding: 6px 14px 0;
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }
        .sc-tool-chip {
          padding: 4px 9px;
          border-radius: 7px;
          border: 1px solid #e2e8f0;
          background: #f8fafc;
          color: #475569;
          font-size: 11.5px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.15s;
        }
        .sc-tool-chip:hover,
        .sc-tool-chip--active {
          background: #eff6ff;
          border-color: #bfdbfe;
          color: #1d4ed8;
        }
        .sc-compose-row {
          padding: 8px 14px 12px;
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .sc-compose-input {
          flex: 1;
          height: 40px;
          padding: 0 14px;
          border-radius: 10px;
          border: 1px solid #cbd5e1;
          background: #f8fafc;
          font-size: 13.5px;
          color: #0f172a;
          outline: none;
        }
        .sc-compose-input:focus {
          border-color: #2563eb;
          background: #ffffff;
        }

        /* ── COLUMN 3: RIGHT SELLER INSPECTOR (TABBED — ZERO ENDLESS SCROLL) ── */
        .sc-inspector {
          display: flex;
          flex-direction: column;
          min-height: 0;
          border-left: 1px solid #e2e8f0;
          background: #ffffff;
        }
        .sc-inspector-tabs {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          border-bottom: 1px solid #e2e8f0;
          background: #f8fafc;
          padding: 6px 8px 0;
          gap: 4px;
          flex-shrink: 0;
        }
        .sc-itab {
          border: none;
          border-bottom: 2px solid transparent;
          background: transparent;
          color: #64748b;
          font-size: 12px;
          font-weight: 700;
          padding: 9px 4px 10px;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          white-space: nowrap;
          transition: color 0.15s, border-color 0.15s;
        }
        .sc-itab:hover {
          color: #0f172a;
        }
        .sc-itab--active {
          color: #2563eb;
          border-bottom-color: #2563eb;
          background: #ffffff;
          border-radius: 8px 8px 0 0;
        }
        .sc-itab-badge {
          background: #2563eb;
          color: #ffffff;
          font-size: 10px;
          font-weight: 800;
          padding: 1px 6px;
          border-radius: 999px;
        }
        .sc-inspector-body {
          flex: 1;
          min-height: 0;
          overflow-y: auto;
          padding: 12px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .sc-cat-strip {
          display: flex;
          flex-wrap: wrap;
          gap: 5px;
        }
        .sc-cat-pill {
          padding: 4px 9px;
          border-radius: 999px;
          border: 1px solid #e2e8f0;
          background: #f8fafc;
          color: #475569;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.15s;
        }
        .sc-cat-pill:hover {
          border-color: #bfdbfe;
          color: #1d4ed8;
        }
        .sc-cat-pill--active {
          background: #2563eb;
          border-color: #2563eb;
          color: #ffffff;
        }
        .sc-prod-list {
          display: flex;
          flex-direction: column;
          gap: 7px;
        }
        .sc-prod-card {
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 8px;
          border-radius: 10px;
          border: 1px solid #e2e8f0;
          background: #ffffff;
          transition: border-color 0.15s, box-shadow 0.15s;
        }
        .sc-prod-card:hover {
          border-color: #93c5fd;
          box-shadow: 0 3px 10px rgba(37, 99, 235, 0.07);
        }
        .sc-prod-thumb {
          width: 44px;
          height: 44px;
          border-radius: 8px;
          object-fit: cover;
          border: 1px solid #f1f5f9;
          background: #f8fafc;
          flex-shrink: 0;
        }
        .sc-prod-info {
          min-width: 0;
          flex: 1;
        }
        .sc-prod-name {
          font-size: 12px;
          font-weight: 700;
          color: #0f172a;
          line-height: 1.3;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        .sc-prod-meta {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-top: 3px;
          flex-wrap: wrap;
        }
        .sc-prod-price {
          font-size: 12px;
          font-weight: 800;
          color: #1d4ed8;
        }
        .sc-prod-stock {
          font-size: 10.5px;
          font-weight: 700;
          padding: 1px 6px;
          border-radius: 999px;
        }
        .sc-prod-stock--in { background: #ecfdf5; color: #047857; }
        .sc-prod-stock--out { background: #fef2f2; color: #dc2626; }
        .sc-send-mini {
          padding: 6px 11px;
          border-radius: 8px;
          border: none;
          background: #2563eb;
          color: #ffffff;
          font-size: 11.5px;
          font-weight: 700;
          cursor: pointer;
          flex-shrink: 0;
        }
        .sc-send-mini:hover:not(:disabled) {
          background: #1d4ed8;
        }
        .sc-send-mini:disabled {
          background: #cbd5e1;
          cursor: not-allowed;
        }
        .sc-box {
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          padding: 12px;
          background: #f8fafc;
          display: grid;
          gap: 8px;
        }
        .sc-box h4 {
          margin: 0;
          font-size: 12.5px;
          font-weight: 800;
          color: #0f172a;
        }
        .sc-kpi-price {
          font-size: 22px;
          font-weight: 900;
          color: #1d4ed8;
          letter-spacing: -0.02em;
        }
        .sc-textarea {
          width: 100%;
          min-height: 110px;
          padding: 10px 12px;
          border-radius: 10px;
          border: 1px solid #cbd5e1;
          background: #ffffff;
          font-size: 12.5px;
          line-height: 1.5;
          color: #0f172a;
          resize: vertical;
          outline: none;
        }
        .sc-textarea:focus {
          border-color: #2563eb;
        }
        .sc-empty {
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          text-align: center;
          padding: 28px 20px;
          color: #64748b;
        }
        .sc-empty-icon {
          width: 56px;
          height: 56px;
          border-radius: 16px;
          background: #eff6ff;
          border: 1px solid #dbeafe;
          display: grid;
          place-items: center;
          font-size: 24px;
          margin-bottom: 12px;
        }
        .sc-empty h3 {
          margin: 0 0 6px;
          font-size: 15px;
          font-weight: 800;
          color: #0f172a;
        }
        .sc-empty p {
          margin: 0;
          font-size: 12.5px;
          max-width: 340px;
          line-height: 1.55;
        }
        .sc-spinner {
          width: 13px;
          height: 13px;
          border-radius: 50%;
          border: 2px solid rgba(255, 255, 255, 0.35);
          border-top-color: currentColor;
          display: inline-block;
          animation: scSpin 0.8s linear infinite;
        }
        @keyframes scSpin {
          to { transform: rotate(360deg); }
        }

        /* Slim scrollbars */
        .sc-queue-list::-webkit-scrollbar,
        .sc-messages::-webkit-scrollbar,
        .sc-inspector-body::-webkit-scrollbar {
          width: 6px;
        }
        .sc-queue-list::-webkit-scrollbar-thumb,
        .sc-messages::-webkit-scrollbar-thumb,
        .sc-inspector-body::-webkit-scrollbar-thumb {
          background: #cbd5e1;
          border-radius: 999px;
        }

        @media (max-width: 1180px) {
          .sc-grid {
            grid-template-columns: 260px minmax(0, 1fr) 310px;
          }
        }
        @media (max-width: 960px) {
          .sc-workspace {
            height: auto;
            min-height: 760px;
          }
          .sc-grid {
            grid-template-columns: 1fr;
          }
          .sc-queue {
            max-height: 280px;
            border-right: none;
            border-bottom: 1px solid #e2e8f0;
          }
          .sc-main {
            min-height: 520px;
          }
          .sc-inspector {
            border-left: none;
            border-top: 1px solid #e2e8f0;
            max-height: 460px;
          }
        }
      `}</style>

      {/* 1. THANH TRẠNG THÁI WORKSPACE GỌN NHẸ */}
      <header className="sc-topbar">
        <div className="sc-topbar-left">
          <h1 className="sc-topbar-title">💬 Trung tâm tư vấn khách hàng</h1>
          <span className="sc-pill sc-pill--online">● Trực tuyến</span>
          <span className={`sc-pill ${waitingCount > 0 ? "sc-pill--waiting" : "sc-pill--neutral"}`}>
            {waitingCount} chờ nhận
          </span>
          <span className="sc-pill sc-pill--neutral">{sessions.length} phiên</span>
        </div>

        <div className="sc-topbar-right">
          {errorMessage ? <span className="sc-toast sc-toast--error" title={errorMessage}>⚠️ {errorMessage}</span> : null}
          {successMessage ? <span className="sc-toast sc-toast--success" title={successMessage}>✓ {successMessage}</span> : null}
          <Link to="/pc-builder" target="_blank" rel="noreferrer" className="sc-top-link">
            🖥️ PC Builder ↗
          </Link>
          <Link to="/staff/orders" className="sc-top-link">
            📦 Đơn hàng
          </Link>
        </div>
      </header>

      {/* 2. KHÔNG GIAN LÀM VIỆC 3 CỘT CHUẨN SÀN TMĐT */}
      <div className="sc-grid">
        {/* CỘT TRÁI: HÀNG ĐỢI & DANH SÁCH HỘI THOẠI */}
        <aside className="sc-queue">
          <div className="sc-queue-controls">
            <div className="sc-search-row">
              <input
                className="sc-input"
                value={queueSearch}
                onChange={(e) => setQueueSearch(e.target.value)}
                placeholder="🔍 Tìm tên khách hoặc nội dung..."
              />
              <button
                type="button"
                className="sc-icon-btn"
                title="Làm mới hàng đợi"
                onClick={() => loadQueue(true)}
                disabled={refreshingQueue}
              >
                {refreshingQueue ? "…" : "↻"}
              </button>
            </div>

            <div className="sc-filter-bar" role="tablist" aria-label="Lọc trạng thái hội thoại">
              {STATUS_FILTERS.map((item) => {
                const isSelected = statusFilter === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`sc-filter-btn${isSelected ? " sc-filter-btn--active" : ""}`}
                    onClick={() => setStatusFilter(item.value)}
                  >
                    {item.label}
                    {item.value === "waiting_staff" && waitingCount > 0 ? ` (${waitingCount})` : ""}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="sc-queue-list">
            {loading ? (
              <div className="sc-empty">
                <div className="sc-empty-icon">⏳</div>
                <h3>Đang tải hội thoại...</h3>
              </div>
            ) : filteredSessions.length === 0 ? (
              <div className="sc-empty">
                <div className="sc-empty-icon">📥</div>
                <h3>Không có phiên nào</h3>
                <p>Khách hàng bấm “Gặp Nhân Viên Sale” sẽ xuất hiện tại đây theo thời gian thực.</p>
              </div>
            ) : (
              filteredSessions.map((session) => {
                const isActive = activeSession?.sessionId === session.sessionId;
                const statusMeta = getStatusMeta(session.status);
                const lastMessage = getLastMessageText(session);
                const isWaiting = ["waiting", "waiting_staff", "open"].includes(String(session.status || "").toLowerCase());
                const initial = String(session.customerName || "K").trim().charAt(0).toUpperCase() || "K";

                return (
                  <button
                    key={session.sessionId}
                    type="button"
                    className={`sc-conv-item${isActive ? " sc-conv-item--active" : ""}`}
                    onClick={() => handleSelectSession(session)}
                    disabled={Boolean(actionLoading)}
                  >
                    <div className="sc-conv-avatar">
                      {initial}
                      <span
                        className="sc-conv-dot"
                        style={{ background: isWaiting ? "#f59e0b" : "#10b981" }}
                      />
                    </div>
                    <div className="sc-conv-body">
                      <div className="sc-conv-row">
                        <span className="sc-conv-name">{session.customerName}</span>
                        <span className="sc-conv-time">{formatDateTime(session.updatedAt || session.createdAt)}</span>
                      </div>
                      <div className="sc-conv-preview">{lastMessage}</div>
                      <div className="sc-conv-row" style={{ marginTop: 2 }}>
                        <span className={`sc-status-tag sc-status-tag--${statusMeta.tone}`}>
                          {statusMeta.label}
                        </span>
                        {session.staffName ? (
                          <span style={{ fontSize: 10.5, color: "#64748b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            NV: {session.staffName}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* CỘT GIỮA: KHUNG CHAT TRỰC TIẾP VỚI KHÁCH */}
        <main className="sc-main">
          {!activeSession ? (
            <div className="sc-empty">
              <div className="sc-empty-icon">💬</div>
              <h3>Chọn một hội thoại để bắt đầu tư vấn</h3>
              <p>
                Bấm vào phiên bên trái để tiếp nhận yêu cầu mới hoặc tiếp tục hỗ trợ khách hàng đang trao đổi.
              </p>
            </div>
          ) : (
            <>
              {/* Header hội thoại 1 dòng gọn gàng */}
              <div className="sc-chat-head">
                <div className="sc-chat-customer">
                  <div className="sc-conv-avatar">
                    {String(activeSession.customerName || "K").trim().charAt(0).toUpperCase() || "K"}
                    <span className="sc-conv-dot" style={{ background: isActiveClosed ? "#94a3b8" : "#10b981" }} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <h3>
                      <span>{activeSession.customerName}</span>
                      <span className={`sc-status-tag sc-status-tag--${getStatusMeta(activeSession.status).tone}`}>
                        {getStatusMeta(activeSession.status).label}
                      </span>
                    </h3>
                    <p className="sc-chat-sub">
                      <span>Phiên #{activeSession.sessionId.slice(0, 8)}</span>
                      <span>·</span>
                      <span>{getConversationTypeLabel(activeSession.conversationType)}</span>
                      <span>·</span>
                      <span style={{ color: isActiveClosed ? "#64748b" : "#059669", fontWeight: 700 }}>
                        {isActiveClosed ? "Đã kết thúc" : "● Đang kết nối"}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="sc-chat-head-actions">
                  <button
                    type="button"
                    className="sc-btn sc-btn--primary"
                    onClick={handleShareBuild}
                    disabled={isActiveClosed || Boolean(actionLoading)}
                    title="Gửi cấu hình PC đang soạn vào khung chat"
                  >
                    {actionLoading === "send" ? <Spinner /> : "🖥️"}
                    <span>Gửi cấu hình{selectedSummary.count > 0 ? ` (${selectedSummary.count})` : ""}</span>
                  </button>
                  <button
                    type="button"
                    className="sc-btn sc-btn--danger"
                    onClick={handleCloseSession}
                    disabled={isActiveClosed || Boolean(actionLoading)}
                  >
                    {actionLoading === "close" ? <Spinner /> : null}
                    Kết thúc
                  </button>
                </div>
              </div>

              {/* Luồng tin nhắn rộng rãi */}
              <div ref={messagesContainerRef} className="sc-messages">
                {(activeSession.messages || []).map((m) => {
                  if (m.sender === "system") {
                    const isBriefing =
                      m.buildData?.isHandoffSummary ||
                      String(m.text || "").includes("TÓM TẮT NGỮ CẢNH TƯ VẤN (AI ➔ NHÂN VIÊN BÁN HÀNG)");
                    if (isBriefing) {
                      return (
                        <div key={m.id} className="sc-briefing">
                          <div className="sc-briefing-head">
                            <span className="sc-briefing-badge">🤖 AI ➔ HUMAN HANDOFF</span>
                            <span className="sc-briefing-title">HỒ SƠ TÓM TẮT NGỮ CẢNH TỪ AI CHATBOT</span>
                          </div>
                          <div className="sc-briefing-body">
                            {String(m.text || "").split("\n").map((line, lineIdx) => (
                              <div key={lineIdx} style={{ minHeight: line.trim() ? undefined : "6px" }}>
                                {line.split(/(\*\*.*?\*\*)/g).map((seg, segIdx) =>
                                  seg.startsWith("**") && seg.endsWith("**") && seg.length > 4 ? (
                                    <strong key={segIdx}>{seg.slice(2, -2)}</strong>
                                  ) : (
                                    seg
                                  )
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={m.id} className="sc-system-pill">
                        {m.text}
                      </div>
                    );
                  }

                  const isStaff = m.sender === "staff";
                  return (
                    <div key={m.id} className={`sc-msg-row${isStaff ? " sc-msg-row--staff" : ""}`}>
                      <div className="sc-bubble">
                        <p>{m.text}</p>
                        {m.buildData?.components ? (
                          <div className="sc-rich-card" style={{ display: "grid", gap: 4, fontSize: 12.5 }}>
                            <strong style={{ color: "#1d4ed8" }}>🖥️ Đề xuất cấu hình PC</strong>
                            {Object.entries(m.buildData.components).map(([type, item]) => (
                              <div key={type} style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                                <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>
                                  <strong>{type.toUpperCase()}:</strong> {item?.name || item?.productName || item?.product?.name || item?.sku || "Linh kiện"}
                                </span>
                                <span style={{ whiteSpace: "nowrap", fontWeight: 700 }}>
                                  {Number(item?.variant?.price || item?.price || 0).toLocaleString("vi-VN")} đ
                                </span>
                              </div>
                            ))}
                            <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: 5, marginTop: 2, fontWeight: 800, color: "#1d4ed8", textAlign: "right" }}>
                              Tổng: {Number(m.buildData.totalPrice || 0).toLocaleString("vi-VN")} đ
                            </div>
                          </div>
                        ) : null}
                        {m.buildData?.productSuggestion ? (
                          <div className="sc-rich-card" style={{ display: "flex", gap: 10, alignItems: "center" }}>
                            {m.buildData.productSuggestion.imageUrl ? (
                              <img
                                src={m.buildData.productSuggestion.imageUrl}
                                alt={m.buildData.productSuggestion.title}
                                style={{ width: 50, height: 50, objectFit: "cover", borderRadius: 8, border: "1px solid #e2e8f0", flexShrink: 0 }}
                              />
                            ) : null}
                            <div style={{ minWidth: 0, flex: 1, display: "grid", gap: 2 }}>
                              <span style={{ fontSize: 10.5, fontWeight: 800, color: "#059669" }}>🛍️ SẢN PHẨM ĐỀ XUẤT</span>
                              <strong style={{ fontSize: 12.5, color: "#0f172a" }}>{m.buildData.productSuggestion.title}</strong>
                              {Number(m.buildData.productSuggestion.price || 0) > 0 ? (
                                <span style={{ fontSize: 12.5, fontWeight: 800, color: "#1d4ed8" }}>
                                  {Number(m.buildData.productSuggestion.price).toLocaleString("vi-VN")} đ
                                </span>
                              ) : null}
                              {m.buildData.productSuggestion.url ? (
                                <a href={m.buildData.productSuggestion.url} target="_blank" rel="noreferrer" style={{ fontSize: 11.5, fontWeight: 700, color: "#2563eb" }}>
                                  Mở link sản phẩm →
                                </a>
                              ) : null}
                            </div>
                          </div>
                        ) : null}
                        <time>{formatTime(m.timestamp)}</time>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Khung soạn tin nhắn + thanh Mẫu trả lời nhanh gọn gàng */}
              <div className="sc-composer-dock">
                {showQuickReplies ? (
                  <div className="sc-quick-popover">
                    {QUICK_REPLIES.map((text) => (
                      <button
                        key={text}
                        type="button"
                        className="sc-quick-chip"
                        onClick={() => handleApplyQuickReply(text)}
                      >
                        {text}
                      </button>
                    ))}
                  </div>
                ) : null}

                <div className="sc-composer-toolbar">
                  <button
                    type="button"
                    className={`sc-tool-chip${showQuickReplies ? " sc-tool-chip--active" : ""}`}
                    onClick={() => setShowQuickReplies((prev) => !prev)}
                  >
                    ⚡ Mẫu trả lời nhanh {showQuickReplies ? "▾" : "▸"}
                  </button>
                  <button
                    type="button"
                    className={`sc-tool-chip${rightTab === "products" ? " sc-tool-chip--active" : ""}`}
                    onClick={() => setRightTab("products")}
                  >
                    🛍️ Gợi ý SP
                  </button>
                  <button
                    type="button"
                    className={`sc-tool-chip${rightTab === "build" ? " sc-tool-chip--active" : ""}`}
                    onClick={() => setRightTab("build")}
                  >
                    🖥️ Cấu hình ({selectedSummary.count})
                  </button>
                  <button
                    type="button"
                    className={`sc-tool-chip${rightTab === "profile" ? " sc-tool-chip--active" : ""}`}
                    onClick={() => setRightTab("profile")}
                  >
                    📝 Ghi chú
                  </button>
                </div>

                <div className="sc-compose-row">
                  <input
                    ref={inputRef}
                    className="sc-compose-input"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleSendMessage()}
                    placeholder={isActiveClosed ? "Phiên tư vấn đã kết thúc" : "Nhập tin nhắn tư vấn cho khách hàng (Enter để gửi)..."}
                    disabled={isActiveClosed || Boolean(actionLoading)}
                  />
                  <button
                    type="button"
                    className="sc-btn sc-btn--success"
                    style={{ height: 40, padding: "0 18px" }}
                    onClick={() => handleSendMessage()}
                    disabled={isActiveClosed || !message.trim() || Boolean(actionLoading)}
                  >
                    {actionLoading === "send" ? <Spinner /> : null}
                    Gửi
                  </button>
                </div>
              </div>
            </>
          )}
        </main>

        {/* CỘT PHẢI: CÔNG CỤ BÁN HÀNG PHÂN TAB GỌN GÀNG (CHUẨN SHOPEE / LAZADA SELLER CHAT) */}
        <aside className="sc-inspector">
          <div className="sc-inspector-tabs" role="tablist" aria-label="Công cụ bán hàng">
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === "products"}
              className={`sc-itab${rightTab === "products" ? " sc-itab--active" : ""}`}
              onClick={() => setRightTab("products")}
            >
              🛍️ Sản phẩm
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === "build"}
              className={`sc-itab${rightTab === "build" ? " sc-itab--active" : ""}`}
              onClick={() => setRightTab("build")}
            >
              🖥️ Cấu hình
              {selectedSummary.count > 0 ? <span className="sc-itab-badge">{selectedSummary.count}</span> : null}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === "profile"}
              className={`sc-itab${rightTab === "profile" ? " sc-itab--active" : ""}`}
              onClick={() => setRightTab("profile")}
            >
              📝 Hồ sơ
            </button>
          </div>

          <div className="sc-inspector-body">
            {/* TAB 1: GỢI Ý SẢN PHẨM TỪ KHO */}
            {rightTab === "products" ? (
              <>
                <div style={{ position: "relative" }}>
                  <input
                    className="sc-input"
                    value={productSearchQuery}
                    onChange={(event) => setProductSearchQuery(event.target.value)}
                    placeholder="🔍 Tìm tên linh kiện (RTX 4060, i5, Ryzen, DDR5)..."
                    style={{ paddingRight: productSearchQuery ? 32 : 11 }}
                  />
                  {productSearchQuery ? (
                    <button
                      type="button"
                      aria-label="Xóa từ khóa"
                      onClick={() => setProductSearchQuery("")}
                      style={{
                        position: "absolute",
                        right: 7,
                        top: "50%",
                        transform: "translateY(-50%)",
                        width: 20,
                        height: 20,
                        borderRadius: "50%",
                        border: "none",
                        background: "#cbd5e1",
                        color: "#334155",
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: "pointer",
                        display: "grid",
                        placeItems: "center"
                      }}
                    >
                      ×
                    </button>
                  ) : null}
                </div>

                <div className="sc-cat-strip">
                  <button
                    type="button"
                    className={`sc-cat-pill${selectedCategoryId === "" ? " sc-cat-pill--active" : ""}`}
                    onClick={() => setSelectedCategoryId("")}
                  >
                    Tất cả
                  </button>
                  {productCategories.slice(0, 8).map((cat) => {
                    const active = String(selectedCategoryId) === String(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        className={`sc-cat-pill${active ? " sc-cat-pill--active" : ""}`}
                        onClick={() => setSelectedCategoryId(active ? "" : String(cat.id))}
                      >
                        {cat.name}
                      </button>
                    );
                  })}
                </div>

                <div className="sc-prod-list">
                  {productSearchLoading ? (
                    <div style={{ padding: "22px 10px", textAlign: "center", fontSize: 12.5, color: "#64748b" }}>
                      Đang tải sản phẩm từ kho...
                    </div>
                  ) : productSearchResults.length === 0 ? (
                    <div style={{ padding: "22px 10px", textAlign: "center", fontSize: 12.5, color: "#64748b" }}>
                      Không tìm thấy sản phẩm khớp “{productSearchQuery}”.
                    </div>
                  ) : (
                    productSearchResults.map((prod) => {
                      const prodId = prod.product_id || prod.id || prod.slug;
                      const name = prod.product_name || prod.name || "Sản phẩm PC Mall";
                      const price = Number(prod.price || prod.min_price || 0);
                      const stock = Number(prod.stock_quantity ?? prod.stock ?? 0);
                      const thumb = resolveProductImage(prod);
                      const isSendingThis = sendingProductId === prodId;

                      return (
                        <div key={prodId} className="sc-prod-card">
                          <img src={thumb} alt={name} className="sc-prod-thumb" />
                          <div className="sc-prod-info">
                            <div className="sc-prod-name" title={name}>{name}</div>
                            <div className="sc-prod-meta">
                              <span className="sc-prod-price">
                                {price > 0 ? `${price.toLocaleString("vi-VN")} đ` : "Liên hệ"}
                              </span>
                              <span className={`sc-prod-stock ${stock > 0 ? "sc-prod-stock--in" : "sc-prod-stock--out"}`}>
                                {stock > 0 ? `Còn ${stock}` : "Hết hàng"}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="sc-send-mini"
                            disabled={!activeSession || isActiveClosed || Boolean(actionLoading)}
                            onClick={() => handleQuickSendProduct(prod)}
                            title={activeSession ? "Gửi ngay thẻ sản phẩm cho khách" : "Chọn phiên tư vấn trước"}
                          >
                            {isSendingThis ? "…" : "Gửi"}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>

                <details className="sc-box" style={{ marginTop: "auto" }}>
                  <summary style={{ fontSize: 12, fontWeight: 700, color: "#334155", cursor: "pointer", userSelect: "none" }}>
                    + Hoặc gửi link / tên sản phẩm tùy chỉnh
                  </summary>
                  <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
                    <input
                      className="sc-input"
                      value={productTitle}
                      onChange={(e) => {
                        setProductTitle(e.target.value);
                        if (productSuggestionError) setProductSuggestionError("");
                      }}
                      placeholder="Tên sản phẩm hoặc combo"
                    />
                    <input
                      className="sc-input"
                      value={productUrl}
                      onChange={(e) => {
                        setProductUrl(e.target.value);
                        if (productSuggestionError) setProductSuggestionError("");
                      }}
                      placeholder="Đường dẫn (VD: /products/...)"
                    />
                    {productSuggestionError ? (
                      <div style={{ fontSize: 11.5, color: "#dc2626", fontWeight: 600 }}>{productSuggestionError}</div>
                    ) : null}
                    <button
                      type="button"
                      className="sc-btn sc-btn--primary"
                      onClick={handleSendProductSuggestion}
                      disabled={!activeSession || isActiveClosed || Boolean(actionLoading)}
                    >
                      Gửi link sản phẩm
                    </button>
                  </div>
                </details>
              </>
            ) : null}

            {/* TAB 2: CẤU HÌNH PC ĐANG SOẠN */}
            {rightTab === "build" ? (
              <>
                <div className="sc-box" style={{ background: "linear-gradient(135deg, #eff6ff 0%, #f8fafc 100%)", borderColor: "#bfdbfe" }}>
                  <h4>Cấu hình PC đang soạn</h4>
                  <div className="sc-kpi-price">{selectedSummary.total.toLocaleString("vi-VN")} đ</div>
                  <div style={{ fontSize: 12, color: "#475569" }}>
                    {selectedSummary.count > 0
                      ? `${selectedSummary.count} linh kiện sẵn sàng gửi cho khách hàng`
                      : "Chưa chọn linh kiện nào trong bản nháp PC Builder"}
                  </div>
                  <button
                    type="button"
                    className="sc-btn sc-btn--primary"
                    onClick={handleShareBuild}
                    disabled={!activeSession || isActiveClosed || selectedSummary.count === 0 || Boolean(actionLoading)}
                  >
                    📤 Gửi cấu hình vào khung chat
                  </button>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    <Link to="/pc-builder" target="_blank" rel="noreferrer" className="sc-btn sc-btn--secondary">
                      Mở PC Builder ↗
                    </Link>
                    <button type="button" className="sc-btn sc-btn--secondary" onClick={clearAll} disabled={selectedSummary.count === 0}>
                      Xóa nháp
                    </button>
                  </div>
                </div>

                <div className="sc-box">
                  <h4>Danh sách linh kiện đã chọn ({buildComponentEntries.length})</h4>
                  {buildComponentEntries.length === 0 ? (
                    <p style={{ margin: 0, fontSize: 12, color: "#64748b", lineHeight: 1.5 }}>
                      Bấm <strong>Mở PC Builder ↗</strong> ở trên để chọn linh kiện. Khi quay lại tab này, cấu hình sẽ tự động đồng bộ.
                    </p>
                  ) : (
                    <div style={{ display: "grid", gap: 6 }}>
                      {buildComponentEntries.map((item) => (
                        <div
                          key={item.slot}
                          style={{
                            padding: "7px 9px",
                            borderRadius: 8,
                            background: "#ffffff",
                            border: "1px solid #e2e8f0",
                            display: "flex",
                            justifyContent: "space-between",
                            gap: 8,
                            fontSize: 12
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <span style={{ fontSize: 10, fontWeight: 800, color: "#2563eb", textTransform: "uppercase" }}>
                              {item.slot}
                            </span>
                            <div style={{ fontWeight: 600, color: "#0f172a", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {item.quantity > 1 ? `${item.quantity}x ` : ""}{item.name}
                            </div>
                          </div>
                          <span style={{ fontWeight: 700, color: "#1d4ed8", whiteSpace: "nowrap", alignSelf: "center" }}>
                            {(item.price * item.quantity).toLocaleString("vi-VN")} đ
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : null}

            {/* TAB 3: HỒ SƠ PHIÊN, GHI CHÚ & ĐƠN HÀNG */}
            {rightTab === "profile" ? (
              <>
                <div className="sc-box">
                  <h4>Thông tin phiên tư vấn</h4>
                  {activeSession ? (
                    <div style={{ display: "grid", gap: 6, fontSize: 12.5 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                        <span style={{ color: "#64748b" }}>Khách hàng</span>
                        <strong>{activeSession.customerName}</strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                        <span style={{ color: "#64748b" }}>Mã phiên</span>
                        <code style={{ fontSize: 11.5 }}>#{activeSession.sessionId.slice(0, 8)}</code>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                        <span style={{ color: "#64748b" }}>Phân loại</span>
                        <strong>{getConversationTypeLabel(activeSession.conversationType)}</strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                        <span style={{ color: "#64748b" }}>Trạng thái</span>
                        <span className={`sc-status-tag sc-status-tag--${getStatusMeta(activeSession.status).tone}`}>
                          {getStatusMeta(activeSession.status).label}
                        </span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                        <span style={{ color: "#64748b" }}>Phụ trách</span>
                        <strong>{activeSession.staffName || staffName}</strong>
                      </div>
                    </div>
                  ) : (
                    <p style={{ margin: 0, fontSize: 12, color: "#64748b" }}>Chưa chọn phiên tư vấn nào.</p>
                  )}
                </div>

                <div className="sc-box">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <h4>Ghi chú khách hàng</h4>
                    {activeSession ? <span style={{ fontSize: 11, color: "#059669", fontWeight: 700 }}>✓ Tự động lưu</span> : null}
                  </div>
                  <textarea
                    className="sc-textarea"
                    value={customerNote}
                    onChange={(e) => setCustomerNote(e.target.value)}
                    disabled={!activeSession}
                    placeholder={
                      activeSession
                        ? "Ví dụ: Ngân sách 20tr, chơi Valorant + đồ họa nhẹ, thích case trắng..."
                        : "Chọn phiên để ghi chú thông tin khách..."
                    }
                  />
                </div>

                <div className="sc-box">
                  <h4>Mẫu phản hồi nhanh</h4>
                  <div style={{ display: "grid", gap: 6 }}>
                    {QUICK_REPLIES.map((reply) => (
                      <button
                        key={reply}
                        type="button"
                        className="sc-quick-chip"
                        disabled={!activeSession || isActiveClosed}
                        onClick={() => handleApplyQuickReply(reply)}
                      >
                        {reply}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="sc-box" style={{ background: "#ecfdf5", borderColor: "#a7f3d0" }}>
                  <h4>Chốt đơn & Xử lý đơn hàng</h4>
                  <p style={{ margin: 0, fontSize: 12, color: "#065f46", lineHeight: 1.5 }}>
                    Chuyển nhanh sang màn hình xử lý đơn khi khách đã chốt cấu hình hoặc thanh toán.
                  </p>
                  <Link to="/staff/orders" className="sc-btn sc-btn--success">
                    📦 Mở quản lý đơn hàng →
                  </Link>
                </div>
              </>
            ) : null}
          </div>
        </aside>
      </div>
    </div>
  );
}
