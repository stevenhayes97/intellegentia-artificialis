import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { after, before, describe, it } from "node:test";
import {
  generateUiContractApiResponse,
  generateUiContractRequestBody,
  loadGenerateUiContractFixture,
} from "../../../agent/fixtures/generate-ui-contract.ts";
import { createApp } from "./app.ts";
import { validateGeneratedSentences } from "./generate-context.ts";
import { magisterTestHooks } from "./magister.ts";

describe("POST /api/generate UI contract (stubbed Magister)", () => {
  let server: Server;
  let base: string;
  const fixture = loadGenerateUiContractFixture();

  before(async () => {
    server = createApp({ humanCheck: false }).listen(0, "127.0.0.1");
    await once(server, "listening");
    const { port } = server.address() as AddressInfo;
    base = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    magisterTestHooks.askMagisterOverride = undefined;
    server.close();
    await once(server, "close");
  });

  // Checks that POST /api/generate, with Magister stubbed by a fixture, returns sentences with the id, languages, difficulty, text, reference and hints the web app needs, and that they pass content validation.
  // This is the contract between the API and the web app, so a change in either side that breaks loading a sentence is caught without a paid model call.
  it("returns a sentence payload the web app can load", async () => {
    magisterTestHooks.askMagisterOverride = async () => fixture.magisterSuccess;

    const res = await fetch(`${base}/api/generate`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "203.0.113.77",
      },
      body: JSON.stringify(generateUiContractRequestBody(fixture)),
    });

    assert.equal(res.status, 200);
    const data = (await res.json()) as Record<string, unknown>;
    assert.equal(data.ok, true);
    assert.equal(data.workflow, "generate");
    assert.ok(Array.isArray(data.sentences));
    const sentences = data.sentences as Array<Record<string, unknown>>;
    assert.ok(sentences.length >= 1);

    const first = sentences[0];
    assert.equal(typeof first.id, "string");
    assert.ok(String(first.id).startsWith("sent_"));
    assert.equal(first.sourceLanguage, "en");
    assert.equal(first.targetLanguage, "la");
    assert.equal(first.difficulty, "beginner");
    assert.equal(first.sourceText, fixture.magisterSuccess.sentences[0].sourceText);
    assert.equal(first.referenceTranslation, fixture.magisterSuccess.sentences[0].referenceTranslation);
    assert.ok(Array.isArray(first.hints));
    assert.ok((first.hints as string[]).length > 0);

    assert.deepEqual(
      validateGeneratedSentences(
        sentences.map((sentence) => ({
          id: String(sentence.id),
          sourceLanguage: sentence.sourceLanguage as "en" | "la",
          sourceText: String(sentence.sourceText),
          referenceTranslation: String(sentence.referenceTranslation),
        })),
      ),
      [],
    );
  });

  // Checks that generate with x-tutor-async returns 202 with a job id and that polling /api/tutor/job reaches done with the generate workflow.
  // The web app uses this path on mobile, so the job route and the async generate route must work together end to end.
  it("completes async generate via job polling", async () => {
    magisterTestHooks.askMagisterOverride = async () => fixture.magisterSuccess;

    const res = await fetch(`${base}/api/generate`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-tutor-async": "1",
        "x-forwarded-for": "203.0.113.79",
      },
      body: JSON.stringify(generateUiContractRequestBody(fixture)),
    });
    assert.equal(res.status, 202);
    const accepted = (await res.json()) as { jobId: string; status: string };
    assert.equal(accepted.status, "pending");
    assert.ok(accepted.jobId);

    let pollBody: Record<string, unknown> | null = null;
    for (let i = 0; i < 40; i += 1) {
      const poll = await fetch(`${base}/api/tutor/job/${accepted.jobId}`, {
        headers: { "x-forwarded-for": "203.0.113.79" },
      });
      pollBody = (await poll.json()) as Record<string, unknown>;
      if (pollBody.status === "done") break;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    assert.ok(pollBody);
    assert.equal(pollBody.status, "done");
    assert.equal(pollBody.workflow, "generate");
  });

  // Checks that the generate response matches the golden fixture's workflow and first sentence text.
  // The same fixture is used by the web app's contract test, so both sides stay tied to one agreed response shape.
  it("matches the golden HTTP envelope shape", async () => {
    magisterTestHooks.askMagisterOverride = async () => fixture.magisterSuccess;

    const res = await fetch(`${base}/api/generate`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "203.0.113.78",
      },
      body: JSON.stringify(generateUiContractRequestBody(fixture)),
    });

    const data = await res.json();
    const golden = generateUiContractApiResponse(fixture);
    assert.equal(data.workflow, golden.workflow);
    assert.equal(
      (data as { sentences: Array<{ sourceText: string }> }).sentences[0]?.sourceText,
      (golden.sentences as Array<{ sourceText: string }>)[0]?.sourceText,
    );
  });
});
