import type { RequestHandler } from "express";
import rateLimit from "express-rate-limit";

/** Default ceiling on paid tutor calls (generate + grade) across all clients, per hour. */
export const DEFAULT_TUTOR_GLOBAL_HOURLY_LIMIT = 600;

export function readTutorGlobalHourlyLimit(env: NodeJS.ProcessEnv = process.env): number {
  const parsed = Number(env.TUTOR_GLOBAL_HOURLY_LIMIT?.trim());
  return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_TUTOR_GLOBAL_HOURLY_LIMIT;
}

/**
 * One shared budget for every paid Claude call, whatever the client IP. Per-IP limits stop one
 * browser; this bounds spend even when IPs are spoofed or spread across many hosts.
 * Requests that end in an error status (bad input, per-IP 429, failed calls) give their slot back.
 * The count lives in process memory, so each API replica has its own budget.
 */
export function tutorGlobalLimiter(limit = readTutorGlobalHourlyLimit()): RequestHandler {
  return rateLimit({
    windowMs: 60 * 60 * 1000,
    limit,
    keyGenerator: () => "tutor-global",
    skipFailedRequests: true,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        ok: false,
        error: {
          code: "tutor_busy",
          message: "The tutor is busy right now. Try again later.",
        },
      });
    },
  });
}
