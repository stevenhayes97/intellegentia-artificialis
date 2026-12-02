import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  insertSentenceGenerateErrorLog,
  insertSentenceGenerateInfoLog,
  logSentenceGenerateInfo,
  runWithSentenceGenerateLog,
} from "./sentence-generate-log.ts";

describe("sentence generate postgres logging", () => {
  it("does not throw when DATABASE_URL is unset", async () => {
    const previous = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    try {
      await insertSentenceGenerateInfoLog({
        requestId: "req-test",
        event: "http.generate.start",
        prompt: "{}",
        theme: "garden",
      });
      await insertSentenceGenerateErrorLog({
        requestId: "req-test",
        event: "http.generate.failed",
        message: "boom",
      });
    } finally {
      if (previous !== undefined) process.env.DATABASE_URL = previous;
    }
  });

  it("does not throw when logging outside or inside a log context without a database", async () => {
    const previous = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    try {
      logSentenceGenerateInfo("orphan", { details: { x: 1 } });
      await runWithSentenceGenerateLog({ requestId: "in-context", theme: "war" }, async () => {
        assert.doesNotThrow(() =>
          logSentenceGenerateInfo("http.generate.start", {
            prompt: { workflow: "generate" },
            details: { count: 3 },
          }),
        );
      });
    } finally {
      if (previous !== undefined) process.env.DATABASE_URL = previous;
    }
  });
});
