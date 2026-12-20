import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { createApp } from "./app.ts";
import { dictionaryApiUrl, errorCause, readDictionaryTimeoutMs } from "./dictionary-proxy.ts";

async function listen(server: Server): Promise<string> {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
}

async function close(server: Server) {
  server.close();
  await once(server, "close");
}

/** Builds the Express app with DICTIONARY_API_URL set to `upstream` (env is read when the app is created). */
function appWithUpstream(upstream: string | undefined) {
  const saved = process.env.DICTIONARY_API_URL;
  if (upstream === undefined) delete process.env.DICTIONARY_API_URL;
  else process.env.DICTIONARY_API_URL = upstream;
  try {
    return createApp({ humanCheck: false });
  } finally {
    if (saved === undefined) delete process.env.DICTIONARY_API_URL;
    else process.env.DICTIONARY_API_URL = saved;
  }
}

describe("dictionaryApiUrl", () => {
  // Checks that the Rust dictionary URL is null when DICTIONARY_API_URL is unset or blank.
  // Null means Express answers dictionary routes itself, so rolling back the Rust service is just removing the variable.
  it("is null when unset or blank", () => {
    assert.equal(dictionaryApiUrl({}), null);
    assert.equal(dictionaryApiUrl({ DICTIONARY_API_URL: "  " }), null);
  });

  // Checks that a bare host such as a Railway internal address gets http:// added, while an explicit scheme is kept.
  // Railway internal addresses are given without a scheme, and the proxy cannot fetch a URL without one.
  it("adds http:// to a bare host and keeps an explicit scheme", () => {
    assert.equal(
      dictionaryApiUrl({ DICTIONARY_API_URL: "api-rs.railway.internal:8080" })?.href,
      "http://api-rs.railway.internal:8080/",
    );
    assert.equal(
      dictionaryApiUrl({ DICTIONARY_API_URL: "https://dict.example.com/" })?.href,
      "https://dict.example.com/",
    );
  });

  // Checks that DICTIONARY_API_TIMEOUT_MS is read from the environment and falls back to 10 seconds when missing or invalid.
  // The timeout decides how long to wait before falling back to the TypeScript handlers, so it must always be a sensible number.
  it("reads the timeout, falling back to 10 seconds", () => {
    assert.equal(readDictionaryTimeoutMs({}), 10_000);
    assert.equal(readDictionaryTimeoutMs({ DICTIONARY_API_TIMEOUT_MS: "2500" }), 2500);
    assert.equal(readDictionaryTimeoutMs({ DICTIONARY_API_TIMEOUT_MS: "nope" }), 10_000);
  });
});

describe("dictionary proxy", () => {
  let upstream: Server;
  let upstreamBase: string;
  const seen: { method: string; url: string; forwardedFor: string | undefined; origin: string | undefined }[] = [];
  let api: Server;
  let base: string;

  before(async () => {
    upstream = createServer((req: IncomingMessage, res) => {
      seen.push({
        method: req.method ?? "",
        url: req.url ?? "",
        forwardedFor: req.headers["x-forwarded-for"] as string | undefined,
        origin: req.headers.origin,
      });
      if (req.url?.startsWith("/api/words/missing")) {
        res.writeHead(404, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: { code: "not_found", message: "No entry for that word." } }));
        return;
      }
      res.writeHead(200, {
        "content-type": "application/json",
        "cache-control": "no-store",
        "access-control-allow-origin": "https://evil.example",
      });
      res.end(JSON.stringify({ from: "rust", url: req.url }));
    });
    upstreamBase = await listen(upstream);
    api = appWithUpstream(upstreamBase).listen(0, "127.0.0.1");
    await once(api, "listening");
    base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  });

  after(async () => {
    await close(api);
    await close(upstream);
  });

  // Checks that each dictionary route (paradigm, words, word detail, search, lookup, word of the day) is forwarded once to the Rust service as a GET with its query string unchanged.
  // A dropped route or query parameter would silently give students wrong or unfiltered results.
  it("forwards each dictionary route with its query string", async () => {
    const paths = [
      "/api/paradigm?q=rosa&kind=noun",
      "/api/words?q=am&mode=latin&pos=verb&pos=noun",
      "/api/words/amo?letterform=j",
      "/api/search?q=love&mode=english",
      "/api/lookup?q=amat&context=puella%20amat",
      "/api/word-of-the-day?letterform=i",
    ];
    for (const path of paths) {
      seen.length = 0;
      const res = await fetch(`${base}${path}`);
      assert.equal(res.status, 200, path);
      assert.deepEqual(await res.json(), { from: "rust", url: path }, path);
      assert.equal(seen.length, 1, path);
      assert.equal(seen[0].url, path);
      assert.equal(seen[0].method, "GET");
    }
  });

  // Checks that the upstream status code, content type and Cache-Control header pass through the proxy.
  // The web app relies on 404 not_found for missing words, and the word of the day must stay uncached.
  it("keeps the upstream status, content type and cache header", async () => {
    const missing = await fetch(`${base}/api/words/missing`);
    assert.equal(missing.status, 404);
    assert.match(missing.headers.get("content-type") ?? "", /application\/json/);
    assert.equal((await missing.json()).error.code, "not_found");

    const daily = await fetch(`${base}/api/word-of-the-day`);
    assert.equal(daily.headers.get("cache-control"), "no-store");
  });

  // Checks that only the client IP Express trusts is sent as X-Forwarded-For, the browser Origin is not sent, and CORS headers come from Express rather than the upstream.
  // The Rust rate limiter must count the real client, and the upstream must not be able to loosen the site's CORS rule.
  it("sends the client address Express trusts, not the browser's Origin", async () => {
    seen.length = 0;
    const res = await fetch(`${base}/api/search?q=rosa`, {
      headers: { "x-forwarded-for": "198.51.100.7, 203.0.113.9", origin: "http://localhost:5173" },
    });
    assert.equal(res.status, 200);
    assert.equal(seen[0].forwardedFor, "203.0.113.9");
    assert.equal(seen[0].origin, undefined);
    // CORS comes from Express's WEB_ORIGIN rule, never from the upstream response.
    assert.equal(res.headers.get("access-control-allow-origin"), "http://localhost:5173");
  });

  // Checks that /health, the tutor job route and generate are still handled by Express and never reach the Rust service.
  // Only dictionary routes have moved, so tutor and health traffic sent upstream would break those features.
  it("leaves /health and the tutor routes in Express", async () => {
    seen.length = 0;
    const health = await fetch(`${base}/health`);
    assert.deepEqual(await health.json(), { ok: true });
    const job = await fetch(`${base}/api/tutor/job/does-not-exist`);
    assert.notEqual(job.status, 200);
    const generate = await fetch(`${base}/api/generate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ direction: "fr-la" }),
    });
    assert.equal(generate.status, 400);
    assert.equal(seen.length, 0);
  });

  // Checks that when the Rust service cannot be reached, the request falls back to the local TypeScript handler and still succeeds.
  // An outage or a bad deploy of the Rust service must not take the dictionary down.
  it("falls back to the TypeScript handlers when the upstream is unreachable", async () => {
    const dead = createServer();
    const deadBase = await listen(dead);
    await close(dead);
    const fallback = appWithUpstream(deadBase).listen(0, "127.0.0.1");
    await once(fallback, "listening");
    try {
      const res = await fetch(`http://127.0.0.1:${(fallback.address() as AddressInfo).port}/api/paradigm?q=rosa`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as { ok?: boolean; word?: { headword: string }; from?: string };
      assert.equal(body.from, undefined);
      assert.equal(body.ok, true);
      assert.ok(body.word?.headword, "answered by the local paradigm handler");
    } finally {
      await close(fallback);
    }
  });
});

describe("errorCause", () => {
  // Checks that errorCause reports the code and message behind a fetch failed error (such as ENOTFOUND).
  // fetch failed alone does not say what went wrong, and the cause is what makes proxy failures debuggable in logs.
  it("reports the code behind a fetch failure", () => {
    const cause = Object.assign(new Error("getaddrinfo ENOTFOUND api-rs.railway.internal"), { code: "ENOTFOUND" });
    assert.equal(
      errorCause(new TypeError("fetch failed", { cause })),
      "ENOTFOUND: getaddrinfo ENOTFOUND api-rs.railway.internal",
    );
  });

  // Checks that errorCause returns undefined when there is no cause or the value is not an error.
  // Logging must not crash or print a misleading cause for other kinds of errors.
  it("is undefined without a cause", () => {
    assert.equal(errorCause(new TypeError("fetch failed")), undefined);
    assert.equal(errorCause("nope"), undefined);
  });
});
