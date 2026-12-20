import assert from "node:assert/strict";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it, mock } from "node:test";
import { solveChallenge, type Challenge } from "altcha-lib";
import { deriveKey } from "altcha-lib/algorithms/pbkdf2";
import express from "express";
import { createApp } from "./app.ts";
import {
  ALTCHA_CHALLENGE_PATH,
  createHumanCheck,
  HUMAN_CHECK_PATHS,
  humanCheckEnabled,
  readAltchaSecret,
  sameOriginOnly,
  type HumanCheckOptions,
} from "./human-check.ts";

const SAME_ORIGIN = { "sec-fetch-site": "same-origin" };

async function listen(app: express.Express): Promise<{ server: Server; base: string }> {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  return { server, base: `http://127.0.0.1:${port}` };
}

async function close(server: Server): Promise<void> {
  server.close();
  await once(server, "close");
}

async function fetchChallenge(base: string): Promise<Challenge> {
  const res = await fetch(`${base}${ALTCHA_CHALLENGE_PATH}`, { headers: SAME_ORIGIN });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  return (await res.json()) as Challenge;
}

/** Solves `challenge` the way the page's worker does and encodes it for the X-Altcha header. */
async function solve(challenge: Challenge): Promise<string> {
  const solution = await solveChallenge({ challenge, deriveKey });
  assert.ok(solution, "challenge solved");
  return encode(challenge, solution);
}

function encode(challenge: unknown, solution: unknown): string {
  return Buffer.from(JSON.stringify({ challenge, solution })).toString("base64");
}

function decode(payload: string): { challenge: Challenge; solution: { counter: number; derivedKey: string } } {
  return JSON.parse(Buffer.from(payload, "base64").toString("utf8"));
}

async function post(base: string, path: string, headers: Record<string, string>, body: unknown = {}) {
  const res = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as { ok?: boolean; error?: { code?: string } };
  return { status: res.status, code: data.error?.code };
}

describe("human check on the real app", () => {
  let server: Server;
  let base: string;

  before(async () => {
    mock.method(console, "error", () => {});
    ({ server, base } = await listen(createApp()));
  });

  after(async () => {
    await close(server);
    mock.restoreAll();
  });

  // Checks that generate, grade and translate refuse a request that names no page on this site.
  // A script calling the API directly sends neither header, and these routes spend money on Claude.
  it("refuses tutor calls from outside the site", async () => {
    for (const path of HUMAN_CHECK_PATHS) {
      assert.deepEqual(await post(base, path, {}), { status: 403, code: "forbidden_origin" }, path);
      const other = await post(base, path, { origin: "https://elsewhere.example" });
      assert.deepEqual(other, { status: 403, code: "forbidden_origin" }, path);
    }
    const challenge = await fetch(`${base}${ALTCHA_CHALLENGE_PATH}`);
    assert.equal(challenge.status, 403);
  });

  // Checks that a same-origin request still needs a solved challenge.
  // The same-origin headers are easy to fake outside a browser, so they cannot be the only check.
  it("refuses same-origin tutor calls without a proof of work", async () => {
    for (const path of HUMAN_CHECK_PATHS) {
      assert.deepEqual(await post(base, path, SAME_ORIGIN), { status: 403, code: "human_check_failed" }, path);
    }
    // Local development: the page on WEB_ORIGIN calls the API on another port.
    const dev = await post(base, "/api/generate", { origin: "http://localhost:5173" });
    assert.deepEqual(dev, { status: 403, code: "human_check_failed" });
  });

  // Checks that a solved challenge lets one request through to the route, and only one.
  // Reusing a solution would let a script pay for the work once and call the tutor many times.
  it("accepts a solved challenge once", async () => {
    const proof = await solve(await fetchChallenge(base));
    const headers = { ...SAME_ORIGIN, "x-altcha": proof };
    // Past both checks, the route's own validation answers.
    assert.deepEqual(await post(base, "/api/generate", headers, { direction: "fr-la" }), {
      status: 400,
      code: "invalid_request",
    });
    assert.deepEqual(await post(base, "/api/generate", headers, { direction: "fr-la" }), {
      status: 403,
      code: "human_check_failed",
    });
  });
});

describe("createHumanCheck", () => {
  // Small enough that the tests solve challenges in milliseconds.
  const FAST: HumanCheckOptions = { secret: "test-secret", cost: 10, counter: [5, 20] };

  async function withCheck(options: HumanCheckOptions, fn: (base: string) => Promise<void>): Promise<void> {
    const check = createHumanCheck(options);
    const app = express();
    app.get(ALTCHA_CHALLENGE_PATH, check.challenge);
    app.post("/api/translate", check.verify, (_req, res) => {
      res.json({ ok: true });
    });
    const { server, base } = await listen(app);
    try {
      await fn(base);
    } finally {
      await close(server);
    }
  }

  before(() => {
    mock.method(console, "error", () => {});
  });

  after(() => {
    mock.restoreAll();
  });

  // Checks that the challenge asks for real work: the signed cost and an expiry a few minutes out.
  // A challenge without them could be solved for free or saved up and replayed later.
  it("issues signed PBKDF2 challenges that expire", async () => {
    await withCheck({ secret: "test-secret" }, async (base) => {
      const challenge = await fetchChallenge(base);
      assert.equal(challenge.parameters.algorithm, "PBKDF2/SHA-256");
      assert.equal(challenge.parameters.cost, 1000);
      assert.ok(challenge.signature);
      assert.ok(challenge.parameters.keySignature);
      const ttl = (challenge.parameters.expiresAt ?? 0) - Date.now() / 1000;
      assert.ok(ttl > 9 * 60 && ttl <= 10 * 60, `ttl ${ttl}`);
    });
  });

  // Checks that a wrong answer, an edited challenge, or garbage in the header is refused.
  // Each of these would otherwise let a caller skip the work.
  it("refuses forged and malformed proofs", async () => {
    await withCheck(FAST, async (base) => {
      const good = decode(await solve(await fetchChallenge(base)));
      const wrongKey = encode(good.challenge, { ...good.solution, derivedKey: "00".repeat(32) });
      const cheaper = encode(
        { ...good.challenge, parameters: { ...good.challenge.parameters, cost: 1 } },
        good.solution,
      );
      const unsigned = encode({ parameters: good.challenge.parameters }, good.solution);
      const otherAlgorithm = encode(
        { ...good.challenge, parameters: { ...good.challenge.parameters, algorithm: "SHA-256" } },
        good.solution,
      );
      for (const proof of [wrongKey, cheaper, unsigned, otherAlgorithm, "not base64 json", "", "x".repeat(5000)]) {
        const headers: Record<string, string> = proof ? { "x-altcha": proof } : {};
        assert.deepEqual(await post(base, "/api/translate", headers), { status: 403, code: "human_check_failed" });
      }
      // The untouched proof still works: the refusals above did not use it up.
      const ok = await post(base, "/api/translate", { "x-altcha": encode(good.challenge, good.solution) });
      assert.equal(ok.status, 200);
    });
  });

  // Checks that a challenge signed with another secret is refused.
  // Each deployment must accept only the challenges it issued.
  it("refuses challenges signed with another secret", async () => {
    let foreign = "";
    await withCheck({ ...FAST, secret: "other-secret" }, async (base) => {
      foreign = await solve(await fetchChallenge(base));
    });
    await withCheck(FAST, async (base) => {
      assert.deepEqual(await post(base, "/api/translate", { "x-altcha": foreign }), {
        status: 403,
        code: "human_check_failed",
      });
    });
  });

  // Checks that a solved challenge is refused once it has expired.
  // Otherwise a script could solve many challenges ahead of time and spend them all at once later.
  it("refuses expired challenges", async () => {
    await withCheck({ ...FAST, ttlSeconds: -1 }, async (base) => {
      const proof = await solve(await fetchChallenge(base));
      assert.deepEqual(await post(base, "/api/translate", { "x-altcha": proof }), {
        status: 403,
        code: "human_check_failed",
      });
    });
  });
});

describe("sameOriginOnly", () => {
  // Checks the header rule directly: same-origin fetch metadata or an Origin from WEB_ORIGIN, nothing else.
  // A cross-site page or a bare script must not pass, but the proxied site and local development must.
  it("allows only this site's pages", async () => {
    const app = express();
    app.post("/x", sameOriginOnly(["https://site.example"]), (_req, res) => {
      res.json({ ok: true });
    });
    const { server, base } = await listen(app);
    mock.method(console, "error", () => {});
    try {
      const cases: Array<[Record<string, string>, number]> = [
        [{ "sec-fetch-site": "same-origin" }, 200],
        [{ origin: "https://site.example" }, 200],
        [{ origin: "https://site.example", "sec-fetch-site": "same-site" }, 200],
        [{}, 403],
        [{ "sec-fetch-site": "cross-site" }, 403],
        [{ "sec-fetch-site": "same-site" }, 403],
        [{ "sec-fetch-site": "none" }, 403],
        [{ origin: "https://evil.example", "sec-fetch-site": "cross-site" }, 403],
        [{ origin: "null" }, 403],
      ];
      for (const [headers, status] of cases) {
        const res = await fetch(`${base}/x`, { method: "POST", headers });
        await res.text();
        assert.equal(res.status, status, JSON.stringify(headers));
      }
    } finally {
      await close(server);
      mock.restoreAll();
    }
  });
});

describe("human check settings", () => {
  // Checks that the checks are on unless HUMAN_CHECK is exactly "off" (any case).
  // A typo in the variable must leave the protection on, not turn it off.
  it("is on by default", () => {
    assert.equal(humanCheckEnabled({}), true);
    assert.equal(humanCheckEnabled({ HUMAN_CHECK: "" }), true);
    assert.equal(humanCheckEnabled({ HUMAN_CHECK: "0" }), true);
    assert.equal(humanCheckEnabled({ HUMAN_CHECK: "Off" }), false);
  });

  // Checks that ALTCHA_HMAC_SECRET is used when set and that a random secret is made otherwise.
  // Replicas need a shared secret; a fixed fallback would let anyone sign their own challenges.
  it("reads the signing secret", () => {
    mock.method(console, "error", () => {});
    try {
      assert.equal(readAltchaSecret({ ALTCHA_HMAC_SECRET: " shared " }), "shared");
      const a = readAltchaSecret({});
      const b = readAltchaSecret({});
      assert.match(a, /^[0-9a-f]{64}$/);
      assert.notEqual(a, b);
    } finally {
      mock.restoreAll();
    }
  });

  // Checks that with the checks off, the challenge route is not served.
  // The page reads a 404 there as "no proof needed", which is what local scripts with HUMAN_CHECK=off want.
  it("serves no challenge route when off", async () => {
    const { server, base } = await listen(createApp({ humanCheck: false }));
    try {
      const res = await fetch(`${base}${ALTCHA_CHALLENGE_PATH}`, { headers: SAME_ORIGIN });
      await res.text();
      assert.equal(res.status, 404);
    } finally {
      await close(server);
    }
  });
});
