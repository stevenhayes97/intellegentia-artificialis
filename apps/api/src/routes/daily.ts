import { Router } from "express";
import { dailyNoun, dailyVocabularyCards } from "../endpoints/daily.ts";

export const dailyRouter = Router();

dailyRouter.get("/word-of-the-day", dailyNoun);
dailyRouter.get("/daily-vocabulary", dailyVocabularyCards);
