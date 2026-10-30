import { Router } from "express";
import { search } from "../endpoints/search.ts";
import { suggest } from "../endpoints/suggest.ts";
import { word } from "../endpoints/word.ts";

export const wordRouter = Router();

wordRouter.get("/search", search);
wordRouter.get("/words", suggest);
wordRouter.get("/words/:key", word);
