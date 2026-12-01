import { Router } from "express";
import rateLimit from "express-rate-limit";
import { tutorJob } from "../endpoints/tutor-job.ts";

export const tutorJobRouter = Router();

tutorJobRouter.get(
  "/tutor/job/:jobId",
  rateLimit({
    windowMs: 60000,
    limit: 120,
  }),
  tutorJob,
);
