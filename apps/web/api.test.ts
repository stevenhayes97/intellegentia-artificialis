import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { ApiError, fetchDailyNoun, generateSentence, gradeTranslation } from "./src/api.ts";

const CAP_MESSAGE = "Try again in 60 seconds, since you have reached your current cap.";

globalThis.window = { API_URL: "http://tutor.test" };

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function stubFetch(build: () => Response): void {
  globalThis.fetch = (async () => build()) as typeof fetch;
}

function rateLimitResponse(): Response {
  return new Response("Too many requests, please try again later.", {
    status: 429,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "retry-after": "60",
    },
  });
}

const sentenceBody = {
  ok: true,
  workflow: "generate",
  sentences: [
    {
      id: "sent_1",
      sourceLanguage: "en",
      targetLanguage: "la",
      difficulty: "beginner",
      sourceText: "The farmer walks.",
      hints: ["agricola"],
      referenceTranslation: "Agricola ambulat.",
    },
  ],
};

const gradeBody = {
  ok: true,
  workflow: "grade",
  score: 8,
  verdict: "mostly_correct",
  correctedTranslation: "Agricola ambulat.",
  feedback: "Close.",
  nuanceNotes: [],
  errors: [],
  motto: null,
};

describe("generate and grade errors", () => {
  it("shows the cap message when generate is throttled", async () => {
    stubFetch(rateLimitResponse);
    await assert.rejects(generateSentence("en-la", "beginner"), (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.message, CAP_MESSAGE);
      return true;
    });
  });

  it("shows the cap message when grade is throttled", async () => {
    stubFetch(rateLimitResponse);
    await assert.rejects(
      gradeTranslation({
        direction: "en-la",
        difficulty: "beginner",
        sourceText: "The farmer walks.",
        referenceTranslation: "Agricola ambulat.",
        studentTranslation: "Agricola ambulat.",
      }),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.message, CAP_MESSAGE);
        return true;
      },
    );
  });

  it("does not treat a throttled generate body as a sentence", async () => {
    stubFetch(() => Response.json(sentenceBody, { status: 429, headers: { "retry-after": "60" } }));
    await assert.rejects(generateSentence("en-la", "beginner"), (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.message, CAP_MESSAGE);
      return true;
    });
  });

  it("keeps a normal generate error as an error", async () => {
    stubFetch(() =>
      Response.json(
        { ok: false, error: { code: "invalid_request", message: "direction is not supported." } },
        { status: 400 },
      ),
    );
    await assert.rejects(generateSentence("en-la", "beginner"), (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.message, "direction is not supported.");
      return true;
    });
  });

  it("keeps a normal grade error as an error", async () => {
    stubFetch(() =>
      Response.json(
        { ok: false, error: { code: "invalid_request", message: "sourceText is required." } },
        { status: 400 },
      ),
    );
    await assert.rejects(
      gradeTranslation({
        direction: "en-la",
        difficulty: "beginner",
        sourceText: "The farmer walks.",
        referenceTranslation: "Agricola ambulat.",
        studentTranslation: "Agricola ambulat.",
      }),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.message, "sourceText is required.");
        return true;
      },
    );
  });

  it("returns the dictionary noun for the day", async () => {
    stubFetch(() =>
      Response.json({
        ok: true,
        nominative: "pŭella",
        genitive: "pŭellae",
        declension: "I",
        definition: "girl",
      }),
    );
    const noun = await fetchDailyNoun();
    assert.equal(noun.nominative, "pŭella");
    assert.equal(noun.genitive, "pŭellae");
    assert.equal(noun.declension, "I");
    assert.equal(noun.definition, "girl");
  });

  it("returns a sentence when generate succeeds", async () => {
    stubFetch(() => Response.json(sentenceBody));
    const sentence = await generateSentence("en-la", "beginner");
    assert.equal(sentence.sourceText, "The farmer walks.");
    assert.equal(sentence.referenceTranslation, "Agricola ambulat.");
  });

  it("returns a grade when grade succeeds", async () => {
    stubFetch(() => Response.json(gradeBody));
    const grade = await gradeTranslation({
      direction: "en-la",
      difficulty: "beginner",
      sourceText: "The farmer walks.",
      referenceTranslation: "Agricola ambulat.",
      studentTranslation: "Agricola ambulat.",
    });
    assert.equal(grade.score, 8);
    assert.equal(grade.verdict, "mostly_correct");
  });

  it("still reports a non-JSON failure that is not a cap", async () => {
    stubFetch(() => new Response("nope", { status: 500, headers: { "content-type": "text/plain" } }));
    await assert.rejects(generateSentence("en-la", "beginner"), (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.message, "The tutor API returned a response that was not JSON.");
      return true;
    });
  });
});
