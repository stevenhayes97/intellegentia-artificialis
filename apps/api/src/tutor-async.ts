import type { Request } from "express";

/** When set, generate/grade return 202 + jobId and finish in the background (mobile-safe). */
export function tutorAsyncRequested(req: Request): boolean {
  const raw = req.headers["x-tutor-async"];
  if (typeof raw !== "string") return false;
  const value = raw.trim().toLowerCase();
  return value === "1" || value === "true" || value === "yes";
}
