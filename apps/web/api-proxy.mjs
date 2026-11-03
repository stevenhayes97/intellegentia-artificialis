/** Same-origin /api reverse proxy to the upstream tutor API (server-side only). */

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

function clientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.socket?.remoteAddress ?? "";
}

function buildUpstreamUrl(upstreamBase, reqUrl) {
  const url = new URL(reqUrl ?? "/", upstreamBase);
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

  tutorWebTrace("proxy.in", { method: req.method, path, origin, upstream: upstream.toString() });

  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const body = Buffer.concat(chunks);

  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value === undefined || hopByHopHeader(name)) continue;
    if (name.toLowerCase() === "host") continue;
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

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const upstreamRes = await fetch(upstream, {
      method: req.method,
      headers,
      body: body.length > 0 ? body : undefined,
      signal: controller.signal,
    });

    const payload = Buffer.from(await upstreamRes.arrayBuffer());

    res.statusCode = upstreamRes.status;
    upstreamRes.headers.forEach((value, name) => {
      if (hopByHopHeader(name) || strippedProxiedResponseHeader(name)) return;
      res.setHeader(name, value);
    });
    res.setHeader("Content-Length", String(payload.length));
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
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  let data = null;
  try {
    data = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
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
