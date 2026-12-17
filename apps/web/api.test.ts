import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  ApiError,
  fetchDailyNoun,
  fetchWord,
  fileGradeReport,
  generateBody,
  generateSentences,
  gradeTranslation,
  lookupCuratedWord,
  practiceRequest,
  readDefinitions,
  readGovernment,
  readPluralSenses,
  readTable,
  REPORT_LIMIT_MESSAGE,
  TUTOR_BUSY_MESSAGE,
  TUTOR_DAILY_LIMIT_MESSAGE,
  TutorRequestCancelled,
  WORD_NOT_FOUND_MESSAGE,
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
  // Checks that when generate hits the per-IP rate limit (a 429 HTML page), the student sees the cap message with the wait in Roman numerals.
  // The rate limiter answers with HTML, not JSON, and the student needs a clear reason and wait time instead of a parse error.
  it("shows the cap message when generate is throttled", async () => {
    stubFetch(rateLimitResponse);
    await assert.rejects(generateSentences({ direction: "en-la", difficulty: "beginner" }), (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.message, CAP_MESSAGE);
      return true;
    });
  });

  // Checks that a throttled grade request shows the same cap message.
  // Grading has its own limit and must explain it the same way.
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

  // Checks that a tutor_busy error is shown as the shared hourly limit message.
  // Students should know the limit is shared by everyone, not caused by something they did.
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

  // Checks that a tutor_daily_limit error is shown as the shared daily limit message.
  // The daily cap needs its own wording so students know to come back tomorrow.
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

  // Checks that a report_limit error from the report endpoint comes back as rate_limited with the report limit message.
  // The report form shows this result inline rather than throwing an error.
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

  // Checks that a 429 response is treated as a limit even if its body looks like a valid sentence.
  // A throttled response must never be shown to the student as a new exercise.
  it("does not treat a throttled generate body as a sentence", async () => {
    stubFetch(() => Response.json(sentenceBody, { status: 429, headers: { "retry-after": "60" } }));
    await assert.rejects(generateSentences({ direction: "en-la", difficulty: "beginner" }), (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.message, CAP_MESSAGE);
      return true;
    });
  });

  // Checks that a normal generate error keeps the API's message.
  // Validation messages tell the student what to fix in the form.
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

  // Checks that a normal grade error keeps the API's message.
  // Grade validation messages must reach the student as written.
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

  // Checks that the word of the day is read from the API, with a null key when none is sent.
  // Older API versions did not send a key, and the card must still show the noun.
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

  // Checks that the word of the day keeps the entry key when the API sends it.
  // The card uses the key to link to the full dictionary entry.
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

  // Checks that a lowercase declension label (ii) is shown as II.
  // The card shows declensions in uppercase Roman numerals, whatever case the API sends.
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

  // Checks that a successful async generate returns the sentence.
  // This is the normal path that loads a new exercise.
  it("returns a sentence when generate succeeds", async () => {
    stubTutorGenerateSuccess();
    const sentences = await generateSentences({ direction: "en-la", difficulty: "beginner" });
    assert.equal(sentences[0]?.sourceText, "The farmer walks.");
    assert.equal(sentences[0]?.referenceTranslation, "Agricola ambulat.");
  });

  // Checks that the practice menu fields are trimmed, split into lists and sent to the API, and that several returned sentences are merged into one passage, skipping a broken one.
  // The menu is how students shape their practice, and the passage must hold together on screen.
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
      difficulty: "expert",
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
      difficulty: "expert",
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

  // Checks that a blank theme is left off the generate request.
  // An empty theme sent to the API would be treated as a real choice and override the ladder.
  it("leaves a blank theme off the request", () => {
    const body = generateBody({ direction: "en-la", difficulty: "beginner", theme: "   " });
    assert.deepEqual(body, { direction: "en-la", difficulty: "beginner", count: 3 });
  });

  // Checks that asking for more than five sentences is rejected before any request, with the limit shown in Roman numerals.
  // The API would reject it anyway, and catching it early saves a round trip.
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

  // Checks that a successful async grade returns the score and verdict.
  // This is the normal path that shows a grade.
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

  // Checks that the chosen grading style is sent and that the web app defaults to loose.
  // The web app is lenient by default for students, while the API itself defaults to literal for other clients.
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

  // Checks that aborting a grade stops polling and rejects with TutorRequestCancelled.
  // Leaving the page or starting over must not keep polling in the background or show a stale grade.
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

  // Checks that a grade with an already aborted signal never calls the API.
  // There is no point sending a request the student has already cancelled.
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

  // Checks that an unknown grading style is rejected before any request.
  // Only literal and loose are supported, and the API would refuse anything else.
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

  // Checks that generate and grade both send the X-Tutor-Async header.
  // Mobile connections drop long requests, so the web app always uses the polling flow.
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

  // Checks that a non-JSON server error that is not a rate limit shows a generic temporarily unavailable message.
  // Raw server error pages mean nothing to students.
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

  // Checks that a network failure before any response shows Could not reach the tutor, without hosting or debugging hints.
  // Students cannot fix server settings, and those details would only confuse them.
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

  // Checks that tutor_failed errors are shown as a generic message instead of internal details.
  // Messages like agent timeouts are for the logs, not for students.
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

describe("readDefinitions", () => {
  // Checks that definitions carry their usage examples, that a missing English stays null, and that malformed items are dropped.
  // The word page shows the examples in their own section, apart from the definitions.
  it("reads definitions with their examples", () => {
    assert.deepEqual(
      readDefinitions([
        {
          rank: 4,
          text: "as an insult, a dolt or blockhead",
          examples: [{ latin: "quid tu huic, asine, auscultas", english: "why listen to him, you ass" }, { latin: 3 }],
        },
        { rank: 5, text: "in composition", examples: [{ latin: "illabor, immitto", english: null }] },
        { rank: 1, text: "ass" },
        { rank: "2", text: "fool" },
      ]),
      [
        {
          rank: 4,
          text: "as an insult, a dolt or blockhead",
          examples: [{ latin: "quid tu huic, asine, auscultas", english: "why listen to him, you ass" }],
        },
        { rank: 5, text: "in composition", examples: [{ latin: "illabor, immitto", english: null }] },
        { rank: 1, text: "ass", examples: [] },
      ],
    );
  });
});

describe("readGovernment", () => {
  // Checks that case government data is read with unknown cases and usage labels dropped, unmarked example segments filled in, and examples without Latin removed.
  // The word page must render safely even if the API sends something unexpected.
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

  // Checks that missing, empty or unknown-source government data gives null.
  // The section should be hidden rather than shown empty.
  it("returns null for missing or empty government", () => {
    assert.equal(readGovernment(null), null);
    assert.equal(readGovernment({ source: "curated", patterns: [] }), null);
    assert.equal(readGovernment({ source: "guess", patterns: [{ cases: ["dative"], role: "" }] }), null);
    assert.equal(readGovernment({ source: "lewis_short", patterns: [], note: "Read automatically." }), null);
  });

  // Checks that a curated intransitive verb (no case pattern, but a note) is kept.
  // The page shows "takes no direct object" and the note on what follows the verb instead.
  it("keeps curated intransitive verbs that have only a note", () => {
    assert.deepEqual(readGovernment({ source: "curated", patterns: [], note: "Takes no direct object." }), {
      source: "curated",
      patterns: [],
      examples: [],
      note: "Takes no direct object.",
    });
  });
});

describe("readTable", () => {
  // Checks that conjugation tables are read with their groups, imperative, non-finite forms and note, and that broken groups, rows and forms are dropped.
  // A partly broken table must not break the whole word page.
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

  // Checks that groups that do not cover all the columns are dropped, and that older tables without the new fields get safe defaults.
  // Misaligned group headers would label columns wrongly, and cached older responses must still render.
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
  // Checks that translate sends the trimmed text to /api/translate and returns the Latin, notes and translations left.
  // This is the normal translate path, including the remaining count the UI shows.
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

  // Checks that empty text or text over 500 characters is refused without calling the API.
  // It avoids a wasted request, and the student sees the limit right away.
  it("refuses empty text and text over 500 characters without calling the API", async () => {
    stubFetch(() => {
      throw new Error("should not fetch");
    });
    await assert.rejects(translateToLatin("   "), ApiError);
    await assert.rejects(translateToLatin("a".repeat(501)), /at most 500 characters/);
  });

  // Checks that the API's per-IP translate limit message is shown as sent.
  // The API's message includes how long to wait, which the student needs.
  it("shows the API's daily limit message", async () => {
    const message = "You can translate 3 texts every 24 hours. Try again in about 5 hours.";
    stubFetch(() => Response.json({ ok: false, error: { code: "translate_limit", message } }, { status: 429 }));
    await assert.rejects(translateToLatin("Hello"), (err: Error) => err.message === message);
  });

  // Checks that the shared daily limit is explained as a limit for everyone.
  // Students should know the translator is paused for all users, not just them.
  it("explains the shared daily ceiling for the translator", async () => {
    stubFetch(() =>
      Response.json({ ok: false, error: { code: "tutor_daily_limit", message: "x" } }, { status: 429 }),
    );
    await assert.rejects(translateToLatin("Hello"), /daily limit for everyone/);
  });

  // Checks that server error details are replaced by a generic temporarily unavailable message.
  // Internal errors such as Claude API failures must not be shown to students.
  it("hides server error details behind a generic message", async () => {
    stubFetch(() =>
      Response.json({ ok: false, error: { code: "tutor_failed", message: "Claude API error: boom" } }, { status: 503 }),
    );
    await assert.rejects(translateToLatin("Hello"), /temporarily unavailable/);
  });
});

describe("readPluralSenses", () => {
  // Checks that plural senses are read with their marked examples, invalid forms dropped, and a blank note turned into null.
  // The plural section must render cleanly even with partial data.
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

  // Checks that missing or empty plural senses give null.
  // The section should be hidden for words with no special plural.
  it("returns null for missing or empty plural senses", () => {
    assert.equal(readPluralSenses(null), null);
    assert.equal(readPluralSenses({ singular: "x", forms: [] }), null);
  });
});

describe("lookupCuratedWord", () => {
  // Checks that the Sentences word lookup reads the principal parts, the genitive stem split and
  // the grammar the API sends with the looked-up word, so the card can show "rex, rēgis" with rēg bold.
  it("reads the principal parts and grammar of the looked-up word", async () => {
    stubFetch((url) => {
      assert.match(String(url), /\/api\/lookup\?q=king&mode=english/);
      return Response.json({
        ok: true,
        query: "king",
        stopword: false,
        matches: [],
        word: {
          key: "rex1",
          headword: "rex",
          definitions: [{ rank: 1, text: "king" }],
          principal: "rex, rēgis",
          principalHighlight: { genitiveStem: "rēg", genitiveEnding: "is" },
          partOfSpeech: "noun",
          class: "noun",
          gender: "M",
          declension: 3,
          conjugation: null,
          properNameKind: null,
        },
      });
    });
    const result = await lookupCuratedWord("king", { mode: "english" });
    assert.deepEqual(result.word, {
      key: "rex1",
      headword: "rex",
      definitions: [{ rank: 1, text: "king" }],
      principal: "rex, rēgis",
      principalHighlight: { genitiveStem: "rēg", genitiveEnding: "is" },
      partOfSpeech: "noun",
      class: "noun",
      gender: "M",
      declension: 3,
      conjugation: null,
      properNameKind: null,
    });
  });

  // Checks that an older API answer without the grammar fields still shows the glosses.
  // The web app and the API deploy separately, so either may be ahead for a while.
  it("defaults the grammar when the API does not send it", async () => {
    stubFetch(() =>
      Response.json({
        ok: true,
        query: "rain",
        stopword: false,
        matches: [],
        word: { key: "imber", headword: "imber", definitions: [{ rank: 1, text: "rain" }] },
      }),
    );
    const result = await lookupCuratedWord("rain");
    assert.equal(result.word?.principal, null);
    assert.equal(result.word?.principalHighlight, null);
    assert.equal(result.word?.class, "other");
    assert.deepEqual(result.word?.definitions, [{ rank: 1, text: "rain" }]);
  });
});

describe("fetchWord", () => {
  // Checks that a 404 for an unknown key reads as not found, not as a dictionary outage.
  it("reports a missing entry as not found with status 404", async () => {
    stubFetch(() =>
      Response.json({ ok: false, error: { code: "not_found", message: "No entry for that word." } }, { status: 404 }),
    );
    await assert.rejects(fetchWord("civilis"), (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.message, WORD_NOT_FOUND_MESSAGE);
      assert.equal(err.status, 404);
      return true;
    });
  });

  // Checks that server errors still read as the dictionary being unavailable.
  it("keeps the outage message for a 500", async () => {
    stubFetch(() => Response.json({ ok: false }, { status: 500 }));
    await assert.rejects(fetchWord("civilis"), (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.message, "The dictionary is temporarily unavailable.");
      assert.equal(err.status, 500);
      return true;
    });
  });
});
