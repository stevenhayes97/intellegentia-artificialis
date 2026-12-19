import type { SearchMode } from "../dictionary/search.ts";

export function parseSearchMode(raw: unknown): SearchMode | undefined {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string") return undefined;
  const folded = value.trim().toLowerCase();
  if (folded === "english") return "english";
  if (folded === "latin") return "latin";
  if (folded === "dictionary" || folded === "both") return "dictionary";
  return undefined;
}
