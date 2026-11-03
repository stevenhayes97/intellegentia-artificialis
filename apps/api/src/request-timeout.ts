const DEFAULT_REQUEST_TIMEOUT_MS = 300_000;
const MIN_REQUEST_TIMEOUT_MS = 60_000;
const MAX_REQUEST_TIMEOUT_MS = 600_000;

export function readRequestTimeoutMs(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.REQUEST_TIMEOUT_MS?.trim();
  if (!raw) return DEFAULT_REQUEST_TIMEOUT_MS;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < MIN_REQUEST_TIMEOUT_MS) return DEFAULT_REQUEST_TIMEOUT_MS;
  return Math.min(parsed, MAX_REQUEST_TIMEOUT_MS);
}

export { DEFAULT_REQUEST_TIMEOUT_MS, MAX_REQUEST_TIMEOUT_MS, MIN_REQUEST_TIMEOUT_MS };
