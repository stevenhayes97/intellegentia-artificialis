import { Router } from "express";
import { flashcards, flashcardThemeList } from "../endpoints/flashcards.ts";

export const flashcardsRouter = Router();

flashcardsRouter.get("/flashcards/themes", flashcardThemeList);
flashcardsRouter.get("/flashcards", flashcards);
