/** Same-origin /api reverse proxy to the upstream tutor API (server-side only). */
import { promisify } from "node:util";
import { gzip } from "node:zlib";
import { acceptedEncodings } from "./accepted-encodings.mjs";

const gzipAsync = promisify(gzip);

/** Smaller bodies fit in one packet either way, so compressing them saves the reader nothing. */
const MIN_COMPRESS_BYTES = 1024;

const DEFAULT_PROXY_TIMEOUT_MS = 300_000;

export function readProxyTimeoutMs(env = process.env) {
  const raw = env.API_PROXY_TIMEOUT_MS?.trim() ?? env.REQUEST_TIMEOUT_MS?.trim();
  if (!raw) return DEFAULT_PROXY_TIMEOUT_MS;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 60_000) return DEFAULT_PROXY_TIMEOUT_MS;
  return Math.min(parsed, 600_000);
}

export function tutorWebTrace(event, fields = {}) {
  console.error(
    JSON.stringify({
      ts: new Date().toISOString(),
      component: "tutor-web",
      event,
      ...fields,
    }),
  );
}

function hopByHopHeader(name) {
  const lower = name.toLowerCase();
  return (
    lower === "connection" ||
    lower === "keep-alive" ||
    lower === "proxy-authenticate" ||
    lower === "proxy-authorization" ||
    lower === "te" ||
    lower === "trailers" ||
    lower === "transfer-encoding" ||
    lower === "upgrade"
  );
}

/** fetch() decompresses gzip/br bodies; do not forward encoding or compressed lengths. */
function strippedProxiedResponseHeader(name) {
  const lower = name.toLowerCase();
  return lower === "content-encoding" || lower === "content-length";
}

/** Whether to gzip an API answer: long JSON (a word page can be 50 kB), for a client that accepts it. */
function shouldCompress(req, type, payload) {
  return (
    payload.length >= MIN_COMPRESS_BYTES &&
    /^application\/json\b/i.test(type ?? "") &&
    acceptedEncodings(req.headers["accept-encoding"]).has("gzip")
  );
}

/** Largest body forwarded to the API; matches express.json()'s default limit there. */
export const MAX_PROXY_BODY_BYTES = 100 * 1024;
/** Client error reports are a few short strings; `detail` is cut to 2000 characters when logged. */
export const MAX_CLIENT_REPORT_BYTES = 8 * 1024;

/**
 * Reverse proxies in front of this server that append to X-Forwarded-For (Railway's edge is one).
 * Same meaning as Express `trust proxy <n>`; set WEB_TRUSTED_PROXY_HOPS if the hop count differs.
 */
export function readTrustedProxyHops(env = process.env) {
  const parsed = Number(env.WEB_TRUSTED_PROXY_HOPS?.trim());
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : 1;
}

/**
 * The client address as seen by the nearest untrusted hop. The leftmost X-Forwarded-For entries
 * are whatever the browser sent, so they are never used: only entries appended by trusted proxies
 * count, read from the right, the way Express resolves `req.ip`.
 */
export function clientIp(req, trustedHops = readTrustedProxyHops()) {
  const header = req.headers["x-forwarded-for"];
  const raw = Array.isArray(header) ? header.join(",") : (header ?? "");
  const forwarded = raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  // Nearest first: the socket peer, then each X-Forwarded-For entry from the right.
  const chain = [req.socket?.remoteAddress ?? "", ...forwarded.reverse()];
  return chain[Math.min(trustedHops, chain.length - 1)];
}

export class BodyTooLargeError extends Error {
  constructor(limit) {
    super(`Request body exceeds ${limit} bytes.`);
    this.name = "BodyTooLargeError";
  }
}

/** Reads a request body, failing as soon as it passes `maxBytes` instead of buffering it all. */
export async function readLimitedBody(req, maxBytes) {
  const declared = Number(req.headers["content-length"]);
  if (Number.isFinite(declared) && declared > maxBytes) throw new BodyTooLargeError(maxBytes);
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw new BodyTooLargeError(maxBytes);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function sendTooLarge(res, maxBytes) {
  // Close the connection so a client still uploading cannot keep streaming into this socket.
  res.writeHead(413, { "Content-Type": "application/json; charset=utf-8", Connection: "close" });
  res.end(
    JSON.stringify({
      ok: false,
      error: { code: "payload_too_large", message: `Request body must be at most ${maxBytes} bytes.` },
    }),
  );
}

/**
 * The upstream URL for a request, or null when it would leave /api on the upstream origin.
 * isApiPath() sees the raw path, so "/api/../health" and "/api/%2e%2e/health" pass it, but URL
 * resolution turns both into "/health". Checking the resolved URL keeps the proxy inside /api.
 */
export function buildUpstreamUrl(upstreamBase, reqUrl) {
  const base = new URL(upstreamBase);
  const url = new URL(reqUrl ?? "/", base);
  if (url.origin !== base.origin || !isApiPath(url.pathname)) return null;
  return url;
}

/**
 * @param {import("node:http").IncomingMessage} req
 * @param {import("node:http").ServerResponse} res
 * @param {{ upstreamBase: string, timeoutMs: number }} options
 */
export async function handleApiProxy(req, res, { upstreamBase, timeoutMs }) {
  const started = Date.now();
  const path = (req.url ?? "/").split("?")[0] || "/";
  const query = (req.url ?? "").includes("?") ? (req.url ?? "").slice((req.url ?? "").indexOf("?")) : "";
  const upstream = buildUpstreamUrl(upstreamBase, `${path}${query}`);
  const origin = typeof req.headers.origin === "string" ? req.headers.origin : null;

  if (!upstream) {
    tutorWebTrace("proxy.rejected", { method: req.method, path, origin, reason: "path_outside_api" });
    res.writeHead(400, { "Content-Type": "application/json; charset=utf-8", Connection: "close" });
    res.end(JSON.stringify({ ok: false, error: { code: "invalid_path", message: "Invalid API path." } }));
    return;
  }

  tutorWebTrace("proxy.in", { method: req.method, path, origin, upstream: upstream.toString() });

  let body;
  try {
    body = await readLimitedBody(req, MAX_PROXY_BODY_BYTES);
  } catch (err) {
    if (!(err instanceof BodyTooLargeError)) throw err;
    tutorWebTrace("proxy.rejected", { method: req.method, path, origin, reason: "body_too_large" });
    sendTooLarge(res, MAX_PROXY_BODY_BYTES);
    return;
  }

  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value === undefined || hopByHopHeader(name)) continue;
    const lower = name.toLowerCase();
    // The client's own X-Forwarded-For is never passed on; the trusted client IP is set below.
    if (lower === "host" || lower === "x-forwarded-for") continue;
    if (Array.isArray(value)) {
      for (const item of value) headers.append(name, item);
    } else {
      headers.set(name, value);
    }
  }
  const ip = clientIp(req);
  if (ip) {
    headers.set("x-forwarded-for", ip);
  }
  headers.set("x-forwarded-proto", "https");
  // fetch() adds "Cache-Control: no-cache" to a request with a validator, which makes the API send
  // the whole answer again. Naming a value keeps that out, so an unchanged answer comes back as a 304.
  if (headers.has("if-none-match") && !headers.has("cache-control")) headers.set("cache-control", "max-age=0");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const upstreamRes = await fetch(upstream, {
      method: req.method,
      headers,
      body: body.length > 0 ? body : undefined,
      signal: controller.signal,
    });

    const answer = Buffer.from(await upstreamRes.arrayBuffer());
    const compress = shouldCompress(req, upstreamRes.headers.get("content-type"), answer);
    const payload = compress ? await gzipAsync(answer) : answer;

    res.statusCode = upstreamRes.status;
    upstreamRes.headers.forEach((value, name) => {
      if (hopByHopHeader(name) || strippedProxiedResponseHeader(name)) return;
      res.setHeader(name, value);
    });
    const notModified = upstreamRes.status === 304;
    if (notModified || answer.length >= MIN_COMPRESS_BYTES) res.appendHeader("Vary", "Accept-Encoding");
    if (compress) res.setHeader("Content-Encoding", "gzip");
    // A 304 has no body; a length of 0 would describe the browser's stored copy wrongly.
    if (!notModified) res.setHeader("Content-Length", String(payload.length));
    res.end(payload);

    tutorWebTrace("proxy.out", {
      method: req.method,
      path,
      origin,
      status: upstreamRes.status,
      durationMs: Date.now() - started,
      bytes: payload.length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const timedOut = err instanceof Error && err.name === "AbortError";
    tutorWebTrace("proxy.failed", {
      method: req.method,
      path,
      origin,
      upstream: upstream.toString(),
      durationMs: Date.now() - started,
      timedOut,
      error: message,
    });
    if (!res.headersSent) {
      res.writeHead(502, { "Content-Type": "application/json; charset=utf-8" });
      res.end(
        JSON.stringify({
          ok: false,
          error: {
            code: "upstream_unreachable",
            message: timedOut ? "Upstream tutor API timed out." : "Upstream tutor API unreachable.",
          },
        }),
      );
    }
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Browser-reported fetch failures (logged on the web service for Railway).
 * @param {import("node:http").IncomingMessage} req
 * @param {import("node:http").ServerResponse} res
 */
export async function handleClientReport(req, res) {
  let raw;
  try {
    raw = await readLimitedBody(req, MAX_CLIENT_REPORT_BYTES);
  } catch (err) {
    if (!(err instanceof BodyTooLargeError)) throw err;
    sendTooLarge(res, MAX_CLIENT_REPORT_BYTES);
    return;
  }
  let data = null;
  try {
    data = JSON.parse(raw.toString("utf8") || "{}");
    // `null`, numbers, and arrays parse fine but are not reports; `data.kind` on null would throw.
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new TypeError("not an object");
  } catch {
    res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ ok: false }));
    return;
  }

  tutorWebTrace("client.report", {
    kind: typeof data.kind === "string" ? data.kind : "unknown",
    path: typeof data.path === "string" ? data.path : null,
    pageOrigin: typeof data.pageOrigin === "string" ? data.pageOrigin : null,
    apiBase: typeof data.apiBase === "string" ? data.apiBase : null,
    detail: typeof data.detail === "string" ? data.detail.slice(0, 2000) : null,
  });

  res.writeHead(204);
  res.end();
}

export function isApiPath(pathname) {
  return pathname === "/api" || pathname.startsWith("/api/");
}
