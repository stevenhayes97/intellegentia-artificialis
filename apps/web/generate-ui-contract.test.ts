import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  generateUiContractApiResponse,
  loadGenerateUiContractFixture,
} from "../../agent/fixtures/generate-ui-contract.ts";
import { generateSentences, readGenerateApiResponse } from "./src/api.ts";
import { setHumanProofSolver } from "./src/human-check.ts";

globalThis.window = { API_URL: "http://tutor.test" };
// Node has no workers for the real proof-of-work solver (api.test.ts covers the proof header).
setHumanProofSolver(async () => ({ payload: "proof", expiresAtMs: 0 }));

const fixture = loadGenerateUiContractFixture();
const apiResponse = generateUiContractApiResponse(fixture);

describe("generate UI contract fixture", () => {
  // Checks that the web app reads the golden /api/generate response into a sentence with the right text, languages, difficulty, theme and hints.
  // The same fixture is tested on the API side, so a change on either side that breaks loading a sentence is caught.
  it("readGenerateApiResponse accepts the golden /api/generate body", () => {
    const sentences = readGenerateApiResponse(apiResponse, fixture.request.theme ?? "");
    assert.equal(sentences.length, 1);
    const sentence = sentences[0];
    assert.equal(sentence.sourceText, fixture.magisterSuccess.sentences[0].sourceText);
    assert.equal(sentence.referenceTranslation, fixture.magisterSuccess.sentences[0].referenceTranslation);
    assert.equal(sentence.sourceLanguage, "en");
    assert.equal(sentence.targetLanguage, "la");
    assert.equal(sentence.difficulty, "beginner");
    assert.equal(sentence.theme, fixture.request.theme);
    assert.deepEqual(sentence.hints, fixture.magisterSuccess.sentences[0].hints);
  });

  // Checks that generateSentences completes the async job flow (202, then polling until done) with the golden response and returns the sentence.
  // This is the path the browser takes, so the request, polling and parsing must work together.
  it("generateSentences accepts the golden body over fetch", async () => {
    const jobId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      const path = String(url);
      if (path.includes("/api/tutor/job/")) {
        return Response.json({ ...apiResponse, status: "done", jobId });
      }
      if (path.includes("/api/generate") && init?.method === "POST") {
        return Response.json({ ok: true, async: true, jobId, status: "pending" }, { status: 202 });
      }
      return Response.json(apiResponse);
    }) as typeof fetch;
    const sentences = await generateSentences({
      direction: fixture.request.direction,
      difficulty: fixture.request.difficulty,
      count: fixture.request.count,
      theme: fixture.request.theme,
    });
    assert.equal(sentences[0]?.sourceText, fixture.magisterSuccess.sentences[0].sourceText);
  });
});
