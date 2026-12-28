import type { Request, Response } from "express";
import { tutorAsyncRequested } from "./tutor-async.ts";
import { createTutorJob, type TutorJobKind } from "./tutor-jobs.ts";
import { sendError } from "./validate.ts";

/**
 * Answers a generate or grade request with what `work` returns. A client that asked for a
 * background job gets 202 and a job id to poll at once; any other waits for the result.
 */
export async function respondWithTutorWork(
  req: Request,
  res: Response,
  workflow: TutorJobKind,
  work: () => Promise<unknown>,
): Promise<void> {
  if (tutorAsyncRequested(req)) {
    const job = createTutorJob(workflow, work);
    res.status(202).json({ ok: true, async: true, jobId: job.id, status: "pending", workflow });
    return;
  }
  try {
    res.json(await work());
  } catch (err) {
    sendError(res, err);
  }
}
