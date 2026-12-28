import type { Request } from "express";
import { parsePartOfSpeechFilters } from "../dictionary/part-of-speech.ts";
import { latinLetterform } from "./latin-letterform.ts";
import { parseSearchMode } from "./search-mode.ts";

/** A query parameter as text: the first value when it is repeated, "" when it is missing. */
export function queryText(raw: unknown): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" ? value : "";
}

/** The options /api/search and /api/words share. Part-of-speech filters need a single language. */
export function wordListOptions(req: Request) {
  const mode = parseSearchMode(req.query.mode);
  const filterable = mode === "english" || mode === "latin";
  return {
    letterform: latinLetterform(req),
    mode,
    partsOfSpeech: filterable ? parsePartOfSpeechFilters(req.query.pos) : undefined,
  };
}
