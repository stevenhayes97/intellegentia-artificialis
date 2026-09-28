import { Router } from "express";
import { gradeTranslation, type Difficulty, type Direction } from "../magister.ts";
import { DIFFICULTIES, DIRECTIONS, sendError } from "./validate.ts";

export const gradeRouter = Router();

gradeRouter.post("/grade", async (req, res) => {
  const direction = req.body?.direction as Direction;
  const sourceText = String(req.body?.sourceText ?? "").trim();
  const studentTranslation = String(req.body?.studentTranslation ?? "");
  const referenceTranslation = req.body?.referenceTranslation
    ? String(req.body.referenceTranslation)
    : undefined;
  const difficulty = req.body?.difficulty as Difficulty | undefined;

  if (!DIRECTIONS.has(direction) || !sourceText) {
    res.status(400).json({
      ok: false,
      error: {
        code: "invalid_request",
        message: "direction and sourceText are required.",
      },
    });
    return;
  }

  try {
    const result = await gradeTranslation({
      direction,
      difficulty: difficulty && DIFFICULTIES.has(difficulty) ? difficulty : undefined,
      sourceText,
      studentTranslation,
      referenceTranslation,
    });
    res.json(result);
  } catch (err) {
    sendError(res, err);
  }
});
