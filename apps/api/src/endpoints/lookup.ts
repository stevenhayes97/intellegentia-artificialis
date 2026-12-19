import type { RequestHandler } from "express";
import { lookupCurated } from "../dictionary/curated-lookup.ts";
import { latinLetterform } from "./latin-letterform.ts";
import { parseSearchMode } from "./search-mode.ts";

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
      mode: parseSearchMode(req.query.mode),
      contextLatin: lookupContext(req.query.context),
    }),
  );
};
