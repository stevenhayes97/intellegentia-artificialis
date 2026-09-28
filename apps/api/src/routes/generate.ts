import { Router } from "express";
import { generateSentence, type Difficulty, type Direction } from "../magister.ts";
import { DIFFICULTIES, DIRECTIONS, sendError } from "./validate.ts";

export const generateRouter = Router();

generateRouter.post("/generate", async (req, res) => {
  const direction = req.body?.direction as Direction;
  const difficulty = (req.body?.difficulty ?? "beginner") as Difficulty;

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

  try {
    const sentence = await generateSentence(direction, difficulty);
    res.json({ ok: true, workflow: "generate", sentences: [sentence] });
  } catch (err) {
    sendError(res, err);
  }
});
