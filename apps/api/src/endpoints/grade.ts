import type { RequestHandler } from "express";
import { magisterLog, magisterTimed } from "../magister-log.ts";
import {
  assertGradeInputText,
  gradeTranslation,
  readGrading,
  type Difficulty,
  type Direction,
} from "../magister.ts";
import { tutorAsyncRequested } from "../tutor-async.ts";
import { createTutorJob } from "../tutor-jobs.ts";
import { readTutorSessionHeader } from "../tutor-session.ts";
import { DIFFICULTIES, DIRECTIONS, sendError } from "../validate.ts";

export const grade: RequestHandler = async (req, res) => {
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

  let grading;
  try {
    grading = readGrading(req.body?.grading);
    assertGradeInputText({ sourceText, studentTranslation: studentTranslation.trim(), referenceTranslation });
  } catch (err) {
    sendError(res, err);
    return;
  }

  const tutorSessionId = readTutorSessionHeader(req);

  if (tutorAsyncRequested(req)) {
    const gradeInput = {
      direction,
      difficulty: difficulty && DIFFICULTIES.has(difficulty) ? difficulty : undefined,
      sourceText,
      studentTranslation,
      referenceTranslation,
      grading,
    };
    const job = createTutorJob("grade", tutorSessionId, async () =>
      magisterTimed(
        "http.grade",
        {
          direction,
          difficulty: gradeInput.difficulty,
          grading,
          sourceChars: sourceText.length,
          studentChars: studentTranslation.length,
        },
        () => gradeTranslation(gradeInput, tutorSessionId),
      ),
    );
    res.status(202).json({
      ok: true,
      async: true,
      jobId: job.id,
      status: "pending",
      workflow: "grade",
    });
    return;
  }

  try {
    const result = await magisterTimed(
      "http.grade",
      {
        direction,
        difficulty: difficulty && DIFFICULTIES.has(difficulty) ? difficulty : undefined,
        grading,
        sourceChars: sourceText.length,
        studentChars: studentTranslation.length,
      },
      () =>
        gradeTranslation(
          {
            direction,
            difficulty: difficulty && DIFFICULTIES.has(difficulty) ? difficulty : undefined,
            sourceText,
            studentTranslation,
            referenceTranslation,
            grading,
          },
          tutorSessionId,
        ),
    );
    magisterLog("http.grade.response", { verdict: result.verdict, score: result.score });
    res.json(result);
  } catch (err) {
    magisterLog("http.grade.failed", {
      message: err instanceof Error ? err.message : String(err),
      status:
        err && typeof err === "object" && "status" in err ? Number((err as { status: unknown }).status) : 500,
    });
    sendError(res, err);
  }
};
