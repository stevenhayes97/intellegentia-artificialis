import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import type { Server } from "node:http";
import { createApp } from "./app.ts";
import { API_SECURITY_HEADERS } from "./security-headers.ts";

describe("express app", () => {
  let server: Server;
  let base: string;
  // A token in the environment (GitHub Actions, the Claude action) would make
  // /api/grade-report file a real issue instead of answering not_configured.
  const tokenVars = ["GRADE_REPORT_GITHUB_TOKEN", "GITHUB_TOKEN"] as const;
  const savedTokens = new Map<string, string | undefined>();

  before(async () => {
    for (const name of tokenVars) {
      savedTokens.set(name, process.env[name]);
      delete process.env[name];
    }
    server = createApp().listen(0, "127.0.0.1");
    await once(server, "listening");
    const { port } = server.address() as AddressInfo;
    base = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    server.close();
    await once(server, "close");
    for (const [name, value] of savedTokens) {
      if (value !== undefined) process.env[name] = value;
    }
  });

  it("GET /health", async () => {
    const res = await fetch(`${base}/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
  });

  it("sends security headers and hides Express", async () => {
    for (const path of ["/health", "/no-such-route"]) {
      const res = await fetch(`${base}${path}`);
      await res.text();
      for (const [name, value] of Object.entries(API_SECURITY_HEADERS)) {
        // Express's own 404 page replaces the CSP with "default-src 'none'"; X-Frame-Options still applies.
        if (path === "/no-such-route" && name === "Content-Security-Policy") continue;
        assert.equal(res.headers.get(name), value, `${path} ${name}`);
      }
      assert.equal(res.headers.get("x-powered-by"), null);
    }
  });

  it("POST /api/generate rejects an unknown direction", async () => {
    const res = await fetch(`${base}/api/generate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ direction: "fr-la" }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { ok: boolean; error: { code: string } };
    assert.equal(body.ok, false);
    assert.equal(body.error.code, "invalid_request");
  });

  it("POST /api/grade rejects an unknown grading style", async () => {
    const res = await fetch(`${base}/api/grade`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "203.0.113.31",
      },
      body: JSON.stringify({
        direction: "en-la",
        sourceText: "The girl walks.",
        studentTranslation: "Puella ambulat.",
        grading: "word-for-word",
      }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { ok: boolean; error: { code: string; message: string } };
    assert.equal(body.ok, false);
    assert.equal(body.error.code, "invalid_request");
    assert.match(body.error.message, /grading must be literal or loose/);
  });

  it("POST /api/grade requires direction and sourceText", async () => {
    const res = await fetch(`${base}/api/grade`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ direction: "en-la" }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { error: { message: string } };
    assert.match(body.error.message, /sourceText/);
  });

  it("limits POST /api/generate to 5 per minute per IP", async () => {
    const ip = "203.0.113.10";
    const statuses: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      const res = await fetch(`${base}/api/generate`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": ip,
        },
        body: JSON.stringify({ direction: "fr-la" }),
      });
      statuses.push(res.status);
      await res.text();
    }
    assert.deepEqual(statuses, [400, 400, 400, 400, 400, 429]);

    const health = await fetch(`${base}/health`, {
      headers: { "x-forwarded-for": ip },
    });
    assert.equal(health.status, 200);
    await health.text();

    const grade = await fetch(`${base}/api/grade`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": ip,
      },
      body: JSON.stringify({ direction: "en-la" }),
    });
    assert.equal(grade.status, 400);
    await grade.text();
  });

  it("limits POST /api/grade to 5 per minute per IP", async () => {
    const ip = "203.0.113.11";
    const statuses: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      const res = await fetch(`${base}/api/grade`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": ip,
        },
        body: JSON.stringify({ direction: "en-la" }),
      });
      statuses.push(res.status);
      await res.text();
    }
    assert.deepEqual(statuses, [400, 400, 400, 400, 400, 429]);
  });

  it("POST /api/generate rejects a count outside 1 to 5", async () => {
    const res = await fetch(`${base}/api/generate`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "203.0.113.20",
      },
      body: JSON.stringify({ direction: "en-la", count: 6 }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { error: { message: string } };
    assert.equal(body.error.message, "count must be an integer from 1 to 5.");
  });

  it("POST /api/generate rejects a theme that is not text", async () => {
    const res = await fetch(`${base}/api/generate`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "203.0.113.21",
      },
      body: JSON.stringify({ direction: "la-en", theme: 4 }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { error: { message: string } };
    assert.equal(body.error.message, "theme must be text.");
  });

  it("POST /api/grade-report returns not_configured without a token", async () => {
    const res = await fetch(`${base}/api/grade-report`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        kind: "dispute",
        direction: "en-la",
        sourceText: "Hi",
        studentTranslation: "Salve",
        grade: {
          score: 3,
          verdict: "partial",
          feedback: "x",
          correctedTranslation: "Salve",
          nuanceNotes: [],
          errors: [],
        },
      }),
    });
    assert.equal(res.status, 503);
    const body = (await res.json()) as { ok: boolean; error: { code: string } };
    assert.equal(body.ok, false);
    assert.equal(body.error.code, "not_configured");
  });

  it("rejects a non-JSON body", async () => {
    const res = await fetch(`${base}/api/generate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{",
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { error: { message: string } };
    assert.equal(body.error.message, "Body must be JSON.");
  });
});
