import type { RequestHandler } from "express";
import { wordOfTheDay } from "../dictionary/daily.ts";
import { latinLetterform } from "./latin-letterform.ts";

export const dailyNoun: RequestHandler = (req, res) => {
  const noun = wordOfTheDay(new Date(), latinLetterform(req));
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, ...noun });
};
