import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { describe, it } from "node:test";
import express from "express";
import {
  DEFAULT_GRADE_REPORT_GLOBAL_DAILY_LIMIT,
  gradeReportGlobalLimiter,
  readGradeReportGlobalDailyLimit,
} from "./routes/grade-report.ts";

async function withApp(limit: number, run: (base: string) => Promise<void>) {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json());
  // Stands in for the GitHub call: `fail` answers like a rejected report or a GitHub error.
  app.post("/api/grade-report", gradeReportGlobalLimiter(limit), (req, res) => {
    if (req.body?.fail) {
      res.status(Number(req.body.fail)).json({ ok: false });
      return;
    }
    res.json({ ok: true, issueUrl: "https://example.test/1", issueNumber: 1 });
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
  const res = await fetch(`${base}/api/grade-report`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as { error?: { code: string } } };
}

describe("grade report global limiter", () => {
  // Checks that the global grade-report limiter allows the configured number of reports and then answers 429 report_limit, even when each request comes from a different IP.
  // Each report opens a GitHub issue, so a shared daily cap is needed to stop many clients from flooding the issue tracker.
  it("caps filed reports across every client IP", async () => {
    await withApp(2, async (base) => {
      assert.equal((await post(base, "203.0.113.1")).status, 200);
      assert.equal((await post(base, "203.0.113.2")).status, 200);
      const third = await post(base, "203.0.113.3");
      assert.equal(third.status, 429);
      assert.equal(third.body.error?.code, "report_limit");
    });
  });

  // Checks that reports rejected as invalid (400) or failing at GitHub (502, 503) do not use up a slot in the daily cap.
  // Otherwise bad requests or a GitHub outage could exhaust the daily limit and block real reports.
  it("does not count rejected reports or failed GitHub calls", async () => {
    await withApp(1, async (base) => {
      assert.equal((await post(base, "203.0.113.1", { fail: 400 })).status, 400);
      assert.equal((await post(base, "203.0.113.2", { fail: 502 })).status, 502);
      assert.equal((await post(base, "203.0.113.3", { fail: 503 })).status, 503);
      assert.equal((await post(base, "203.0.113.4")).status, 200);
      assert.equal((await post(base, "203.0.113.5")).status, 429);
    });
  });

  // Checks that GRADE_REPORT_GLOBAL_DAILY_LIMIT is read from the environment and that missing, zero or invalid values fall back to the default.
  // A typo or zero in deployment config must not disable the cap or block every report.
  it("reads GRADE_REPORT_GLOBAL_DAILY_LIMIT, ignoring values that are not positive integers", () => {
    assert.equal(readGradeReportGlobalDailyLimit({}), DEFAULT_GRADE_REPORT_GLOBAL_DAILY_LIMIT);
    assert.equal(readGradeReportGlobalDailyLimit({ GRADE_REPORT_GLOBAL_DAILY_LIMIT: "5" }), 5);
    assert.equal(
      readGradeReportGlobalDailyLimit({ GRADE_REPORT_GLOBAL_DAILY_LIMIT: "0" }),
      DEFAULT_GRADE_REPORT_GLOBAL_DAILY_LIMIT,
    );
  });
});
