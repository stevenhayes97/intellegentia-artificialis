import type { RequestHandler } from "express";
import rateLimit from "express-rate-limit";

/** Default ceiling on paid tutor calls (generate + grade + translate) across all clients, per hour. */
export const DEFAULT_TUTOR_GLOBAL_HOURLY_LIMIT = 600;
/** Default ceiling on paid tutor calls across all clients, per 24 hours. */
export const DEFAULT_TUTOR_GLOBAL_DAILY_LIMIT = 3000;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** A positive integer from `raw`, or `fallback` when it is unset or anything else. */
export function readPositiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw?.trim());
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function readTutorGlobalHourlyLimit(env: NodeJS.ProcessEnv = process.env): number {
  return readPositiveInt(env.TUTOR_GLOBAL_HOURLY_LIMIT, DEFAULT_TUTOR_GLOBAL_HOURLY_LIMIT);
}

export function readTutorGlobalDailyLimit(env: NodeJS.ProcessEnv = process.env): number {
  return readPositiveInt(env.TUTOR_GLOBAL_DAILY_LIMIT, DEFAULT_TUTOR_GLOBAL_DAILY_LIMIT);
}

/**
 * One budget shared by every client, whatever its IP. Per-IP limits stop one browser; this bounds
 * spend even when requests come from many hosts. Requests that end in an error status (bad input,
 * per-IP 429, failed calls, a 429 from another shared limiter) give their slot back. The count
 * lives in process memory, so each API replica has its own and a restart resets it.
 */
export function sharedLimiter(options: {
  windowMs: number;
  limit: number;
  key: string;
  code: string;
  message: string;
}): RequestHandler {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    keyGenerator: () => options.key,
    skipFailedRequests: true,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({ ok: false, error: { code: options.code, message: options.message } });
    },
  });
}

export function tutorGlobalLimiter(limit = readTutorGlobalHourlyLimit()): RequestHandler {
  return sharedLimiter({
    windowMs: HOUR_MS,
    limit,
    key: "tutor-global",
    code: "tutor_busy",
    message: "The tutor is busy right now. Try again later.",
  });
}

export function tutorGlobalDailyLimiter(limit = readTutorGlobalDailyLimit()): RequestHandler {
  return sharedLimiter({
    windowMs: DAY_MS,
    limit,
    key: "tutor-global-daily",
    code: "tutor_daily_limit",
    message: "The tutor has reached its daily limit. Try again later.",
  });
}
