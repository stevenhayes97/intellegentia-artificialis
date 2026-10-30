import type { RequestHandler } from "express";
import { wordOfTheDay } from "../dictionary/daily.ts";

export const dailyNoun: RequestHandler = (_req, res) => {
  const noun = wordOfTheDay(new Date());
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, ...noun });
};
