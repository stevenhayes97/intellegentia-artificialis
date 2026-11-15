import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import type { SDKAgent } from "@cursor/sdk";
import {
  TUTOR_SESSION_IDLE_MS,
  closeAllTutorSessionsForTests,
  createTutorSession,
  discardTutorSessionAgent,
  holdTutorSessionIdle,
  readTutorSessionHeader,
  releaseTutorSessionIdle,
  rotateTutorGenerateIfDirectionChanged,
  runTutorSessionAgent,
  touchTutorSession,
  tutorSessionAgentCountForTests,
  tutorSessionCountForTests,
  tutorSessionTestHooks,
  waitForTutorSessionReady,
} from "./tutor-session.ts";
import { magisterAuditEnabled } from "./magister-audit.ts";

/** magister + auditor × generate + grade when audit is on; magister only when off. */
const expectedWarmAgentSlots = magisterAuditEnabled() ? 4 : 2;

describe("tutor session", () => {
  afterEach(() => {
    tutorSessionTestHooks.createAgent = undefined;
    closeAllTutorSessionsForTests();
    mock.timers.reset();
  });

  it("defers idle shutdown while work holds the session", async () => {
    process.env.CURSOR_API_KEY = "test-key";
    mock.timers.enable({ apis: ["setTimeout"] });
    tutorSessionTestHooks.createAgent = async () =>
      ({
        agentId: "fake",
        model: undefined,
        async send() {
          return { wait: async () => ({ id: "run", status: "finished", result: "{}" }) };
        },
        close() {},
      }) as unknown as SDKAgent;

    const { sessionId } = await createTutorSession();
    holdTutorSessionIdle(sessionId);
    mock.timers.tick(TUTOR_SESSION_IDLE_MS + 1);
    assert.equal(tutorSessionCountForTests(), 1);
    releaseTutorSessionIdle(sessionId);
    mock.timers.tick(TUTOR_SESSION_IDLE_MS + 1);
    assert.equal(tutorSessionCountForTests(), 0);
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
    assert.equal(tutorSessionAgentCountForTests(sessionId), expectedWarmAgentSlots);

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

  it("returns null for a malformed session id so callers fall back to one-shot agents", async () => {
    process.env.CURSOR_API_KEY = "test-key";
    const text = await runTutorSessionAgent("missing", "magister", "generate", "x", { model: "m" });
    assert.equal(text, null);
    assert.equal(tutorSessionCountForTests(), 0);
  });

  it("reopens an idled-out session under the same id", async () => {
    process.env.CURSOR_API_KEY = "test-key";
    mock.timers.enable({ apis: ["setTimeout"] });
    tutorSessionTestHooks.createAgent = async () =>
      ({
        agentId: "fake",
        model: undefined,
        async send() {
          return { wait: async () => ({ id: "run", status: "finished", result: "{}" }) };
        },
        close() {},
      }) as unknown as SDKAgent;

    const { sessionId } = await createTutorSession();
    await waitForTutorSessionReady(sessionId);
    mock.timers.tick(TUTOR_SESSION_IDLE_MS + 1);
    assert.equal(tutorSessionCountForTests(), 0);

    assert.deepEqual(touchTutorSession(sessionId), { ok: true, sessionId, reopened: true });
    assert.equal(tutorSessionCountForTests(), 1);
    assert.deepEqual(touchTutorSession(sessionId), { ok: true, sessionId, reopened: false });

    mock.timers.tick(TUTOR_SESSION_IDLE_MS - 1000);
    touchTutorSession(sessionId);
    mock.timers.tick(TUTOR_SESSION_IDLE_MS - 1000);
    assert.equal(tutorSessionCountForTests(), 1, "a touch restarts the idle window");
  });

  it("drops the warm generate agent when source language flips", async () => {
    process.env.CURSOR_API_KEY = "test-key";
    const created: Array<{ role: string; closed: boolean }> = [];
    tutorSessionTestHooks.createAgent = async (role) => {
      const record = { role, closed: false };
      created.push(record);
      return {
        agentId: `fake-${created.length}`,
        model: undefined,
        async send() {
          return { wait: async () => ({ id: "run", status: "finished", result: "{}" }) };
        },
        close() {
          record.closed = true;
        },
      } as unknown as SDKAgent;
    };

    const { sessionId } = await createTutorSession();
    await waitForTutorSessionReady(sessionId);
    await runTutorSessionAgent(sessionId, "magister", "generate", "gen-en", { model: "m" });

    rotateTutorGenerateIfDirectionChanged(sessionId, "en");
    const generateAgentsBefore = created.filter((c) => c.role === "magister");
    assert.equal(generateAgentsBefore.filter((c) => c.closed).length, 0);

    rotateTutorGenerateIfDirectionChanged(sessionId, "la");
    assert.equal(generateAgentsBefore.filter((c) => c.closed).length, 1);
    await runTutorSessionAgent(sessionId, "magister", "generate", "gen-la", { model: "m" });
    assert.equal(created.filter((c) => c.role === "magister").length, 3);
  });

  it("readTutorSessionHeader trims the header value", () => {
    const req = { headers: { "x-tutor-session": "  abc  " } } as unknown as import("express").Request;
    assert.equal(readTutorSessionHeader(req), "abc");
  });

  it("createTutorSession returns only after warm agents exist", async () => {
    process.env.CURSOR_API_KEY = "test-key";
    let releaseWarm: (() => void) | undefined;
    const warmGate = new Promise<void>((resolve) => {
      releaseWarm = resolve;
    });
    let agentsStarted = 0;
    tutorSessionTestHooks.createAgent = async () => {
      agentsStarted += 1;
      await warmGate;
      return {
        agentId: `fake-${agentsStarted}`,
        model: undefined,
        async send() {
          return { wait: async () => ({ id: "run", status: "finished", result: "{}" }) };
        },
        close() {},
      } as unknown as SDKAgent;
    };

    const promise = createTutorSession();
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(agentsStarted, expectedWarmAgentSlots, "all warm slots should start before create returns");
    let settled = false;
    void promise.then(() => {
      settled = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(settled, false, "create should block until warm agents finish");

    releaseWarm?.();
    const body = await promise;
    assert.equal(body.ready, true);
    assert.equal(tutorSessionAgentCountForTests(body.sessionId), expectedWarmAgentSlots);
  });
});
