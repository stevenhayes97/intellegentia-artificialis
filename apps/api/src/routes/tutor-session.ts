import { Router } from "express";
import rateLimit from "express-rate-limit";
import { sendError } from "../validate.ts";
import { tutorJob } from "../endpoints/tutor-job.ts";
import {
  closeTutorSession,
  createTutorSession,
  touchTutorSession,
  tutorWarmSessionEnabled,
} from "../tutor-session.ts";

export const tutorSessionRouter = Router();

tutorSessionRouter.get(
  "/tutor/job/:jobId",
  rateLimit({
    windowMs: 60000,
    limit: 120,
  }),
  tutorJob,
);

tutorSessionRouter.post(
  "/tutor/session/:sessionId/touch",
  rateLimit({
    windowMs: 60000,
    limit: 30,
  }),
  (req, res) => {
    const touched = touchTutorSession(String(req.params.sessionId ?? "").trim());
    if (!touched) {
      res.status(404).json({
        ok: false,
        error: { code: "not_found", message: "Unknown tutor session." },
      });
      return;
    }
    res.json(touched);
  },
);

tutorSessionRouter.post(
  "/tutor/session",
  rateLimit({
    windowMs: 60000,
    limit: 20,
  }),
  async (_req, res) => {
    if (!tutorWarmSessionEnabled()) {
      res.status(503).json({
        ok: false,
        error: {
          code: "unavailable",
          message: "Tutor warm sessions are not available.",
        },
      });
      return;
    }

    try {
      const body = await createTutorSession();
      res.json(body);
    } catch (err) {
      sendError(res, err);
    }
  },
);

tutorSessionRouter.delete(
  "/tutor/session/:sessionId",
  rateLimit({
    windowMs: 60000,
    limit: 40,
  }),
  (req, res) => {
    const sessionId = String(req.params.sessionId ?? "").trim();
    if (!sessionId) {
      res.status(400).json({
        ok: false,
        error: { code: "invalid_request", message: "sessionId is required." },
      });
      return;
    }
    closeTutorSession(sessionId);
    res.json({ ok: true });
  },
);
