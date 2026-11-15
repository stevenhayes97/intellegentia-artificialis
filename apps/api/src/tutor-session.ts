import { randomUUID } from "node:crypto";
import { Agent, CursorAgentError, type SDKAgent } from "@cursor/sdk";
import { magisterLog, tutorTraceMagisterError } from "./magister-log.ts";
import { magisterAgentOptions } from "./magister.ts";
import { auditorAgentOptions, magisterAuditEnabled } from "./magister-audit.ts";
import type { Request } from "express";

/** Close warm tutor agents after this much quiet time on the Sentences tab. */
export const TUTOR_SESSION_IDLE_MS = 2 * 60 * 1000;

/** Replace a warm agent after this many turns so its conversation (and input tokens) stay small. */
export const TUTOR_SESSION_MAX_TURNS = 8;

export type TutorSessionAgentRole = "magister" | "auditor";
export type TutorSessionWorkflow = "generate" | "grade";

type AgentSlot = {
  agent: SDKAgent;
  turns: number;
};

type TutorSession = {
  id: string;
  // One conversation per role and workflow: a grade turn after generate turns in the
  // same conversation comes back in the wrong shape.
  slots: Map<string, AgentSlot>;
  warmPromise: Promise<void>;
  idleTimer: ReturnType<typeof setTimeout> | null;
  /** While > 0, idle shutdown is deferred (long Magister turns / async jobs). */
  idleHoldCount: number;
  chain: Promise<unknown>;
};

const WORKFLOWS: TutorSessionWorkflow[] = ["generate", "grade"];

const sessions = new Map<string, TutorSession>();

/** Prior generate sourceLanguage per session (warm chat otherwise reuses the last scene). */
const lastGenerateSourceLanguage = new Map<string, "en" | "la">();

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

function slotKey(role: TutorSessionAgentRole, workflow: TutorSessionWorkflow): string {
  return `${role}:${workflow}`;
}

function scheduleIdleClose(session: TutorSession): void {
  if (session.idleHoldCount > 0) {
    if (session.idleTimer) {
      clearTimeout(session.idleTimer);
      session.idleTimer = null;
    }
    return;
  }
  if (session.idleTimer) clearTimeout(session.idleTimer);
  session.idleTimer = setTimeout(() => {
    magisterLog("tutor_session.idle_close", { sessionId: session.id });
    closeTutorSession(session.id);
  }, TUTOR_SESSION_IDLE_MS);
}

export function holdTutorSessionIdle(sessionId: string | undefined): void {
  if (!sessionId || !sessions.has(sessionId)) return;
  const session = sessions.get(sessionId);
  if (!session) return;
  session.idleHoldCount += 1;
  if (session.idleTimer) {
    clearTimeout(session.idleTimer);
    session.idleTimer = null;
  }
}

export function releaseTutorSessionIdle(sessionId: string | undefined): void {
  if (!sessionId || !sessions.has(sessionId)) return;
  const session = sessions.get(sessionId);
  if (!session) return;
  session.idleHoldCount = Math.max(0, session.idleHoldCount - 1);
  if (session.idleHoldCount === 0) {
    scheduleIdleClose(session);
  }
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

async function fillSlot(
  session: TutorSession,
  role: TutorSessionAgentRole,
  workflow: TutorSessionWorkflow,
): Promise<void> {
  const agent = await createWarmAgent(role);
  if (!sessions.has(session.id)) {
    agent.close();
    return;
  }
  session.slots.set(slotKey(role, workflow), { agent, turns: 0 });
}

function dropSlot(session: TutorSession, key: string, reason: string): void {
  const slot = session.slots.get(key);
  if (!slot) return;
  session.slots.delete(key);
  slot.agent.close();
  magisterLog("tutor_session.agent_dropped", { sessionId: session.id, slot: key, reason, turns: slot.turns });
}

async function warmSession(session: TutorSession): Promise<void> {
  const roles: TutorSessionAgentRole[] = magisterAuditEnabled() ? ["magister", "auditor"] : ["magister"];
  const results = await Promise.allSettled(
    roles.flatMap((role) => WORKFLOWS.map((workflow) => fillSlot(session, role, workflow))),
  );
  const failed = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
  magisterLog(failed.length ? "tutor_session.warm.error" : "tutor_session.warm.ok", {
    sessionId: session.id,
    agents: session.slots.size,
    ...(failed.length ? { message: String(failed[0].reason) } : {}),
  });
}

const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isTutorSessionId(value: string): boolean {
  return SESSION_ID.test(value);
}

export async function createTutorSession(): Promise<{ ok: true; sessionId: string; ready: true }> {
  if (!tutorWarmSessionEnabled()) {
    throw Object.assign(new Error("Tutor warm sessions are not available."), { status: 503 });
  }
  const session = openSession(randomUUID(), "created");
  const started = Date.now();
  await waitForTutorSessionReady(session.id);
  magisterLog("tutor_session.ready", {
    sessionId: session.id,
    agents: session.slots.size,
    durationMs: Date.now() - started,
  });
  return { ok: true, sessionId: session.id, ready: true };
}

/**
 * Keep a session alive, reopening it under the same id when it already idled out
 * (e.g. the student spent longer than the idle window translating a passage).
 */
export function touchTutorSession(sessionId: string): { ok: true; sessionId: string; reopened: boolean } | null {
  if (!tutorWarmSessionEnabled() || !isTutorSessionId(sessionId)) return null;
  const existing = sessions.get(sessionId);
  if (existing) {
    scheduleIdleClose(existing);
    return { ok: true, sessionId, reopened: false };
  }
  openSession(sessionId, "reopened");
  return { ok: true, sessionId, reopened: true };
}

function openSession(id: string, event: "created" | "reopened"): TutorSession {
  const session: TutorSession = {
    id,
    slots: new Map(),
    warmPromise: Promise.resolve(),
    idleTimer: null,
    idleHoldCount: 0,
    chain: Promise.resolve(),
  };
  sessions.set(id, session);
  session.warmPromise = warmSession(session);
  scheduleIdleClose(session);
  magisterLog(`tutor_session.${event}`, { sessionId: id });
  return session;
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
  lastGenerateSourceLanguage.delete(sessionId);
  if (session.idleTimer) clearTimeout(session.idleTimer);
  for (const slot of session.slots.values()) slot.agent.close();
  session.slots.clear();
  magisterLog("tutor_session.closed", { sessionId });
  return true;
}

/**
 * Drop a warm agent whose last reply was unusable. Its conversation now holds that
 * reply, and later turns on it tend to answer in prose instead of JSON.
 */
export function discardTutorSessionAgent(
  sessionId: string | undefined,
  role: TutorSessionAgentRole,
  workflow: TutorSessionWorkflow,
  reason = "bad_reply",
): void {
  if (!sessionId) return;
  const session = sessions.get(sessionId);
  if (!session) return;
  dropSlot(session, slotKey(role, workflow), reason);
}

/**
 * Warm generate agents remember prior exercises; swapping English↔Latin without a new
 * theme otherwise yields near-duplicate scenes. Rotate the agent when direction flips.
 */
export function rotateTutorGenerateIfDirectionChanged(
  sessionId: string | undefined,
  sourceLanguage: "en" | "la",
): void {
  if (!sessionId) return;
  const previous = lastGenerateSourceLanguage.get(sessionId);
  if (previous && previous !== sourceLanguage) {
    discardTutorSessionAgent(sessionId, "magister", "generate", "direction_changed");
  }
  lastGenerateSourceLanguage.set(sessionId, sourceLanguage);
}

/** Returns agent text, or `null` when no warm agent is available and callers should use `Agent.prompt`. */
export async function runTutorSessionAgent(
  sessionId: string | undefined,
  role: TutorSessionAgentRole,
  workflow: TutorSessionWorkflow,
  message: string,
  meta: { model: string },
): Promise<string | null> {
  if (!sessionId || !tutorWarmSessionEnabled()) return null;

  if (!sessions.has(sessionId)) {
    magisterLog("tutor_session.miss", { sessionId, role, workflow });
    if (!touchTutorSession(sessionId)) return null;
  }
  const session = sessions.get(sessionId);
  if (!session) return null;

  scheduleIdleClose(session);
  await session.warmPromise;

  return enqueueSessionWork(session, async () => {
    holdTutorSessionIdle(sessionId);
    try {
    if (!sessions.has(sessionId)) return null;
    const key = slotKey(role, workflow);
    if (!session.slots.has(key)) {
      try {
        await fillSlot(session, role, workflow);
      } catch (err) {
        magisterLog("tutor_session.agent_unavailable", {
          sessionId,
          slot: key,
          message: err instanceof Error ? err.message : String(err),
        });
        return null;
      }
    }
    const slot = session.slots.get(key);
    if (!slot) return null;

    scheduleIdleClose(session);
    let run;
    try {
      run = await slot.agent.send(message);
    } catch (err) {
      dropSlot(session, key, "send_failed");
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
    slot.turns += 1;
    if (result.status === "error") {
      dropSlot(session, key, "run_error");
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
      workflow,
      sessionId,
      runId: result.id,
      resultChars: (result.result ?? "").length,
      warmSession: true,
      turn: slot.turns,
    });
    if (slot.turns >= TUTOR_SESSION_MAX_TURNS) dropSlot(session, key, "max_turns");
    scheduleIdleClose(session);
    return result.result ?? "";
    } finally {
      releaseTutorSessionIdle(sessionId);
    }
  });
}

/** @internal Test helper */
export function tutorSessionCountForTests(): number {
  return sessions.size;
}

/** @internal Test helper */
export function tutorSessionAgentCountForTests(sessionId: string): number {
  return sessions.get(sessionId)?.slots.size ?? 0;
}

/** @internal Test helper */
export function closeAllTutorSessionsForTests(): void {
  for (const id of [...sessions.keys()]) {
    closeTutorSession(id);
  }
}
