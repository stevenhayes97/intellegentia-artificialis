import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  generateUiContractApiResponse,
  loadGenerateUiContractFixture,
} from "../../agent/fixtures/generate-ui-contract.ts";
import { generateSentences, readGenerateApiResponse } from "./src/api.ts";

globalThis.window = { API_URL: "http://tutor.test" };

const fixture = loadGenerateUiContractFixture();
const apiResponse = generateUiContractApiResponse(fixture);

describe("generate UI contract fixture", () => {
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
