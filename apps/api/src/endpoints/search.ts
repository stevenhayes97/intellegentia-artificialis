import type { RequestHandler } from "express";
import { searchForms } from "../dictionary/search.ts";
import { latinLetterform } from "./latin-letterform.ts";
import { parseSearchMode } from "./search-mode.ts";

export const search: RequestHandler = (req, res) => {
  const raw = req.query.q;
  const query = Array.isArray(raw) ? raw[0] : raw;
  const mode = parseSearchMode(req.query.mode);
  res.json(
    searchForms(typeof query === "string" ? query : "", {
      letterform: latinLetterform(req),
      mode,
    }),
  );
};
