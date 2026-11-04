import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import type { SDKAgent } from "@cursor/sdk";
import {
  TUTOR_SESSION_IDLE_MS,
  closeAllTutorSessionsForTests,
  createTutorSession,
  readTutorSessionHeader,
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

  it("readTutorSessionHeader trims the header value", () => {
    const req = { headers: { "x-tutor-session": "  abc  " } } as import("express").Request;
    assert.equal(readTutorSessionHeader(req), "abc");
  });
});
