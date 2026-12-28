/** Errors that carry the HTTP status their route should answer with, and helpers to read them back. */

/** Throws an error that `sendError` answers with `status` (502 by default: an upstream model or service failed). */
export function fail(message: string, status = 502): never {
  throw Object.assign(new Error(message), { status });
}

export function hasStatus(err: unknown): err is { status: unknown } {
  return typeof err === "object" && err !== null && "status" in err;
}

/** The HTTP status carried by an error, or 500 for any other error. */
export function errorStatus(err: unknown): number {
  return hasStatus(err) ? Number(err.status) : 500;
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
