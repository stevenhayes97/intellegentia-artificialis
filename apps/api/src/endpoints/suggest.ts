import type { RequestHandler } from "express";
import { suggestWithForms } from "../dictionary/search.ts";
import { queryText, wordListOptions } from "./query.ts";

export const suggest: RequestHandler = (req, res) => {
  res.json(suggestWithForms(queryText(req.query.q), wordListOptions(req)));
};
