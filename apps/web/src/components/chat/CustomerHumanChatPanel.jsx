import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { useAuth } from "../../hooks/useAuth";
import { useSocket } from "../../hooks/useSocket";
import {
  createChatSession,
  getChatSession,
  getChatSessionMessages,
  getMyChatSessions,
  sendChatMessage
} from "../../services/chat.service";
import { routeConfig } from "../../routes/routeConfig";

function createClientId(prefix = "c") {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function getEnvelopeData(response, fallback = null) {
  return response?.data?.data ?? response?.data ?? fallback;
}

function getErrorMessage(error, fallback) {
  return error?.response?.data?.message || error?.message || fallback;
}

function getStatusMeta(status) {
  const normalized = String(status || "").toLowerCase();
  if (["waiting", "waiting_staff", "open"].includes(normalized)) {
    return { tone: "waiting", label: "Đang chờ nhân viên tiếp nhận" };
  }
  if (["assigned", "active", "waiting_customer"].includes(normalized)) {
    return { tone: "active", label: "Đang tư vấn trực tiếp" };
  }
  return { tone: "closed", label: "Đã kết thúc" };
}

function mergeUniqueMessages(existing = [], incoming = []) {
  const byId = new Map();
  for (const msg of existing) {
    if (msg?.id != null) byId.set(String(msg.id), msg);
  }
  for (const msg of incoming) {
    if (msg?.id != null) byId.set(String(msg.id), msg);
  }
  return Array.from(byId.values()).sort((a, b) => Number(a.id) - Number(b.id));
}

function isDefaultWelcomeMessage(message) {
  if (!message) return false;
  if (String(message.id || "") === "welcome") return true;
  const content = String(message.content || "").trim();
  return content.startsWith("Xin chào! Tôi là **AI Tư Vấn PC** của PC Mall.");
}

function getPendingStorageKey(userId) {
  return userId ? `pcmall_human_chat_pending_v1_${userId}` : "";
}

function loadPendingSubmission(userId) {
  const key = getPendingStorageKey(userId);
  if (!key) return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.payload?.clientRequestId && parsed?.payload?.initialMessage) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function savePendingSubmission(userId, pending, expectedClientRequestId = null) {
  const key = getPendingStorageKey(userId);
  if (!key) return false;
  try {
    if (!pending) {
      if (expectedClientRequestId) {
        const current = loadPendingSubmission(userId);
        if (current?.payload?.clientRequestId && current.payload.clientRequestId !== expectedClientRequestId) {
          return true;
        }
      }
      window.localStorage.removeItem(key);
      return true;
    }
    window.localStorage.setItem(key, JSON.stringify(pending));
    return true;
  } catch {
    return false;
  }
}

export function CustomerHumanChatPanel({ aiMessages = [], entrySource = "DIRECT" }) {
  const { isAuthenticated, user, authState } = useAuth();
  const currentUser = user || authState?.user || null;
  const { isConnected, joinRoom, leaveRoom, on } = useSocket();

  const [sessions, setSessions] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [isComposingNew, setIsComposingNew] = useState(false);
  const [loadingSessions, setLoadingSessions] = useState(false);

  const [openingText, setOpeningText] = useState("");
  const [shareAiContext, setShareAiContext] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [pendingSubmission, setPendingSubmission] = useState(null);
  const [sessionNotice, setSessionNotice] = useState("");

  const [draftMessage, setDraftMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [pendingRetryMsg, setPendingRetryMsg] = useState(null);

  const messagesEndRef = useRef(null);
  const activeSessionRef = useRef(null);
  activeSessionRef.current = activeSession;

  const recentAiTurns = useMemo(
    () =>
      (aiMessages || [])
        .filter((m) => !isDefaultWelcomeMessage(m) && m?.content && String(m.content).trim().length > 0)
        .slice(-10)
        .map((m) => ({
          role: m.role === "assistant" ? "assistant" : "user",
          content: String(m.content).slice(0, 1000)
        })),
    [aiMessages]
  );

  const canShareAiContext = entrySource === "AI_HANDOFF" && recentAiTurns.length > 0;

  const loadMySessions = useCallback(async (selectLatest = false) => {
    if (!isAuthenticated) return;
    setLoadingSessions(true);
    try {
      const res = await getMyChatSessions({ limit: 20 });
      const list = getEnvelopeData(res, []);
      const safeList = Array.isArray(list) ? list : [];
      setSessions(safeList);

      if (selectLatest && safeList.length > 0 && !activeSessionRef.current) {
        const openSession = safeList.find((s) => !["closed", "resolved"].includes(String(s.status || "").toLowerCase()));
        const target = openSession || safeList[0];
        if (target?.sessionId) {
          const detailRes = await getChatSession(target.sessionId);
          setActiveSession(getEnvelopeData(detailRes, target));
          setIsComposingNew(false);
        }
      } else if (selectLatest && safeList.length === 0) {
        setIsComposingNew(true);
      }
    } catch {
      // Keep UI usable even if list fails
    } finally {
      setLoadingSessions(false);
    }
  }, [isAuthenticated]);

  const userId = currentUser?.id ?? currentUser?.userId ?? null;

  useEffect(() => {
    if (!isAuthenticated || !userId) return;
    const restored = loadPendingSubmission(userId);
    if (restored) {
      setPendingSubmission(restored);
      setCreateError("Chưa xác nhận được trạng thái yêu cầu.");
      setIsComposingNew(true);
      setActiveSession(null);
      loadMySessions(false);
      return;
    }
    loadMySessions(true);
  }, [isAuthenticated, userId, loadMySessions]);

  const catchUpSession = useCallback(async (sid) => {
    const current = activeSessionRef.current;
    if (!current || current.sessionId !== sid) return;

    let cursor = (current.messages || []).length > 0
      ? Number(current.messages[current.messages.length - 1].id || 0)
      : 0;
    if (!Number.isFinite(cursor)) cursor = 0;

    let hasMore = true;
    let latestStatus = current.status;
    let collected = [];

    try {
      let guard = 0;
      while (hasMore && guard < 10) {
        guard += 1;
        const res = await getChatSessionMessages(sid, { afterId: cursor, limit: 50 });
        const payload = getEnvelopeData(res, null);
        const batch = payload?.messages || [];
        if (payload?.status) latestStatus = payload.status;
        if (batch.length > 0) {
          collected = collected.concat(batch);
          cursor = Number(payload?.nextCursor ?? batch[batch.length - 1].id ?? cursor);
        }
        hasMore = Boolean(payload?.hasMore) && batch.length > 0;
      }

      if (activeSessionRef.current?.sessionId !== sid) return;

      // Also sync full session metadata if status changed (e.g. assigned or closed while offline)
      if (latestStatus !== current.status || !current.staffName) {
        const detailRes = await getChatSession(sid);
        const fullSession = getEnvelopeData(detailRes, null);
        if (fullSession && activeSessionRef.current?.sessionId === sid) {
          setActiveSession((prev) => {
            if (!prev || prev.sessionId !== sid) return prev;
            return {
              ...fullSession,
              messages: mergeUniqueMessages(fullSession.messages || [], collected)
            };
          });
          setSessions((prev) => prev.map((s) => (s.sessionId === sid ? { ...s, ...fullSession } : s)));
          return;
        }
      }

      if (collected.length > 0 || latestStatus !== current.status) {
        setActiveSession((prev) => {
          if (!prev || prev.sessionId !== sid) return prev;
          return {
            ...prev,
            status: latestStatus || prev.status,
            messages: mergeUniqueMessages(prev.messages || [], collected)
          };
        });
      }
    } catch {
      // Silent fallback
    }
  }, []);

  // Register listeners BEFORE joining Socket.IO chat room, and leave cleanly on switch/unmount
  useEffect(() => {
    const sid = activeSession?.sessionId;
    if (!isAuthenticated || !sid) return;

    const offJoined = on("chat:joined", (payload) => {
      if (payload?.sessionId !== sid || activeSessionRef.current?.sessionId !== sid) return;
      catchUpSession(sid);
    });

    const offNewMsg = on("chat:new_message", (msg) => {
      if (!msg || activeSessionRef.current?.sessionId !== sid) return;
      setActiveSession((prev) => {
        if (!prev || prev.sessionId !== sid) return prev;
        return {
          ...prev,
          messages: mergeUniqueMessages(prev.messages || [], [msg])
        };
      });
    });

    const offUpdated = on("chat:session_updated", (updated) => {
      if (!updated || updated.sessionId !== sid || activeSessionRef.current?.sessionId !== sid) return;
      setActiveSession((prev) => {
        if (!prev || prev.sessionId !== sid) return prev;
        return {
          ...updated,
          messages: mergeUniqueMessages(prev.messages || [], updated.messages || [])
        };
      });
      setSessions((prev) => prev.map((s) => (s.sessionId === sid ? { ...s, ...updated } : s)));
    });

    const offClosed = on("chat:session_closed", (closedSession) => {
      if (!closedSession || closedSession.sessionId !== sid || activeSessionRef.current?.sessionId !== sid) return;
      setActiveSession((prev) => {
        if (!prev || prev.sessionId !== sid) return prev;
        return {
          ...closedSession,
          messages: mergeUniqueMessages(prev.messages || [], closedSession.messages || [])
        };
      });
      setSessions((prev) => prev.map((s) => (s.sessionId === sid ? { ...s, ...closedSession } : s)));
    });

    const offRevoked = on("chat:access_revoked", (payload) => {
      if (payload?.sessionId && payload.sessionId !== sid) return;
      setSendError(payload?.reason || "Quyền truy cập phiên chat đã bị thu hồi.");
    });

    joinRoom("join_chat", sid);

    return () => {
      offJoined?.();
      offNewMsg?.();
      offUpdated?.();
      offClosed?.();
      offRevoked?.();
      leaveRoom("leave_chat", sid);
    };
  }, [isAuthenticated, activeSession?.sessionId, joinRoom, leaveRoom, on, catchUpSession]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeSession?.messages?.length]);

  function resetComposerErrorsForSwitch() {
    setCreateError("");
    setSendError("");
    setSessionNotice("");
    setPendingRetryMsg(null);
    setDraftMessage("");
  }

  function startNewRequest() {
    if (pendingSubmission) {
      setIsComposingNew(true);
      setActiveSession(null);
      return;
    }
    resetComposerErrorsForSwitch();
    setOpeningText("");
    setShareAiContext(false);
    setIsComposingNew(true);
    setActiveSession(null);
  }

  async function handleSelectExistingSession(item) {
    if (!item?.sessionId) return;
    setSendError("");
    setSessionNotice("");
    setPendingRetryMsg(null);
    setDraftMessage("");
    if (!pendingSubmission) {
      setCreateError("");
    }
    setIsComposingNew(false);
    try {
      const res = await getChatSession(item.sessionId);
      setActiveSession(getEnvelopeData(res, item));
    } catch (err) {
      setSendError(getErrorMessage(err, "Không thể tải lịch sử phiên tư vấn."));
    }
  }

  async function handleCreateSession(event) {
    event?.preventDefault();
    if (creating) return;

    let payloadToSend = pendingSubmission?.payload || null;
    if (!payloadToSend) {
      const trimmed = openingText.trim();
      if (!trimmed) return;
      const shouldAttachAi = canShareAiContext && shareAiContext;
      payloadToSend = {
        customerName: currentUser?.fullName || currentUser?.email || undefined,
        initialMessage: trimmed,
        source: entrySource === "AI_HANDOFF" ? "AI_HANDOFF" : "DIRECT",
        shareAiContext: shouldAttachAi,
        conversationType: "SALES_CONSULTATION",
        clientRequestId: createClientId("req"),
        aiHistory: shouldAttachAi ? recentAiTurns : undefined
      };
    }

    const wasPendingVerification = Boolean(pendingSubmission);
    const submission = pendingSubmission ?? { payload: payloadToSend };
    if (!wasPendingVerification) {
      if (!savePendingSubmission(userId, submission)) {
        setCreateError("Trình duyệt chưa lưu được trạng thái yêu cầu. Vui lòng thử lại.");
        return;
      }
      setPendingSubmission(submission);
    }

    setCreating(true);
    setCreateError("");

    try {
      const res = await createChatSession(submission.payload);
      const created = getEnvelopeData(res, null);
      if (created?.sessionId) {
        setPendingSubmission(null);
        savePendingSubmission(userId, null, submission.payload.clientRequestId);
        resetComposerErrorsForSwitch();
        if (res?.deduplicated || wasPendingVerification) {
          setSessionNotice("Yêu cầu trước đã được ghi nhận.");
        }
        setOpeningText("");
        setShareAiContext(false);
        setActiveSession(created);
        setIsComposingNew(false);
        await loadMySessions(false);
      } else {
        setCreateError("Chưa xác nhận được trạng thái yêu cầu.");
      }
    } catch (err) {
      const status = err?.response?.status;
      const isValidationRejection =
        typeof status === "number" && (status === 400 || status === 404 || status === 422);

      if (!wasPendingVerification && isValidationRejection) {
        // Lỗi dữ liệu không hợp lệ ở lần gửi đầu: mở khóa để khách sửa và dùng mã yêu cầu mới ở lần gửi sau
        setPendingSubmission(null);
        savePendingSubmission(userId, null, submission.payload.clientRequestId);
        setCreateError(getErrorMessage(err, "Yêu cầu không hợp lệ. Vui lòng kiểm tra lại nội dung."));
      } else {
        // Mất phản hồi, hết thời gian chờ, hoặc 401/403/429 khi kiểm tra lại: giữ nguyên bản chụp và mã cũ
        setPendingSubmission(submission);
        savePendingSubmission(userId, submission);
        if (status === 401) {
          setCreateError("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại rồi bấm Kiểm tra lại (mã yêu cầu cũ vẫn được giữ nguyên).");
        } else if (status === 403) {
          setCreateError("Tài khoản hiện không có quyền thực hiện thao tác này. Yêu cầu đang chờ vẫn giữ nguyên mã cũ để kiểm tra lại sau.");
        } else if (status === 429) {
          setCreateError("Thao tác quá nhanh. Vui lòng chờ một lát rồi bấm Kiểm tra lại.");
        } else {
          setCreateError("Chưa xác nhận được trạng thái yêu cầu.");
        }
      }
    } finally {
      setCreating(false);
    }
  }

  async function handleSendMessage(retryPayload = null) {
    const sid = activeSession?.sessionId;
    if (!sid || sending) return;
    if (retryPayload && retryPayload.sessionId !== sid) return;

    const textToSend = retryPayload ? retryPayload.text : draftMessage.trim();
    const clientMessageId = retryPayload ? retryPayload.clientMessageId : createClientId("msg");
    if (!textToSend) return;

    setSending(true);
    setSendError("");

    try {
      const res = await sendChatMessage(sid, {
        sender: "customer",
        text: textToSend,
        clientMessageId
      });
      const saved = getEnvelopeData(res, null);
      if (saved && activeSessionRef.current?.sessionId === sid) {
        setActiveSession((prev) => {
          if (!prev || prev.sessionId !== sid) return prev;
          return {
            ...prev,
            messages: mergeUniqueMessages(prev.messages || [], [saved])
          };
        });
      }
      if (!retryPayload && activeSessionRef.current?.sessionId === sid) {
        setDraftMessage("");
      }
      setPendingRetryMsg(null);
    } catch (err) {
      if (activeSessionRef.current?.sessionId === sid) {
        setPendingRetryMsg({ sessionId: sid, text: textToSend, clientMessageId });
        setSendError(getErrorMessage(err, "Gửi tin nhắn thất bại. Bản nháp vẫn được giữ lại."));
      }
    } finally {
      setSending(false);
    }
  }

  if (!isAuthenticated) {
    const returnUrl = entrySource === "AI_HANDOFF" ? "/ai-chat?mode=human&source=ai" : "/ai-chat?mode=human";
    return (
      <div className="human-chat-auth-gate" style={{ padding: "36px 24px", textAlign: "center", margin: "auto", maxWidth: 460 }}>
        <div style={{ fontSize: 40, marginBottom: 12 }}>🎧</div>
        <h2 style={{ fontSize: 20, fontWeight: 700, color: "#0f172a", marginBottom: 8 }}>
          Đăng nhập để chat với nhân viên bán hàng
        </h2>
        <p style={{ color: "#475569", fontSize: 14, lineHeight: 1.6, marginBottom: 20 }}>
          Phiên tư vấn được gắn trực tiếp với tài khoản của bạn để bảo mật lịch sử trao đổi, đơn hàng và cấu hình PC đang chọn.
        </p>
        <Link
          to={routeConfig.public.login}
          state={{ from: returnUrl }}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "10px 22px",
            borderRadius: 10,
            background: "#2563eb",
            color: "#ffffff",
            fontWeight: 600,
            textDecoration: "none"
          }}
        >
          Đăng nhập ngay →
        </Link>
      </div>
    );
  }

  const isClosed = ["closed", "resolved"].includes(String(activeSession?.status || "").toLowerCase());
  const statusMeta = getStatusMeta(activeSession?.status);

  return (
    <div style={{ display: "flex", flex: 1, minHeight: 0, overflow: "hidden" }}>
      {/* Sidebar lịch sử phiên của khách */}
      <aside
        style={{
          width: 260,
          borderRight: "1px solid #e2e8f0",
          background: "#f8fafc",
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
          flexShrink: 0
        }}
      >
        <div style={{ padding: 14, borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <strong style={{ fontSize: 13, color: "#0f172a" }}>Phiên tư vấn ({sessions.length})</strong>
          <button
            type="button"
            disabled={creating || Boolean(pendingSubmission)}
            onClick={startNewRequest}
            title={pendingSubmission ? "Vui lòng kiểm tra lại yêu cầu đang chờ trước khi tạo yêu cầu mới" : "Tạo yêu cầu mới"}
            style={{
              padding: "6px 10px",
              borderRadius: 8,
              border: "none",
              background: pendingSubmission ? "#94a3b8" : "#059669",
              color: "#fff",
              fontSize: 12,
              fontWeight: 600,
              cursor: pendingSubmission ? "not-allowed" : "pointer"
            }}
          >
            + Yêu cầu mới
          </button>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: 8, display: "flex", flexDirection: "column", gap: 6 }}>
          {loadingSessions && sessions.length === 0 ? (
            <div style={{ padding: 12, fontSize: 13, color: "#64748b" }}>Đang tải lịch sử...</div>
          ) : sessions.length === 0 ? (
            <div style={{ padding: 12, fontSize: 13, color: "#64748b" }}>Bạn chưa có phiên tư vấn nào.</div>
          ) : (
            sessions.map((item) => {
              const selected = !isComposingNew && activeSession?.sessionId === item.sessionId;
              const meta = getStatusMeta(item.status);
              return (
                <button
                  key={item.sessionId}
                  type="button"
                  onClick={() => handleSelectExistingSession(item)}
                  style={{
                    textAlign: "left",
                    padding: "10px 12px",
                    borderRadius: 10,
                    border: selected ? "1px solid #2563eb" : "1px solid #e2e8f0",
                    background: selected ? "#eff6ff" : "#ffffff",
                    cursor: "pointer"
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#0f172a", marginBottom: 4 }}>
                    {item.staffName ? `NV: ${item.staffName}` : "Chờ nhân viên nhận"}
                  </div>
                  <div style={{ fontSize: 11, color: meta.tone === "active" ? "#047857" : meta.tone === "waiting" ? "#b45309" : "#64748b" }}>
                    {meta.label}
                  </div>
                  <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 4 }}>
                    {new Date(item.updatedAt || item.createdAt).toLocaleString("vi-VN")}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Khung chính */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0, overflow: "hidden", background: "#ffffff" }}>
        {isComposingNew || !activeSession ? (
          <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "24px 28px" }}>
            <form onSubmit={handleCreateSession} style={{ maxWidth: 620, margin: "0 auto", width: "100%" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#059669", marginBottom: 6 }}>
              🎧 KẾT NỐI NHÂN VIÊN BÁN HÀNG PC MALL
            </div>
            <h2 style={{ fontSize: 22, fontWeight: 700, color: "#0f172a", marginBottom: 8 }}>
              Gửi yêu cầu tư vấn trực tiếp
            </h2>
            <p style={{ fontSize: 14, color: "#475569", marginBottom: 16 }}>
              Nhập câu hỏi hoặc nhu cầu build PC của bạn. Yêu cầu sẽ vào hàng đợi để nhân viên bán hàng tiếp nhận và hỗ trợ 1-1.
            </p>

            {canShareAiContext && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 10,
                  background: "#f0fdf4",
                  border: "1px solid #bbf7d0",
                  marginBottom: 16,
                  fontSize: 13,
                  color: "#166534"
                }}
              >
                <label style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: pendingSubmission || creating ? "not-allowed" : "pointer", opacity: pendingSubmission ? 0.75 : 1 }}>
                  <input
                    type="checkbox"
                    checked={pendingSubmission ? Boolean(pendingSubmission.payload.shareAiContext) : shareAiContext}
                    disabled={Boolean(pendingSubmission) || creating}
                    onChange={(e) => setShareAiContext(e.target.checked)}
                    style={{ marginTop: 3 }}
                  />
                  <span>
                    <strong>Chia sẻ ngữ cảnh đã trao đổi với AI</strong> ({recentAiTurns.length} tin nhắn gần nhất) để nhân viên nắm nhanh nhu cầu của bạn.
                  </span>
                </label>
                {(pendingSubmission ? Boolean(pendingSubmission.payload.shareAiContext) : shareAiContext) && (
                  <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid #bbf7d0", fontSize: 12, color: "#15803d", maxHeight: 130, overflowY: "auto" }}>
                    {(pendingSubmission?.payload?.aiHistory || recentAiTurns).map((turn, idx) => (
                      <div key={idx} style={{ marginBottom: 4, whiteSpace: "pre-wrap" }}>
                        <strong>{turn.role === "user" ? "Bạn" : "AI"}:</strong> {turn.content}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <textarea
              rows={4}
              value={pendingSubmission ? pendingSubmission.payload.initialMessage : openingText}
              disabled={Boolean(pendingSubmission) || creating}
              onChange={(e) => setOpeningText(e.target.value)}
              placeholder="Ví dụ: Mình cần tư vấn build PC gaming tầm 25 triệu có sẵn màn hình 2K..."
              maxLength={2000}
              style={{
                width: "100%",
                padding: 12,
                borderRadius: 10,
                border: "1px solid #cbd5e1",
                background: pendingSubmission ? "#f8fafc" : "#ffffff",
                fontSize: 14,
                resize: "vertical",
                marginBottom: 12
              }}
            />

            {createError && (
              <div style={{ color: "#dc2626", fontSize: 13, marginBottom: 10 }}>{createError}</div>
            )}

            {pendingSubmission && (
              <div style={{ padding: 10, borderRadius: 8, background: "#fffbeb", border: "1px solid #fde68a", color: "#92400e", fontSize: 12, marginBottom: 12 }}>
                Lưu ý: Yêu cầu này có thể đã được máy chủ ghi nhận (kèm phần ngữ cảnh AI bạn đã chọn). Việc mở hội thoại khác hoặc rời trang không hủy hoặc thu hồi nội dung máy chủ đã lưu.
              </div>
            )}

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <button
                type="submit"
                disabled={(!pendingSubmission && !openingText.trim()) || creating}
                style={{
                  padding: "10px 20px",
                  borderRadius: 10,
                  border: "none",
                  background: (!pendingSubmission && !openingText.trim()) || creating ? "#94a3b8" : pendingSubmission ? "#d97706" : "#059669",
                  color: "#ffffff",
                  fontWeight: 700,
                  cursor: (!pendingSubmission && !openingText.trim()) || creating ? "not-allowed" : "pointer"
                }}
              >
                {creating
                  ? "Đang gửi yêu cầu..."
                  : pendingSubmission
                    ? "Kiểm tra lại"
                    : "Gửi yêu cầu gặp nhân viên →"}
              </button>
            </div>
            </form>
          </div>
        ) : (
          <>
            {/* Thanh trạng thái phiên */}
            <div
              style={{
                padding: "12px 20px",
                borderBottom: "1px solid #e2e8f0",
                background: "#f8fafc",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap"
              }}
            >
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: "#0f172a" }}>
                  {activeSession.staffName
                    ? `Đang tư vấn với: ${activeSession.staffName}`
                    : "Đang chờ nhân viên tiếp nhận..."}
                </div>
                <div style={{ fontSize: 12, color: "#64748b" }}>
                  Trạng thái: <strong>{statusMeta.label}</strong> •{" "}
                  <span style={{ color: isConnected ? "#059669" : "#d97706" }}>
                    {isConnected ? "● Đang kết nối trực tiếp" : "● Mất kết nối — đang thử kết nối lại"}
                  </span>
                </div>
              </div>

              {isClosed && !pendingSubmission && (
                <button
                  type="button"
                  onClick={startNewRequest}
                  style={{
                    padding: "8px 14px",
                    borderRadius: 8,
                    border: "none",
                    background: "#2563eb",
                    color: "#ffffff",
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer"
                  }}
                >
                  + Tạo yêu cầu mới
                </button>
              )}
            </div>

            {pendingSubmission && (
              <div style={{ padding: "8px 20px", background: "#fffbeb", borderBottom: "1px solid #fde68a", color: "#92400e", fontSize: 12, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <span>Bạn đang có một yêu cầu chưa xác nhận trạng thái.</span>
                <button
                  type="button"
                  onClick={() => {
                    setIsComposingNew(true);
                    setActiveSession(null);
                  }}
                  style={{
                    padding: "4px 10px",
                    borderRadius: 6,
                    border: "1px solid #d97706",
                    background: "#ffffff",
                    color: "#b45309",
                    fontWeight: 700,
                    cursor: "pointer"
                  }}
                >
                  Quay lại Kiểm tra lại
                </button>
              </div>
            )}

            {sessionNotice && (
              <div style={{ padding: "8px 20px", background: "#ecfdf5", borderBottom: "1px solid #a7f3d0", color: "#065f46", fontSize: 12, fontWeight: 600 }}>
                ✓ {sessionNotice}
              </div>
            )}

            {/* Danh sách tin nhắn */}
            <div style={{ flex: 1, overflowY: "auto", padding: 20, display: "flex", flexDirection: "column", gap: 12 }}>
              {(activeSession.messages || []).map((msg) => {
                const isCustomer = msg.sender === "customer";
                const isSystem = msg.sender === "system";
                if (isSystem) {
                  return (
                    <div
                      key={msg.id}
                      style={{
                        alignSelf: "center",
                        maxWidth: "85%",
                        padding: "8px 14px",
                        borderRadius: 10,
                        background: "#f1f5f9",
                        color: "#475569",
                        fontSize: 12,
                        whiteSpace: "pre-wrap",
                        textAlign: "center"
                      }}
                    >
                      {msg.text}
                    </div>
                  );
                }
                return (
                  <div
                    key={msg.id}
                    style={{
                      alignSelf: isCustomer ? "flex-end" : "flex-start",
                      maxWidth: "75%",
                      padding: "10px 14px",
                      borderRadius: 12,
                      background: isCustomer ? "#2563eb" : "#f1f5f9",
                      color: isCustomer ? "#ffffff" : "#0f172a",
                      fontSize: 14,
                      whiteSpace: "pre-wrap"
                    }}
                  >
                    <div style={{ fontSize: 11, opacity: 0.8, marginBottom: 4, fontWeight: 600 }}>
                      {isCustomer ? "Bạn" : activeSession.staffName || "Nhân viên bán hàng"}
                    </div>
                    <div>{msg.text}</div>
                    {msg.buildData?.productSuggestion ? (
                      <div
                        style={{
                          marginTop: 8,
                          padding: 10,
                          borderRadius: 10,
                          background: "#ffffff",
                          color: "#0f172a",
                          border: "1px solid #cbd5e1",
                          display: "flex",
                          gap: 10,
                          alignItems: "center"
                        }}
                      >
                        {msg.buildData.productSuggestion.imageUrl ? (
                          <img
                            src={msg.buildData.productSuggestion.imageUrl}
                            alt={msg.buildData.productSuggestion.title}
                            style={{ width: 52, height: 52, borderRadius: 8, objectFit: "cover", border: "1px solid #e2e8f0", flexShrink: 0 }}
                          />
                        ) : null}
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: 11, fontWeight: 700, color: "#059669", marginBottom: 2 }}>
                            🛍️ SẢN PHẨM NHÂN VIÊN ĐỀ XUẤT
                          </div>
                          <div style={{ fontSize: 13, fontWeight: 700, color: "#0f172a" }}>
                            {msg.buildData.productSuggestion.title}
                          </div>
                          {Number(msg.buildData.productSuggestion.price || 0) > 0 ? (
                            <div style={{ fontSize: 13, fontWeight: 800, color: "#2563eb", marginTop: 2 }}>
                              {Number(msg.buildData.productSuggestion.price).toLocaleString("vi-VN")} đ
                            </div>
                          ) : null}
                          {msg.buildData.productSuggestion.url ? (
                            <a
                              href={msg.buildData.productSuggestion.url}
                              target="_blank"
                              rel="noreferrer"
                              style={{ display: "inline-block", marginTop: 4, fontSize: 12, fontWeight: 700, color: "#2563eb", textDecoration: "underline" }}
                            >
                              Xem chi tiết sản phẩm →
                            </a>
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                    {msg.buildData?.components ? (
                      <div
                        style={{
                          marginTop: 8,
                          padding: 10,
                          borderRadius: 10,
                          background: "#ffffff",
                          color: "#0f172a",
                          border: "1px solid #cbd5e1",
                          display: "grid",
                          gap: 4,
                          fontSize: 12.5
                        }}
                      >
                        <strong style={{ color: "#1d4ed8" }}>🖥️ Đề xuất cấu hình PC</strong>
                        {Object.entries(msg.buildData.components).map(([type, item]) => (
                          <div key={type} style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                            <span><strong>{type.toUpperCase()}:</strong> {item?.name || item?.productName || item?.sku || "Linh kiện"}</span>
                            <span style={{ whiteSpace: "nowrap", fontWeight: 600 }}>
                              {Number(item?.variant?.price || item?.price || 0).toLocaleString("vi-VN")} đ
                            </span>
                          </div>
                        ))}
                        {Number(msg.buildData.totalPrice || 0) > 0 ? (
                          <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: 4, marginTop: 2, fontWeight: 800, color: "#1d4ed8" }}>
                            Tổng: {Number(msg.buildData.totalPrice).toLocaleString("vi-VN")} đ
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            {/* Khung nhập tin nhắn */}
            <div style={{ padding: 14, borderTop: "1px solid #e2e8f0", background: "#ffffff" }}>
              {sendError && (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 8, color: "#dc2626", fontSize: 12 }}>
                  <span>{sendError}</span>
                  {pendingRetryMsg && pendingRetryMsg.sessionId === activeSession?.sessionId && (
                    <button
                      type="button"
                      onClick={() => handleSendMessage(pendingRetryMsg)}
                      disabled={sending}
                      style={{
                        padding: "4px 10px",
                        borderRadius: 6,
                        border: "1px solid #dc2626",
                        background: "#fef2f2",
                        color: "#dc2626",
                        fontWeight: 600,
                        cursor: "pointer"
                      }}
                    >
                      Thử lại
                    </button>
                  )}
                </div>
              )}

              {isClosed ? (
                <div style={{ textAlign: "center", fontSize: 13, color: "#64748b", padding: "6px 0" }}>
                  Phiên tư vấn này đã kết thúc. Bấm <strong>Tạo yêu cầu mới</strong> nếu bạn cần hỗ trợ thêm.
                </div>
              ) : (
                <div style={{ display: "flex", gap: 10 }}>
                  <input
                    type="text"
                    value={draftMessage}
                    onChange={(e) => setDraftMessage(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    placeholder="Nhập tin nhắn cho nhân viên bán hàng..."
                    maxLength={2000}
                    style={{
                      flex: 1,
                      padding: "10px 14px",
                      borderRadius: 10,
                      border: "1px solid #cbd5e1",
                      fontSize: 14
                    }}
                  />
                  <button
                    type="button"
                    disabled={!draftMessage.trim() || sending}
                    onClick={() => handleSendMessage()}
                    style={{
                      padding: "10px 18px",
                      borderRadius: 10,
                      border: "none",
                      background: !draftMessage.trim() || sending ? "#94a3b8" : "#2563eb",
                      color: "#ffffff",
                      fontWeight: 600,
                      cursor: !draftMessage.trim() || sending ? "not-allowed" : "pointer"
                    }}
                  >
                    {sending ? "Đang gửi..." : "Gửi"}
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
