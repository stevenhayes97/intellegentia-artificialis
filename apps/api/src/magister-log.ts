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
