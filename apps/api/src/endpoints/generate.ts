import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";
import { parseGenerateBody } from "../generate-request.ts";
import { magisterLog, magisterTimed, tutorTrace } from "../magister-log.ts";
import { generatePrompt, generateSentences } from "../magister.ts";
import {
  logSentenceGenerateError,
  logSentenceGenerateErrorDetached,
  logSentenceGenerateInfo,
  runWithSentenceGenerateLog,
} from "../sentence-generate-log.ts";
import { readTutorSessionHeader } from "../tutor-session.ts";
import { sendError } from "../validate.ts";

export const generate: RequestHandler = async (req, res) => {
  const requestId = randomUUID();
  const tutorSessionId = readTutorSessionHeader(req);

  const parsed = parseGenerateBody(req.body);
  if (!parsed.ok) {
    logSentenceGenerateErrorDetached({
      requestId,
      tutorSessionId: tutorSessionId ?? null,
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

  await runWithSentenceGenerateLog(
    { requestId, tutorSessionId, theme: input.theme },
    async () => {
      logSentenceGenerateInfo("http.generate.start", {
        prompt: generatePrompt(input),
        details: {
          direction: input.direction,
          difficulty: input.difficulty,
          count: input.count ?? 1,
        },
      });

      try {
        const sentences = await magisterTimed(
          "http.generate",
          {
            direction: input.direction,
            difficulty: input.difficulty,
            count: input.count ?? 1,
          },
          () => generateSentences(input, tutorSessionId),
        );
        logSentenceGenerateInfo("http.generate.ok", {
          details: { sentenceCount: sentences.length, httpStatus: 200 },
        });
        magisterLog("http.generate.response", { sentenceCount: sentences.length });
        res.json({ ok: true, workflow: "generate", sentences });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const status =
          err && typeof err === "object" && "status" in err
            ? Number((err as { status: unknown }).status)
            : 500;
        logSentenceGenerateError("http.generate.failed", message, {
          details: { httpStatus: status },
        });
        tutorTrace("http.generate.failed", { message, status, requestId });
        magisterLog("http.generate.failed", { message, status });
        sendError(res, err);
      }
    },
  );
};
