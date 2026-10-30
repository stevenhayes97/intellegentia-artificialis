import type { RequestHandler } from "express";
import { lookupParadigm } from "../dictionary/paradigm-lookup.ts";

export const paradigm: RequestHandler = (req, res) => {
  const query = req.query.q;
  const kind = req.query.kind === "verb" ? "verb" : "noun";
  const text = Array.isArray(query) ? query[0] : query;
  const hit = lookupParadigm(typeof text === "string" ? text : "", kind);
  if (!hit) {
    res.status(404).json({
      ok: false,
      error: { code: "not_found", message: "No entry for that word." },
    });
    return;
  }
  res.json(hit);
};
