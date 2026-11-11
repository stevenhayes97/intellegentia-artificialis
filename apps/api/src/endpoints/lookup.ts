import type { RequestHandler } from "express";
import { lookupCurated } from "../dictionary/curated-lookup.ts";
import { latinLetterform } from "./latin-letterform.ts";

export const lookup: RequestHandler = (req, res) => {
  const raw = req.query.q;
  const query = Array.isArray(raw) ? raw[0] : raw;
  res.json(lookupCurated(typeof query === "string" ? query : "", latinLetterform(req)));
};
