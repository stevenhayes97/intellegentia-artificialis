import type { RequestHandler } from "express";

/**
 * Last line of defence against a secret reaching a log line or an HTTP response.
 *
 * No code path is meant to print or return a secret; this catches the ones nobody planned for
 * (a library error that quotes a header, a connection string in a stack trace). Every string
 * written to stdout/stderr and every string response body passes through `redactSecrets`.
 */

/** Service variables whose values are secrets. Values shorter than 8 characters are ignored. */
export const SECRET_ENV_NAMES = [
  "ANTHROPIC_API_KEY",
  "CURSOR_API_KEY",
  "GRADE_REPORT_GITHUB_TOKEN",
  "GITHUB_TOKEN",
  "DATABASE_URL",
] as const;

const MIN_SECRET_LENGTH = 8;

export const REDACTED = "[redacted]";

/** Known token shapes, caught even when the value is not one of this server's own variables. */
const SECRET_PATTERNS: Array<[RegExp, string]> = [
  [/sk-ant-[A-Za-z0-9_-]{8,}/g, REDACTED],
  [/\bgh[pousr]_[A-Za-z0-9]{20,}/g, REDACTED],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}/g, REDACTED],
  // user:password@ in a connection string: keep the user and host, drop the password.
  [/(\b[a-z][a-z0-9+.-]*:\/\/[^:/\s@]+:)[^@\s/]+@/gi, `$1${REDACTED}@`],
];

/** The secret values set in `env`, longest first so a value inside another is not half-replaced. */
export function secretValues(env: NodeJS.ProcessEnv = process.env): string[] {
  const values = new Set<string>();
  for (const name of SECRET_ENV_NAMES) {
    const raw = env[name];
    if (!raw) continue;
    for (const value of [raw, raw.trim()]) {
      if (value.length >= MIN_SECRET_LENGTH) values.add(value);
    }
    if (name === "DATABASE_URL") {
      try {
        const password = decodeURIComponent(new URL(raw.trim()).password);
        if (password.length >= MIN_SECRET_LENGTH) values.add(password);
      } catch {
        // Not a URL: the whole value is already covered above.
      }
    }
  }
  return [...values].sort((a, b) => b.length - a.length);
}

let cachedKey: string | undefined;
let cachedValues: string[] = [];

/** `secretValues`, recomputed only when one of the secret variables changes (it runs on every write). */
function cachedSecretValues(env: NodeJS.ProcessEnv): string[] {
  const key = SECRET_ENV_NAMES.map((name) => env[name] ?? "").join("\0");
  if (key !== cachedKey) {
    cachedValues = secretValues(env);
    cachedKey = key;
  }
  return cachedValues;
}

export function redactSecrets(text: string, env: NodeJS.ProcessEnv = process.env): string {
  let out = text;
  for (const value of cachedSecretValues(env)) {
    if (out.includes(value)) out = out.replaceAll(value, REDACTED);
  }
  for (const [pattern, replacement] of SECRET_PATTERNS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

type Write = typeof process.stdout.write;

let installed = false;

/** Redacts every string or byte chunk written to stdout and stderr (console, libraries, Node). */
export function installLogRedaction(): void {
  if (installed) return;
  installed = true;
  for (const stream of [process.stdout, process.stderr]) {
    const write = stream.write.bind(stream) as Write;
    stream.write = ((chunk: unknown, ...rest: unknown[]) => {
      let safe = chunk;
      if (typeof chunk === "string") {
        safe = redactSecrets(chunk);
      } else if (chunk instanceof Uint8Array) {
        const text = Buffer.from(chunk).toString("utf8");
        const redacted = redactSecrets(text);
        if (redacted !== text) safe = redacted;
      }
      return (write as (...args: unknown[]) => boolean)(safe, ...rest);
    }) as Write;
  }
}

/** Redacts string response bodies (every res.json and res.send of text). Binary bodies pass as-is. */
export function redactResponses(): RequestHandler {
  return (_req, res, next) => {
    const send = res.send.bind(res);
    res.send = ((body?: unknown) => send(typeof body === "string" ? redactSecrets(body) : body)) as typeof res.send;
    next();
  };
}
