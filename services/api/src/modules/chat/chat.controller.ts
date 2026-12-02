import { Request, Response } from "express";
import type { Prisma } from "@prisma/client";
import { v4 as uuidv4 } from "uuid";

import { prisma } from "../../config/prisma";
import {
  emitToChatRoom,
  emitToStaff,
  emitToStaffChatQueue,
  evictUserFromChatRoom,
  findNextAvailableStaff,
  getOnlineStaffList,
  releaseStaffSession
} from "../../socket/socket.service";
import { AiContextService } from "../ai/ai-context.service";
import {
  canAcceptChatSession,
  canCloseChatSession,
  canReadChatSession,
  canSendChatMessage,
  canTransferChatSession,
  extractChatActor
} from "./chat.policy";

type ChatSender = "customer" | "staff" | "system";
type ChatStatus = "open" | "assigned" | "waiting_customer" | "waiting_staff" | "resolved" | "waiting" | "active" | "closed";
type ConversationType = "AI_CHAT" | "HUMAN_SUPPORT" | "SALES_CONSULTATION";

async function lockChatSession(tx: Prisma.TransactionClient, sessionId: string) {
  const rows = await tx.$queryRaw<Array<{ id: number }>>`
    SELECT id FROM chat_sessions WHERE session_id = ${sessionId} FOR UPDATE
  `;
  if (rows.length === 0) return null;
  return tx.chatSession.findUnique({ where: { id: rows[0].id } });
}

function normalizeStatus(status?: string | null): ChatStatus {
  if (status === "waiting") return "waiting_staff";
  if (status === "active") return "assigned";
  if (status === "closed") return "resolved";
  return (status || "waiting_staff") as ChatStatus;
}

function normalizeConversationType(value?: string | null): ConversationType {
  const normalized = String(value || "").trim().toUpperCase();
  if (normalized === "AI_CHAT" || normalized === "HUMAN_SUPPORT" || normalized === "SALES_CONSULTATION") {
    return normalized as ConversationType;
  }
  return "SALES_CONSULTATION";
}

function readBuildData(value?: string | null) {
  if (!value) return undefined;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

function mapMessage(message: any) {
  return {
    id: String(message.id),
    authorId: message.author_id ?? null,
    clientMessageId: message.client_message_id ?? null,
    sender: message.sender as ChatSender,
    text: message.text,
    timestamp: message.created_at.toISOString(),
    buildData: readBuildData(message.build_data)
  };
}

function mapQueueItem(session: any) {
  return {
    id: session.id,
    sessionId: session.session_id,
    status: normalizeStatus(session.status),
    source: session.source || "DIRECT",
    customerId: session.customer_id ?? null,
    assignedStaffId: session.assigned_staff_id ?? null,
    clientRequestId: session.client_request_id ?? null,
    customerName: session.customer_name,
    staffName: session.staff_name,
    linkedOrderId: session.linked_order_id,
    acceptedAt: session.accepted_at ? session.accepted_at.toISOString() : null,
    closedAt: session.closed_at ? session.closed_at.toISOString() : null,
    createdAt: session.created_at.toISOString(),
    updatedAt: session.updated_at.toISOString()
  };
}

function sanitizeAiHistoryOnly(rawAiHistory: any) {
  if (!Array.isArray(rawAiHistory)) return undefined;
  const cleaned = rawAiHistory
    .slice(-20)
    .map((turn: any) => ({
      role: turn?.role === "assistant" ? "assistant" : "user",
      content: String(turn?.content || "").slice(0, 1000)
    }))
    .filter((turn) => turn.content.trim().length > 0);
  return cleaned.length > 0 ? cleaned : undefined;
}

function validateAiShareContract(source: "DIRECT" | "AI_HANDOFF", body: any): {
  errorStatus?: number;
  errorMessage?: string;
  shouldBuildBriefing: boolean;
  safeAiHistory?: Array<{ role: string; content: string }>;
} {
  const shareAiContext = body?.shareAiContext;
  const hasUnsupportedFields =
    (body?.criteria !== undefined && body?.criteria !== null) ||
    (body?.clientBuild !== undefined && body?.clientBuild !== null);
  const hasRawAiHistory = Array.isArray(body?.aiHistory) && body.aiHistory.length > 0;

  if (source === "DIRECT") {
    if (shareAiContext === true || hasRawAiHistory || hasUnsupportedFields) {
      return {
        errorStatus: 400,
        errorMessage: "Phiên chat trực tiếp (DIRECT) không được đính kèm ngữ cảnh AI",
        shouldBuildBriefing: false
      };
    }
    return { shouldBuildBriefing: false };
  }

  // AI_HANDOFF: chia sẻ chỉ được phép khi shareAiContext === true, và chỉ nhận aiHistory
  if (shareAiContext !== true) {
    return { shouldBuildBriefing: false };
  }

  if (hasUnsupportedFields) {
    return {
      errorStatus: 400,
      errorMessage: "Trường dữ liệu clientBuild hoặc criteria chưa được hỗ trợ khi chia sẻ ngữ cảnh AI",
      shouldBuildBriefing: false
    };
  }

  const safeAiHistory = sanitizeAiHistoryOnly(body?.aiHistory);
  return {
    shouldBuildBriefing: Boolean(safeAiHistory && safeAiHistory.length > 0),
    safeAiHistory
  };
}

function mapSession(session: any) {
  const metaMessage = session?.messages?.find((message: any) => readBuildData(message.build_data)?.conversationType);
  const meta = readBuildData(metaMessage?.build_data);

  return {
    ...mapQueueItem(session),
    conversationType: normalizeConversationType(meta?.conversationType),
    messages: (session.messages || []).map(mapMessage)
  };
}

export const createSession = async (req: Request, res: Response) => {
  try {
    const actor = extractChatActor((req as any).user);
    if (!actor) {
      return res.status(401).json({ success: false, message: "Vui lòng đăng nhập để bắt đầu trò chuyện với nhân viên" });
    }

    const {
      customerName,
      linkedOrderId,
      initialMessage,
      conversationType,
      source,
      clientRequestId
    } = req.body || {};
    const sessionId = uuidv4();
    const now = new Date();
    const normalizedType = normalizeConversationType(conversationType);
    const openingQuestion = String(initialMessage || "").trim();

    if (openingQuestion.length > 2000) {
      return res.status(400).json({ success: false, message: "Tin nhắn ban đầu vượt quá 2000 ký tự" });
    }

    const normalizedSource =
      String(source || "").trim().toUpperCase() === "AI_HANDOFF"
        ? "AI_HANDOFF"
        : "DIRECT";

    const shareValidation = validateAiShareContract(normalizedSource, req.body);
    if (shareValidation.errorStatus) {
      return res.status(shareValidation.errorStatus).json({
        success: false,
        message: shareValidation.errorMessage
      });
    }

    const userId = actor.userId;
    const cleanClientReqId =
      typeof clientRequestId === "string" && clientRequestId.trim().length > 0
        ? clientRequestId.trim().slice(0, 100)
        : null;

    if (cleanClientReqId) {
      const existingReqSession = await prisma.chatSession.findUnique({
        where: {
          customer_id_client_request_id: {
            customer_id: userId,
            client_request_id: cleanClientReqId
          }
        },
        include: { messages: { orderBy: { created_at: "asc" } } }
      });
      if (existingReqSession) {
        return res.status(200).json({ success: true, data: mapSession(existingReqSession), deduplicated: true });
      }
    }

    let verifiedOrderId: number | null = null;
    if (linkedOrderId !== undefined && linkedOrderId !== null && String(linkedOrderId).trim() !== "") {
      const numericOrderId = Number(linkedOrderId);
      if (!Number.isInteger(numericOrderId) || numericOrderId <= 0) {
        return res.status(400).json({ success: false, message: "Mã đơn hàng liên kết không hợp lệ" });
      }
      const orderRecord = await prisma.order.findUnique({
        where: { id: numericOrderId },
        select: { id: true, user_id: true }
      });
      if (!orderRecord) {
        return res.status(404).json({ success: false, message: "Không tìm thấy đơn hàng liên kết" });
      }
      if (!actor.isStaffOrAdmin && Number(orderRecord.user_id) !== userId) {
        return res.status(403).json({ success: false, message: "Forbidden: đơn hàng không thuộc tài khoản của bạn" });
      }
      verifiedOrderId = orderRecord.id;
    }

    const customerUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { full_name: true, email: true }
    });
    const resolvedCustomerName =
      String(customerName || "").trim() ||
      customerUser?.full_name ||
      customerUser?.email ||
      "Khách hàng PC Mall";

    // 1. Phân phối phiên chat (Queue / Round-robin / Least-busy routing) tới nhân viên đang online
    const isHumanSupport = normalizedType === "SALES_CONSULTATION" || normalizedType === "HUMAN_SUPPORT";
    const assignedStaff = isHumanSupport ? findNextAvailableStaff("SALES_STAFF") : null;
    const assignedStaffId = assignedStaff && Number.isInteger(Number(assignedStaff.staffId)) && Number(assignedStaff.staffId) > 0
      ? Number(assignedStaff.staffId)
      : null;
    const sessionStatus = assignedStaff ? "assigned" : "waiting";
    const staffName = assignedStaff ? assignedStaff.staffName : null;

    // 2. Chỉ dựng bản tóm tắt từ lịch sử AI đã được khách xác nhận chia sẻ (shareAiContext === true)
    // Không tự lấy cấu hình PC hoặc giỏ hàng từ tài khoản. Yêu cầu tư vấn vẫn tạo được nếu dựng tóm tắt lỗi.
    const messagesToCreate: any[] = [];
    if (shareValidation.shouldBuildBriefing && shareValidation.safeAiHistory) {
      try {
        const briefing = AiContextService.buildHandoffBriefing({
          userContext: null,
          aiHistory: shareValidation.safeAiHistory,
          note: openingQuestion || undefined
        });

        messagesToCreate.push({
          sender: "system",
          text: briefing.briefingText,
          build_data: JSON.stringify(briefing.metadata),
          created_at: now
        });
      } catch (briefingError) {
        console.warn("AI handoff briefing fallback triggered:", briefingError);
      }
    }

    // Tin nhắn hệ thống thông báo trạng thái kết nối
    if (assignedStaff) {
      messagesToCreate.push({
        sender: "system",
        text: `Hệ thống đã tự động kết nối bạn với nhân viên tư vấn ${assignedStaff.staffName}. Nhân viên đang xem lại tóm tắt nhu cầu của bạn.`,
        created_at: new Date(now.getTime() + 10)
      });
    } else {
      messagesToCreate.push({
        sender: "system",
        text: "Yêu cầu tư vấn đã được gửi vào hàng đợi. Nhân viên bán hàng sẽ phản hồi sớm nhất.",
        created_at: new Date(now.getTime() + 10)
      });
    }

    if (openingQuestion) {
      messagesToCreate.push({
        author_id: userId,
        sender: "customer",
        text: openingQuestion,
        created_at: new Date(now.getTime() + 20)
      });
    }

    let session: any;
    try {
      session = await prisma.chatSession.create({
        data: {
          session_id: sessionId,
          status: sessionStatus,
          source: normalizedSource,
          customer_id: userId,
          assigned_staff_id: assignedStaffId,
          client_request_id: cleanClientReqId,
          customer_name: resolvedCustomerName,
          staff_name: staffName,
          linked_order_id: verifiedOrderId,
          accepted_at: assignedStaffId ? now : null,
          created_at: now,
          updated_at: now,
          messages: {
            create: messagesToCreate
          }
        },
        include: { messages: { orderBy: { created_at: "asc" } } }
      });
    } catch (createErr: any) {
      if (createErr?.code === "P2002" && cleanClientReqId) {
        const existingReqSession = await prisma.chatSession.findUnique({
          where: {
            customer_id_client_request_id: {
              customer_id: userId,
              client_request_id: cleanClientReqId
            }
          },
          include: { messages: { orderBy: { created_at: "asc" } } }
        });
        if (existingReqSession) {
          return res.status(200).json({ success: true, data: mapSession(existingReqSession), deduplicated: true });
        }
      }
      throw createErr;
    }

    const sessionData = mapSession(session);
    const queueSummary = mapQueueItem(session);

    // 🔔 Real-time: Nếu đã chỉ định nhân viên qua Round-robin, gửi trực tiếp tới socket của nhân viên đó
    if (assignedStaff?.socketId) {
      emitToStaff(assignedStaff.socketId, "staff:session_assigned", sessionData);
    }

    // 🔔 Real-time: Thông báo đến hàng đợi nhân viên bán hàng (dữ liệu tối giản)
    emitToStaffChatQueue("queue:new_session", queueSummary);

    res.status(201).json({ success: true, data: sessionData });
  } catch (error: any) {
    console.error("Error creating chat session:", error);
    res.status(500).json({
      success: false,
      message: "Yêu cầu tư vấn đã được ghi nhận nhưng hệ thống phản hồi chậm. Vui lòng thử lại sau ít phút.",
      detail: process.env.NODE_ENV === "production" ? undefined : error instanceof Error ? error.message : String(error)
    });
  }
};

export const getMySessions = async (req: Request, res: Response) => {
  try {
    const actor = extractChatActor((req as any).user);
    if (!actor) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const rawLimit = Number(req.query.limit || 20);
    const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 50) : 20;
    const beforeId = Number(req.query.beforeId);

    const whereClause: any = { customer_id: actor.userId };
    if (Number.isInteger(beforeId) && beforeId > 0) {
      whereClause.id = { lt: beforeId };
    }

    const rows = await prisma.chatSession.findMany({
      where: whereClause,
      select: {
        id: true,
        session_id: true,
        status: true,
        source: true,
        customer_id: true,
        assigned_staff_id: true,
        client_request_id: true,
        customer_name: true,
        staff_name: true,
        linked_order_id: true,
        accepted_at: true,
        closed_at: true,
        created_at: true,
        updated_at: true
      },
      orderBy: [{ id: "desc" }],
      take: limit + 1
    });

    const hasMore = rows.length > limit;
    const sliced = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore && sliced.length > 0 ? sliced[sliced.length - 1].id : null;

    return res.status(200).json({
      success: true,
      data: sliced.map(mapQueueItem),
      pagination: { hasMore, nextCursor }
    });
  } catch (error: any) {
    console.error("Error getting customer chat sessions:", error);
    return res.status(500).json({ success: false, message: "Failed to get sessions" });
  }
};

export const getSessionMessages = async (req: Request, res: Response) => {
  try {
    const actor = extractChatActor((req as any).user);
    if (!actor) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const session = await prisma.chatSession.findUnique({
      where: { session_id: req.params.id },
      select: { id: true, session_id: true, customer_id: true, assigned_staff_id: true, status: true }
    });

    if (!session) {
      return res.status(404).json({ success: false, message: "Session not found" });
    }

    if (!canReadChatSession(actor, session)) {
      return res.status(403).json({ success: false, message: "Forbidden: bạn không có quyền xem lịch sử phiên chat này" });
    }

    const rawLimit = Number(req.query.limit || 50);
    const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 50;
    const afterId = Number(req.query.afterId);
    const beforeId = Number(req.query.beforeId);

    if (Number.isInteger(afterId) && afterId >= 0) {
      const rows = await prisma.chatMessage.findMany({
        where: { session_id: session.id, id: { gt: afterId } },
        orderBy: { id: "asc" },
        take: limit + 1
      });
      const hasMore = rows.length > limit;
      const sliced = hasMore ? rows.slice(0, limit) : rows;
      const nextCursor = sliced.length > 0 ? sliced[sliced.length - 1].id : afterId;
      return res.status(200).json({
        success: true,
        data: {
          sessionId: session.session_id,
          status: normalizeStatus(session.status),
          messages: sliced.map(mapMessage),
          hasMore,
          nextCursor
        }
      });
    }

    const whereClause: any = { session_id: session.id };
    if (Number.isInteger(beforeId) && beforeId > 0) {
      whereClause.id = { lt: beforeId };
    }

    const rowsDesc = await prisma.chatMessage.findMany({
      where: whereClause,
      orderBy: { id: "desc" },
      take: limit + 1
    });
    const hasMore = rowsDesc.length > limit;
    const slicedAsc = (hasMore ? rowsDesc.slice(0, limit) : rowsDesc).reverse();
    const nextCursor = hasMore && slicedAsc.length > 0 ? slicedAsc[0].id : null;

    return res.status(200).json({
      success: true,
      data: {
        sessionId: session.session_id,
        status: normalizeStatus(session.status),
        messages: slicedAsc.map(mapMessage),
        hasMore,
        nextCursor
      }
    });
  } catch (error: any) {
    console.error("Error getting session messages:", error);
    return res.status(500).json({ success: false, message: "Failed to get session messages" });
  }
};

export const getSessionByClientRequestId = async (req: Request, res: Response) => {
  try {
    const actor = extractChatActor((req as any).user);
    if (!actor) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const cleanClientReqId = String(req.params.clientRequestId || "").trim().slice(0, 100);
    if (!cleanClientReqId) {
      return res.status(400).json({ success: false, message: "clientRequestId không hợp lệ" });
    }

    const session = await prisma.chatSession.findUnique({
      where: {
        customer_id_client_request_id: {
          customer_id: actor.userId,
          client_request_id: cleanClientReqId
        }
      },
      include: { messages: { orderBy: { created_at: "asc" } } }
    });

    if (!session) {
      return res.status(404).json({ success: false, message: "Session not found" });
    }

    return res.status(200).json({ success: true, data: mapSession(session) });
  } catch (error: any) {
    console.error("Error looking up chat session by clientRequestId:", error);
    return res.status(500).json({ success: false, message: "Failed to lookup session" });
  }
};

export const getSession = async (req: Request, res: Response) => {
  try {
    const actor = extractChatActor((req as any).user);
    if (!actor) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const session = await prisma.chatSession.findUnique({
      where: { session_id: req.params.id },
      include: { messages: { orderBy: { created_at: "asc" } } }
    });

    if (!session) {
      return res.status(404).json({ success: false, message: "Session not found" });
    }

    if (!canReadChatSession(actor, session)) {
      return res.status(403).json({ success: false, message: "Forbidden: bạn không có quyền xem phiên chat này" });
    }

    res.status(200).json({ success: true, data: mapSession(session) });
  } catch (error: any) {
    console.error("Error getting chat session:", error);
    res.status(500).json({ success: false, message: "Failed to get session" });
  }
};

export const sendMessage = async (req: Request, res: Response) => {
  try {
    const actor = extractChatActor((req as any).user);
    if (!actor) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const { id } = req.params;
    const { sender, text, buildData, clientMessageId } = req.body || {};
    const trimmedText = String(text || "").trim();

    if (!trimmedText) {
      return res.status(400).json({ success: false, message: "Tin nhắn không được để trống" });
    }

    if (trimmedText.length > 2000) {
      return res.status(400).json({ success: false, message: "Tin nhắn vượt quá 2000 ký tự" });
    }

    if ((sender === "staff" || sender === "system") && !actor.isStaffOrAdmin) {
      return res.status(403).json({ success: false, message: "Forbidden: không có quyền gửi tin nhắn với vai trò nhân viên/hệ thống" });
    }
    const normalizedSender: ChatSender =
      actor.isStaffOrAdmin && sender === "system"
        ? "system"
        : actor.isStaffOrAdmin
          ? "staff"
          : "customer";

    const cleanClientMsgId =
      typeof clientMessageId === "string" && clientMessageId.trim().length > 0
        ? clientMessageId.trim().slice(0, 100)
        : null;

    const result = await prisma.$transaction(async (tx) => {
      const session = await lockChatSession(tx, id);
      if (!session) {
        return { kind: "error", status: 404, error: "Session not found" } as const;
      }
      if (!canSendChatMessage(actor, session)) {
        return { kind: "error", status: 403, error: "Bạn không có quyền gửi tin nhắn vào phiên này" } as const;
      }
      if (cleanClientMsgId) {
        const existing = await tx.chatMessage.findUnique({
          where: {
            session_id_client_message_id: {
              session_id: session.id,
              client_message_id: cleanClientMsgId
            }
          }
        });
        if (existing) {
          if (existing.author_id !== actor.userId) {
            return { kind: "error", status: 409, error: "Mã gửi tin nhắn đã được sử dụng" } as const;
          }
          return { kind: "duplicate", message: existing } as const;
        }
      }
      if (session.closed_at || ["closed", "resolved"].includes(session.status)) {
        return { kind: "error", status: 400, error: "Phiên tư vấn đã kết thúc" } as const;
      }

      const now = new Date();
      const nextStatus =
        normalizedSender === "staff"
          ? "waiting_customer"
          : ["assigned", "waiting_customer", "active"].includes(session.status)
            ? "active"
            : session.status;

      const message = await tx.chatMessage.create({
        data: {
          session_id: session.id,
          author_id: actor.userId,
          client_message_id: cleanClientMsgId,
          sender: normalizedSender,
          text: trimmedText,
          build_data: buildData ? JSON.stringify(buildData) : null,
          created_at: now
        }
      });

      await tx.chatSession.update({
        where: { id: session.id },
        data: { status: nextStatus, updated_at: now }
      });

      return { kind: "created", message, nextStatus } as const;
    });

    if (result.kind === "error") {
      return res.status(result.status).json({ success: false, message: result.error });
    }

    const messageData = mapMessage(result.message);
    if (result.kind === "duplicate") {
      return res.status(200).json({ success: true, data: messageData, deduplicated: true });
    }

    const nextStatus = result.nextStatus;

    // 🔔 Real-time: Đẩy tin nhắn mới ngay tức thì đến tất cả clients trong room này (sau khi giao dịch commit)
    emitToChatRoom(id, "chat:new_message", messageData);
    // 🔔 Real-time: Cập nhật hàng đợi cho nhân viên
    emitToStaffChatQueue("queue:updated", {
      sessionId: id,
      status: normalizeStatus(nextStatus),
      updatedAt: messageData.timestamp
    });

    res.status(201).json({ success: true, data: messageData });
  } catch (error: any) {
    console.error("Error sending chat message:", error);
    res.status(500).json({ success: false, message: "Failed to send message" });
  }
};

export const getQueue = async (_req: Request, res: Response) => {
  try {
    const sessions = await prisma.chatSession.findMany({
      where: { status: { notIn: ["closed", "resolved"] } },
      select: {
        id: true,
        session_id: true,
        status: true,
        source: true,
        customer_id: true,
        assigned_staff_id: true,
        customer_name: true,
        staff_name: true,
        linked_order_id: true,
        accepted_at: true,
        closed_at: true,
        created_at: true,
        updated_at: true
      },
      orderBy: [{ updated_at: "desc" }, { created_at: "asc" }]
    });

    res.status(200).json({ success: true, data: sessions.map(mapQueueItem) });
  } catch (error: any) {
    console.error("Error getting chat queue:", error);
    res.status(500).json({ success: false, message: "Failed to get queue" });
  }
};

export const getQueueStats = async (_req: Request, res: Response) => {
  try {
    const all = await prisma.chatSession.findMany({
      where: { status: { notIn: ["closed", "resolved"] } }
    });
    const onlineStaff = getOnlineStaffList();

    res.status(200).json({
      success: true,
      data: {
        waiting: all.filter((session) => ["waiting", "waiting_staff", "open"].includes(session.status)).length,
        active: all.filter((session) => ["active", "assigned", "waiting_customer"].includes(session.status)).length,
        total: all.length,
        onlineStaffCount: onlineStaff.length,
        onlineStaff: onlineStaff.map((s) => ({
          staffId: s.staffId,
          staffName: s.staffName,
          activeSessionsCount: s.activeSessionsCount
        }))
      }
    });
  } catch (error: any) {
    console.error("Error getting chat queue stats:", error);
    res.status(500).json({ success: false, message: "Failed to get queue stats" });
  }
};

export const acceptSession = async (req: Request, res: Response) => {
  try {
    const actor = extractChatActor((req as any).user);
    if (!actor || !canAcceptChatSession(actor)) {
      return res.status(403).json({ success: false, message: "Forbidden: không có quyền nhận phiên tư vấn" });
    }

    const { id } = req.params;
    const { staffName } = req.body || {};

    const staffUser = await prisma.user.findUnique({
      where: { id: actor.userId },
      select: { full_name: true, email: true }
    });
    const resolvedStaffName =
      staffUser?.full_name ||
      staffUser?.email ||
      String(staffName || "").trim() ||
      "Nhân viên bán hàng";

    const txOutcome = await prisma.$transaction(async (tx) => {
      const now = new Date();
      const claimResult = await tx.chatSession.updateMany({
        where: {
          session_id: id,
          assigned_staff_id: null,
          status: { in: ["waiting", "waiting_staff", "open"] }
        },
        data: {
          status: "active",
          assigned_staff_id: actor.userId,
          staff_name: resolvedStaffName,
          accepted_at: now,
          updated_at: now
        }
      });

      const currentSession = await tx.chatSession.findUnique({
        where: { session_id: id }
      });

      if (!currentSession) {
        return { kind: "not_found" as const };
      }

      if (claimResult.count > 0) {
        await tx.chatMessage.create({
          data: {
            session_id: currentSession.id,
            author_id: actor.userId,
            sender: "system",
            text: `${resolvedStaffName} đã tham gia phiên tư vấn.`,
            created_at: now
          }
        });
        const refreshed = await tx.chatSession.findUnique({
          where: { id: currentSession.id },
          include: { messages: { orderBy: { created_at: "asc" } } }
        });
        return { kind: "claimed" as const, session: refreshed };
      }

      if (["closed", "resolved"].includes(currentSession.status)) {
        return { kind: "conflict" as const, message: "Phiên tư vấn đã kết thúc" };
      }

      if (Number(currentSession.assigned_staff_id) === actor.userId) {
        const refreshed = await tx.chatSession.findUnique({
          where: { id: currentSession.id },
          include: { messages: { orderBy: { created_at: "asc" } } }
        });
        return { kind: "already_mine" as const, session: refreshed };
      }

      return { kind: "conflict" as const, message: "Phiên tư vấn đã được nhân viên khác tiếp nhận" };
    });

    if (txOutcome.kind === "not_found") {
      return res.status(404).json({ success: false, message: "Session not found" });
    }
    if (txOutcome.kind === "conflict") {
      return res.status(409).json({ success: false, message: txOutcome.message });
    }

    const refreshedData = mapSession(txOutcome.session);

    if (txOutcome.kind === "claimed") {
      emitToChatRoom(id, "chat:session_updated", refreshedData);
      emitToStaffChatQueue("queue:updated", {
        sessionId: id,
        status: "assigned",
        assignedStaffId: refreshedData.assignedStaffId,
        staffName: refreshedData.staffName
      });
    }

    res.status(200).json({ success: true, data: refreshedData });
  } catch (error: any) {
    console.error("Error accepting chat session:", error);
    res.status(500).json({ success: false, message: "Failed to accept session" });
  }
};

export const transferSession = async (req: Request, res: Response) => {
  try {
    const actor = extractChatActor((req as any).user);
    if (!actor || !canTransferChatSession(actor)) {
      return res.status(403).json({ success: false, message: "Forbidden: chỉ Admin mới có quyền chuyển giao phiên" });
    }

    const { id } = req.params;
    const targetStaffId = Number(req.body?.targetStaffId);
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 500) : null;

    if (!Number.isInteger(targetStaffId) || targetStaffId <= 0) {
      return res.status(400).json({ success: false, message: "targetStaffId không hợp lệ" });
    }

    const targetStaff = await prisma.user.findUnique({
      where: { id: targetStaffId },
      select: {
        id: true,
        full_name: true,
        email: true,
        status: true,
        Role: { select: { name: true } }
      }
    });

    const targetRole = String(targetStaff?.Role?.name || "").toUpperCase();
    if (
      !targetStaff ||
      String(targetStaff.status || "").toUpperCase() !== "ACTIVE" ||
      !["ADMIN", "SALES_STAFF", "SALES", "STAFF"].includes(targetRole)
    ) {
      return res.status(400).json({ success: false, message: "Nhân viên nhận chuyển giao không hợp lệ hoặc đang bị khóa" });
    }

    const targetStaffName = targetStaff.full_name || targetStaff.email || "Nhân viên bán hàng";

    const txResult = await prisma.$transaction(async (tx) => {
      const session = await lockChatSession(tx, id);

      if (!session) {
        return { kind: "not_found" as const };
      }

      if (session.closed_at || ["closed", "resolved"].includes(session.status)) {
        return {
          kind: "bad_request" as const,
          message: "Không thể chuyển giao phiên đã kết thúc"
        };
      }

      if (session.assigned_staff_id === targetStaff.id) {
        return {
          kind: "bad_request" as const,
          message: "Phiên đang thuộc nhân viên này"
        };
      }

      const previousStaffId = session.assigned_staff_id ?? null;
      const previousStaffName = session.staff_name ?? null;
      const now = new Date();

      await tx.chatSession.update({
        where: { id: session.id },
        data: {
          status: "active",
          assigned_staff_id: targetStaff.id,
          staff_name: targetStaffName,
          accepted_at: session.accepted_at ?? now,
          updated_at: now
        }
      });

      const transferLog = await tx.chatSessionTransfer.create({
        data: {
          session_id: session.id,
          actor_id: actor.userId,
          from_staff_id: previousStaffId,
          to_staff_id: targetStaff.id,
          reason,
          created_at: now
        }
      });

      await tx.chatMessage.create({
        data: {
          session_id: session.id,
          author_id: actor.userId,
          sender: "system",
          text: `Quản trị viên đã chuyển giao phiên tư vấn cho ${targetStaffName}.`,
          created_at: now
        }
      });

      const refreshed = await tx.chatSession.findUnique({
        where: { id: session.id },
        include: { messages: { orderBy: { created_at: "asc" } } }
      });

      return {
        kind: "transferred" as const,
        previousStaffId,
        previousStaffName,
        transferLog,
        session: refreshed
      };
    });

    if (txResult.kind === "not_found") {
      return res.status(404).json({ success: false, message: "Session not found" });
    }
    if (txResult.kind === "bad_request") {
      return res.status(400).json({ success: false, message: txResult.message });
    }

    if (txResult.previousStaffName) {
      releaseStaffSession(txResult.previousStaffName);
    }

    // Hủy quyền nhận sự kiện Socket.IO của nhân viên cũ sau khi giao dịch chuyển giao hoàn tất
    if (txResult.previousStaffId && txResult.previousStaffId !== targetStaff.id) {
      await evictUserFromChatRoom(id, txResult.previousStaffId, "Phiên tư vấn đã được chuyển giao cho nhân viên khác");
    }

    const refreshedData = mapSession(txResult.session);
    emitToChatRoom(id, "chat:session_updated", refreshedData);
    emitToStaffChatQueue("queue:updated", {
      sessionId: id,
      status: "assigned",
      assignedStaffId: refreshedData.assignedStaffId,
      staffName: refreshedData.staffName
    });

    return res.status(200).json({
      success: true,
      data: refreshedData,
      transfer: {
        id: txResult.transferLog.id,
        actorId: txResult.transferLog.actor_id,
        fromStaffId: txResult.transferLog.from_staff_id,
        toStaffId: txResult.transferLog.to_staff_id,
        reason: txResult.transferLog.reason,
        createdAt: txResult.transferLog.created_at.toISOString()
      }
    });
  } catch (error: any) {
    console.error("Error transferring chat session:", error);
    return res.status(500).json({ success: false, message: "Failed to transfer session" });
  }
};

export const closeSession = async (req: Request, res: Response) => {
  try {
    const actor = extractChatActor((req as any).user);
    if (!actor) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const now = new Date();
    const closeTx = await prisma.$transaction(async (tx) => {
      const session = await lockChatSession(tx, req.params.id);
      if (!session) {
        return { kind: "error", status: 404, error: "Session not found" } as const;
      }

      if (!canCloseChatSession(actor, session)) {
        return {
          kind: "error",
          status: 403,
          error: "Forbidden: chỉ nhân viên phụ trách hoặc Admin mới có quyền đóng phiên này"
        } as const;
      }

      const updateResult = await tx.chatSession.updateMany({
        where: {
          id: session.id,
          status: { notIn: ["closed", "resolved"] }
        },
        data: {
          status: "closed",
          closed_at: session.closed_at ?? now,
          updated_at: now
        }
      });

      if (updateResult.count > 0) {
        await tx.chatMessage.create({
          data: {
            session_id: session.id,
            author_id: actor.userId,
            sender: "system",
            text: "Phiên tư vấn đã kết thúc. Cảm ơn bạn đã liên hệ PC Mall.",
            created_at: now
          }
        });
      }

      const refreshed = await tx.chatSession.findUnique({
        where: { id: session.id },
        include: { messages: { orderBy: { created_at: "asc" } } }
      });

      return {
        kind: "ok",
        transitioned: updateResult.count > 0,
        staffName: session.staff_name,
        refreshed
      } as const;
    });

    if (closeTx.kind === "error") {
      return res.status(closeTx.status).json({ success: false, message: closeTx.error });
    }

    const refreshedData = mapSession(closeTx.refreshed);

    if (closeTx.transitioned) {
      if (closeTx.staffName) {
        releaseStaffSession(closeTx.staffName);
      }
      // 🔔 Real-time: Thông báo đóng session cho tất cả clients trong room
      emitToChatRoom(req.params.id, "chat:session_closed", refreshedData);
      emitToStaffChatQueue("queue:updated", { sessionId: req.params.id, status: "closed" });
    }

    res.status(200).json({ success: true, data: refreshedData });
  } catch (error: any) {
    console.error("Error closing chat session:", error);
    res.status(500).json({ success: false, message: "Failed to close session" });
  }
};

/**
 * POST /api/chat/session/:id/handoff
 * Chuyển giao hỗ trợ từ AI sang Nhân viên bán hàng:
 * 1. Phân phối phiên chat (Round-robin / Least-busy routing) tới nhân viên đang online.
 * 2. Tổng hợp Context Summary (Nhu cầu, PC Builder, Giỏ hàng, Q&A AI) đưa vào luồng chat
 *    để nhân viên nắm bắt toàn bộ ngữ cảnh, không bắt khách phải giải thích lại từ đầu.
 */
export const handoffToHuman = async (req: Request, res: Response) => {
  try {
    const actor = extractChatActor((req as any).user);
    if (!actor) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const { id } = req.params;
    const { note } = req.body || {};

    const shareValidation = validateAiShareContract("AI_HANDOFF", req.body);
    if (shareValidation.errorStatus) {
      return res.status(shareValidation.errorStatus).json({
        success: false,
        message: shareValidation.errorMessage
      });
    }

    const handoffTx = await prisma.$transaction(async (tx) => {
      const session = await lockChatSession(tx, id);
      if (!session) {
        return { kind: "error", status: 404, error: "Session not found" } as const;
      }

      if (!canReadChatSession(actor, session)) {
        return { kind: "error", status: 403, error: "Forbidden: bạn không có quyền chuyển giao phiên chat này" } as const;
      }

      if (session.closed_at || ["closed", "resolved"].includes(session.status)) {
        return { kind: "error", status: 400, error: "Phiên tư vấn đã kết thúc, không thể chuyển giao" } as const;
      }

      // 1. Phân phối round-robin / least-busy tới nhân viên đang online (nếu chưa có nhân viên nhận)
      let assignedStaff = null;
      let staffName = session.staff_name;
      let assignedStaffId = session.assigned_staff_id ?? null;
      let acceptedAt = session.accepted_at ?? null;
      let nextStatus = session.status;

      if (!assignedStaffId || ["waiting", "waiting_staff", "open"].includes(session.status)) {
        assignedStaff = findNextAvailableStaff("SALES_STAFF");
        if (assignedStaff) {
          staffName = assignedStaff.staffName;
          const parsedStaffId = Number(assignedStaff.staffId);
          assignedStaffId = Number.isInteger(parsedStaffId) && parsedStaffId > 0 ? parsedStaffId : null;
          acceptedAt = assignedStaffId ? new Date() : null;
          nextStatus = "active";
        } else {
          nextStatus = "waiting_staff";
        }
      }

      const now = new Date();

      // 2. Mặc định không chia sẻ ngữ cảnh AI nếu khách không xác nhận (shareAiContext === true)
      // Chỉ dựng từ lịch sử AI đã xác nhận; không tự lấy cấu hình PC hoặc giỏ hàng từ tài khoản.
      if (shareValidation.shouldBuildBriefing && shareValidation.safeAiHistory) {
        try {
          const briefing = AiContextService.buildHandoffBriefing({
            userContext: null,
            aiHistory: shareValidation.safeAiHistory,
            note: note ? String(note).trim() : undefined
          });

          await tx.chatMessage.create({
            data: {
              session_id: session.id,
              sender: "system",
              text: briefing.briefingText,
              build_data: JSON.stringify(briefing.metadata),
              created_at: now
            }
          });
        } catch (briefingError) {
          console.warn("AI handoff briefing fallback triggered in handoffToHuman:", briefingError);
        }
      }

      // Thông báo điều phối nhân viên
      if (assignedStaff) {
        await tx.chatMessage.create({
          data: {
            session_id: session.id,
            sender: "system",
            text: `Hệ thống đã tự động kết nối bạn với nhân viên tư vấn ${assignedStaff.staffName}.`,
            created_at: new Date(now.getTime() + 10)
          }
        });
      }

      // Nếu khách có lời nhắn mở đầu khi bấm gặp nhân viên
      if (note && String(note).trim()) {
        await tx.chatMessage.create({
          data: {
            session_id: session.id,
            author_id: actor.userId,
            sender: "customer",
            text: String(note).trim(),
            created_at: new Date(now.getTime() + 20)
          }
        });
      }

      // Cập nhật trạng thái session
      await tx.chatSession.update({
        where: { id: session.id },
        data: {
          status: nextStatus,
          source: "AI_HANDOFF",
          assigned_staff_id: assignedStaffId,
          staff_name: staffName,
          accepted_at: acceptedAt,
          updated_at: new Date()
        }
      });

      const refreshed = await tx.chatSession.findUnique({
        where: { id: session.id },
        include: { messages: { orderBy: { created_at: "asc" } } }
      });

      return { kind: "ok", refreshed, assignedStaff, nextStatus, staffName } as const;
    });

    if (handoffTx.kind === "error") {
      return res.status(handoffTx.status).json({ success: false, message: handoffTx.error });
    }

    const refreshedData = mapSession(handoffTx.refreshed);

    // 🔔 Real-time notifications (sau khi commit)
    emitToChatRoom(id, "chat:session_updated", refreshedData);
    if (handoffTx.assignedStaff?.socketId) {
      emitToStaff(handoffTx.assignedStaff.socketId, "staff:session_assigned", refreshedData);
    }
    emitToStaffChatQueue("queue:updated", {
      sessionId: id,
      status: handoffTx.nextStatus,
      staffName: handoffTx.staffName
    });

    return res.status(200).json({ success: true, data: refreshedData });
  } catch (error) {
    console.error("Error handing off chat session:", error);
    res.status(500).json({ success: false, message: "Failed to handoff session" });
  }
};

/**
 * POST /api/chat/ai-consultation
 * Controller tiếp nhận tư vấn AI, tiêu chí chọn, linh kiện có sẵn và thắc mắc lý thuyết phần cứng qua RAG Engine.
 */
export const handleAiConsultation = async (req: Request, res: Response) => {
  try {
    const { message, criteria, sessionId } = req.body || {};
    const text = String(message || "").trim();

    if (text.length > 2000) {
      return res.status(400).json({ success: false, message: "Câu hỏi vượt quá 2000 ký tự" });
    }

    const authUser = (req as any).user;
    const userId = authUser?.userId || authUser?.id || null;

    const { aiAssistantService } = await import("./ai-assistant.service");

    // 🚀 Sử dụng RAG Engine toàn diện + Unified Shared Hardware Context (Active PC Build, Cart, Orders)
    const ragResult = await aiAssistantService.consultWithRag(text, criteria, {
      userId: userId ? Number(userId) : undefined,
      sessionId: sessionId ? String(sessionId) : undefined
    });

    return res.status(200).json({
      success: true,
      data: {
        text: ragResult.text,
        products: ragResult.products || [],
        buildPayload: ragResult.buildPayload || null,
        type: ragResult.type,
        userContextSummary: (ragResult as any).userContextSummary || null
      }
    });
  } catch (error: any) {
    console.error("Error in AI Consultation controller:", error);
    res.status(500).json({ success: false, message: "AI Consultation failed" });
  }
};


