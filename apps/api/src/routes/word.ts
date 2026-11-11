import { Router } from "express";
import { lookup } from "../endpoints/lookup.ts";
import { paradigm } from "../endpoints/paradigm.ts";
import { search } from "../endpoints/search.ts";
import { suggest } from "../endpoints/suggest.ts";
import { word } from "../endpoints/word.ts";

export const wordRouter = Router();

wordRouter.get("/lookup", lookup);
wordRouter.get("/search", search);
wordRouter.get("/paradigm", paradigm);
wordRouter.get("/words", suggest);
wordRouter.get("/words/:key", word);
