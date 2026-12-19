import { Router, type RequestHandler } from "express";

/**
 * Forwards the dictionary routes to the Rust service (`apps/api-rs`) when DICTIONARY_API_URL is set.
 * Unset, Express answers them itself, so rolling back is removing the variable.
 *
 * Express stays the front door: its CORS rule and rate limit run before this router, and the
 * client address it trusts goes on as the only X-Forwarded-For entry, so the Rust limiter (if it is
 * left on) counts the same client. If the Rust service cannot be reached or does not answer within
 * DICTIONARY_API_TIMEOUT_MS, the request falls through to the TypeScript handlers.
 */

/** The dictionary routes the Rust service answers, under `/api`. `/health` stays in Express. */
export const DICTIONARY_PATHS = ["/paradigm", "/words", "/words/:key", "/search", "/lookup", "/word-of-the-day"];

const DEFAULT_TIMEOUT_MS = 10_000;

/** Response headers copied from the Rust service; CORS and caching validators come from Express. */
const FORWARDED_RESPONSE_HEADERS = ["content-type", "cache-control"];

/** DICTIONARY_API_URL as a base URL, or null when unset. A bare host gets `http://` (Railway private networking). */
export function dictionaryApiUrl(env: NodeJS.ProcessEnv = process.env): URL | null {
  const raw = env.DICTIONARY_API_URL?.trim();
  if (!raw) return null;
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `http://${raw}`;
  try {
    return new URL(withScheme);
  } catch {
    dictionaryProxyLog("dictionary_proxy.bad_url", { value: raw });
    return null;
  }
}

export function readDictionaryTimeoutMs(env: NodeJS.ProcessEnv = process.env): number {
  const parsed = Number(env.DICTIONARY_API_TIMEOUT_MS?.trim());
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_TIMEOUT_MS;
}

export function dictionaryProxyLog(event: string, fields: Record<string, unknown> = {}) {
  console.error(JSON.stringify({ ts: new Date().toISOString(), component: "dictionary-proxy", event, ...fields }));
}

/** The code and message of the error behind a `fetch failed`, or undefined when there is none. */
export function errorCause(err: unknown): string | undefined {
  const cause = err instanceof Error ? err.cause : undefined;
  if (cause === undefined || cause === null) return undefined;
  if (!(cause instanceof Error)) return String(cause);
  const code = (cause as { code?: unknown }).code;
  return typeof code === "string" ? `${code}: ${cause.message}` : `${cause.name}: ${cause.message}`;
}

export function dictionaryProxy(upstream: URL, timeoutMs = readDictionaryTimeoutMs()): Router {
  const forward: RequestHandler = async (req, res, next) => {
    // originalUrl keeps the path and query string exactly as the client sent them.
    const target = new URL(req.originalUrl, upstream);
    const headers: Record<string, string> = { accept: "application/json" };
    if (req.ip) headers["x-forwarded-for"] = req.ip;
    let upstreamRes: Response;
    let body: Buffer;
    try {
      upstreamRes = await fetch(target, {
        method: req.method,
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });
      body = Buffer.from(await upstreamRes.arrayBuffer());
    } catch (err) {
      dictionaryProxyLog("dictionary_proxy.failed", {
        method: req.method,
        path: req.path,
        upstream: upstream.origin,
        error: err instanceof Error ? `${err.name}: ${err.message}` : String(err),
        // fetch hides the reason (ENOTFOUND, ECONNREFUSED, a timeout) in `cause`.
        cause: errorCause(err),
      });
      next();
      return;
    }
    res.status(upstreamRes.status);
    for (const name of FORWARDED_RESPONSE_HEADERS) {
      const value = upstreamRes.headers.get(name);
      if (value === null) continue;
      // Same header Express's res.json() sends; JSON is UTF-8 either way.
      res.setHeader(
        name,
        name === "content-type" && value === "application/json" ? "application/json; charset=utf-8" : value,
      );
    }
    res.send(body);
  };

  const router = Router();
  router.get(DICTIONARY_PATHS, forward);
  return router;
}
