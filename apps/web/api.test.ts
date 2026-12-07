import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  ApiError,
  fetchDailyNoun,
  fileGradeReport,
  generateBody,
  generateSentences,
  gradeTranslation,
  practiceRequest,
  readGovernment,
  readPluralSenses,
  readTable,
  REPORT_LIMIT_MESSAGE,
  TUTOR_BUSY_MESSAGE,
  TUTOR_DAILY_LIMIT_MESSAGE,
  TutorRequestCancelled,
  translateToLatin,
} from "./src/api.ts";

const CAP_MESSAGE = "Try again in LX seconds, since you have reached your current cap.";

globalThis.window = { API_URL: "http://tutor.test" };

const originalFetch = globalThis.fetch;

const ASYNC_GENERATE_JOB_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ASYNC_GRADE_JOB_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis.window = { API_URL: "http://tutor.test" } as typeof window;
});

type FetchHandler = (url: string, init?: RequestInit) => Response | Promise<Response>;

function stubFetch(build: FetchHandler | (() => Response)): void {
  const handler: FetchHandler =
    build.length === 0 ? () => (build as () => Response)() : (build as FetchHandler);
  globalThis.fetch = (async (input, init) => handler(String(input), init)) as typeof fetch;
}

function stubTutorGenerateSuccess(doneBody: typeof sentenceBody = sentenceBody): void {
  stubFetch((url, init) => {
    if (url.includes("/api/tutor/job/")) {
      return Response.json({ ...doneBody, status: "done", jobId: ASYNC_GENERATE_JOB_ID });
    }
    if (url.includes("/api/generate") && init?.method === "POST") {
      return Response.json(
        { ok: true, async: true, jobId: ASYNC_GENERATE_JOB_ID, status: "pending" },
        { status: 202 },
      );
    }
    return Response.json(doneBody);
  });
}

function stubTutorGradeSuccess(doneBody: typeof gradeBody = gradeBody): void {
  stubFetch((url, init) => {
    if (url.includes("/api/tutor/job/")) {
      return Response.json({ ...doneBody, status: "done", jobId: ASYNC_GRADE_JOB_ID });
    }
    if (url.includes("/api/grade") && init?.method === "POST") {
      return Response.json(
        { ok: true, async: true, jobId: ASYNC_GRADE_JOB_ID, status: "pending" },
        { status: 202 },
      );
    }
    return Response.json(doneBody);
  });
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
    await assert.rejects(generateSentences({ direction: "en-la", difficulty: "beginner" }), (err: unknown) => {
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

  it("explains the shared hourly ceiling when the API reports tutor_busy", async () => {
    stubFetch(() =>
      Response.json(
        { ok: false, error: { code: "tutor_busy", message: "The tutor is busy right now. Try again later." } },
        { status: 429 },
      ),
    );
    await assert.rejects(generateSentences({ direction: "en-la", difficulty: "beginner" }), (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.message, TUTOR_BUSY_MESSAGE);
      return true;
    });
  });

  it("explains the shared daily ceiling when the API reports tutor_daily_limit", async () => {
    stubFetch(() =>
      Response.json(
        { ok: false, error: { code: "tutor_daily_limit", message: "The tutor has reached its daily limit. Try again later." } },
        { status: 429 },
      ),
    );
    await assert.rejects(generateSentences({ direction: "en-la", difficulty: "beginner" }), (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.message, TUTOR_DAILY_LIMIT_MESSAGE);
      return true;
    });
  });

  it("explains the shared report ceiling when the API reports report_limit", async () => {
    stubFetch(() =>
      Response.json(
        { ok: false, error: { code: "report_limit", message: "The daily limit for grading reports has been reached." } },
        { status: 429 },
      ),
    );
    const result = await fileGradeReport({
      kind: "dispute",
      direction: "en-la",
      difficulty: "beginner",
      grading: "literal",
      sourceText: "The farmer walks.",
      referenceTranslation: "Agricola ambulat.",
      studentTranslation: "Agricola graditur.",
      grade: {
        score: 7,
        verdict: "mostly_correct",
        feedback: "Close.",
        correctedTranslation: "Agricola ambulat.",
        nuanceNotes: [],
        errors: [],
      },
    });
    assert.deepEqual(result, { ok: false, code: "rate_limited", message: REPORT_LIMIT_MESSAGE });
  });

  it("does not treat a throttled generate body as a sentence", async () => {
    stubFetch(() => Response.json(sentenceBody, { status: 429, headers: { "retry-after": "60" } }));
    await assert.rejects(generateSentences({ direction: "en-la", difficulty: "beginner" }), (err: unknown) => {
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
    await assert.rejects(generateSentences({ direction: "en-la", difficulty: "beginner" }), (err: unknown) => {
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
    assert.equal(noun.key, null);
  });

  it("keeps the dictionary entry key for linking to the full definition", async () => {
    stubFetch(() =>
      Response.json({
        ok: true,
        key: "puella",
        nominative: "pŭella",
        genitive: "pŭellae",
        declension: "I",
        definition: "girl",
      }),
    );
    const noun = await fetchDailyNoun();
    assert.equal(noun.key, "puella");
  });

  it("normalizes a lowercase declension label from the API", async () => {
    stubFetch(() =>
      Response.json({
        ok: true,
        nominative: "pŭella",
        genitive: "pŭellae",
        declension: "ii",
        definition: "girl",
      }),
    );
    const noun = await fetchDailyNoun();
    assert.equal(noun.declension, "II");
  });

  it("returns a sentence when generate succeeds", async () => {
    stubTutorGenerateSuccess();
    const sentences = await generateSentences({ direction: "en-la", difficulty: "beginner" });
    assert.equal(sentences[0]?.sourceText, "The farmer walks.");
    assert.equal(sentences[0]?.referenceTranslation, "Agricola ambulat.");
  });

  it("sends the menu fields and merges multi-sentence responses into one passage", async () => {
    let body: unknown;
    const doneBody = {
      ...sentenceBody,
      sentences: [
        { ...sentenceBody.sentences[0], theme: "the farm" },
        {
          ...sentenceBody.sentences[0],
          id: "sent_2",
          sourceText: "The sailor sails.",
          referenceTranslation: "Nauta navigat.",
        },
        { id: "sent_bad", sourceLanguage: "en" },
      ],
    };
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      const path = String(url);
      if (path.includes("/api/tutor/job/")) {
        return Response.json({ ...doneBody, status: "done", jobId: ASYNC_GENERATE_JOB_ID });
      }
      if (path.includes("/api/generate") && init?.method === "POST") {
        body = JSON.parse(String(init?.body));
        return Response.json(
          { ok: true, async: true, jobId: ASYNC_GENERATE_JOB_ID, status: "pending" },
          { status: 202 },
        );
      }
      return Response.json(doneBody);
    }) as typeof fetch;

    const request = practiceRequest({
      sourceLanguage: "la",
      difficulty: "advanced",
      count: 2,
      theme: " the farm ",
      vocabulary: "nauta, navigo",
      notes: "Keep them short.",
      partsOfSpeech: "noun, verb",
      constructions: "purpose clause",
      tenses: "present, imperfect",
    });
    const sentences = await generateSentences(request);
    assert.deepEqual(body, {
      direction: "la-en",
      difficulty: "advanced",
      count: 2,
      theme: "the farm",
      vocabulary: "nauta, navigo",
      notes: "Keep them short.",
      partsOfSpeech: ["noun", "verb"],
      constructions: ["purpose clause"],
      tenses: ["present", "imperfect"],
    });
    assert.equal(sentences.length, 1);
    assert.equal(sentences[0]?.theme, "the farm");
    assert.equal(sentences[0]?.sourceText, "The farmer walks. The sailor sails.");
    assert.equal(sentences[0]?.referenceTranslation, "Agricola ambulat. Nauta navigat.");
  });

  it("leaves a blank theme off the request", () => {
    const body = generateBody({ direction: "en-la", difficulty: "beginner", theme: "   " });
    assert.deepEqual(body, { direction: "en-la", difficulty: "beginner", count: 3 });
  });

  it("rejects too many sentences before calling the tutor", async () => {
    globalThis.fetch = (() => {
      throw new Error("fetch should not run");
    }) as typeof fetch;
    await assert.rejects(generateSentences({ direction: "en-la", difficulty: "beginner", count: 6 }), (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.message, "count must be an integer from I to V.");
      return true;
    });
  });

  it("returns a grade when grade succeeds", async () => {
    stubTutorGradeSuccess();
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

  it("sends the chosen grading style and defaults to loose", async () => {
    let body: unknown;
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      const path = String(url);
      if (path.includes("/api/tutor/job/")) {
        return Response.json({ ...gradeBody, status: "done", jobId: ASYNC_GRADE_JOB_ID });
      }
      if (path.includes("/api/grade") && init?.method === "POST") {
        body = JSON.parse(String(init?.body));
        return Response.json(
          { ok: true, async: true, jobId: ASYNC_GRADE_JOB_ID, status: "pending" },
          { status: 202 },
        );
      }
      return Response.json(gradeBody);
    }) as typeof fetch;

    await gradeTranslation({
      direction: "la-en",
      difficulty: "beginner",
      sourceText: "Puella ambulat.",
      referenceTranslation: "The girl walks.",
      studentTranslation: "The girl walks.",
      grading: "literal",
    });
    assert.equal((body as { grading: string }).grading, "literal");

    await gradeTranslation({
      direction: "la-en",
      difficulty: "beginner",
      sourceText: "Puella ambulat.",
      referenceTranslation: "The girl walks.",
      studentTranslation: "The girl walks.",
    });
    assert.equal((body as { grading: string }).grading, "loose");
  });

  it("stops polling and rejects with TutorRequestCancelled when grading is aborted", async () => {
    let polls = 0;
    stubFetch((url, init) => {
      if (url.includes("/api/tutor/job/")) {
        polls += 1;
        return Response.json({ ok: true, status: "pending", jobId: ASYNC_GRADE_JOB_ID });
      }
      if (url.includes("/api/grade") && init?.method === "POST") {
        return Response.json(
          { ok: true, async: true, jobId: ASYNC_GRADE_JOB_ID, status: "pending" },
          { status: 202 },
        );
      }
      return Response.json(gradeBody);
    });

    const abort = new AbortController();
    const pending = gradeTranslation(
      {
        direction: "en-la",
        difficulty: "beginner",
        sourceText: "The farmer walks.",
        referenceTranslation: "Agricola ambulat.",
        studentTranslation: "Agricola ambulat.",
      },
      abort.signal,
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
    abort.abort();
    await assert.rejects(pending, (err: unknown) => {
      assert.ok(err instanceof TutorRequestCancelled);
      return true;
    });
    const pollsAtCancel = polls;
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.ok(polls <= pollsAtCancel + 1);
  });

  it("does not call the tutor when the grade signal is already aborted", async () => {
    globalThis.fetch = (() => {
      throw new Error("fetch should not run");
    }) as typeof fetch;
    const abort = new AbortController();
    abort.abort();
    await assert.rejects(
      gradeTranslation(
        {
          direction: "en-la",
          difficulty: "beginner",
          sourceText: "The farmer walks.",
          referenceTranslation: "Agricola ambulat.",
          studentTranslation: "Agricola ambulat.",
        },
        abort.signal,
      ),
      (err: unknown) => err instanceof TutorRequestCancelled,
    );
  });

  it("rejects an unknown grading style before calling the tutor", async () => {
    globalThis.fetch = (() => {
      throw new Error("fetch should not run");
    }) as typeof fetch;
    await assert.rejects(
      gradeTranslation({
        direction: "en-la",
        difficulty: "beginner",
        sourceText: "The farmer walks.",
        referenceTranslation: "Agricola ambulat.",
        studentTranslation: "Agricola ambulat.",
        grading: "strict" as "literal",
      }),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.message, "grading must be literal or loose.");
        return true;
      },
    );
  });

  it("requests async generate and grade from the tutor", async () => {
    const asyncHeaders: Record<string, string | undefined> = {};
    stubFetch((url, init) => {
      for (const [path, jobId] of [
        ["/api/generate", ASYNC_GENERATE_JOB_ID],
        ["/api/grade", ASYNC_GRADE_JOB_ID],
      ] as const) {
        if (url.includes(path) && init?.method === "POST") {
          asyncHeaders[path] = (init.headers as Record<string, string>)["X-Tutor-Async"];
          return Response.json({ ok: true, async: true, jobId, status: "pending" }, { status: 202 });
        }
      }
      if (url.includes(`/api/tutor/job/${ASYNC_GRADE_JOB_ID}`)) {
        return Response.json({ ...gradeBody, status: "done", jobId: ASYNC_GRADE_JOB_ID });
      }
      return Response.json({ ...sentenceBody, status: "done", jobId: ASYNC_GENERATE_JOB_ID });
    });
    await generateSentences({ direction: "en-la", difficulty: "beginner" });
    await gradeTranslation({
      direction: "en-la",
      difficulty: "beginner",
      sourceText: "The farmer walks.",
      referenceTranslation: "Agricola ambulat.",
      studentTranslation: "Agricola ambulat.",
    });
    assert.deepEqual(asyncHeaders, { "/api/generate": "1", "/api/grade": "1" });
  });

  it("still reports a non-JSON failure that is not a cap", async () => {
    stubFetch((url, init) => {
      if (url.includes("/api/generate") && init?.method === "POST") {
        return new Response("nope", { status: 500, headers: { "content-type": "text/plain" } });
      }
      return new Response("nope", { status: 500, headers: { "content-type": "text/plain" } });
    });
    await assert.rejects(generateSentences({ direction: "en-la", difficulty: "beginner" }), (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.message, "The tutor is temporarily unavailable. Try again in a moment.");
      return true;
    });
  });

  it("shows a generic message when fetch fails before a response", async () => {
    globalThis.window = {
      API_URL: "",
      location: { origin: "https://example.ai", hostname: "example.ai" },
    } as typeof window;
    globalThis.fetch = (async () => {
      throw new TypeError("Failed to fetch");
    }) as typeof fetch;
    await assert.rejects(generateSentences({ direction: "en-la", difficulty: "beginner" }), (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.message, "Could not reach the tutor.");
      assert.doesNotMatch(err.message, /WEB_ORIGIN|Railway|DevTools/);
      return true;
    });
  });

  it("hides tutor_failed details from the UI", async () => {
    stubFetch((url, init) => {
      if (url.includes("/api/generate") && init?.method === "POST") {
        return Response.json(
          { ok: false, error: { code: "tutor_failed", message: "Magister agent timeout after 120s" } },
          { status: 500 },
        );
      }
      return Response.json(
        { ok: false, error: { code: "tutor_failed", message: "Magister agent timeout after 120s" } },
        { status: 500 },
      );
    });
    await assert.rejects(generateSentences({ direction: "en-la", difficulty: "beginner" }), (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.message, "The tutor is temporarily unavailable. Try again in a moment.");
      return true;
    });
  });
});

describe("readGovernment", () => {
  it("reads curated case patterns and drops unknown cases and usages", () => {
    const government = readGovernment({
      source: "curated",
      patterns: [
        {
          cases: ["dative", "vocative"],
          role: "the person obeyed",
          usage: "sometimes",
        },
        { cases: ["locative"], role: "ignored" },
      ],
      examples: [
        {
          latin: "Milites duci parent.",
          english: "The soldiers obey the leader.",
          segments: [
            { text: "Milites ", case: null },
            { text: "duci", case: "dative" },
            { text: " parent.", case: "vocative" },
          ],
        },
        { latin: "Sine segmentis.", english: "Without segments." },
        { english: "No Latin." },
      ],
      note: "Takes the dative.",
    });
    assert.deepEqual(government, {
      source: "curated",
      patterns: [
        {
          cases: ["dative"],
          role: "the person obeyed",
          usage: null,
        },
      ],
      examples: [
        {
          latin: "Milites duci parent.",
          english: "The soldiers obey the leader.",
          segments: [
            { text: "Milites ", case: null },
            { text: "duci", case: "dative" },
            { text: " parent.", case: null },
          ],
        },
        {
          latin: "Sine segmentis.",
          english: "Without segments.",
          segments: [{ text: "Sine segmentis.", case: null }],
        },
      ],
      note: "Takes the dative.",
    });
  });

  it("returns null for missing or empty government", () => {
    assert.equal(readGovernment(null), null);
    assert.equal(readGovernment({ source: "curated", patterns: [] }), null);
    assert.equal(readGovernment({ source: "guess", patterns: [{ cases: ["dative"], role: "" }] }), null);
  });
});

describe("readTable", () => {
  it("reads conjugation groups, non-finite forms, and the note", () => {
    const table = readTable({
      kind: "conjugation",
      columns: ["Person", "Present", "Perfect", "Present"],
      rows: [{ label: "I", cells: ["duco", "duxi", "ducor"] }],
      groups: [
        { label: "Indicative active", span: 2 },
        { label: "Indicative passive", span: 1 },
        { label: "Broken", span: 0 },
      ],
      imperative: {
        columns: ["Tense", "you (sg.)", "you (pl.)"],
        rows: [
          { label: "Present", cells: ["dūc", "dūcite"] },
          { label: "Broken", cells: ["dūc"] },
        ],
      },
      forms: [{ label: "Present infinitive", value: "ducere" }, { label: "Bad" }],
      note: "Passive note.",
    });
    assert.deepEqual(table?.groups, [
      { label: "Indicative active", span: 2 },
      { label: "Indicative passive", span: 1 },
    ]);
    assert.deepEqual(table?.imperative, {
      columns: ["Tense", "you (sg.)", "you (pl.)"],
      rows: [{ label: "Present", cells: ["dūc", "dūcite"] }],
    });
    assert.deepEqual(table?.forms, [{ label: "Present infinitive", value: "ducere" }]);
    assert.equal(table?.note, "Passive note.");
  });

  it("drops groups that do not cover the columns and defaults older tables", () => {
    const table = readTable({
      kind: "conjugation",
      columns: ["Person", "Present", "Imperfect", "Future"],
      rows: [{ label: "I", cells: ["amo", "amabam", "amabo"] }],
      groups: [{ label: "Indicative active", span: 2 }],
    });
    assert.deepEqual(table?.groups, []);
    assert.equal(table?.imperative, null);
    assert.deepEqual(table?.forms, []);
    assert.equal(table?.note, null);
  });
});

describe("translateToLatin", () => {
  it("posts the trimmed text and reads the Latin and the translations left", async () => {
    let sent: unknown;
    stubFetch((url, init) => {
      assert.equal(url, "http://tutor.test/api/translate");
      sent = JSON.parse(String(init?.body));
      return Response.json({ ok: true, latin: "Puella ambulat.", notes: "", limit: 3, remaining: 2 });
    });
    const result = await translateToLatin("  The girl walks.  ");
    assert.deepEqual(sent, { text: "The girl walks." });
    assert.deepEqual(result, { latin: "Puella ambulat.", notes: "", limit: 3, remaining: 2 });
  });

  it("refuses empty text and text over 500 characters without calling the API", async () => {
    stubFetch(() => {
      throw new Error("should not fetch");
    });
    await assert.rejects(translateToLatin("   "), ApiError);
    await assert.rejects(translateToLatin("a".repeat(501)), /at most 500 characters/);
  });

  it("shows the API's daily limit message", async () => {
    const message = "You can translate 3 texts every 24 hours. Try again in about 5 hours.";
    stubFetch(() => Response.json({ ok: false, error: { code: "translate_limit", message } }, { status: 429 }));
    await assert.rejects(translateToLatin("Hello"), (err: Error) => err.message === message);
  });

  it("explains the shared daily ceiling for the translator", async () => {
    stubFetch(() =>
      Response.json({ ok: false, error: { code: "tutor_daily_limit", message: "x" } }, { status: 429 }),
    );
    await assert.rejects(translateToLatin("Hello"), /daily limit for everyone/);
  });

  it("hides server error details behind a generic message", async () => {
    stubFetch(() =>
      Response.json({ ok: false, error: { code: "tutor_failed", message: "Claude API error: boom" } }, { status: 503 }),
    );
    await assert.rejects(translateToLatin("Hello"), /temporarily unavailable/);
  });
});

describe("readPluralSenses", () => {
  it("reads plural forms with marked examples", () => {
    const plural = readPluralSenses({
      singular: "a fort, any fortified place",
      forms: [
        {
          plural: "castra",
          meaning: "a military camp",
          example: {
            latin: "Milites castra posuerunt.",
            english: "The soldiers pitched camp.",
            segments: [
              { text: "Milites ", marked: false },
              { text: "castra", marked: true },
              { text: " posuerunt.", marked: false },
            ],
          },
        },
        { plural: 3, meaning: "dropped" },
      ],
      note: "  ",
    });
    assert.equal(plural?.singular, "a fort, any fortified place");
    assert.equal(plural?.forms.length, 1);
    assert.equal(plural?.forms[0]?.example?.segments[1]?.marked, true);
    assert.equal(plural?.note, null);
  });

  it("returns null for missing or empty plural senses", () => {
    assert.equal(readPluralSenses(null), null);
    assert.equal(readPluralSenses({ singular: "x", forms: [] }), null);
  });
});
