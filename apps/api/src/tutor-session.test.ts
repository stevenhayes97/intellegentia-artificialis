import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import type { SDKAgent } from "@cursor/sdk";
import {
  TUTOR_SESSION_IDLE_MS,
  closeAllTutorSessionsForTests,
  createTutorSession,
  discardTutorSessionAgent,
  readTutorSessionHeader,
  runTutorSessionAgent,
  tutorSessionAgentCountForTests,
  tutorSessionCountForTests,
  tutorSessionTestHooks,
  waitForTutorSessionReady,
} from "./tutor-session.ts";

describe("tutor session", () => {
  afterEach(() => {
    tutorSessionTestHooks.createAgent = undefined;
    closeAllTutorSessionsForTests();
    mock.timers.reset();
  });

  it("closes after idle timeout", async () => {
    const prevKey = process.env.CURSOR_API_KEY;
    process.env.CURSOR_API_KEY = "test-key";
    process.env.MAGISTER_WARM_SESSION = "1";
    mock.timers.enable({ apis: ["setTimeout"] });

    const close = mock.fn();
    const fakeAgent = {
      agentId: "fake",
      model: undefined,
      send: mock.fn(),
      close,
      reload: mock.fn(),
      listArtifacts: mock.fn(),
      downloadArtifact: mock.fn(),
      getUsage: mock.fn(),
      [Symbol.asyncDispose]: mock.fn(),
    } satisfies SDKAgent;

    tutorSessionTestHooks.createAgent = async () => fakeAgent;

    const { sessionId } = await createTutorSession();
    assert.equal(tutorSessionCountForTests(), 1);
    await waitForTutorSessionReady(sessionId);

    mock.timers.tick(TUTOR_SESSION_IDLE_MS + 1);
    assert.equal(tutorSessionCountForTests(), 0);
    assert.ok(close.mock.calls.length >= 1);

    process.env.CURSOR_API_KEY = prevKey;
  });

  it("keeps generate and grade in separate conversations and drops a bad agent", async () => {
    process.env.CURSOR_API_KEY = "test-key";
    const created: Array<{ role: string; sent: string[]; closed: boolean }> = [];
    tutorSessionTestHooks.createAgent = async (role) => {
      const record = { role, sent: [] as string[], closed: false };
      created.push(record);
      return {
        agentId: `fake-${created.length}`,
        model: undefined,
        async send(message: string) {
          record.sent.push(message);
          return { wait: async () => ({ id: "run", status: "finished", result: "{}" }) };
        },
        close() {
          record.closed = true;
        },
      } as unknown as SDKAgent;
    };

    const { sessionId } = await createTutorSession();
    await waitForTutorSessionReady(sessionId);
    assert.equal(tutorSessionAgentCountForTests(sessionId), 4);

    await runTutorSessionAgent(sessionId, "magister", "generate", "gen-1", { model: "m" });
    await runTutorSessionAgent(sessionId, "magister", "grade", "grade-1", { model: "m" });
    const magisters = created.filter((c) => c.role === "magister");
    assert.deepEqual(
      magisters.map((m) => m.sent),
      [["gen-1"], ["grade-1"]],
    );

    discardTutorSessionAgent(sessionId, "magister", "grade");
    assert.equal(magisters[1].closed, true);
    await runTutorSessionAgent(sessionId, "magister", "grade", "grade-2", { model: "m" });
    const fresh = created.filter((c) => c.role === "magister").at(-1);
    assert.deepEqual(fresh?.sent, ["grade-2"]);
  });

  it("returns null for an unknown session so callers fall back to one-shot agents", async () => {
    process.env.CURSOR_API_KEY = "test-key";
    const text = await runTutorSessionAgent("missing", "magister", "generate", "x", { model: "m" });
    assert.equal(text, null);
  });

  it("readTutorSessionHeader trims the header value", () => {
    const req = { headers: { "x-tutor-session": "  abc  " } } as unknown as import("express").Request;
    assert.equal(readTutorSessionHeader(req), "abc");
  });
});
