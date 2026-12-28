import type { RequestHandler } from "express";
import { lookupParadigm } from "../dictionary/paradigm-lookup.ts";
import { latinLetterform } from "./latin-letterform.ts";
import { queryText } from "./query.ts";

export const paradigm: RequestHandler = (req, res) => {
  const kind = req.query.kind === "verb" ? "verb" : "noun";
  const hit = lookupParadigm(queryText(req.query.q), kind, latinLetterform(req));
  if (!hit) {
    res.status(404).json({
      ok: false,
      error: { code: "not_found", message: "No entry for that word." },
    });
    return;
  }
  res.json(hit);
};
