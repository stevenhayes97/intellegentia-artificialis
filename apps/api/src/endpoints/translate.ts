import type { RequestHandler } from "express";

// Reserved for sentence translation through the agent.
// The router allows 5 requests per minute so the agent cannot be abused.
export const translate: RequestHandler = (_req, res) => {
  res.status(501).json({
    ok: false,
    error: {
      code: "not_implemented",
      message: "Sentence translation is not available yet.",
    },
  });
};
