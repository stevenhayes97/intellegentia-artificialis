import { Router } from "express";
import rateLimit from "express-rate-limit";
import { grade } from "../endpoints/grade.ts";

export const gradeRouter = Router();

gradeRouter.post(
  "/grade",
  rateLimit({
    windowMs: 60000,
    limit: 5,
  }),
  grade,
);
