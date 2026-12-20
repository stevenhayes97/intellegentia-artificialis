import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { handleApiProxy, handleClientReport, isApiPath, readProxyTimeoutMs } from "./api-proxy.mjs";
import { readDeployInfo } from "./deploy-info.ts";
import { CLIENT_REPORT_PATH } from "./client-report-path.mjs";

const here = dirname(fileURLToPath(import.meta.url));

const TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
};

/**
 * Sent on every response. The page loads only same-origin resources: its own scripts (/config.js
 * and the Vite bundle), self-hosted fonts, and /api calls. No third-party host is allowed, so no
 * analytics, tracker, or CDN can load. Styles allow 'unsafe-inline' for Svelte style attributes;
 * images and fonts allow data: because Vite inlines small assets that way. Proxied /api responses keep these unless the API sends its own.
 */
export const SECURITY_HEADERS = {
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; "),
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": "max-age=31536000",
};

export function apiUrlFrom(value) {
  const raw = (value ?? "").trim().replace(/\/+$/, "") || "http://localhost:3000";
  if (/^https?:\/\//i.test(raw)) return raw;
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(raw);
  return `${local ? "http" : "https"}://${raw}`;
}

function insideRoot(root, file) {
  const resolved = resolve(file);
  return resolved === root || resolved.startsWith(root + sep);
}

async function resolveStatic(root, urlPath) {
  let pathname = urlPath;
  if (pathname === "/") pathname = "/index.html";
  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  const file = resolve(root, `.${decoded.startsWith("/") ? decoded : `/${decoded}`}`);
  if (!insideRoot(root, file)) return null;
  try {
    const info = await stat(file);
    if (!info.isFile()) return null;
    return { file, info };
  } catch {
    return null;
  }
}

/**
 * Vite puts a content hash in every file name under /assets/, so a changed file gets a new URL and
 * browsers can keep these for a year without asking again. Everything else (index.html above all)
 * must be checked on each load so a deploy is picked up. This looks at the resolved file, not the
 * request path, so a URL such as /assets/../index.html cannot get the page cached for a year.
 */
export function cacheControlFor(root, file) {
  return file.startsWith(join(root, "assets") + sep) ? "public, max-age=31536000, immutable" : "no-cache";
}

/** A weak validator from size and modification time (and encoding), so a revalidating browser can get a 304. */
function etagFor(info, encoding) {
  const suffix = encoding ? `-${encoding}` : "";
  return `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}${suffix}"`;
}

/** Text types the build writes .br and .gz copies of (see precompressPlugin in vite.config.ts). */
const COMPRESSIBLE = new Set([".js", ".css", ".html", ".svg", ".json", ".txt"]);
const ENCODINGS = [
  ["br", ".br"],
  ["gzip", ".gz"],
];

/** Codings the client accepts, from Accept-Encoding; a q of 0 means refused. */
export function acceptedEncodings(header) {
  const accepted = new Set();
  for (const part of (header ?? "").split(",")) {
    const [rawName, ...params] = part.toLowerCase().split(";");
    const name = rawName.trim();
    if (!name) continue;
    const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
    if (q && !(Number(q.slice(2)) > 0)) continue;
    accepted.add(name);
  }
  return accepted;
}

/** The precompressed copy to send instead of the file, if the build made one the client accepts. */
async function compressedCopy(req, file) {
  if (!COMPRESSIBLE.has(extname(file))) return null;
  const accepted = acceptedEncodings(req.headers["accept-encoding"]);
  for (const [encoding, suffix] of ENCODINGS) {
    if (!accepted.has(encoding)) continue;
    try {
      const info = await stat(file + suffix);
      if (info.isFile()) return { encoding, file: file + suffix, info };
    } catch {
      // No copy (small file, or a build without them): try the next coding, then the plain file.
    }
  }
  return null;
}

function isNotModified(req, etag, info) {
  const ifNoneMatch = req.headers["if-none-match"];
  if (ifNoneMatch) return ifNoneMatch.split(",").some((tag) => tag.trim() === etag || tag.trim() === "*");
  const since = Date.parse(req.headers["if-modified-since"] ?? "");
  return !Number.isNaN(since) && Math.floor(info.mtimeMs / 1000) * 1000 <= since;
}

async function sendFile(req, res, root, found) {
  const method = req.method;
  const type = TYPES[extname(found.file)] ?? "application/octet-stream";
  const copy = await compressedCopy(req, found.file);
  const { file, info } = copy ?? found;
  const etag = etagFor(info, copy?.encoding);
  const headers = {
    "Content-Type": type,
    "Cache-Control": cacheControlFor(root, found.file),
    ETag: etag,
    "Last-Modified": info.mtime.toUTCString(),
  };
  if (COMPRESSIBLE.has(extname(found.file))) headers.Vary = "Accept-Encoding";
  if (copy) headers["Content-Encoding"] = copy.encoding;
  if (isNotModified(req, etag, info)) {
    delete headers["Content-Type"];
    delete headers["Content-Encoding"];
    res.writeHead(304, headers);
    res.end();
    return;
  }
  if (method === "HEAD") {
    res.writeHead(200, headers);
    res.end();
    return;
  }
  // A read stream with no "error" listener throws on failure (file removed or unreadable after
  // stat), which would crash the server. Send the headers only once the file is open.
  const stream = createReadStream(file);
  stream.once("open", () => {
    res.writeHead(200, headers);
    stream.pipe(res);
  });
  stream.once("error", (err) => {
    console.error(JSON.stringify({ component: "tutor-web", event: "static.read_failed", error: String(err) }));
    if (!res.headersSent) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Internal error");
    } else {
      res.destroy();
    }
  });
}

/** Time a client has to send its headers, then its whole request, so slow uploads cannot hold sockets. */
export const HEADERS_TIMEOUT_MS = 20_000;
export const REQUEST_TIMEOUT_MS = 30_000;

export function createWebServer({ distDir, apiUrl, proxyTimeoutMs = readProxyTimeoutMs() }) {
  const root = resolve(distDir);
  const upstreamBase = typeof apiUrl === "string" && /^https?:\/\//i.test(apiUrl) ? apiUrl : apiUrlFrom(apiUrl);

  const server = createServer(async (req, res) => {
    try {
      await handleRequest(req, res);
    } catch (err) {
      // An async handler that throws would otherwise be an unhandled rejection, which exits Node.
      console.error(JSON.stringify({ component: "tutor-web", event: "request.failed", error: String(err) }));
      if (!res.headersSent) {
        res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Internal error");
      } else {
        res.destroy();
      }
    }
  });

  async function handleRequest(req, res) {
    const path = (req.url ?? "/").split("?")[0] || "/";
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);

    if (path === "/health") {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (path === "/deploy-info" && (req.method === "GET" || req.method === "HEAD")) {
      const info = await readDeployInfo(root);
      const body = JSON.stringify(info);
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      if (req.method === "HEAD") {
        res.end();
        return;
      }
      res.end(body);
      return;
    }

    if (path === "/config.js") {
      res.writeHead(200, {
        "Content-Type": "text/javascript; charset=utf-8",
        "Cache-Control": "no-store",
      });
      // Same-origin /api calls; server.mjs proxies to the upstream API_URL.
      res.end(`window.API_URL = "";\n`);
      return;
    }

    if (path === CLIENT_REPORT_PATH && req.method === "POST") {
      await handleClientReport(req, res);
      return;
    }

    if (isApiPath(path)) {
      await handleApiProxy(req, res, { upstreamBase, timeoutMs: proxyTimeoutMs });
      return;
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8", Allow: "GET, HEAD" });
      res.end("Method not allowed");
      return;
    }

    const found = await resolveStatic(root, path);
    if (found) {
      await sendFile(req, res, root, found);
      return;
    }

    if (!extname(path)) {
      const index = join(root, "index.html");
      try {
        const info = await stat(index);
        if (info.isFile()) {
          await sendFile(req, res, root, { file: index, info });
          return;
        }
      } catch {
        // Fall through to 404 when the Vite build is missing.
      }
    }

    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  }

  // These bound receiving the request only. Proxied API calls may still take up to
  // proxyTimeoutMs to answer, because the response is not covered by either timeout.
  server.headersTimeout = HEADERS_TIMEOUT_MS;
  server.requestTimeout = REQUEST_TIMEOUT_MS;
  return server;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const distDir = process.env.DIST_DIR || join(here, "dist");
  const apiUrl = apiUrlFrom(process.env.API_URL);
  const port = Number(process.env.PORT) || 5173;
  const server = createWebServer({ distDir, apiUrl });

  server.listen(port, () => {
    console.log(`web listening on http://localhost:${port}`);
    console.log(`API_URL=${apiUrl}`);
  });
}
