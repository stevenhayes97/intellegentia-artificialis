import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";
import { errorMessage, errorStatus } from "../errors.ts";
import { parseGenerateBody } from "../generate-request.ts";
import { magisterLog, magisterTimed, tutorTrace } from "../magister-log.ts";
import { generatePrompt, generateSentences } from "../magister.ts";
import {
  logSentenceGenerateError,
  logSentenceGenerateErrorDetached,
  logSentenceGenerateInfo,
  runWithSentenceGenerateLog,
} from "../sentence-generate-log.ts";
import { respondWithTutorWork } from "../tutor-response.ts";
import type { GenerateInput } from "../tutor-types.ts";

/** Generates the sentences, with the start, the outcome, and the timing written to the logs. */
async function generateLogged(input: GenerateInput, requestId: string) {
  const request = { direction: input.direction, difficulty: input.difficulty, count: input.count ?? 1 };
  logSentenceGenerateInfo("http.generate.start", { prompt: generatePrompt(input), details: request });
  try {
    const sentences = await magisterTimed("http.generate", request, () => generateSentences(input));
    logSentenceGenerateInfo("http.generate.ok", {
      details: { sentenceCount: sentences.length, httpStatus: 200 },
    });
    magisterLog("http.generate.response", { sentenceCount: sentences.length });
    return { ok: true, workflow: "generate", sentences };
  } catch (err) {
    const message = errorMessage(err);
    const status = errorStatus(err);
    logSentenceGenerateError("http.generate.failed", message, { details: { httpStatus: status } });
    tutorTrace("http.generate.failed", { message, status, requestId });
    magisterLog("http.generate.failed", { message, status });
    throw err;
  }
}

export const generate: RequestHandler = async (req, res) => {
  const requestId = randomUUID();

  const parsed = parseGenerateBody(req.body);
  if (!parsed.ok) {
    logSentenceGenerateErrorDetached({
      requestId,
      event: "http.generate.invalid_request",
      message: parsed.message,
      details: JSON.stringify({ httpStatus: 400 }),
    });
    res.status(400).json({
      ok: false,
      error: { code: "invalid_request", message: parsed.message },
    });
    return;
  }

  const input = parsed.value;
  await respondWithTutorWork(req, res, "generate", () =>
    runWithSentenceGenerateLog({ requestId, theme: input.theme }, () => generateLogged(input, requestId)),
  );
};
