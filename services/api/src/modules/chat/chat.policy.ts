import { normalizeRole, ROLES } from "../../constants/roles";

export interface ChatActor {
  userId: number;
  role: string;
  isAdmin: boolean;
  isSalesStaff: boolean;
  isStaffOrAdmin: boolean;
}

export interface ChatSessionOwnership {
  customer_id?: number | null;
  assigned_staff_id?: number | null;
}

/**
 * Extracts a normalized chat actor from a REST `req.user` or Socket.IO `socket.data.user`.
 * Returns null if the caller is unauthenticated or has an invalid userId.
 */
export function extractChatActor(rawUser: any): ChatActor | null {
  if (!rawUser) return null;
  const numericId = Number(rawUser.userId ?? rawUser.id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return null;
  }

  const normalizedRole = String(normalizeRole(rawUser.role) || "").toUpperCase();
  const isAdmin = normalizedRole === ROLES.ADMIN;
  const isSalesStaff = normalizedRole === ROLES.SALES_STAFF || normalizedRole === "STAFF";

  return {
    userId: numericId,
    role: normalizedRole,
    isAdmin,
    isSalesStaff,
    isStaffOrAdmin: isAdmin || isSalesStaff
  };
}

export function canViewChatQueue(actor: ChatActor | null): boolean {
  return Boolean(actor?.isStaffOrAdmin);
}

export function canAcceptChatSession(actor: ChatActor | null): boolean {
  return Boolean(actor?.isStaffOrAdmin);
}

export function canReadChatSession(
  actor: ChatActor | null,
  session: ChatSessionOwnership | null | undefined
): boolean {
  if (!actor || !session) return false;
  if (actor.isAdmin) return true;
  if (actor.isSalesStaff) {
    return session.assigned_staff_id != null && Number(session.assigned_staff_id) === actor.userId;
  }
  return session.customer_id != null && Number(session.customer_id) === actor.userId;
}

export function canJoinChatRoom(
  actor: ChatActor | null,
  session: ChatSessionOwnership | null | undefined
): boolean {
  return canReadChatSession(actor, session);
}

export function canSendChatMessage(
  actor: ChatActor | null,
  session: ChatSessionOwnership | null | undefined
): boolean {
  return canReadChatSession(actor, session);
}

export function canCloseChatSession(
  actor: ChatActor | null,
  session: ChatSessionOwnership | null | undefined
): boolean {
  if (!actor || !session) return false;
  if (actor.isAdmin) return true;
  if (actor.isSalesStaff) {
    return session.assigned_staff_id != null && Number(session.assigned_staff_id) === actor.userId;
  }
  return false;
}

export function canTransferChatSession(actor: ChatActor | null): boolean {
  return Boolean(actor?.isAdmin);
}
