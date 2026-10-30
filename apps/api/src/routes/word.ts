import { Router } from "express";
import { suggest } from "../endpoints/suggest.ts";
import { word } from "../endpoints/word.ts";

export const wordRouter = Router();

wordRouter.get("/words", suggest);
wordRouter.get("/words/:key", word);
