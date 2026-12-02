import { Router } from "express";

import { ROLES } from "../../constants/roles";
import { authenticate, authorize, optionalAuthenticate } from "../../middlewares/auth.middleware";
import {
  aiRateLimiter,
  chatCreateSessionRateLimiter,
  chatSendMessageRateLimiter
} from "../../middlewares/rate-limiter.middleware";
import {
  acceptSession,
  closeSession,
  createSession,
  getMySessions,
  getQueue,
  getQueueStats,
  getSession,
  getSessionByClientRequestId,
  getSessionMessages,
  handleAiConsultation,
  handoffToHuman,
  sendMessage,
  transferSession
} from "./chat.controller";

export const chatRouter = Router();

// Customer / authenticated participants
chatRouter.get("/sessions/my", authenticate, getMySessions);
chatRouter.get("/session/by-request/:clientRequestId", authenticate, getSessionByClientRequestId);
chatRouter.post("/session", authenticate, chatCreateSessionRateLimiter, createSession);
chatRouter.get("/session/:id", authenticate, getSession);
chatRouter.get("/session/:id/messages", authenticate, getSessionMessages);
chatRouter.post("/session/:id/message", authenticate, chatSendMessageRateLimiter, sendMessage);
chatRouter.post("/session/:id/handoff", authenticate, handoffToHuman);
chatRouter.post("/ai-consultation", aiRateLimiter, optionalAuthenticate, handleAiConsultation);

// Staff (protected)
chatRouter.get("/queue/stats", authenticate, authorize([ROLES.ADMIN, ROLES.SALES_STAFF]), getQueueStats);
chatRouter.get("/queue", authenticate, authorize([ROLES.ADMIN, ROLES.SALES_STAFF]), getQueue);
chatRouter.post(
  "/session/:id/accept",
  authenticate,
  authorize([ROLES.ADMIN, ROLES.SALES_STAFF]),
  acceptSession
);
chatRouter.post(
  "/session/:id/transfer",
  authenticate,
  authorize([ROLES.ADMIN]),
  transferSession
);
chatRouter.post(
  "/session/:id/close",
  authenticate,
  authorize([ROLES.ADMIN, ROLES.SALES_STAFF]),
  closeSession
);
