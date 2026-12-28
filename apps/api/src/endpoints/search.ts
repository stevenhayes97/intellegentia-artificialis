import type { RequestHandler } from "express";
import { searchForms } from "../dictionary/search.ts";
import { queryText, wordListOptions } from "./query.ts";

export const search: RequestHandler = (req, res) => {
  res.json(searchForms(queryText(req.query.q), wordListOptions(req)));
};
