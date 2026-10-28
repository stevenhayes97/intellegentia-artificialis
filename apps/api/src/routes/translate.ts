import { Router } from "express";
import rateLimit from "express-rate-limit";
import { translate } from "../endpoints/translate.ts";

export const translateRouter = Router();

translateRouter.post(
  "/translate",
  rateLimit({
    windowMs: 60000,
    limit: 5,
  }),
  translate,
);
