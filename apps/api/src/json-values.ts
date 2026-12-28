/** Readers for untyped JSON (model replies, request bodies) that never throw. */

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

/** The trimmed string, or "" for anything else. */
export function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** The first of `values` that is a non-blank string, trimmed; "" when none is. */
export function firstString(...values: unknown[]): string {
  for (const value of values) {
    const text = asString(value);
    if (text) return text;
  }
  return "";
}

/** The strings in a list, as they are; [] when the value is not a list. */
export function stringItems(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}
