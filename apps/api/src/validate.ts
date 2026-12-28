import type { Response } from "express";
import { errorStatus } from "./errors.ts";
import type { Difficulty, Direction } from "./tutor-types.ts";

export const DIRECTIONS = new Set<Direction>(["en-la", "la-en"]);
export const DIFFICULTIES = new Set<Difficulty>(["beginner", "elementary", "intermediate", "advanced", "expert"]);

export function sendError(res: Response, err: unknown) {
  const status = errorStatus(err);
  const message = err instanceof Error ? err.message : "Unexpected error.";
  res.status(status || 500).json({
    ok: false,
    error: { code: status === 400 ? "invalid_request" : "tutor_failed", message },
  });
}
