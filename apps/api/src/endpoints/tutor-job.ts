import type { RequestHandler } from "express";
import { getTutorJobSnapshot, tutorJobPollBody } from "../tutor-jobs.ts";

export const tutorJob: RequestHandler = (req, res) => {
  const jobId = String(req.params.jobId ?? "").trim();
  const snapshot = getTutorJobSnapshot(jobId);
  if (!snapshot) {
    res.status(404).json({
      ok: false,
      error: { code: "not_found", message: "Unknown tutor job." },
    });
    return;
  }

  const body = tutorJobPollBody(snapshot);
  if (snapshot.status === "failed") {
    res.status(snapshot.error.status || 500).json(body);
    return;
  }

  res.json(body);
};
