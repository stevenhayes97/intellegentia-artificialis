import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { formatAgentResponseForLog, readAgentErrorResponseMaxChars } from "./magister-log.ts";

describe("formatAgentResponseForLog", () => {
  it("keeps short responses whole", () => {
    const formatted = formatAgentResponseForLog('{"ok":true}', {});
    assert.equal(formatted.agentResponse, '{"ok":true}');
    assert.equal(formatted.agentResponseChars, 11);
  });

  it("truncates very long responses", () => {
    const env = { MAGISTER_ERROR_RESPONSE_MAX_CHARS: "1000" };
    assert.equal(readAgentErrorResponseMaxChars(env), 1000);
    const formatted = formatAgentResponseForLog("x".repeat(1500), env);
    assert.equal(formatted.agentResponseChars, 1500);
    assert.match(formatted.agentResponse, /\[truncated\]$/);
    assert.equal(formatted.agentResponse.length, 1000 + "…[truncated]".length);
  });
});

describe("magister-log", () => {
  afterEach(() => {
    delete process.env.MAGISTER_LOG;
  });

  it("does not log when MAGISTER_LOG is unset", async () => {
    const { magisterLog } = await import("./magister-log.ts");
    let lines = "";
    const original = console.error;
    console.error = (chunk: unknown) => {
      lines += String(chunk);
    };
    try {
      magisterLog("test.event", { foo: 1 });
    } finally {
      console.error = original;
    }
    assert.equal(lines, "");
  });

  it("writes one JSON line per event when MAGISTER_LOG=1", async () => {
    process.env.MAGISTER_LOG = "1";
    const { magisterLog } = await import("./magister-log.ts");
    let line = "";
    const original = console.error;
    console.error = (chunk: unknown) => {
      line = String(chunk);
    };
    try {
      magisterLog("test.event", { foo: 1 });
    } finally {
      console.error = original;
    }
    const parsed = JSON.parse(line) as Record<string, unknown>;
    assert.equal(parsed.component, "magister");
    assert.equal(parsed.event, "test.event");
    assert.equal(parsed.foo, 1);
    assert.equal(typeof parsed.ts, "string");
  });
});
