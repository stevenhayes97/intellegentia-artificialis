import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { describe, it } from "node:test";
import type { Request, Response } from "express";
import { insertRequestLog } from "./db/postgres.ts";
import { requestLogDb } from "./request-log-db.ts";

function fakeReqRes(path: string) {
  const req = {
    method: "GET",
    path,
    ip: "203.0.113.5",
    headers: { origin: "http://localhost:5173", "user-agent": "test" },
  } as unknown as Request;
  const res = Object.assign(new EventEmitter(), { statusCode: 200 }) as unknown as Response;
  return { req, res };
}

describe("requestLogDb middleware", () => {
  // Checks that the request-log middleware still calls next and does not throw, at request end or on insert, when DATABASE_URL is unset.
  // Request logging is optional and fire-and-forget, so a missing or broken database must never take down the API or local development.
  it("does not throw and calls next when the database is unavailable", async () => {
    const previous = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    try {
      const { req, res } = fakeReqRes("/api/word");
      let nextCalled = false;
      requestLogDb()(req, res, () => {
        nextCalled = true;
      });
      assert.equal(nextCalled, true);
      assert.doesNotThrow(() => res.emit("finish"));
      await insertRequestLog({
        method: "GET",
        path: "/api/word",
        statusCode: 200,
        durationMs: 1,
        origin: null,
        ip: null,
        userAgent: null,
      });
    } finally {
      if (previous !== undefined) process.env.DATABASE_URL = previous;
    }
  });

  // Checks that /health requests pass through without any log listener attached.
  // Health checks run every few seconds from the host, and logging them would fill the table with noise.
  it("skips /health", () => {
    const { req, res } = fakeReqRes("/health");
    let nextCalled = false;
    requestLogDb()(req, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
    assert.equal((res as unknown as EventEmitter).listenerCount("finish"), 0);
  });
});
