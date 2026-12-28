import type { RequestHandler } from "express";
import { errorMessage, errorStatus } from "../errors.ts";
import { magisterLog, magisterTimed } from "../magister-log.ts";
import { assertGradeInputText, gradeTranslation, readGrading } from "../magister.ts";
import { respondWithTutorWork } from "../tutor-response.ts";
import type { Difficulty, Direction, GradeInput, GradeResult } from "../tutor-types.ts";
import { DIFFICULTIES, DIRECTIONS, sendError } from "../validate.ts";

/** Grades the attempt, with the outcome and the timing written to the log (sizes only, never the text). */
async function gradeLogged(input: GradeInput): Promise<GradeResult> {
  const request = {
    direction: input.direction,
    difficulty: input.difficulty,
    grading: input.grading,
    sourceChars: input.sourceText.length,
    studentChars: input.studentTranslation.length,
  };
  try {
    const result = await magisterTimed("http.grade", request, () => gradeTranslation(input));
    magisterLog("http.grade.response", { verdict: result.verdict, score: result.score });
    return result;
  } catch (err) {
    magisterLog("http.grade.failed", { message: errorMessage(err), status: errorStatus(err) });
    throw err;
  }
}

export const grade: RequestHandler = async (req, res) => {
  const direction = req.body?.direction as Direction;
  const sourceText = String(req.body?.sourceText ?? "").trim();
  const studentTranslation = String(req.body?.studentTranslation ?? "");
  const referenceTranslation = req.body?.referenceTranslation ? String(req.body.referenceTranslation) : undefined;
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

  let input: GradeInput;
  try {
    input = {
      direction,
      difficulty: difficulty && DIFFICULTIES.has(difficulty) ? difficulty : undefined,
      sourceText,
      studentTranslation,
      referenceTranslation,
      grading: readGrading(req.body?.grading),
    };
    assertGradeInputText({ ...input, studentTranslation: studentTranslation.trim() });
  } catch (err) {
    sendError(res, err);
    return;
  }

  await respondWithTutorWork(req, res, "grade", () => gradeLogged(input));
};
