import { Router } from "express";
import { word } from "../endpoints/word.ts";

export const wordRouter = Router();

wordRouter.get("/words/:key", word);
