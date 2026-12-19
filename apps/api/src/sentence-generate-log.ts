import { AsyncLocalStorage } from "node:async_hooks";
import { getPool } from "./db/postgres.ts";

export type SentenceGenerateLogContext = {
  requestId: string;
  tutorSessionId?: string;
  theme?: string;
};

const logContext = new AsyncLocalStorage<SentenceGenerateLogContext>();

export function getSentenceGenerateLogContext(): SentenceGenerateLogContext | undefined {
  return logContext.getStore();
}

export function runWithSentenceGenerateLog<T>(context: SentenceGenerateLogContext, run: () => Promise<T>): Promise<T> {
  return logContext.run(context, run);
}

type InfoInsert = {
  requestId: string;
  tutorSessionId?: string | null;
  event: string;
  prompt?: string | null;
  theme?: string | null;
  details?: string | null;
};

type ErrorInsert = {
  requestId: string;
  tutorSessionId?: string | null;
  event: string;
  message: string;
  agentResponse?: string | null;
  details?: string | null;
};

/** Inserts one info row. Never throws. */
export async function insertSentenceGenerateInfoLog(row: InfoInsert): Promise<void> {
  try {
    const db = getPool();
    if (!db) return;
    await db.query(
      `INSERT INTO sentence_generate_info_log (request_id, tutor_session_id, event, prompt, theme, details)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        row.requestId,
        row.tutorSessionId ?? null,
        row.event,
        row.prompt ?? null,
        row.theme ?? null,
        row.details ?? null,
      ],
    );
  } catch (err) {
    console.error("failed to insert sentence_generate_info_log row:", err instanceof Error ? err.message : err);
  }
}

/** Inserts one error row. Never throws. */
export async function insertSentenceGenerateErrorLog(row: ErrorInsert): Promise<void> {
  try {
    const db = getPool();
    if (!db) return;
    await db.query(
      `INSERT INTO sentence_generate_error_log (request_id, tutor_session_id, event, message, agent_response, details)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        row.requestId,
        row.tutorSessionId ?? null,
        row.event,
        row.message,
        row.agentResponse ?? null,
        row.details ?? null,
      ],
    );
  } catch (err) {
    console.error("failed to insert sentence_generate_error_log row:", err instanceof Error ? err.message : err);
  }
}

function themeForRow(ctx: SentenceGenerateLogContext, override?: string | null): string | null {
  const theme = override ?? ctx.theme;
  return theme?.trim() ? theme.trim() : null;
}

export function logSentenceGenerateInfo(
  event: string,
  fields: { prompt?: unknown; theme?: string | null; details?: Record<string, unknown> } = {},
): void {
  const ctx = getSentenceGenerateLogContext();
  if (!ctx) return;
  void insertSentenceGenerateInfoLog({
    requestId: ctx.requestId,
    tutorSessionId: ctx.tutorSessionId ?? null,
    event,
    theme: themeForRow(ctx, fields.theme),
    prompt: fields.prompt !== undefined ? JSON.stringify(fields.prompt) : null,
    details: fields.details ? JSON.stringify(fields.details) : null,
  });
}

export function logSentenceGenerateError(
  event: string,
  message: string,
  fields: {
    agentResponse?: string | null;
    details?: Record<string, unknown>;
  } = {},
): void {
  const ctx = getSentenceGenerateLogContext();
  if (!ctx) return;
  void insertSentenceGenerateErrorLog({
    requestId: ctx.requestId,
    tutorSessionId: ctx.tutorSessionId ?? null,
    event,
    message,
    agentResponse: fields.agentResponse ?? null,
    details: fields.details ? JSON.stringify(fields.details) : null,
  });
}

/** Log when no AsyncLocalStorage context (e.g. invalid body before generate runs). */
export function logSentenceGenerateErrorDetached(
  row: Omit<ErrorInsert, "agentResponse"> & { agentResponse?: string | null },
): void {
  void insertSentenceGenerateErrorLog({
    requestId: row.requestId,
    tutorSessionId: row.tutorSessionId ?? null,
    event: row.event,
    message: row.message,
    agentResponse: row.agentResponse ?? null,
    details: row.details ?? null,
  });
}
