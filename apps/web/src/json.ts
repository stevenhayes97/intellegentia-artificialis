/** Readers for untyped JSON from the API, so a malformed field becomes null or empty instead of a crash. */

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

export function stringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/** The string as sent, or null when it is missing or blank. */
export function nonBlankOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

export function numberOrNull(value: unknown): number | null {
  return typeof value === "number" ? value : null;
}

/** The value when it is one of `allowed`, else null. */
export function oneOf<T extends string>(allowed: ReadonlySet<T>, value: unknown): T | null {
  return typeof value === "string" && allowed.has(value as T) ? (value as T) : null;
}

export function stringItems(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

/** Reads each item of a list, dropping the ones `read` returns null for; [] when the value is not a list. */
export function readItems<T>(value: unknown, read: (item: unknown) => T | null): T[] {
  return Array.isArray(value) ? value.flatMap((item) => read(item) ?? []) : [];
}
