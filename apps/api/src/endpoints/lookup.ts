import type { RequestHandler } from "express";
import { lookupCurated } from "../dictionary/curated-lookup.ts";
import { latinLetterform } from "./latin-letterform.ts";
import { queryText } from "./query.ts";
import { parseSearchMode } from "./search-mode.ts";

export const lookup: RequestHandler = (req, res) => {
  res.json(
    lookupCurated(queryText(req.query.q), {
      letterform: latinLetterform(req),
      mode: parseSearchMode(req.query.mode),
      contextLatin: queryText(req.query.context).trim() || undefined,
    }),
  );
};
