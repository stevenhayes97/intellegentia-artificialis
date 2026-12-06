import { Router, type RequestHandler } from "express";
import rateLimit from "express-rate-limit";
import { gradeReport } from "../endpoints/grade-report.ts";
import { readPositiveInt, sharedLimiter } from "../tutor-budget.ts";

/**
 * Default ceiling on disputes filed from the app across all clients, per 24 hours. Each one opens
 * a GitHub issue that starts a Claude workflow run, so per-IP limits alone are not enough.
 */
export const DEFAULT_GRADE_REPORT_GLOBAL_DAILY_LIMIT = 20;

export function readGradeReportGlobalDailyLimit(env: NodeJS.ProcessEnv = process.env): number {
  return readPositiveInt(env.GRADE_REPORT_GLOBAL_DAILY_LIMIT, DEFAULT_GRADE_REPORT_GLOBAL_DAILY_LIMIT);
}

/** Rejected reports and failed GitHub calls give their slot back. */
export function gradeReportGlobalLimiter(limit = readGradeReportGlobalDailyLimit()): RequestHandler {
  return sharedLimiter({
    windowMs: 24 * 60 * 60 * 1000,
    limit,
    key: "grade-report-global",
    code: "report_limit",
    message: "The daily limit for grading reports has been reached. Try again later.",
  });
}

/** A fresh router (and limiter state) per app, so tests do not share counts. */
export function createGradeReportRouter(globalLimiter: RequestHandler = gradeReportGlobalLimiter()): Router {
  const router = Router();
  router.post(
    "/grade-report",
    rateLimit({
      windowMs: 60000,
      limit: 3,
    }),
    globalLimiter,
    gradeReport,
  );
  return router;
}
