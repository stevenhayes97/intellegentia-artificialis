import { Router, type RequestHandler } from "express";
import rateLimit from "express-rate-limit";
import { tutorTrace } from "../magister-log.ts";
import { translateInputReason } from "../prompt-guard.ts";
import { TRANSLATE_TEXT_LIMIT, translateToLatin } from "../translate.ts";
import { sendError } from "../validate.ts";

/** Translations each client IP may request per window. */
export const TRANSLATE_DAILY_LIMIT = 3;
export const TRANSLATE_WINDOW_MS = 24 * 60 * 60 * 1000;

type LimitInfo = { limit: number; used: number; remaining: number; resetTime: Date | undefined };
const LIMIT_PROPERTY = "translateLimit";

function limitInfo(req: Parameters<RequestHandler>[0]): LimitInfo | undefined {
  return (req as unknown as Record<string, LimitInfo | undefined>)[LIMIT_PROPERTY];
}

function invalid(res: Parameters<RequestHandler>[1], message: string) {
  res.status(400).json({ ok: false, error: { code: "invalid_request", message } });
}

/**
 * Checks the text before the per-IP limiter runs, so a rejected request never uses one of the
 * client's daily translations.
 */
const validateTranslateBody: RequestHandler = (req, res, next) => {
  const raw = req.body?.text;
  if (typeof raw !== "string" || !raw.trim()) {
    invalid(res, "Enter some text to translate.");
    return;
  }
  const text = raw.trim();
  if (text.length > TRANSLATE_TEXT_LIMIT) {
    invalid(res, `Text must be at most ${TRANSLATE_TEXT_LIMIT} characters.`);
    return;
  }
  const reason = translateInputReason(text);
  if (reason) {
    tutorTrace("translate.input_rejected", { reason });
    invalid(res, "Enter ordinary text to translate. Code and instructions to the translator are not accepted.");
    return;
  }
  res.locals.translateText = text;
  next();
};

function hoursUntil(resetTime: Date | undefined): number {
  if (!resetTime) return 24;
  return Math.max(1, Math.ceil((resetTime.getTime() - Date.now()) / (60 * 60 * 1000)));
}

/**
 * At most `limit` translations per client IP per `windowMs`. A call that fails on our side
 * (Claude unavailable, refusal) gives its slot back. Counts live in process memory, so they
 * reset when the API restarts and each replica keeps its own.
 */
export function translateLimiter(limit = TRANSLATE_DAILY_LIMIT, windowMs = TRANSLATE_WINDOW_MS): RequestHandler {
  return rateLimit({
    windowMs,
    limit,
    skipFailedRequests: true,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    requestPropertyName: LIMIT_PROPERTY,
    handler: (req, res) => {
      const hours = hoursUntil(limitInfo(req)?.resetTime);
      res.status(429).json({
        ok: false,
        error: {
          code: "translate_limit",
          message: `You can translate ${limit} texts every 24 hours. Try again in about ${hours} ${hours === 1 ? "hour" : "hours"}.`,
        },
      });
    },
  });
}

const translate: RequestHandler = async (req, res) => {
  const text = res.locals.translateText as string;
  try {
    const result = await translateToLatin(text);
    const info = limitInfo(req);
    res.json({
      ok: true,
      latin: result.latin,
      notes: result.notes,
      limit: info?.limit ?? TRANSLATE_DAILY_LIMIT,
      remaining: info?.remaining ?? 0,
    });
  } catch (err) {
    tutorTrace("translate.failed", {
      message: err instanceof Error ? err.message : String(err),
      status: err && typeof err === "object" && "status" in err ? Number(err.status) : 500,
    });
    sendError(res, err);
  }
};

/** A fresh router (and limiter state) per app, so tests do not share counts. */
export function createTranslateRouter(limiter: RequestHandler = translateLimiter()): Router {
  const router = Router();
  router.post("/translate", validateTranslateBody, limiter, translate);
  return router;
}
