import type { Response } from "express";
import type { Difficulty, Direction } from "../magister.ts";

export const DIRECTIONS = new Set<Direction>(["en-la", "la-en"]);
export const DIFFICULTIES = new Set<Difficulty>(["beginner", "intermediate", "advanced"]);

export function sendError(res: Response, err: unknown) {
  const status = typeof err === "object" && err && "status" in err ? Number(err.status) : 500;
  const message = err instanceof Error ? err.message : "Unexpected error.";
  res.status(status || 500).json({
    ok: false,
    error: { code: status === 400 ? "invalid_request" : "tutor_failed", message },
  });
}
