import type { RequestHandler } from "express";
import { parseGenerateBody } from "../generate-request.ts";
import { magisterLog, magisterTimed, tutorTrace } from "../magister-log.ts";
import { generateSentences } from "../magister.ts";
import { readTutorSessionHeader } from "../tutor-session.ts";
import { sendError } from "../validate.ts";

export const generate: RequestHandler = async (req, res) => {
  const parsed = parseGenerateBody(req.body);
  if (!parsed.ok) {
    res.status(400).json({
      ok: false,
      error: { code: "invalid_request", message: parsed.message },
    });
    return;
  }

  try {
    const sentences = await magisterTimed(
      "http.generate",
      {
        direction: parsed.value.direction,
        difficulty: parsed.value.difficulty,
        count: parsed.value.count ?? 1,
      },
      () => generateSentences(parsed.value, readTutorSessionHeader(req)),
    );
    magisterLog("http.generate.response", { sentenceCount: sentences.length });
    res.json({ ok: true, workflow: "generate", sentences });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status =
      err && typeof err === "object" && "status" in err ? Number((err as { status: unknown }).status) : 500;
    tutorTrace("http.generate.failed", { message, status });
    magisterLog("http.generate.failed", { message, status });
    sendError(res, err);
  }
};
