import type { RequestHandler } from "express";
import { drawFlashcards, flashcardThemes, parseFlashcardQuery } from "../flashcards.ts";
import { latinLetterform } from "./latin-letterform.ts";

/** GET /api/flashcards?count=25&theme=all&declensions=1,2&parts=noun,verb&conjugations=1,2,3,4,irregular */
export const flashcards: RequestHandler = (req, res) => {
  const parsed = parseFlashcardQuery(req.query as Record<string, unknown>);
  if (!parsed.ok) {
    res.status(400).json({ ok: false, error: { code: "invalid_request", message: parsed.message } });
    return;
  }
  const deck = drawFlashcards(parsed.request, latinLetterform(req));
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, ...deck });
};

/** GET /api/flashcards/themes: the ladder units a deck can be drawn from. */
export const flashcardThemeList: RequestHandler = (_req, res) => {
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.json({ ok: true, themes: flashcardThemes() });
};
