import { Router } from "express";
import rateLimit from "express-rate-limit";
import { generate } from "../endpoints/generate.ts";

export const generateRouter = Router();

generateRouter.post(
  "/generate",
  rateLimit({
    windowMs: 60000,
    limit: 5,
  }),
  generate,
);
