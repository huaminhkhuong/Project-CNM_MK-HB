import { NextFunction, Request, Response } from "express";

interface RateLimitOptions {
  windowMs: number; // Time window in ms
  max: number; // Max requests allowed per key in windowMs
  message?: string;
  keyGenerator?: (req: Request) => string;
}

interface ClientRecord {
  count: number;
  resetTime: number;
}

/**
 * Lightweight, zero-dependency sliding window rate limiter middleware
 */
export function createRateLimiter(options: RateLimitOptions) {
  const { windowMs, max, message = "Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.", keyGenerator } = options;
  const clients = new Map<string, ClientRecord>();

  // Periodically clean up expired entries every 5 minutes to prevent memory leak
  setInterval(() => {
    const now = Date.now();
    for (const [key, record] of clients.entries()) {
      if (now > record.resetTime) {
        clients.delete(key);
      }
    }
  }, 5 * 60 * 1000).unref();

  return (req: Request, res: Response, next: NextFunction) => {
    if (process.env.NODE_ENV === "test" || process.env.DISABLE_RATE_LIMIT === "true") {
      return next();
    }
    const key = keyGenerator ? keyGenerator(req) : (req.ip || req.socket.remoteAddress || "127.0.0.1");
    const now = Date.now();

    let record = clients.get(key);

    if (!record || now > record.resetTime) {
      record = {
        count: 1,
        resetTime: now + windowMs
      };
      clients.set(key, record);
      res.setHeader("X-RateLimit-Limit", max);
      res.setHeader("X-RateLimit-Remaining", max - 1);
      return next();
    }

    record.count += 1;
    const remaining = Math.max(0, max - record.count);
    const retryAfterSec = Math.ceil((record.resetTime - now) / 1000);

    res.setHeader("X-RateLimit-Limit", max);
    res.setHeader("X-RateLimit-Remaining", remaining);

    if (record.count > max) {
      res.setHeader("Retry-After", retryAfterSec);
      return res.status(429).json({
        success: false,
        message,
        retryAfterSeconds: retryAfterSec
      });
    }

    next();
  };
}

// 1. Auth Rate Limiter: Max 10 attempts per 15 minutes in production (protects login/register/forgot-password)
export const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === "production" ? 10 : 500,
  message: "⛔ Quá nhiều lần thử đăng nhập/đăng ký. Vui lòng thử lại sau 15 phút."
});

// 2. AI Rate Limiter: Max 20 requests per minute per IP (protects AI Chat & PC Builder AI Suggestion)
export const aiRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: process.env.NODE_ENV === "production" ? 20 : 500,
  message: "⚡ Bạn đã vượt quá giới hạn gọi AI Advisor. Vui lòng chờ 1 phút trước khi tiếp tục."
});

// 3. General API Rate Limiter: 200 req/min in prod, 5000 req/min in dev
export const generalApiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: process.env.NODE_ENV === "production" ? 200 : 5000,
  message: "⚠️ Thao tác quá nhanh. Vui lòng giãn cách các yêu cầu."
});

function chatUserKeyGenerator(req: Request): string {
  const uid = (req as any).user?.userId ?? (req as any).user?.id;
  if (uid) return `user:${uid}`;
  return `ip:${req.ip || req.socket.remoteAddress || "127.0.0.1"}`;
}

// 4. Chat Rate Limiters (keyed by authenticated account)
export const chatCreateSessionRateLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: process.env.NODE_ENV === "production" ? 10 : 200,
  keyGenerator: chatUserKeyGenerator,
  message: "⛔ Bạn đã tạo quá nhiều phiên tư vấn liên tiếp. Vui lòng thử lại sau ít phút."
});

export const chatSendMessageRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: process.env.NODE_ENV === "production" ? 60 : 500,
  keyGenerator: chatUserKeyGenerator,
  message: "⛔ Bạn đang gửi tin nhắn quá nhanh. Vui lòng chậm lại một chút."
});
