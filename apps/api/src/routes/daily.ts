import { Router } from "express";
import { dailyNoun } from "../endpoints/daily.ts";

export const dailyRouter = Router();

dailyRouter.get("/word-of-the-day", dailyNoun);
