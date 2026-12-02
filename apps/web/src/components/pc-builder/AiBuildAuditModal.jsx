import React, { useState, useEffect, useRef } from "react";
import { formatCurrency, getProductPrice, getProductName, getProductId } from "./pcBuilderUtils";
import { resolveProductImage } from "../../utils/productImage";
import { streamAiResponse } from "../../utils/aiStreamClient";

const COMPONENT_ICONS = {
  cpu: "🔲",
  gpu: "🎮",
  mainboard: "🔌",
  ram: "⚡",
  storage: "💾",
  psu: "🔋",
  case: "📦",
  cooling: "❄️"
};

const COMPONENT_LABELS = {
  cpu: "Bộ vi xử lý (CPU)",
  gpu: "Card đồ họa (GPU)",
  mainboard: "Bo mạch chủ (Mainboard)",
  ram: "Bộ nhớ RAM",
  storage: "Ổ cứng (SSD)",
  psu: "Nguồn máy tính (PSU)",
  case: "Vỏ thùng máy (Case)",
  cooling: "Tản nhiệt (Cooling)"
};

function FormattedAuditReport({ text }) {
  if (!text) return null;
  const cleanText = text
    .replace(/```json[\s\S]*?```/g, "")
    .replace(/```json[\s\S]*$/g, "")
    .replace(/```[\s\S]*?```/g, "")
    .replace(/```[\s\S]*$/g, "")
    .trim();
  const lines = cleanText.split("\n");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
      {lines.map((line, lIdx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={lIdx} style={{ height: "4px" }} />;

        // Nhận diện và làm sạch ký tự #
        const headingMatch = trimmed.match(/^(#{1,6})\s*(.*)/);
        const isBullet = !headingMatch && !/^\*{2}/.test(trimmed) && /^([-*]\s+|•\s*)/.test(trimmed);
        const rawContent = headingMatch 
          ? headingMatch[2] 
          : isBullet 
          ? trimmed.replace(/^([-*]\s+|•\s*)/, "") 
          : trimmed;

        const isSectionHeader = !headingMatch && !isBullet && (/^\*{2}\s*\d+\..*\*{2}$/.test(rawContent) || /^\d+\.\s+[A-ZĐ].*:?$/.test(rawContent));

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
          parts.push(remaining.replace(/^\*\*/, "").replace(/\*\*$/, ""));
        }

        const content = parts.length > 0 ? parts : rawContent;

        if (isSectionHeader) {
          return (
            <div key={lIdx} style={{ marginTop: "14px", marginBottom: "4px", display: "flex", alignItems: "center", gap: "8px" }}>
              <span style={{ width: "4px", height: "16px", background: "#d97706", borderRadius: "2px", display: "inline-block" }} />
              <h4 style={{ margin: 0, fontSize: "14px", fontWeight: 800, color: "#92400e" }}>
                {content}
              </h4>
            </div>
          );
        }

        if (headingMatch) {
          const level = headingMatch[1].length;
          return (
            <div key={lIdx} style={{ marginTop: level <= 2 ? "12px" : "8px", marginBottom: "4px", display: "flex", alignItems: "center", gap: "8px" }}>
              <span style={{ width: "4px", height: level <= 2 ? "18px" : "14px", background: level <= 2 ? "#d97706" : "#2563eb", borderRadius: "2px" }} />
              <h4 style={{ margin: 0, fontSize: level <= 2 ? "15px" : "13.5px", fontWeight: 800, color: "#0f172a" }}>
                {content}
              </h4>
            </div>
          );
        }

        if (isBullet) {
          return (
            <div key={lIdx} style={{ display: "flex", alignItems: "flex-start", gap: "8px", paddingLeft: "6px" }}>
              <span style={{ color: "#2563eb", fontSize: "14px", lineHeight: "1.4" }}>•</span>
              <span style={{ flex: 1, fontSize: "13px", color: "#334155", lineHeight: "1.6" }}>
                {content}
              </span>
            </div>
          );
        }

        return (
          <p key={lIdx} style={{ margin: 0, fontSize: "13px", color: "#334155", lineHeight: "1.65" }}>
            {content}
          </p>
        );
      })}
    </div>
  );
}

export function AiBuildAuditModal({
  isOpen,
  onClose,
  currentBuild,
  onApplyReplacement,
  onRefreshBuild,
  requiresAuditQuote
}) {
  const [activeTab, setActiveTab] = useState("audit"); // "audit" | "chat"
  const [isAuditing, setIsAuditing] = useState(false);
  const [streamedReport, setStreamedReport] = useState("");
  const [auditResult, setAuditResult] = useState(null);
  const [auditError, setAuditError] = useState(null);
  const [applyingAlternative, setApplyingAlternative] = useState(null);
  const [replacementError, setReplacementError] = useState(null);
  const [refreshingQuote, setRefreshingQuote] = useState(false);
  const [refreshCount, setRefreshCount] = useState(0);
  const [reportKey, setReportKey] = useState(null);

  // Chat state
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [isChatStreaming, setIsChatStreaming] = useState(false);

  const reportContainerRef = useRef(null);
  const chatBottomRef = useRef(null);
  const abortControllerRef = useRef(null);

  const rawItems = currentBuild?.items || [];
  const buildItems = Array.isArray(rawItems)
    ? rawItems
    : Object.entries(rawItems).map(([type, comp]) => ({
        componentType: type,
        ...(comp.product || comp)
      }));

  const totalPrice = Number(currentBuild?.totalPrice || buildItems.reduce((sum, i) => sum + (getProductPrice(i) || 0), 0));
  const targetBudget = Number(currentBuild?.targetBudget || currentBuild?.budget || 0);
  const useCase = currentBuild?.useCase || currentBuild?.purpose || "gaming";
  const resolution = currentBuild?.resolution || "1080p";

  const buildKey = JSON.stringify([currentBuild?.id, targetBudget, useCase, resolution,
    buildItems.map(item => [item.componentType, item.variantId, item.quantity, item.unitPrice])]);

  // Trigger Audit when modal opens or the selected configuration changes.
  useEffect(() => {
    if (isOpen && buildItems.length > 0) runAudit();
    else if (isOpen) {
      setAuditResult(null);
      setStreamedReport("");
      setIsAuditing(false);
      setAuditError("Cấu hình hiện chưa có linh kiện để đánh giá.");
    }
    return () => abortControllerRef.current?.abort();
  }, [isOpen, buildKey, refreshCount]);

  // Auto-scroll chat
  useEffect(() => {
    if (activeTab === "chat" && chatBottomRef.current) {
      chatBottomRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [chatMessages, isChatStreaming, activeTab]);

  const runAudit = async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const abortCtrl = new AbortController();
    abortControllerRef.current = abortCtrl;

    setIsAuditing(true);
    setStreamedReport("");
    setAuditResult(null);
    setAuditError(null);
    setReplacementError(null);

    const formattedBuildItems = buildItems.map((item) => ({
      componentType: item.componentType || item.type,
      variantId: item.variantId,
      productName: getProductName(item),
      unitPrice: (item.unitPrice ?? getProductPrice(item)),
      price: (item.unitPrice ?? getProductPrice(item)) * (item.quantity || 1),
      quantity: item.quantity || 1,
      specs: item.specs || item.product?.specs || {}
    }));

    await streamAiResponse(
      "/pc-builder/ai-audit-stream",
      {
        buildId: requiresAuditQuote ? Number(currentBuild?.id) : undefined,
        buildItems: formattedBuildItems,
        targetBudget,
        useCase,
        resolution
      },
      {
        signal: abortCtrl.signal,
        onChunk: (chunk) => {
          setStreamedReport((prev) => prev + chunk);
        },
        onDone: (result) => {
          setIsAuditing(false);
          setAuditResult(result);
          setReportKey(buildKey);
        },
        onError: (err) => {
          setIsAuditing(false);
          setAuditError(err.message || "Không thể hoàn thành giám định.");
        }
      }
    );
  };

  const refreshReplacementQuote = async () => {
    setRefreshingQuote(true);
    try {
      if (onRefreshBuild && !await onRefreshBuild()) throw new Error("Không thể tải lại cấu hình. Hãy thử cập nhật báo giá lần nữa.");
      setRefreshCount(count => count + 1);
    } catch (err) {
      setReplacementError(error => error && { ...error, message: err.message });
    } finally {
      setRefreshingQuote(false);
    }
  };

  const applyAuditAlternative = async (slot, product, price) => {
    setApplyingAlternative(product.variantId);
    setReplacementError(null);
    try {
      if (product.auditQuote?.expiresAt <= Date.now()) throw new Error("Báo giá đã hết hiệu lực. Hãy cập nhật báo giá.");
      if (!await onApplyReplacement(slot, product, { variant_id: product.variantId, price, stock: product.stock })) {
        throw new Error("Chưa thể áp dụng phương án. Hãy cập nhật báo giá.");
      }
    } catch (error) {
      setReplacementError({ slot, variantId: product.variantId,
        message: error.response?.data?.message || error.message || "Chưa thể áp dụng phương án. Hãy cập nhật báo giá." });
    } finally {
      setApplyingAlternative(null);
    }
  };

  const handleSendMessage = async (customText = null) => {
    const textToSend = String(customText || chatInput).trim();
    if (!textToSend || isChatStreaming) return;

    if (!customText) setChatInput("");

    const newMessages = [...chatMessages, { role: "user", content: textToSend }];
    setChatMessages(newMessages);
    setIsChatStreaming(true);

    const formattedBuildItems = buildItems.map((item) => ({
      componentType: item.componentType || item.type,
      productName: getProductName(item),
      price: getProductPrice(item)
    }));

    let currentReply = "";
    // Temporary assistant message
    setChatMessages([...newMessages, { role: "assistant", content: "" }]);

    await streamAiResponse(
      "/pc-builder/ai-chat-stream",
      {
        buildItems: formattedBuildItems,
        messages: newMessages,
        userMessage: textToSend,
        useCase,
        resolution
      },
      {
        onChunk: (chunk) => {
          currentReply += chunk;
          setChatMessages((prev) => {
            const copy = [...prev];
            const last = copy[copy.length - 1];
            if (last && last.role === "assistant") {
              last.content = currentReply;
            }
            return copy;
          });
        },
        onDone: (result) => {
          setIsChatStreaming(false);
          setChatMessages((prev) => {
            const copy = [...prev];
            const last = copy[copy.length - 1];
            if (last && last.role === "assistant") {
              last.content = result.reply || currentReply;
              last.replacements = result.replacements || [];
            }
            return copy;
          });
        },
        onError: (err) => {
          setIsChatStreaming(false);
          setChatMessages((prev) => {
            const copy = [...prev];
            const last = copy[copy.length - 1];
            if (last && last.role === "assistant") {
              last.content = `⚠️ Lỗi: ${err.message || "Kênh AI đang bận. Vui lòng thử lại sau ít giây."}`;
            }
            return copy;
          });
        }
      }
    );
  };

  if (!isOpen) return null;

  // Format Status Badge (Thân thiện, tích cực cho người dùng phổ thông)
  const score = auditResult?.auditScore;
  const status = auditResult?.status ?? "GOOD";
  let statusBadgeBg = "#ecfdf5";
  let statusBadgeColor = "#059669";
  let statusBadgeText = "RẤT TỐT - CẤU HÌNH CÂN ĐỐI & SẴN SÀNG HOẠT ĐỘNG";

  if (status === "CRITICAL_ISSUE" || score < 50) {
    statusBadgeBg = "#fffbeb";
    statusBadgeColor = "#b45309";
    statusBadgeText = "CẦN ĐIỀU CHỈNH ĐỂ TỐI ƯU HIỆU NĂNG TỐT HƠN";
  } else if (status === "NEEDS_OPTIMIZATION" || score < 80) {
    statusBadgeBg = "#eff6ff";
    statusBadgeColor = "#1d4ed8";
    statusBadgeText = "GỢI Ý TỐI ƯU THÊM MỘT VÀI LINH KIỆN";
  }

  const issues = auditResult?.issues || [];

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(15, 23, 42, 0.65)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9999,
        padding: "16px"
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isAuditing) onClose();
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "1050px",
          height: "90vh",
          maxHeight: "880px",
          backgroundColor: "#ffffff",
          borderRadius: "16px",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          border: "1px solid #e2e8f0"
        }}
      >
        {/* HEADER */}
        <div
          style={{
            padding: "16px 24px",
            backgroundColor: "#0f172a",
            color: "#ffffff",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottom: "1px solid #1e293b"
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "10px",
                backgroundColor: "#2563eb",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "20px"
              }}
            >
              🧠
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <h2 style={{ margin: 0, fontSize: "17px", fontWeight: 700, color: "#f8fafc" }}>
                  Đánh giá cấu hình
                </h2>
                <span
                  style={{
                    backgroundColor: "#1e293b",
                    color: "#94a3b8",
                    fontSize: "11px",
                    fontWeight: 600,
                    padding: "2px 8px",
                    borderRadius: "6px",
                    border: "1px solid #334155"
                  }}
                >
                  Phân tích bằng mô hình
                </span>
              </div>
              <p style={{ margin: "2px 0 0 0", fontSize: "12px", color: "#94a3b8" }}>
                Xem phân tích và các phương án điều chỉnh cấu hình.
              </p>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {/* TABS */}
            <div
              style={{
                display: "flex",
                backgroundColor: "#1e293b",
                padding: "3px",
                borderRadius: "8px",
                border: "1px solid #334155"
              }}
            >
              <button
                onClick={() => setActiveTab("audit")}
                style={{
                  padding: "6px 14px",
                  borderRadius: "6px",
                  border: "none",
                  backgroundColor: activeTab === "audit" ? "#2563eb" : "transparent",
                  color: activeTab === "audit" ? "#ffffff" : "#94a3b8",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px"
                }}
              >
                <span>📋 Báo Cáo Thẩm Định</span>
                {issues.length > 0 && (
                  <span
                    style={{
                      backgroundColor: "#ef4444",
                      color: "#fff",
                      fontSize: "10px",
                      borderRadius: "10px",
                      padding: "1px 6px"
                    }}
                  >
                    {issues.length}
                  </span>
                )}
              </button>
              <button
                onClick={() => setActiveTab("chat")}
                style={{
                  padding: "6px 14px",
                  borderRadius: "6px",
                  border: "none",
                  backgroundColor: activeTab === "chat" ? "#2563eb" : "transparent",
                  color: activeTab === "chat" ? "#ffffff" : "#94a3b8",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px"
                }}
              >
                <span>💬 Chat Với AI Về Build</span>
              </button>
            </div>

            <button
              onClick={onClose}
              style={{
                backgroundColor: "#1e293b",
                border: "1px solid #334155",
                color: "#94a3b8",
                width: "36px",
                height: "36px",
                borderRadius: "8px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                fontSize: "16px"
              }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* SUMMARY SUBHEADER */}
        <div
          style={{
            padding: "10px 24px",
            backgroundColor: "#f8fafc",
            borderBottom: "1px solid #e2e8f0",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "12px"
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "16px", fontSize: "13px" }}>
            <div>
              <span style={{ color: "#64748b" }}>Đã chọn: </span>
              <strong style={{ color: "#0f172a" }}>{buildItems.length} / 8 linh kiện</strong>
            </div>
            <div>
              <span style={{ color: "#64748b" }}>Tổng giá trị: </span>
              <strong style={{ color: "#2563eb" }}>{formatCurrency(totalPrice)}đ</strong>
            </div>
            <div>
              <span style={{ color: "#64748b" }}>Mục đích: </span>
              <strong style={{ color: "#0f172a" }}>{useCase.toUpperCase()} ({resolution.toUpperCase()})</strong>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            {Number.isFinite(score) && <span
              style={{
                backgroundColor: statusBadgeBg,
                color: statusBadgeColor,
                fontSize: "12px",
                fontWeight: 700,
                padding: "4px 10px",
                borderRadius: "6px",
                border: `1px solid ${statusBadgeColor}33`,
                display: "flex",
                alignItems: "center",
                gap: "6px"
              }}
            >
              <span>{score}/100</span>
              <span>•</span>
              <span>{statusBadgeText}</span>
            </span>}

            <button
              onClick={replacementError ? refreshReplacementQuote : runAudit}
              disabled={isAuditing || refreshingQuote || applyingAlternative !== null || buildItems.length === 0}
              style={{
                padding: "6px 12px",
                backgroundColor: "#ffffff",
                border: "1px solid #cbd5e1",
                borderRadius: "6px",
                color: "#334155",
                fontSize: "12px",
                fontWeight: 600,
                cursor: isAuditing ? "not-allowed" : "pointer",
                display: "flex",
                alignItems: "center",
                gap: "4px"
              }}
            >
              <span>🔄</span>
              <span>{isAuditing ? "Đang thẩm định..." : "Thẩm định lại"}</span>
            </button>
          </div>
        </div>

        {/* BODY CONTENT */}
        <div style={{ flex: 1, overflow: "hidden", display: "flex" }}>
          {activeTab === "audit" ? (
            <div
              ref={reportContainerRef}
              style={{
                flex: 1,
                overflowY: "auto",
                padding: "24px",
                display: "flex",
                flexDirection: "column",
                gap: "20px"
              }}
            >
              {/* STREAMING STATUS BANNER */}
              {isAuditing && (
                <div
                  style={{
                    backgroundColor: "#eff6ff",
                    border: "1px solid #bfdbfe",
                    borderRadius: "8px",
                    padding: "12px 16px",
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    color: "#1d4ed8",
                    fontSize: "13px"
                  }}
                >
                  <span style={{ animation: "spin 1s linear infinite", display: "inline-block" }}>⚙️</span>
                  <span>
                    <strong>Đang phân tích từng thông số phần cứng...</strong> Hệ thống đang thẩm định và bóc tách dữ liệu theo thời gian thực.
                  </span>
                </div>
              )}

              {auditError && (
                <div
                  style={{
                    backgroundColor: "#fef2f2",
                    border: "1px solid #fecaca",
                    borderRadius: "8px",
                    padding: "12px 16px",
                    color: "#b91c1c",
                    fontSize: "13px"
                  }}
                >
                  ⚠️ <strong>Lỗi:</strong> {auditError}
                </div>
              )}

              {/* BÁO CÁO TOÀN DIỆN MARKDOWN TỪ AI */}
              <div
                style={{
                  backgroundColor: "#f8fafc",
                  borderRadius: "12px",
                  padding: "20px",
                  border: "1px solid #e2e8f0"
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "14px" }}>
                  <span style={{ fontSize: "18px" }}>📜</span>
                  <h4 style={{ margin: 0, fontSize: "15px", fontWeight: 700, color: "#0f172a" }}>
                    Nhận xét cấu hình
                  </h4>
                </div>

                <div>
                  <FormattedAuditReport text={auditResult?.report || streamedReport || (isAuditing ? "Đang chờ mô hình phân tích…" : "")} />
                  {auditResult?.summary && <section>
                    <h4>Tổng kết đánh giá kỹ thuật</h4>
                    <p>{auditResult.summary}</p>
                  </section>}
                </div>
              </div>
              <details className="builder-audit-items">
                <summary>Linh kiện đang dùng và giá</summary>
                <ul>{buildItems.map(item => {
                  const quantity = item.quantity || 1;
                  const price = item.unitPrice ?? getProductPrice(item);
                  return <li key={item.componentType}>
                    <span>{getProductName(item)}{quantity > 1 && " × " + quantity}</span>
                    <strong>{formatCurrency(price * quantity)} ₫</strong>
                  </li>;
                })}</ul>
              </details>
              {/* ⚠️ PHẦN ĐỀ XUẤT THAY THẾ LINH KIỆN NẾU BỊ ĐÁNH GIÁ XẤU (ACTIONABLE REPLACEMENTS) */}
              {issues.length > 0 && (
                <div
                  style={{
                    backgroundColor: "#fff7ed",
                    border: "1px solid #fed7aa",
                    borderRadius: "12px",
                    padding: "18px 20px"
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
                    <span style={{ fontSize: "20px" }}>🚨</span>
                    <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#9a3412" }}>
                      {issues.length} gợi ý điều chỉnh linh kiện
                    </h3>
                  </div>
                  <p style={{ margin: "0 0 16px 0", fontSize: "13px", color: "#7c2d12" }}>
                    Các phương án dưới đây được lọc từ danh mục sản phẩm theo tiêu chí của báo cáo.
                  </p>

                  <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                    {issues.map((issue, idx) => {
                      const icon = COMPONENT_ICONS[issue.componentType] || "🔧";
                      const label = COMPONENT_LABELS[issue.componentType] || issue.componentType.toUpperCase();
                      const isHigh = issue.severity === "high";

                      const current = buildItems.find(item => item.componentType === issue.componentType);
                      const unitPrice = current?.unitPrice ?? (current ? getProductPrice(current) : 0);
                      const currentQuantity = current?.quantity || 1;
                      return (
                        <div
                          key={idx}
                          style={{
                            backgroundColor: "#ffffff",
                            borderRadius: "10px",
                            border: `1px solid ${isHigh ? "#fca5a5" : "#fed7aa"}`,
                            padding: "14px 16px",
                            boxShadow: "0 1px 3px rgba(0,0,0,0.05)"
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                              <span style={{ fontSize: "16px" }}>{icon}</span>
                              <strong style={{ fontSize: "14px", color: "#0f172a" }}>{label}: {issue.currentName}</strong>
                            </div>
                            <span
                              style={{
                                backgroundColor: isHigh ? "#fee2e2" : "#fef3c7",
                                color: isHigh ? "#dc2626" : "#b45309",
                                fontSize: "11px",
                                fontWeight: 700,
                                padding: "2px 8px",
                                borderRadius: "4px"
                              }}
                            >
                              {isHigh ? "ƯU TIÊN XEM XÉT" : "CẦN LƯU Ý"}
                            </span>
                          </div>

                          {current && <p style={{ margin: "0 0 8px", fontSize: 13, color: "#475569" }}>
                            Giá đang chọn <strong>{formatCurrency(unitPrice * currentQuantity)} ₫</strong>
                            {currentQuantity > 1 && " · " + currentQuantity + " × " + formatCurrency(unitPrice) + " ₫"}
                          </p>}
                          <div style={{ fontSize: "13px", color: "#475569", lineHeight: "1.5", marginBottom: "8px" }}>
                            <strong style={{ color: "#b91c1c" }}>Nguyên nhân: </strong>
                            {issue.problem}
                          </div>

                          {issue.targetCriteria?.advice && (
                            <div
                              style={{
                                fontSize: "12px",
                                color: "#0369a1",
                                backgroundColor: "#f0f9ff",
                                padding: "8px 12px",
                                borderRadius: "6px",
                                marginBottom: "12px",
                                border: "1px solid #e0f2fe"
                              }}
                            >
                              💡 <strong>Lời khuyên kỹ sư:</strong> {issue.targetCriteria.advice}
                            </div>
                          )}

                          {issue.keepCurrentBoard && (
                            <details style={{ padding: "10px 12px", marginBottom: "12px", borderRadius: "8px", backgroundColor: "#f0f9ff", color: "#0f3e5c", fontSize: "13px" }}>
                              <summary style={{ cursor: "pointer", fontWeight: 700 }}>Giữ bo hiện tại và xác nhận BIOS</summary>
                              <p>{issue.keepCurrentBoard.detail}</p>
                              <p>{issue.keepCurrentBoard.guidance}</p>
                              <strong>Chênh lệch giá linh kiện 0 ₫</strong>
                            </details>
                          )}

                          {/* DANH SÁCH LINH KIỆN THẬT ĐƯỢC TỰ ĐỘNG LỌC TỪ KHO HÀNG */}
                          {issue.suggestedProducts && issue.suggestedProducts.length > 0 ? (
                            <div>
                              <div style={{ fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "8px" }}>
                                Phương án thay thế trong kho
                              </div>
                              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "10px" }}>
                                {issue.suggestedProducts.map((prod) => {
                                  const pPrice = getProductPrice(prod);
                                  const pName = getProductName(prod);
                                  const pId = getProductId(prod);
                                  const imgSrc = resolveProductImage(prod);
                                  const difference = prod.priceDifference ?? (pPrice * (prod.quantity || 1) - unitPrice * currentQuantity);
                                  const alternativeTotal = prod.newTotal ?? totalPrice + difference;
                                  const failedQuote = replacementError?.slot === issue.componentType && replacementError.variantId === prod.variantId;
                                  const needsRefresh = failedQuote || (requiresAuditQuote && !prod.auditQuote);

                                  return (
                                    <div
                                      key={pId}
                                      style={{
                                        border: "1px solid #e2e8f0",
                                        borderRadius: "8px",
                                        padding: "10px",
                                        backgroundColor: "#f8fafc",
                                        display: "flex",
                                        flexDirection: "column",
                                        justifyContent: "space-between",
                                        gap: "8px"
                                      }}
                                    >
                                      <div style={{ display: "flex", gap: "10px" }}>
                                        <img
                                          src={imgSrc}
                                          alt={pName}
                                          style={{
                                            width: "48px",
                                            height: "48px",
                                            objectFit: "contain",
                                            borderRadius: "6px",
                                            backgroundColor: "#fff",
                                            border: "1px solid #e2e8f0"
                                          }}
                                        />
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                          <div
                                            style={{
                                              fontSize: "12px",
                                              fontWeight: 600,
                                              color: "#0f172a",
                                              overflow: "hidden",
                                              textOverflow: "ellipsis",
                                              display: "-webkit-box",
                                              WebkitLineClamp: 2,
                                              WebkitBoxOrient: "vertical"
                                            }}
                                            title={pName}
                                          >
                                            {pName}
                                          </div>
                                          <div style={{ fontSize: "13px", fontWeight: 700, color: "#2563eb", marginTop: "2px" }}>
                                            {formatCurrency(pPrice * (prod.quantity || 1))} ₫
                                            {prod.quantity > 1 && <small> · {prod.quantity} × {formatCurrency(pPrice)} ₫</small>}
                                          </div>
                                          <div style={{ fontSize: "12px", color: "#475569", marginTop: "4px" }}>
                                            {difference === 0 ? "Giữ nguyên giá" :
                                              `${difference > 0 ? "Thêm" : "Tiết kiệm"} ${formatCurrency(Math.abs(difference))} ₫`}
                                            {" · Tổng bộ "}{formatCurrency(alternativeTotal)} ₫
                                          </div>
                                        </div>
                                      </div>
                                      {prod.comparison && <small>{prod.comparison}</small>}
                                      {prod.condition && <small style={{ color: "#92400e" }}>{prod.condition}</small>}
                                      {failedQuote && <small role="alert" style={{ color: "#b91c1c" }}>{replacementError.message}</small>}

                                      <button
                                        disabled={applyingAlternative !== null || refreshingQuote || reportKey !== buildKey ||
                                          (!needsRefresh && (replacementError !== null || !onApplyReplacement))}
                                        onClick={() => needsRefresh ? refreshReplacementQuote() : applyAuditAlternative(issue.componentType, prod, pPrice)}
                                        style={{
                                          width: "100%",
                                          padding: "6px 10px",
                                          backgroundColor: "#2563eb",
                                          color: "#ffffff",
                                          border: "none",
                                          borderRadius: "6px",
                                          fontSize: "12px",
                                          fontWeight: 600,
                                          cursor: "pointer",
                                          display: "flex",
                                          alignItems: "center",
                                          justifyContent: "center",
                                          gap: "6px"
                                        }}
                                      >
                                        <span>{needsRefresh ? (refreshingQuote ? "Đang cập nhật…" : "Cập nhật báo giá") :
                                          applyingAlternative === prod.variantId ? "Đang áp dụng…" : prod.overBudget > 0
                                          ? `Áp dụng · Vượt ${formatCurrency(prod.overBudget)} ₫`
                                          : "Áp dụng phương án này"}</span>
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ) : (
                            <div style={{ fontSize: "12px", color: "#64748b", fontStyle: "italic" }}>
                              Chưa có phương án thay thế đã xác minh cho cấu hình này.
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

            </div>
          ) : (
            /* TAB 2: CHAT TRỰC TIẾP VỚI AI VỀ BUILD */
            <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
              {/* CHAT MESSAGES */}
              <div
                style={{
                  flex: 1,
                  overflowY: "auto",
                  padding: "20px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "14px",
                  backgroundColor: "#f8fafc"
                }}
              >
                {chatMessages.length === 0 && (
                  <div
                    style={{
                      textAlign: "center",
                      padding: "40px 20px",
                      color: "#64748b"
                    }}
                  >
                    <div style={{ fontSize: "36px", marginBottom: "8px" }}>💬</div>
                    <h4 style={{ margin: "0 0 6px 0", color: "#0f172a", fontSize: "15px" }}>
                      Hỏi Đáp Chuyên Sâu Cùng Kỹ Sư Phần Cứng
                    </h4>
                    <p style={{ margin: 0, fontSize: "13px" }}>
                      Hỏi bất kỳ điều gì về dàn PC của bạn: giảm chi phí, khả năng nâng cấp, độ an toàn nguồn điện...
                    </p>

                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: "8px",
                        justifyContent: "center",
                        marginTop: "16px"
                      }}
                    >
                      {[
                        "Làm sao giảm 2 triệu mà không tụt FPS?",
                        "Nguồn này có nâng cấp card được sau này không?",
                        "Bộ tản nhiệt này có đủ mát khi render nặng?",
                        "RAM 1 thanh hay 2 thanh khác biệt gì?"
                      ].map((promptChip, pIdx) => (
                        <button
                          key={pIdx}
                          onClick={() => handleSendMessage(promptChip)}
                          style={{
                            backgroundColor: "#ffffff",
                            border: "1px solid #cbd5e1",
                            borderRadius: "20px",
                            padding: "6px 14px",
                            fontSize: "12px",
                            color: "#1e293b",
                            cursor: "pointer"
                          }}
                        >
                          {promptChip}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {chatMessages.map((msg, mIdx) => {
                  const isUser = msg.role === "user";
                  return (
                    <div
                      key={mIdx}
                      style={{
                        display: "flex",
                        justifyContent: isUser ? "flex-end" : "flex-start"
                      }}
                    >
                      <div
                        style={{
                          maxWidth: "80%",
                          padding: "12px 16px",
                          borderRadius: isUser ? "14px 14px 2px 14px" : "14px 14px 14px 2px",
                          backgroundColor: isUser ? "#2563eb" : "#ffffff",
                          color: isUser ? "#ffffff" : "#0f172a",
                          fontSize: "13.5px",
                          lineHeight: "1.6",
                          border: isUser ? "none" : "1px solid #e2e8f0",
                          boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                          whiteSpace: "pre-wrap"
                        }}
                      >
                        {/* Formatted chat display without stray # */}
                        {isUser ? (
                          msg.content
                        ) : (
                          <FormattedAuditReport text={msg.content || (isChatStreaming ? "..." : "")} />
                        )}

                        {/* REPLACEMENT CARDS IN CHAT */}
                        {msg.replacements && msg.replacements.length > 0 && (
                          <div style={{ marginTop: "12px", borderTop: "1px solid #e2e8f0", paddingTop: "10px" }}>
                            <div style={{ fontSize: "12px", fontWeight: 700, color: "#b45309", marginBottom: "6px" }}>
                              💡 Linh kiện đề xuất thay thế:
                            </div>
                            {msg.replacements.map((rep, rIdx) => (
                              <div key={rIdx} style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                {rep.suggestedProducts && rep.suggestedProducts.map((p) => {
                                  const pPrice = getProductPrice(p);
                                  const pName = getProductName(p);
                                  return (
                                    <div
                                      key={getProductId(p)}
                                      style={{
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "space-between",
                                        backgroundColor: "#f8fafc",
                                        padding: "8px 10px",
                                        borderRadius: "6px",
                                        border: "1px solid #e2e8f0"
                                      }}
                                    >
                                      <div>
                                        <div style={{ fontSize: "12px", fontWeight: 600, color: "#0f172a" }}>{pName}</div>
                                        <div style={{ fontSize: "11px", color: "#2563eb" }}>{formatCurrency(pPrice)}đ</div>
                                      </div>
                                      <button
                                        onClick={() => {
                                          if (onApplyReplacement) {
                                            onApplyReplacement(rep.componentType, p, {
                                              variant_id: p.variantId || p.id,
                                              price: pPrice,
                                              stock: p.stock || 10
                                            });
                                          }
                                        }}
                                        style={{
                                          padding: "4px 8px",
                                          backgroundColor: "#2563eb",
                                          color: "#fff",
                                          border: "none",
                                          borderRadius: "4px",
                                          fontSize: "11px",
                                          cursor: "pointer"
                                        }}
                                      >
                                        Đổi ngay
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div ref={chatBottomRef} />
              </div>

              {/* CHAT INPUT BAR */}
              <div
                style={{
                  padding: "12px 20px",
                  borderTop: "1px solid #e2e8f0",
                  backgroundColor: "#ffffff",
                  display: "flex",
                  gap: "10px"
                }}
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSendMessage();
                  }}
                  placeholder="Hỏi AI kỹ sư về cấu hình (VD: 'Nên đổi sang card nào để rẻ hơn?')..."
                  disabled={isChatStreaming}
                  style={{
                    flex: 1,
                    padding: "10px 14px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "13px",
                    outline: "none"
                  }}
                />
                <button
                  onClick={() => handleSendMessage()}
                  disabled={isChatStreaming || !chatInput.trim()}
                  style={{
                    padding: "10px 18px",
                    backgroundColor: chatInput.trim() && !isChatStreaming ? "#2563eb" : "#94a3b8",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "8px",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: chatInput.trim() && !isChatStreaming ? "pointer" : "not-allowed"
                  }}
                >
                  {isChatStreaming ? "..." : "Gửi"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div
          style={{
            padding: "14px 24px",
            backgroundColor: "#f8fafc",
            borderTop: "1px solid #e2e8f0",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between"
          }}
        >
          <div style={{ fontSize: "12px", color: "#64748b" }}>
            💡 Mẹo: Khi bấm <strong>"Đổi Sang Linh Kiện Này"</strong>, cấu hình trong workspace sẽ lập tức cập nhật.
          </div>
          <button
            onClick={onClose}
            style={{
              padding: "8px 20px",
              backgroundColor: "#0f172a",
              color: "#ffffff",
              border: "none",
              borderRadius: "8px",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer"
            }}
          >
            Đóng Biên Bản
          </button>
        </div>
      </div>
    </div>
  );
}

export default AiBuildAuditModal;
