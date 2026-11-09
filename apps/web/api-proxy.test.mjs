import assert from "node:assert/strict";
import { once } from "node:events";
import { gzipSync } from "node:zlib";
import { createServer } from "node:http";
import { after, before, describe, it } from "node:test";
import { createWebServer } from "./server.mjs";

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
              forwardedTutorSession: req.headers["x-tutor-session"] ?? null,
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

  it("forwards X-Tutor-Session on proxied tutor calls", async () => {
    const sessionId = "11111111-1111-4111-8111-111111111111";
    const res = await fetch(`${webBase}/api/generate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Tutor-Session": sessionId,
      },
      body: JSON.stringify({ direction: "en-la", difficulty: "beginner" }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.forwardedTutorSession, sessionId);
  });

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

  it("accepts client error reports without proxying", async () => {
    const res = await fetch(`${webBase}/api/client-report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "fetch_failed", path: "/api/generate", detail: "ERR_HTTP2_PROTOCOL_ERROR" }),
    });
    assert.equal(res.status, 204);
  });
});
