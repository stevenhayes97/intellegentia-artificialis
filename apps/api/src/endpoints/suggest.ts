import type { RequestHandler } from "express";
import { suggestWithForms } from "../dictionary/search.ts";
import { latinLetterform } from "./latin-letterform.ts";

export const suggest: RequestHandler = (req, res) => {
  const raw = req.query.q;
  const query = Array.isArray(raw) ? raw[0] : raw;
  res.json(suggestWithForms(typeof query === "string" ? query : "", latinLetterform(req)));
};
