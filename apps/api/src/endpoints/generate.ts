import type { RequestHandler } from "express";
import { parseGenerateBody } from "../generate-request.ts";
import { generateSentences } from "../magister.ts";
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
    const sentences = await generateSentences(parsed.value);
    res.json({ ok: true, workflow: "generate", sentences });
  } catch (err) {
    sendError(res, err);
  }
};
