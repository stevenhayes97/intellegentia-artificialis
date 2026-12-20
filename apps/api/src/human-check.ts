import { randomBytes } from "node:crypto";
import type { RequestHandler } from "express";
import { CappedMap, createChallenge, randomInt, verifySolution, type Challenge, type Solution } from "altcha-lib";
import { deriveKey } from "altcha-lib/algorithms/pbkdf2";
import { deriveHmacKeySecret } from "altcha-lib/frameworks/shared";
import { tutorTrace } from "./magister-log.ts";

/**
 * Two checks in front of the paid tutor routes (generate, grade, translate), so they answer the
 * site's own pages and not scripts calling the API directly:
 *
 * 1. Same origin: the request must come from a page on this site. Browsers send
 *    `Sec-Fetch-Site: same-origin` on the proxied /api calls and an `Origin` header on
 *    cross-origin ones, and a page cannot change either. A script outside a browser can fake
 *    them, so this only stops lazy scripts.
 * 2. ALTCHA proof of work: before each call the page fetches a signed challenge from
 *    `GET /api/altcha/challenge` and solves it in a Web Worker (well under a second on a
 *    laptop), then sends the solution in the `X-Altcha` header. Each challenge is accepted once
 *    and expires after a few minutes, so every paid call costs its caller real CPU time.
 *    Nothing is shown to the visitor and no third party is involved: the challenge is made and
 *    checked here, with the open-source altcha-lib.
 */

/** Paid tutor routes: they need both checks, and app.ts puts the shared tutor budgets on them too. */
export const HUMAN_CHECK_PATHS = ["/api/generate", "/api/grade", "/api/translate"];
export const ALTCHA_CHALLENGE_PATH = "/api/altcha/challenge";
export const ALTCHA_HEADER = "x-altcha";

/** PBKDF2 rounds per attempt. With the counter range below, about 0.5 s on one laptop core. */
export const DEFAULT_ALTCHA_COST = 1_000;
/** The solver must try every counter up to a random one in this range. */
export const DEFAULT_ALTCHA_COUNTER: [number, number] = [1_000, 3_000];
/** Seconds a challenge stays valid. The page solves one ahead of time, so this allows for a slow visitor. */
export const DEFAULT_ALTCHA_TTL_SECONDS = 10 * 60;
/** Used challenges remembered to refuse replays; far more than can expire in one TTL window. */
const USED_CHALLENGE_CAP = 100_000;

const ALGORITHM = "PBKDF2/SHA-256";

export type HumanCheckOptions = {
  /** HMAC secret that signs challenges. Every API replica must share it. */
  secret: string;
  cost?: number;
  counter?: [number, number];
  ttlSeconds?: number;
};

export type HumanCheck = {
  /** `GET /api/altcha/challenge`: a fresh signed challenge. */
  challenge: RequestHandler;
  /** Refuses a request without a valid, unused solution in the `X-Altcha` header. */
  verify: RequestHandler;
};

function forbidden(res: Parameters<RequestHandler>[1], code: string, message: string) {
  res.status(403).json({ ok: false, error: { code, message } });
}

/**
 * Lets a request through only when a browser says it came from this site: `Sec-Fetch-Site:
 * same-origin` (the proxied /api calls) or an `Origin` in WEB_ORIGIN (a page on another origin
 * calling the API directly, as in local development).
 */
export function sameOriginOnly(webOrigins: string[]): RequestHandler {
  const allowed = new Set(webOrigins);
  return (req, res, next) => {
    const site = req.get("sec-fetch-site");
    const origin = req.get("origin");
    if (site === "same-origin" || (origin !== undefined && allowed.has(origin))) {
      next();
      return;
    }
    tutorTrace("human_check.rejected", { path: req.path, reason: "origin", site: site ?? null });
    forbidden(res, "forbidden_origin", "Use this feature from the site itself.");
  };
}

/** The `{ challenge, solution }` the page sends, base64-encoded JSON as ALTCHA's widget sends it. */
function readPayload(raw: string | undefined): { challenge: Challenge; solution: Solution } | null {
  if (!raw || raw.length > 4096) return null;
  try {
    const data: unknown = JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    const { challenge, solution } = data as Record<string, unknown>;
    if (!challenge || typeof challenge !== "object" || !solution || typeof solution !== "object") return null;
    const parameters = (challenge as Record<string, unknown>).parameters;
    if (!parameters || typeof parameters !== "object") return null;
    if ((parameters as Record<string, unknown>).algorithm !== ALGORITHM) return null;
    return { challenge: challenge as Challenge, solution: solution as Solution };
  } catch {
    return null;
  }
}

export function createHumanCheck(options: HumanCheckOptions): HumanCheck {
  const { secret } = options;
  const cost = options.cost ?? DEFAULT_ALTCHA_COST;
  const [counterMin, counterMax] = options.counter ?? DEFAULT_ALTCHA_COUNTER;
  const ttlSeconds = options.ttlSeconds ?? DEFAULT_ALTCHA_TTL_SECONDS;
  const keySecret = deriveHmacKeySecret(secret);
  const used = new CappedMap<string, boolean>({ maxSize: USED_CHALLENGE_CAP });

  const challenge: RequestHandler = async (_req, res, next) => {
    try {
      const created = await createChallenge({
        algorithm: ALGORITHM,
        cost,
        counter: randomInt(counterMax, counterMin),
        deriveKey,
        expiresAt: Math.floor(Date.now() / 1000) + ttlSeconds,
        hmacSignatureSecret: secret,
        hmacKeySignatureSecret: await keySecret,
      });
      res.set("Cache-Control", "no-store").json(created);
    } catch (err) {
      next(err);
    }
  };

  const verify: RequestHandler = async (req, res, next) => {
    const payload = readPayload(req.get(ALTCHA_HEADER));
    let reason = "missing";
    if (payload) {
      try {
        const result = await verifySolution({
          challenge: payload.challenge,
          solution: payload.solution,
          deriveKey,
          hmacSignatureSecret: secret,
          hmacKeySignatureSecret: await keySecret,
        });
        if (result.verified) {
          // The nonce is covered by the signature, so it names this challenge; each is good once.
          if (used.setIfAbsent(payload.challenge.parameters.nonce, true)) {
            next();
            return;
          }
          reason = "replayed";
        } else {
          reason = result.expired ? "expired" : "invalid";
        }
      } catch {
        reason = "invalid";
      }
    }
    tutorTrace("human_check.rejected", { path: req.path, reason });
    forbidden(res, "human_check_failed", "Could not confirm this request came from the site. Try again.");
  };

  return { challenge, verify };
}

/**
 * ALTCHA_HMAC_SECRET signs challenges. Unset, each process makes its own at startup: fine for one
 * replica, but with several, a challenge from one fails on another, so set it there.
 */
export function readAltchaSecret(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.ALTCHA_HMAC_SECRET?.trim();
  if (configured) return configured;
  tutorTrace("human_check.ephemeral_secret", {
    hint: "Set ALTCHA_HMAC_SECRET on api when running more than one replica.",
  });
  return randomBytes(32).toString("hex");
}

/** On unless HUMAN_CHECK=off (for local scripts that call the API without a browser). */
export function humanCheckEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.HUMAN_CHECK?.trim().toLowerCase() !== "off";
}
