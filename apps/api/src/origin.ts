export function publicOrigin(value: string | undefined, fallback: string): string {
  const raw = (value ?? "").trim().replace(/\/+$/, "") || fallback;
  if (/^https?:\/\//i.test(raw)) return raw;
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(raw);
  return `${local ? "http" : "https"}://${raw}`;
}
