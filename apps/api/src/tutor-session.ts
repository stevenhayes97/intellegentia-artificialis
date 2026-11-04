import { randomUUID } from "node:crypto";
import { Agent, CursorAgentError, type SDKAgent } from "@cursor/sdk";
import { magisterLog, tutorTraceMagisterError } from "./magister-log.ts";
import { magisterAgentOptions } from "./magister.ts";
import { auditorAgentOptions, magisterAuditEnabled } from "./magister-audit.ts";
import type { Request } from "express";

/** Close warm tutor agents after this much quiet time on the Sentences tab. */
export const TUTOR_SESSION_IDLE_MS = 2 * 60 * 1000;

export type TutorSessionAgentRole = "magister" | "auditor";

type TutorSession = {
  id: string;
  magister: SDKAgent | null;
  auditor: SDKAgent | null;
  warmPromise: Promise<void>;
  warmError: Error | null;
  idleTimer: ReturnType<typeof setTimeout> | null;
  chain: Promise<unknown>;
};

const sessions = new Map<string, TutorSession>();

/** Test hook: replace agent creation during warm-up. */
export const tutorSessionTestHooks: {
  createAgent?: (role: TutorSessionAgentRole) => Promise<SDKAgent>;
} = {};

export function tutorWarmSessionEnabled(): boolean {
  return process.env.MAGISTER_WARM_SESSION !== "0" && Boolean(process.env.CURSOR_API_KEY?.trim());
}

export function readTutorSessionHeader(req: Request): string | undefined {
  const raw = req.headers["x-tutor-session"];
  if (typeof raw !== "string") return undefined;
  const id = raw.trim();
  return id.length > 0 ? id : undefined;
}

function scheduleIdleClose(session: TutorSession): void {
  if (session.idleTimer) clearTimeout(session.idleTimer);
  session.idleTimer = setTimeout(() => {
    magisterLog("tutor_session.idle_close", { sessionId: session.id });
    closeTutorSession(session.id);
  }, TUTOR_SESSION_IDLE_MS);
}

function touchSession(session: TutorSession): void {
  scheduleIdleClose(session);
}

function enqueueSessionWork<T>(session: TutorSession, work: () => Promise<T>): Promise<T> {
  const next = session.chain.then(work, work);
  session.chain = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

async function createWarmAgent(role: TutorSessionAgentRole): Promise<SDKAgent> {
  const override = tutorSessionTestHooks.createAgent;
  if (override) return override(role);
  const options = role === "magister" ? magisterAgentOptions() : auditorAgentOptions();
  return Agent.create(options);
}

function warmSession(session: TutorSession): Promise<void> {
  return (async () => {
    try {
      session.magister = await createWarmAgent("magister");
      if (magisterAuditEnabled()) {
        session.auditor = await createWarmAgent("auditor");
      }
      magisterLog("tutor_session.warm.ok", {
        sessionId: session.id,
        auditor: magisterAuditEnabled(),
      });
    } catch (err) {
      session.warmError = err instanceof Error ? err : new Error(String(err));
      magisterLog("tutor_session.warm.error", {
        sessionId: session.id,
        message: session.warmError.message,
      });
      throw session.warmError;
    }
  })();
}

export async function createTutorSession(): Promise<{ ok: true; sessionId: string }> {
  if (!tutorWarmSessionEnabled()) {
    throw Object.assign(new Error("Tutor warm sessions are not available."), { status: 503 });
  }

  const id = randomUUID();
  const session: TutorSession = {
    id,
    magister: null,
    auditor: null,
    warmPromise: Promise.resolve(),
    warmError: null,
    idleTimer: null,
    chain: Promise.resolve(),
  };
  session.warmPromise = warmSession(session).catch(() => {
    // warmError recorded; generate/grade can fall back to one-shot agents.
  });
  sessions.set(id, session);
  scheduleIdleClose(session);
  magisterLog("tutor_session.created", { sessionId: id });
  return { ok: true, sessionId: id };
}

/** Wait until warm-up finishes (for tests and diagnostics). */
export async function waitForTutorSessionReady(sessionId: string): Promise<void> {
  const session = sessions.get(sessionId);
  if (!session) return;
  await session.warmPromise;
}

export function closeTutorSession(sessionId: string): boolean {
  const session = sessions.get(sessionId);
  if (!session) return false;
  sessions.delete(sessionId);
  if (session.idleTimer) clearTimeout(session.idleTimer);
  session.magister?.close();
  session.auditor?.close();
  magisterLog("tutor_session.closed", { sessionId });
  return true;
}

/** Returns agent text, or `null` when the session is missing and callers should use `Agent.prompt`. */
export async function runTutorSessionAgent(
  sessionId: string | undefined,
  role: TutorSessionAgentRole,
  message: string,
  meta: { model: string },
): Promise<string | null> {
  if (!sessionId || !tutorWarmSessionEnabled()) return null;

  const session = sessions.get(sessionId);
  if (!session) {
    magisterLog("tutor_session.miss", { sessionId, role });
    return null;
  }

  touchSession(session);
  await session.warmPromise;

  if (role === "auditor" && !magisterAuditEnabled()) {
    return null;
  }

  const agent = role === "magister" ? session.magister : session.auditor;
  if (!agent) {
    magisterLog("tutor_session.agent_unavailable", {
      sessionId,
      role,
      warmError: session.warmError?.message,
    });
    return null;
  }

  return enqueueSessionWork(session, async () => {
    touchSession(session);
    let run;
    try {
      run = await agent.send(message);
    } catch (err) {
      if (err instanceof CursorAgentError) {
        magisterLog("cursor_agent.cursor_error", {
          model: meta.model,
          role,
          sessionId,
          retryable: err.isRetryable,
          message: err.message,
        });
        tutorTraceMagisterError("magister.agent_error", err, undefined, {
          model: meta.model,
          role,
          sessionId,
        });
        throw Object.assign(new Error(err.message), { status: err.isRetryable ? 503 : 502 });
      }
      throw err;
    }

    const result = await run.wait();
    if (result.status === "error") {
      const runMessage = result.error?.message ?? "Cursor agent run failed.";
      magisterLog("cursor_agent.run_error", {
        model: meta.model,
        role,
        sessionId,
        runId: result.id,
        message: runMessage,
      });
      tutorTraceMagisterError("magister.agent_error", new Error(runMessage), result.result, {
        model: meta.model,
        role,
        sessionId,
        runId: result.id,
      });
      throw Object.assign(new Error(runMessage), { status: 502 });
    }

    magisterLog("cursor_agent.run_meta", {
      model: meta.model,
      role,
      sessionId,
      runId: result.id,
      resultChars: (result.result ?? "").length,
      warmSession: true,
    });
    return result.result ?? "";
  });
}

/** @internal Test helper */
export function tutorSessionCountForTests(): number {
  return sessions.size;
}

/** @internal Test helper */
export function closeAllTutorSessionsForTests(): void {
  for (const id of [...sessions.keys()]) {
    closeTutorSession(id);
  }
}
