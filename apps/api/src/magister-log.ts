/** Structured Magister / Cursor-agent logs for Railway (stderr). Set MAGISTER_LOG=1 on the api service. */

export type MagisterLogFields = Record<string, string | number | boolean | null | undefined>;

/** Always-on stderr JSON for tutor failures and HTTP tracing (not gated on MAGISTER_LOG). */
export function tutorTrace(event: string, fields: MagisterLogFields = {}): void {
  console.error(
    JSON.stringify({
      ts: new Date().toISOString(),
      component: "tutor",
      event,
      ...fields,
    }),
  );
}

const DEFAULT_AGENT_ERROR_RESPONSE_MAX_CHARS = 12_000;

export function readAgentErrorResponseMaxChars(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.MAGISTER_ERROR_RESPONSE_MAX_CHARS?.trim();
  if (!raw) return DEFAULT_AGENT_ERROR_RESPONSE_MAX_CHARS;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 500) return DEFAULT_AGENT_ERROR_RESPONSE_MAX_CHARS;
  return Math.min(parsed, 100_000);
}

/** Full agent text for error logs (truncated only when over MAGISTER_ERROR_RESPONSE_MAX_CHARS). */
export function formatAgentResponseForLog(text: string | undefined, env: NodeJS.ProcessEnv = process.env): {
  agentResponse: string;
  agentResponseChars: number;
} {
  const full = text ?? "";
  const max = readAgentErrorResponseMaxChars(env);
  if (full.length <= max) {
    return { agentResponse: full, agentResponseChars: full.length };
  }
  return {
    agentResponse: `${full.slice(0, max)}…[truncated]`,
    agentResponseChars: full.length,
  };
}

export function tutorTraceMagisterError(
  event: string,
  error: unknown,
  agentText: string | undefined,
  extra: MagisterLogFields = {},
): void {
  const message = error instanceof Error ? error.message : String(error);
  tutorTrace(event, {
    ...extra,
    error: message,
    ...formatAgentResponseForLog(agentText),
  });
}

export function magisterLogEnabled(): boolean {
  return process.env.MAGISTER_LOG === "1";
}

export function magisterLog(event: string, fields: MagisterLogFields = {}): void {
  if (!magisterLogEnabled()) return;
  const payload: Record<string, unknown> = {
    ts: new Date().toISOString(),
    component: "magister",
    event,
    ...fields,
  };
  console.error(JSON.stringify(payload));
}

export async function magisterTimed<T>(
  event: string,
  fields: MagisterLogFields,
  run: () => Promise<T>,
): Promise<T> {
  const started = Date.now();
  magisterLog(`${event}.start`, fields);
  try {
    const result = await run();
    magisterLog(`${event}.ok`, { ...fields, durationMs: Date.now() - started });
    return result;
  } catch (err) {
    magisterLog(`${event}.error`, {
      ...fields,
      durationMs: Date.now() - started,
      error: err instanceof Error ? err.message : String(err),
      status:
        err && typeof err === "object" && "status" in err ? Number((err as { status: unknown }).status) : undefined,
    });
    throw err;
  }
}
