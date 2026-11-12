import { Router } from "express";
import rateLimit from "express-rate-limit";
import { gradeReport } from "../endpoints/grade-report.ts";

export const gradeReportRouter = Router();

gradeReportRouter.post(
  "/grade-report",
  rateLimit({
    windowMs: 60000,
    limit: 3,
  }),
  gradeReport,
);
