import type { Request } from "express";
import { latinLetterformFromQuery, type LatinLetterform } from "../dictionary/latin.ts";

export function latinLetterform(req: Pick<Request, "query">): LatinLetterform {
  return latinLetterformFromQuery(req.query.letterform);
}
