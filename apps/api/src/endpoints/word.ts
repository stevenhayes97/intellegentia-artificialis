import type { RequestHandler } from "express";
import { loadWord } from "../dictionary/word.ts";
import { latinLetterform } from "./latin-letterform.ts";

export const word: RequestHandler = (req, res) => {
  const param = req.params.key;
  const key = Array.isArray(param) ? param[0] : param;
  const detail = loadWord(key ?? "", latinLetterform(req));
  if (!detail) {
    res.status(404).json({
      ok: false,
      error: { code: "not_found", message: "No entry for that word." },
    });
    return;
  }
  res.json(detail);
};
