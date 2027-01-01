import type { RequestHandler } from "express";
import { dailyVocabulary } from "../daily-vocabulary.ts";
import { wordOfTheDay } from "../dictionary/daily.ts";
import { latinLetterform } from "./latin-letterform.ts";

export const dailyNoun: RequestHandler = (req, res) => {
  const noun = wordOfTheDay(new Date(), latinLetterform(req));
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, ...noun });
};

/** GET /api/daily-vocabulary: the day's five words, as flashcards. */
export const dailyVocabularyCards: RequestHandler = (req, res) => {
  const cards = dailyVocabulary(new Date(), latinLetterform(req));
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, cards });
};
