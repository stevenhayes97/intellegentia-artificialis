import type { RequestHandler } from "express";
import { suggestWords } from "../dictionary/suggest.ts";

export const suggest: RequestHandler = (req, res) => {
  const raw = req.query.q;
  const query = Array.isArray(raw) ? raw[0] : raw;
  res.json(suggestWords(typeof query === "string" ? query : ""));
};
