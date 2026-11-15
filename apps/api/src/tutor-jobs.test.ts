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

  it("returns pending then done snapshots", async () => {
    const job = createTutorJob("generate", undefined, async () => ({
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

  it("records failures from background work", async () => {
    const job = createTutorJob("grade", undefined, async () => {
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