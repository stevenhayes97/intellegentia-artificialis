import assert from "node:assert/strict";
import { once } from "node:events";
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
            }),
          );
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

  it("accepts client error reports without proxying", async () => {
    const res = await fetch(`${webBase}/api/client-report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "fetch_failed", path: "/api/generate", detail: "ERR_HTTP2_PROTOCOL_ERROR" }),
    });
    assert.equal(res.status, 204);
  });
});
