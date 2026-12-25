import assert from "node:assert/strict";
import { once } from "node:events";
import { gunzipSync, gzipSync } from "node:zlib";
import { createServer, request } from "node:http";
import { after, before, describe, it } from "node:test";
import {
  buildUpstreamUrl,
  clientIp,
  MAX_CLIENT_REPORT_BYTES,
  MAX_PROXY_BODY_BYTES,
  readTrustedProxyHops,
} from "./api-proxy.mjs";
import { createWebServer } from "./server.mjs";

const LONG_WORD = JSON.stringify({ ok: true, senses: Array(200).fill("bŏnus, a, um, adj.") });

/** A GET whose body is left as sent, so the test sees the compressed bytes (fetch would unpack them). */
async function rawGet(url, headers) {
  const req = request(url, { headers });
  req.end();
  const [res] = await once(req, "response");
  const chunks = [];
  for await (const chunk of res) chunks.push(chunk);
  return { status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) };
}

describe("web /api proxy", () => {
  let upstream;
  let upstreamBase;
  let web;
  let webBase;

  before(async () => {
    upstream = createServer((req, res) => {
      if (req.url === "/api/generate" && req.method === "POST") {
        let body = "";
        req.on("data", (chunk) => {
          body += chunk;
        });
        req.on("end", () => {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              ok: true,
              workflow: "generate",
              received: JSON.parse(body),
              forwardedFor: req.headers["x-forwarded-for"] ?? null,
              fetchSite: req.headers["sec-fetch-site"] ?? null,
              origin: req.headers.origin ?? null,
              altcha: req.headers["x-altcha"] ?? null,
            }),
          );
        });
        return;
      }
      if (req.url === "/api/grade" && req.method === "POST") {
        req.on("data", () => {});
        req.on("end", () => {
          const json = JSON.stringify({
            ok: true,
            workflow: "grade",
            score: 8,
            verdict: "mostly_correct",
            correctedTranslation: "",
            feedback: "Good work.",
            nuanceNotes: [],
            errors: [],
            motto: null,
          });
          const compressed = gzipSync(Buffer.from(json, "utf8"));
          res.writeHead(200, {
            "Content-Type": "application/json",
            "Content-Encoding": "gzip",
            "Content-Length": String(compressed.length),
          });
          res.end(compressed);
        });
        return;
      }
      if (req.url === "/api/words/bonus" || req.url === "/api/words/photo") {
        const type = req.url.endsWith("photo") ? "image/jpeg" : "application/json; charset=utf-8";
        // As Express decides it: a matching validator, unless the request says no-cache.
        const fresh =
          req.headers["if-none-match"] === 'W/"abc"' && !/no-cache/.test(req.headers["cache-control"] ?? "");
        res.writeHead(fresh ? 304 : 200, { "Content-Type": type, ETag: 'W/"abc"', Vary: "Origin" });
        if (fresh) {
          res.end();
          return;
        }
        res.end(LONG_WORD);
        return;
      }
      res.writeHead(404);
      res.end("missing");
    });
    upstream.listen(0, "127.0.0.1");
    await once(upstream, "listening");
    const upstreamPort = upstream.address().port;
    upstreamBase = `http://127.0.0.1:${upstreamPort}`;

    web = createWebServer({ distDir: process.cwd(), apiUrl: upstreamBase, proxyTimeoutMs: 5000 });
    web.listen(0, "127.0.0.1");
    await once(web, "listening");
    webBase = `http://127.0.0.1:${web.address().port}`;
  });

  after(async () => {
    web.close();
    await once(web, "close");
    upstream.close();
    await once(upstream, "close");
  });

  // Checks that the web server forwards POST /api/generate to the API with the request body and an X-Forwarded-For header.
  // In production the browser only talks to the web server, so every tutor request depends on this proxy.
  it("forwards POST /api/generate to the upstream API_URL", async () => {
    const res = await fetch(`${webBase}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ direction: "en-la", difficulty: "beginner" }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.workflow, "generate");
    assert.equal(body.received.direction, "en-la");
    assert.ok(body.forwardedFor);
  });

  // Checks that the headers the API's human check reads reach it unchanged through the proxy.
  // The API refuses tutor calls without Sec-Fetch-Site or Origin and the X-Altcha proof, so dropping any would break the tutor.
  it("forwards the fetch metadata, Origin and proof-of-work headers", async () => {
    const res = await fetch(`${webBase}/api/generate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Sec-Fetch-Site": "same-origin",
        Origin: "https://site.example",
        "X-Altcha": "c29sdmVk",
      },
      body: JSON.stringify({ direction: "en-la" }),
    });
    const body = await res.json();
    assert.equal(body.fetchSite, "same-origin");
    assert.equal(body.origin, "https://site.example");
    assert.equal(body.altcha, "c29sdmVk");
  });

  // Checks that a long JSON answer is gzipped for a browser that accepts it, with headers that match the bytes sent.
  // Word pages run to 50 kB of text, which is slow on a phone; wrong headers would make them unreadable.
  it("gzips long JSON answers for clients that accept gzip", async () => {
    const { headers, body } = await rawGet(`${webBase}/api/words/bonus`, { "Accept-Encoding": "gzip, deflate, br" });
    assert.equal(headers["content-encoding"], "gzip");
    assert.equal(headers["content-length"], String(body.length));
    assert.equal(headers.vary, "Origin, Accept-Encoding");
    assert.equal(headers.etag, 'W/"abc"');
    assert.ok(body.length < Buffer.byteLength(LONG_WORD) / 2);
    assert.equal(gunzipSync(body).toString("utf8"), LONG_WORD);
  });

  // Checks that a browser holding the current answer gets a 304 with no body, and the whole answer once it is out of date.
  // The proxy used to lose the 304 and send every word page again in full on each visit.
  it("passes on a 304 when the browser's copy is current", async () => {
    const url = `${webBase}/api/words/bonus`;
    const current = await rawGet(url, { "Accept-Encoding": "gzip", "If-None-Match": 'W/"abc"' });
    assert.equal(current.status, 304);
    assert.equal(current.body.length, 0);
    assert.equal(current.headers["content-length"], undefined);
    assert.equal(current.headers["content-encoding"], undefined);
    assert.equal(current.headers.etag, 'W/"abc"');
    assert.equal(current.headers.vary, "Origin, Accept-Encoding");

    const outdated = await rawGet(url, { "Accept-Encoding": "gzip", "If-None-Match": 'W/"old"' });
    assert.equal(outdated.status, 200);
    assert.equal(gunzipSync(outdated.body).toString("utf8"), LONG_WORD);
  });

  // Checks that a forced reload still gets the whole answer.
  // The browser then sends no-cache itself, and the proxy must not weaken that.
  it("sends the whole answer on a forced reload", async () => {
    const { status } = await rawGet(`${webBase}/api/words/bonus`, {
      "If-None-Match": 'W/"abc"',
      "Cache-Control": "no-cache",
    });
    assert.equal(status, 200);
  });

  // Checks that clients that refuse gzip, and answers that are not JSON, get the bytes unchanged.
  // A client that cannot unpack gzip would show garbage, and compressing other types gains nothing.
  it("sends plain bytes when gzip is refused or the answer is not JSON", async () => {
    for (const [path, encoding] of [
      ["/api/words/bonus", "gzip;q=0"],
      ["/api/words/bonus", "identity"],
      ["/api/words/photo", "gzip"],
    ]) {
      const { headers, body } = await rawGet(`${webBase}${path}`, { "Accept-Encoding": encoding });
      assert.equal(headers["content-encoding"], undefined);
      assert.equal(body.toString("utf8"), LONG_WORD);
    }
  });

  // Checks that a gzip-compressed grade response reaches the browser readable, without a gzip Content-Encoding header that no longer matches the body.
  // A mismatched header made browsers fail to read grades, which showed up as protocol errors on some devices.
  it("forwards gzip-compressed POST /api/grade without Content-Encoding mismatch", async () => {
    const res = await fetch(`${webBase}/api/grade`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ direction: "en-la", sourceText: "Hello", studentTranslation: "Salve" }),
    });
    assert.equal(res.status, 200);
    assert.notEqual(res.headers.get("content-encoding"), "gzip");
    const body = await res.json();
    assert.equal(body.workflow, "grade");
    assert.equal(body.score, 8);
  });

  // Checks that a client error report is accepted with 204 and not forwarded to the API.
  // The browser reports network failures here so they reach the logs even when the API itself is unreachable.
  it("accepts client error reports without proxying", async () => {
    const res = await fetch(`${webBase}/api/client-report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "fetch_failed", path: "/api/generate", detail: "ERR_HTTP2_PROTOCOL_ERROR" }),
    });
    assert.equal(res.status, 204);
  });

  // Checks that only the client IP appended by the trusted proxy is forwarded, not one the browser added.
  // The API rate limits by IP, and a browser could otherwise pick any IP to dodge the limits.
  it("forwards only the proxy-appended client IP, not one the browser made up", async () => {
    // Railway's edge appends the real client last; anything to its left came from the browser.
    const res = await fetch(`${webBase}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.99, 198.51.100.7" },
      body: JSON.stringify({ direction: "en-la" }),
    });
    const body = await res.json();
    assert.equal(body.forwardedFor, "198.51.100.7");
  });

  // Checks that an API request body over the size limit gets 413 payload_too_large and is not forwarded.
  // Huge bodies would waste memory and bandwidth on both servers.
  it("rejects an API body over the limit with 413 without proxying it", async () => {
    const res = await fetch(`${webBase}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "x".repeat(MAX_PROXY_BODY_BYTES + 1),
    });
    assert.equal(res.status, 413);
    const body = await res.json();
    assert.equal(body.error.code, "payload_too_large");
  });

  // Checks that an oversized client report gets 413.
  // Error reports have their own smaller limit so they cannot be used to flood the logs.
  it("rejects an oversized client report with 413", async () => {
    const res = await fetch(`${webBase}/api/client-report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "x", detail: "y".repeat(MAX_CLIENT_REPORT_BYTES) }),
    });
    assert.equal(res.status, 413);
    await res.text();
  });

  // Checks that paths that resolve outside /api through .. or encoded dots get 400 invalid_path and are not forwarded.
  // Path tricks could otherwise reach internal routes on the API that the proxy is not meant to expose.
  it("answers 400 to a path that resolves outside /api, without proxying it", async () => {
    // fetch() and request(url) would normalize "..", so pass the raw path.
    const { hostname, port } = new URL(webBase);
    for (const path of ["/api/../health", "/api/%2e%2e/health", "/api/words/../../health"]) {
      const res = await new Promise((resolve, reject) => {
        const req = request({ hostname, port, path, method: "GET" }, resolve);
        req.on("error", reject);
        req.end();
      });
      let raw = "";
      for await (const chunk of res) raw += chunk;
      assert.equal(res.statusCode, 400, path);
      assert.equal(JSON.parse(raw).error.code, "invalid_path");
    }
  });

  // Checks that a client report that is valid JSON but not an object (null, 42, []) gets 400 and the server keeps running.
  // Unexpected JSON once crashed the handler, which would take the whole website down.
  it("answers 400 to a client report that is JSON but not an object, and stays up", async () => {
    for (const payload of ["null", "42", "[]"]) {
      const res = await fetch(`${webBase}/api/client-report`, { method: "POST", body: payload });
      assert.equal(res.status, 400, payload);
      await res.text();
    }
    const health = await fetch(`${webBase}/health`);
    assert.equal(health.status, 200);
    await health.text();
  });
});

describe("clientIp", () => {
  const req = (xff, remoteAddress = "10.0.0.2") => ({
    headers: xff === undefined ? {} : { "x-forwarded-for": xff },
    socket: { remoteAddress },
  });

  // Checks that the client IP is the entry appended by the one trusted proxy.
  // Railway's edge appends the real client IP last, so that is the only entry that can be trusted.
  it("takes the entry appended by the one trusted proxy", () => {
    assert.equal(clientIp(req("1.1.1.1, 2.2.2.2"), 1), "2.2.2.2");
  });

  // Checks that trusted hops are counted from the right, and that zero hops uses the socket address.
  // Different deployments have different numbers of proxies in front of the server.
  it("counts hops from the right", () => {
    assert.equal(clientIp(req("1.1.1.1, 2.2.2.2, 3.3.3.3"), 2), "2.2.2.2");
    assert.equal(clientIp(req("1.1.1.1"), 0), "10.0.0.2");
  });

  // Checks that without the header the socket address is used, and that the leftmost entry is used only when there are fewer entries than hops.
  // The function must always return a usable IP instead of nothing.
  it("falls back to the socket peer, and to the leftmost entry only when hops run past it", () => {
    assert.equal(clientIp(req(undefined), 1), "10.0.0.2");
    assert.equal(clientIp(req("1.1.1.1"), 5), "1.1.1.1");
  });

  // Checks that WEB_TRUSTED_PROXY_HOPS is read from the environment and falls back to 1 for missing, negative or invalid values.
  // A wrong hop count would make every request look like it came from the same IP, or let clients spoof theirs.
  it("reads WEB_TRUSTED_PROXY_HOPS, defaulting to 1", () => {
    assert.equal(readTrustedProxyHops({}), 1);
    assert.equal(readTrustedProxyHops({ WEB_TRUSTED_PROXY_HOPS: "2" }), 2);
    assert.equal(readTrustedProxyHops({ WEB_TRUSTED_PROXY_HOPS: "-1" }), 1);
    assert.equal(readTrustedProxyHops({ WEB_TRUSTED_PROXY_HOPS: "abc" }), 1);
  });
});

describe("buildUpstreamUrl", () => {
  const base = "http://api.railway.internal:8080";

  // Checks that /api paths and their query strings are kept as they are on the upstream URL.
  // Encoded Latin characters such as macrons must reach the API unchanged.
  it("keeps /api paths and their query on the upstream origin", () => {
    assert.equal(
      buildUpstreamUrl(base, "/api/words/am%C5%8D?x=1")?.toString(),
      "http://api.railway.internal:8080/api/words/am%C5%8D?x=1",
    );
    assert.equal(buildUpstreamUrl(base, "/api")?.toString(), "http://api.railway.internal:8080/api");
  });

  // Checks that paths resolving outside /api, including encoded dots, backslashes and /apix, are refused.
  // These are common path traversal tricks that would reach other routes on the API.
  it("refuses paths that resolve outside /api", () => {
    for (const path of ["/api/../health", "/api/%2e%2e/health", "/api/.%2E/x", "/api\\..\\health", "/apix"]) {
      assert.equal(buildUpstreamUrl(base, path), null, path);
    }
  });

  // Checks that paths that would change the upstream host (//evil.example, backslash forms, full URLs) are refused.
  // Without this, the proxy could be used to send requests to any server on the internet.
  it("refuses paths that would change the upstream host", () => {
    for (const path of ["//evil.example/api/x", "/\\evil.example/api/x", "http://evil.example/api/x"]) {
      assert.equal(buildUpstreamUrl(base, path), null, path);
    }
  });
});
