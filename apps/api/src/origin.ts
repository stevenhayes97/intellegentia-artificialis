function normalizeOrigin(value: string): string {
  const raw = value.trim().replace(/\/+$/, "");
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(raw);
  return `${local ? "http" : "https"}://${raw}`;
}

export function publicOrigin(value: string | undefined, fallback: string): string {
  const normalized = normalizeOrigin((value ?? "").trim() || fallback);
  return normalized || fallback;
}

/** Comma-separated WEB_ORIGIN values for browser CORS (e.g. custom domain + Railway default). */
export function allowedWebOrigins(value: string | undefined, fallback: string): string[] {
  const parts = (value ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const origins =
    parts.length > 0 ? parts.map((part) => normalizeOrigin(part)).filter(Boolean) : [publicOrigin(value, fallback)];
  return [...new Set(origins)];
}
