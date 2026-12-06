import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { describe, it } from "node:test";
import express from "express";
import type { RequestHandler } from "express";
import {
  DEFAULT_TUTOR_GLOBAL_DAILY_LIMIT,
  DEFAULT_TUTOR_GLOBAL_HOURLY_LIMIT,
  readTutorGlobalDailyLimit,
  readTutorGlobalHourlyLimit,
  tutorGlobalDailyLimiter,
  tutorGlobalLimiter,
} from "./tutor-budget.ts";

async function withApp(limit: number | RequestHandler[], run: (base: string) => Promise<void>) {
  const limiters = typeof limit === "number" ? [tutorGlobalLimiter(limit)] : limit;
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json());
  app.post("/api/generate", ...limiters, (req, res) => {
    if (req.body?.fail) {
      res.status(400).json({ ok: false });
      return;
    }
    res.json({ ok: true });
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  } finally {
    server.close();
    await once(server, "close");
  }
}

async function post(base: string, ip: string, body: object = {}) {
  const res = await fetch(`${base}/api/generate`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as { error?: { code: string } } };
}

describe("tutor global limiter", () => {
  it("shares one budget across every client IP", async () => {
    await withApp(2, async (base) => {
      assert.equal((await post(base, "203.0.113.1")).status, 200);
      assert.equal((await post(base, "203.0.113.2")).status, 200);
      const third = await post(base, "203.0.113.3");
      assert.equal(third.status, 429);
      assert.equal(third.body.error?.code, "tutor_busy");
    });
  });

  it("does not spend the budget on requests that fail", async () => {
    await withApp(1, async (base) => {
      for (let i = 0; i < 3; i += 1) {
        assert.equal((await post(base, `203.0.113.${10 + i}`, { fail: true })).status, 400);
      }
      assert.equal((await post(base, "203.0.113.20")).status, 200);
      assert.equal((await post(base, "203.0.113.21")).status, 429);
    });
  });

  it("reads TUTOR_GLOBAL_HOURLY_LIMIT, ignoring values that are not positive integers", () => {
    assert.equal(readTutorGlobalHourlyLimit({}), DEFAULT_TUTOR_GLOBAL_HOURLY_LIMIT);
    assert.equal(readTutorGlobalHourlyLimit({ TUTOR_GLOBAL_HOURLY_LIMIT: "50" }), 50);
    assert.equal(readTutorGlobalHourlyLimit({ TUTOR_GLOBAL_HOURLY_LIMIT: "0" }), DEFAULT_TUTOR_GLOBAL_HOURLY_LIMIT);
    assert.equal(readTutorGlobalHourlyLimit({ TUTOR_GLOBAL_HOURLY_LIMIT: "1.5" }), DEFAULT_TUTOR_GLOBAL_HOURLY_LIMIT);
  });

  it("reads TUTOR_GLOBAL_DAILY_LIMIT, ignoring values that are not positive integers", () => {
    assert.equal(readTutorGlobalDailyLimit({}), DEFAULT_TUTOR_GLOBAL_DAILY_LIMIT);
    assert.equal(readTutorGlobalDailyLimit({ TUTOR_GLOBAL_DAILY_LIMIT: "2000" }), 2000);
    assert.equal(readTutorGlobalDailyLimit({ TUTOR_GLOBAL_DAILY_LIMIT: "-5" }), DEFAULT_TUTOR_GLOBAL_DAILY_LIMIT);
    assert.equal(readTutorGlobalDailyLimit({ TUTOR_GLOBAL_DAILY_LIMIT: "lots" }), DEFAULT_TUTOR_GLOBAL_DAILY_LIMIT);
  });
});

describe("tutor global daily limiter", () => {
  it("shares one daily budget across every client IP", async () => {
    await withApp([tutorGlobalDailyLimiter(2), tutorGlobalLimiter(100)], async (base) => {
      assert.equal((await post(base, "203.0.113.1")).status, 200);
      assert.equal((await post(base, "203.0.113.2")).status, 200);
      const third = await post(base, "203.0.113.3");
      assert.equal(third.status, 429);
      assert.equal(third.body.error?.code, "tutor_daily_limit");
    });
  });

  it("does not spend a daily slot when the hourly ceiling turns a request away", async () => {
    await withApp([tutorGlobalDailyLimiter(2), tutorGlobalLimiter(1)], async (base) => {
      assert.equal((await post(base, "203.0.113.1")).status, 200);
      for (let i = 0; i < 3; i += 1) {
        const busy = await post(base, `203.0.113.${10 + i}`);
        assert.equal(busy.status, 429);
        assert.equal(busy.body.error?.code, "tutor_busy");
      }
    });
    // Same check the other way round: the daily slot left over still admits one request.
    await withApp([tutorGlobalDailyLimiter(2), tutorGlobalLimiter(5)], async (base) => {
      assert.equal((await post(base, "203.0.113.1", { fail: true })).status, 400);
      assert.equal((await post(base, "203.0.113.2")).status, 200);
      assert.equal((await post(base, "203.0.113.3")).status, 200);
      assert.equal((await post(base, "203.0.113.4")).body.error?.code, "tutor_daily_limit");
    });
  });
});
