import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  closeAllTutorJobsForTests,
  createTutorJob,
  getTutorJobSnapshot,
  tutorJobCountForTests,
  tutorJobPollBody,
} from "./tutor-jobs.ts";

describe("tutor jobs", () => {
  afterEach(() => {
    closeAllTutorJobsForTests();
  });

  // Checks that a tutor job is pending or running at first, then done, and that its poll body carries the workflow.
  // The async generate and grade flow depends on these snapshots to tell the client when the result is ready.
  it("returns pending then done snapshots", async () => {
    const job = createTutorJob("generate", async () => ({
      ok: true,
      workflow: "generate",
      sentences: [],
    }));
    assert.equal(tutorJobCountForTests(), 1);

    const early = getTutorJobSnapshot(job.id);
    assert.ok(early);
    assert.match(early.status, /pending|running/);

    await new Promise((resolve) => setTimeout(resolve, 20));

    const done = getTutorJobSnapshot(job.id);
    assert.ok(done);
    assert.equal(done?.status, "done");

    const poll = tutorJobPollBody(done!);
    assert.equal(poll.status, "done");
    assert.equal(poll.workflow, "generate");
  });

  // Checks that an error thrown by the background work marks the job failed and the poll body returns ok false with the error message.
  // Without this a failed Magister call would leave the client polling forever or show no reason for the failure.
  it("records failures from background work", async () => {
    const job = createTutorJob("grade", async () => {
      throw Object.assign(new Error("Magister timed out."), { status: 503 });
    });
    await new Promise((resolve) => setTimeout(resolve, 20));

    const failed = getTutorJobSnapshot(job.id);
    assert.ok(failed);
    assert.equal(failed?.status, "failed");
    const body = tutorJobPollBody(failed!);
    assert.equal(body.ok, false);
    assert.equal((body as { error: { message: string } }).error.message, "Magister timed out.");
  });
});
