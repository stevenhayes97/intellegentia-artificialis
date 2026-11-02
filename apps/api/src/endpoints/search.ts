import type { RequestHandler } from "express";
import { searchForms } from "../dictionary/search.ts";
import { latinLetterform } from "./latin-letterform.ts";

export const search: RequestHandler = (req, res) => {
  const raw = req.query.q;
  const query = Array.isArray(raw) ? raw[0] : raw;
  res.json(searchForms(typeof query === "string" ? query : "", latinLetterform(req)));
};
