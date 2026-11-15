import { randomUUID } from "node:crypto";
import { magisterLog } from "./magister-log.ts";
import { holdTutorSessionIdle, releaseTutorSessionIdle } from "./tutor-session.ts";

export type TutorJobKind = "generate" | "grade";
export type TutorJobStatus = "pending" | "running" | "done" | "failed";

type TutorJobError = { code: string; message: string; status: number };

type TutorJobRecord = {
  id: string;
  kind: TutorJobKind;
  status: TutorJobStatus;
  createdAt: number;
  updatedAt: number;
  tutorSessionId: string | null;
  result: unknown;
  error: TutorJobError | null;
};

const jobs = new Map<string, TutorJobRecord>();

/** Drop finished jobs after this long; pending/running jobs may live until tutor HTTP timeout. */
const JOB_RETENTION_MS = 30 * 60 * 1000;

const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function purgeExpiredJobs(): void {
  const now = Date.now();
  for (const [id, job] of jobs) {
    if (now - job.updatedAt < JOB_RETENTION_MS) continue;
    if (job.status === "pending" || job.status === "running") continue;
    jobs.delete(id);
  }
}

export function createTutorJob(
  kind: TutorJobKind,
  tutorSessionId: string | undefined,
  work: () => Promise<unknown>,
): TutorJobRecord {
  purgeExpiredJobs();
  const session =
    tutorSessionId && SESSION_ID.test(tutorSessionId.trim()) ? tutorSessionId.trim() : null;
  const job: TutorJobRecord = {
    id: randomUUID(),
    kind,
    status: "pending",
    createdAt: Date.now(),
    updatedAt: Date.now(),
    tutorSessionId: session,
    result: null,
    error: null,
  };
  jobs.set(job.id, job);
  magisterLog("tutor_job.created", { jobId: job.id, kind, tutorSessionId: session });

  void (async () => {
    job.status = "running";
    job.updatedAt = Date.now();
    holdTutorSessionIdle(session ?? undefined);
    try {
      const result = await work();
      job.status = "done";
      job.result = result;
      job.updatedAt = Date.now();
      magisterLog("tutor_job.done", { jobId: job.id, kind });
    } catch (err) {
      const status =
        err && typeof err === "object" && "status" in err
          ? Number((err as { status: unknown }).status)
          : 500;
      const message = err instanceof Error ? err.message : "Unexpected error.";
      job.status = "failed";
      job.error = {
        code: status === 400 ? "invalid_request" : "tutor_failed",
        message,
        status: status || 500,
      };
      job.updatedAt = Date.now();
      magisterLog("tutor_job.failed", { jobId: job.id, kind, message, status: job.error.status });
    } finally {
      releaseTutorSessionIdle(session ?? undefined);
    }
  })();

  return job;
}

export type TutorJobSnapshot =
  | {
      ok: true;
      jobId: string;
      kind: TutorJobKind;
      status: "pending" | "running";
    }
  | {
      ok: true;
      jobId: string;
      kind: TutorJobKind;
      status: "done";
      result: unknown;
    }
  | {
      ok: false;
      jobId: string;
      kind: TutorJobKind;
      status: "failed";
      error: TutorJobError;
    };

export function getTutorJobSnapshot(jobId: string): TutorJobSnapshot | null {
  const id = jobId.trim();
  if (!id || !SESSION_ID.test(id)) return null;
  const job = jobs.get(id);
  if (!job) return null;

  if (job.status === "done") {
    return {
      ok: true,
      jobId: job.id,
      kind: job.kind,
      status: "done",
      result: job.result,
    };
  }

  if (job.status === "failed" && job.error) {
    return {
      ok: false,
      jobId: job.id,
      kind: job.kind,
      status: "failed",
      error: job.error,
    };
  }

  return {
    ok: true,
    jobId: job.id,
    kind: job.kind,
    status: job.status === "running" ? "running" : "pending",
  };
}

/** Flatten a done job into the shape the web client expects (`workflow` + payload fields). */
export function tutorJobPollBody(snapshot: TutorJobSnapshot): Record<string, unknown> {
  if (snapshot.status === "pending" || snapshot.status === "running") {
    return {
      ok: true,
      jobId: snapshot.jobId,
      kind: snapshot.kind,
      status: snapshot.status,
    };
  }

  if (snapshot.status === "failed") {
    return {
      ok: false,
      jobId: snapshot.jobId,
      kind: snapshot.kind,
      status: "failed",
      error: snapshot.error,
    };
  }

  const result = snapshot.result;
  if (result !== null && typeof result === "object" && !Array.isArray(result)) {
    return {
      ...result,
      jobId: snapshot.jobId,
      status: "done",
    };
  }

  return {
    ok: true,
    jobId: snapshot.jobId,
    kind: snapshot.kind,
    status: "done",
    result,
  };
}

/** @internal Test helper */
export function closeAllTutorJobsForTests(): void {
  jobs.clear();
}

/** @internal Test helper */
export function tutorJobCountForTests(): number {
  return jobs.size;
}