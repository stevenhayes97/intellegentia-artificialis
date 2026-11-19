import type { RequestHandler } from "express";
import { lookupCurated } from "../dictionary/curated-lookup.ts";
import type { SearchMode } from "../dictionary/search.ts";
import { latinLetterform } from "./latin-letterform.ts";

function lookupMode(raw: unknown): SearchMode | undefined {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string") return undefined;
  const folded = value.trim().toLowerCase();
  if (folded === "english") return "english";
  if (folded === "dictionary") return "dictionary";
  return undefined;
}

function lookupContext(raw: unknown): string | undefined {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

export const lookup: RequestHandler = (req, res) => {
  const raw = req.query.q;
  const query = Array.isArray(raw) ? raw[0] : raw;
  res.json(
    lookupCurated(typeof query === "string" ? query : "", {
      letterform: latinLetterform(req),
      mode: lookupMode(req.query.mode),
      contextLatin: lookupContext(req.query.context),
    }),
  );
};