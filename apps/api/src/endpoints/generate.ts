import type { RequestHandler } from "express";
import { generateSentence, type Difficulty, type Direction } from "../magister.ts";
import { DIFFICULTIES, DIRECTIONS, sendError } from "../validate.ts";

export const generate: RequestHandler = async (req, res) => {
  const direction = req.body?.direction as Direction;
  const difficulty = (req.body?.difficulty ?? "beginner") as Difficulty;
  const theme = req.body?.theme;

  if (!DIRECTIONS.has(direction)) {
    res.status(400).json({
      ok: false,
      error: { code: "invalid_request", message: "direction must be en-la or la-en." },
    });
    return;
  }
  if (!DIFFICULTIES.has(difficulty)) {
    res.status(400).json({
      ok: false,
      error: { code: "invalid_request", message: "difficulty must be beginner, intermediate, or advanced." },
    });
    return;
  }
  if (theme !== undefined && theme !== null && typeof theme !== "string") {
    res.status(400).json({
      ok: false,
      error: { code: "invalid_request", message: "theme must be a string." },
    });
    return;
  }

  try {
    const sentence = await generateSentence(
      direction,
      difficulty,
      typeof theme === "string" ? theme : undefined,
    );
    res.json({ ok: true, workflow: "generate", sentences: [sentence] });
  } catch (err) {
    sendError(res, err);
  }
};
