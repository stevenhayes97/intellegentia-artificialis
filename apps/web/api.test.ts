import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  ApiError,
  fetchDailyNoun,
  fetchDailyVocabulary,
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
  searchWords,
  REPORT_LIMIT_MESSAGE,
  TUTOR_BUSY_MESSAGE,
  TUTOR_DAILY_LIMIT_MESSAGE,
  TutorRequestCancelled,
  WORD_NOT_FOUND_MESSAGE,
  translateToLatin,
} from "./src/api.ts";
import { HumanCheckError, setHumanProofSolver, type HumanProofSolver } from "./src/human-check.ts";

// ---------------------------------------------------------------------------
// Messages and fixtures
// ---------------------------------------------------------------------------

const CAP_MESSAGE = "Try again in LX seconds, since you have reached your current cap.";
const TUTOR_UNAVAILABLE_MESSAGE = "The tutor is temporarily unavailable. Try again in a moment.";

const ASYNC_GENERATE_JOB_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ASYNC_GRADE_JOB_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const GENERATE_REQUEST = { direction: "en-la", difficulty: "beginner" } as const;

const GRADE_REQUEST = {
  ...GENERATE_REQUEST,
  sourceText: "The farmer walks.",
  referenceTranslation: "Agricola ambulat.",
  studentTranslation: "Agricola ambulat.",
} as const;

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

// ---------------------------------------------------------------------------
// Fetch and window stubs
// ---------------------------------------------------------------------------

function testWindow(): typeof window {
  return { API_URL: "http://tutor.test" } as typeof window;
}

globalThis.window = testWindow();

const originalFetch = globalThis.fetch;

/** Node has no workers for the real solver; every proof is a numbered stand-in. */
let proofsSolved = 0;
const stubSolver: HumanProofSolver = async () => ({ payload: `proof-${++proofsSolved}`, expiresAtMs: 0 });
setHumanProofSolver(stubSolver);

afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis.window = testWindow();
  proofsSolved = 0;
  setHumanProofSolver(stubSolver);
});

type FetchHandler = (url: string, init?: RequestInit) => Response | Promise<Response>;

function stubFetch(handler: FetchHandler): void {
  globalThis.fetch = (async (input, init) => handler(String(input), init)) as typeof fetch;
}

/** Fails the test if the code under test makes any request. */
function forbidFetch(): void {
  globalThis.fetch = (() => {
    throw new Error("fetch should not run");
  }) as typeof fetch;
}

/** The API's JSON error envelope. */
function apiError(code: string, message: string, status: number): Response {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

/** The per-IP rate limiter's answer: an HTML page, not JSON. */
function rateLimitResponse(): Response {
  return new Response("Too many requests, please try again later.", {
    status: 429,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "retry-after": "60",
    },
  });
}

/** The tutor's 202 answer when it accepts an async job. */
function jobAccepted(jobId: string): Response {
  return Response.json({ ok: true, async: true, jobId, status: "pending" }, { status: 202 });
}

type TutorJobStub = {
  endpoint: "/api/generate" | "/api/grade";
  jobId: string;
  /** The finished job's body; null keeps the job pending on every poll. */
  done: object | null;
  onPost?: (body: unknown) => void;
  onPoll?: () => void;
};

/** Stubs the async tutor flow: POST to the endpoint returns 202, then polls return `done`. */
function stubTutorJob({ endpoint, jobId, done, onPost, onPoll }: TutorJobStub): void {
  const pollBody = done ? { ...done, status: "done", jobId } : { ok: true, status: "pending", jobId };
  stubFetch((url, init) => {
    if (url.includes("/api/tutor/job/")) {
      onPoll?.();
      return Response.json(pollBody);
    }
    if (url.includes(endpoint) && init?.method === "POST") {
      onPost?.(JSON.parse(String(init.body)));
      return jobAccepted(jobId);
    }
    return Response.json(done ?? pollBody);
  });
}

function stubGenerateJob(done: object = sentenceBody, hooks: Pick<TutorJobStub, "onPost"> = {}): void {
  stubTutorJob({ endpoint: "/api/generate", jobId: ASYNC_GENERATE_JOB_ID, done, ...hooks });
}

function stubGradeJob(done: object | null = gradeBody, hooks: Pick<TutorJobStub, "onPost" | "onPoll"> = {}): void {
  stubTutorJob({ endpoint: "/api/grade", jobId: ASYNC_GRADE_JOB_ID, done, ...hooks });
}

/** Asserts the promise rejects with an ApiError carrying this message (and status, if given). */
async function rejectsWithApiError(promise: Promise<unknown>, message: string, status?: number): Promise<void> {
  await assert.rejects(promise, (err: unknown) => {
    assert.ok(err instanceof ApiError);
    assert.equal(err.message, message);
    if (status !== undefined) assert.equal(err.status, status);
    return true;
  });
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("tutor limits", () => {
  // Checks that when generate hits the per-IP rate limit (a 429 HTML page), the student sees the cap message with the wait in Roman numerals.
  // The rate limiter answers with HTML, not JSON, and the student needs a clear reason and wait time instead of a parse error.
  it("shows the cap message when generate is throttled", async () => {
    stubFetch(rateLimitResponse);
    await rejectsWithApiError(generateSentences(GENERATE_REQUEST), CAP_MESSAGE);
  });

  // Checks that a throttled grade request shows the same cap message.
  // Grading has its own limit and must explain it the same way.
  it("shows the cap message when grade is throttled", async () => {
    stubFetch(rateLimitResponse);
    await rejectsWithApiError(gradeTranslation(GRADE_REQUEST), CAP_MESSAGE);
  });

  // Checks that a 429 response is treated as a limit even if its body looks like a valid sentence.
  // A throttled response must never be shown to the student as a new exercise.
  it("does not treat a throttled generate body as a sentence", async () => {
    stubFetch(() => Response.json(sentenceBody, { status: 429, headers: { "retry-after": "60" } }));
    await rejectsWithApiError(generateSentences(GENERATE_REQUEST), CAP_MESSAGE);
  });

  // Checks that a tutor_busy error is shown as the shared hourly limit message.
  // Students should know the limit is shared by everyone, not caused by something they did.
  it("explains the shared hourly ceiling when the API reports tutor_busy", async () => {
    stubFetch(() => apiError("tutor_busy", "The tutor is busy right now. Try again later.", 429));
    await rejectsWithApiError(generateSentences(GENERATE_REQUEST), TUTOR_BUSY_MESSAGE);
  });

  // Checks that a tutor_daily_limit error is shown as the shared daily limit message.
  // The daily cap needs its own wording so students know to come back tomorrow.
  it("explains the shared daily ceiling when the API reports tutor_daily_limit", async () => {
    stubFetch(() => apiError("tutor_daily_limit", "The tutor has reached its daily limit. Try again later.", 429));
    await rejectsWithApiError(generateSentences(GENERATE_REQUEST), TUTOR_DAILY_LIMIT_MESSAGE);
  });

  // Checks that a report_limit error from the report endpoint comes back as rate_limited with the report limit message.
  // The report form shows this result inline rather than throwing an error.
  it("explains the shared report ceiling when the API reports report_limit", async () => {
    stubFetch(() => apiError("report_limit", "The daily limit for grading reports has been reached.", 429));
    const result = await fileGradeReport({
      ...GRADE_REQUEST,
      kind: "dispute",
      grading: "literal",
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
});

describe("tutor errors", () => {
  // Checks that a normal generate error keeps the API's message.
  // Validation messages tell the student what to fix in the form.
  it("keeps a normal generate error as an error", async () => {
    stubFetch(() => apiError("invalid_request", "direction is not supported.", 400));
    await rejectsWithApiError(generateSentences(GENERATE_REQUEST), "direction is not supported.");
  });

  // Checks that a normal grade error keeps the API's message.
  // Grade validation messages must reach the student as written.
  it("keeps a normal grade error as an error", async () => {
    stubFetch(() => apiError("invalid_request", "sourceText is required.", 400));
    await rejectsWithApiError(gradeTranslation(GRADE_REQUEST), "sourceText is required.");
  });

  // Checks that a non-JSON server error that is not a rate limit shows a generic temporarily unavailable message.
  // Raw server error pages mean nothing to students.
  it("still reports a non-JSON failure that is not a cap", async () => {
    stubFetch(() => new Response("nope", { status: 500, headers: { "content-type": "text/plain" } }));
    await rejectsWithApiError(generateSentences(GENERATE_REQUEST), TUTOR_UNAVAILABLE_MESSAGE);
  });

  // Checks that a network failure before any response shows Could not reach the tutor, without hosting or debugging hints.
  // Students cannot fix server settings, and those details would only confuse them.
  it("shows a generic message when fetch fails before a response", async () => {
    globalThis.window = {
      API_URL: "",
      location: { origin: "https://example.ai", hostname: "example.ai" },
    } as typeof window;
    stubFetch(() => {
      throw new TypeError("Failed to fetch");
    });
    await assert.rejects(generateSentences(GENERATE_REQUEST), (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.message, "Could not reach the tutor.");
      assert.doesNotMatch(err.message, /WEB_ORIGIN|Railway|DevTools/);
      return true;
    });
  });

  // Checks that tutor_failed errors are shown as a generic message instead of internal details.
  // Messages like agent timeouts are for the logs, not for students.
  it("hides tutor_failed details from the UI", async () => {
    stubFetch(() => apiError("tutor_failed", "Magister agent timeout after 120s", 500));
    await rejectsWithApiError(generateSentences(GENERATE_REQUEST), TUTOR_UNAVAILABLE_MESSAGE);
  });
});

describe("generateSentences", () => {
  // Checks that a successful async generate returns the sentence.
  // This is the normal path that loads a new exercise.
  it("returns a sentence when generate succeeds", async () => {
    stubGenerateJob();
    const sentences = await generateSentences(GENERATE_REQUEST);
    assert.equal(sentences[0]?.sourceText, "The farmer walks.");
    assert.equal(sentences[0]?.referenceTranslation, "Agricola ambulat.");
  });

  // Checks that the practice menu fields are trimmed, split into lists and sent to the API, and that several returned sentences are merged into one passage, skipping a broken one.
  // The menu is how students shape their practice, and the passage must hold together on screen.
  it("sends the menu fields and merges multi-sentence responses into one passage", async () => {
    let body: unknown;
    const [first] = sentenceBody.sentences;
    stubGenerateJob(
      {
        ...sentenceBody,
        sentences: [
          { ...first, theme: "the farm" },
          { ...first, id: "sent_2", sourceText: "The sailor sails.", referenceTranslation: "Nauta navigat." },
          { id: "sent_bad", sourceLanguage: "en" },
        ],
      },
      { onPost: (sent) => (body = sent) },
    );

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
    const body = generateBody({ ...GENERATE_REQUEST, theme: "   " });
    assert.deepEqual(body, { ...GENERATE_REQUEST, count: 3 });
  });

  // Checks that asking for more than five sentences is rejected before any request, with the limit shown in Roman numerals.
  // The API would reject it anyway, and catching it early saves a round trip.
  it("rejects too many sentences before calling the tutor", async () => {
    forbidFetch();
    await rejectsWithApiError(
      generateSentences({ ...GENERATE_REQUEST, count: 6 }),
      "count must be an integer from I to V.",
    );
  });
});

describe("gradeTranslation", () => {
  // Checks that a successful async grade returns the score and verdict.
  // This is the normal path that shows a grade.
  it("returns a grade when grade succeeds", async () => {
    stubGradeJob();
    const grade = await gradeTranslation(GRADE_REQUEST);
    assert.equal(grade.score, 8);
    assert.equal(grade.verdict, "mostly_correct");
  });

  // Checks that the chosen grading style is sent and that the web app defaults to loose.
  // The web app is lenient by default for students, while the API itself defaults to literal for other clients.
  it("sends the chosen grading style and defaults to loose", async () => {
    let body: unknown;
    stubGradeJob(gradeBody, { onPost: (sent) => (body = sent) });
    const request = {
      direction: "la-en",
      difficulty: "beginner",
      sourceText: "Puella ambulat.",
      referenceTranslation: "The girl walks.",
      studentTranslation: "The girl walks.",
    } as const;

    await gradeTranslation({ ...request, grading: "literal" });
    assert.equal((body as { grading: string }).grading, "literal");

    await gradeTranslation(request);
    assert.equal((body as { grading: string }).grading, "loose");
  });

  // Checks that an unknown grading style is rejected before any request.
  // Only literal and loose are supported, and the API would refuse anything else.
  it("rejects an unknown grading style before calling the tutor", async () => {
    forbidFetch();
    await rejectsWithApiError(
      gradeTranslation({ ...GRADE_REQUEST, grading: "strict" as "literal" }),
      "grading must be literal or loose.",
    );
  });

  // Checks that aborting a grade stops polling and rejects with TutorRequestCancelled.
  // Leaving the page or starting over must not keep polling in the background or show a stale grade.
  it("stops polling and rejects with TutorRequestCancelled when grading is aborted", async () => {
    let polls = 0;
    stubGradeJob(null, { onPoll: () => (polls += 1) });

    const abort = new AbortController();
    const pending = gradeTranslation(GRADE_REQUEST, abort.signal);
    await wait(20);
    abort.abort();
    await assert.rejects(pending, (err: unknown) => err instanceof TutorRequestCancelled);
    const pollsAtCancel = polls;
    await wait(50);
    assert.ok(polls <= pollsAtCancel + 1);
  });

  // Checks that a grade with an already aborted signal never calls the API.
  // There is no point sending a request the student has already cancelled.
  it("does not call the tutor when the grade signal is already aborted", async () => {
    forbidFetch();
    const abort = new AbortController();
    abort.abort();
    await assert.rejects(
      gradeTranslation(GRADE_REQUEST, abort.signal),
      (err: unknown) => err instanceof TutorRequestCancelled,
    );
  });
});

describe("async tutor jobs", () => {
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
          return jobAccepted(jobId);
        }
      }
      if (url.includes(`/api/tutor/job/${ASYNC_GRADE_JOB_ID}`)) {
        return Response.json({ ...gradeBody, status: "done", jobId: ASYNC_GRADE_JOB_ID });
      }
      return Response.json({ ...sentenceBody, status: "done", jobId: ASYNC_GENERATE_JOB_ID });
    });
    await generateSentences(GENERATE_REQUEST);
    await gradeTranslation(GRADE_REQUEST);
    assert.deepEqual(asyncHeaders, { "/api/generate": "1", "/api/grade": "1" });
  });
});

describe("fetchDailyNoun", () => {
  const puella = {
    ok: true,
    nominative: "pŭella",
    genitive: "pŭellae",
    declension: "I",
    definition: "girl",
  };

  // Checks that the word of the day is read from the API, with a null key when none is sent.
  // Older API versions did not send a key, and the card must still show the noun.
  it("returns the dictionary noun for the day", async () => {
    stubFetch(() => Response.json(puella));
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
    stubFetch(() => Response.json({ ...puella, key: "puella" }));
    const noun = await fetchDailyNoun();
    assert.equal(noun.key, "puella");
  });

  // Checks that a lowercase declension label (ii) is shown as II.
  // The card shows declensions in uppercase Roman numerals, whatever case the API sends.
  it("normalizes a lowercase declension label from the API", async () => {
    stubFetch(() => Response.json({ ...puella, declension: "ii" }));
    const noun = await fetchDailyNoun();
    assert.equal(noun.declension, "II");
  });
});

describe("fetchDailyVocabulary", () => {
  // Checks that the day's words are read from the API, and that a malformed word is dropped instead of breaking the page.
  it("returns the day's words", async () => {
    const puella = { key: "puella", english: "girl", part: "noun", forms: ["puella", "puellae"] };
    stubFetch(() => Response.json({ ok: true, cards: [puella, { key: "broken" }] }));
    const words = await fetchDailyVocabulary();
    assert.deepEqual(
      words.map((word) => word.key),
      ["puella"],
    );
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
    forbidFetch();
    await assert.rejects(translateToLatin("   "), ApiError);
    await assert.rejects(translateToLatin("a".repeat(501)), /at most 500 characters/);
  });

  // Checks that the API's per-IP translate limit message is shown as sent.
  // The API's message includes how long to wait, which the student needs.
  it("shows the API's daily limit message", async () => {
    const message = "You can translate 3 texts every 24 hours. Try again in about 5 hours.";
    stubFetch(() => apiError("translate_limit", message, 429));
    await assert.rejects(translateToLatin("Hello"), (err: Error) => err.message === message);
  });

  // Checks that the shared daily limit is explained as a limit for everyone.
  // Students should know the translator is paused for all users, not just them.
  it("explains the shared daily ceiling for the translator", async () => {
    stubFetch(() => apiError("tutor_daily_limit", "x", 429));
    await assert.rejects(translateToLatin("Hello"), /daily limit for everyone/);
  });

  // Checks that server error details are replaced by a generic temporarily unavailable message.
  // Internal errors such as Claude API failures must not be shown to students.
  it("hides server error details behind a generic message", async () => {
    stubFetch(() => apiError("tutor_failed", "Claude API error: boom", 503));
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
      alsoPartOfSpeech: null,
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
    stubFetch(() => apiError("not_found", "No entry for that word.", 404));
    await rejectsWithApiError(fetchWord("civilis"), WORD_NOT_FOUND_MESSAGE, 404);
  });

  // Checks that server errors still read as the dictionary being unavailable.
  it("keeps the outage message for a 500", async () => {
    stubFetch(() => Response.json({ ok: false }, { status: 500 }));
    await rejectsWithApiError(fetchWord("civilis"), "The dictionary is temporarily unavailable.", 500);
  });
});

describe("tutor proof of work", () => {
  // Checks that generate, grade and translate each send a solved proof in the X-Altcha header.
  // The API refuses these paid routes without one.
  it("sends a proof with every paid tutor call", async () => {
    const seen: Array<[string, string | null]> = [];
    stubFetch((url, init) => {
      const path = new URL(url).pathname;
      seen.push([path, new Headers(init?.headers).get("x-altcha")]);
      if (path === "/api/generate") return Response.json(sentenceBody);
      if (path === "/api/grade") return Response.json(gradeBody);
      return Response.json({ ok: true, latin: "Salve.", notes: "", limit: 3, remaining: 2 });
    });
    await generateSentences(GENERATE_REQUEST);
    await gradeTranslation(GRADE_REQUEST);
    await translateToLatin("Hello");
    assert.deepEqual(
      seen.map(([path]) => path),
      ["/api/generate", "/api/grade", "/api/translate"],
    );
    for (const [path, proof] of seen) assert.match(proof ?? "", /^proof-\d+$/, path);
    assert.equal(new Set(seen.map(([, proof]) => proof)).size, 3, "a new proof for each call");
  });

  // Checks that a refused proof is replaced by a fresh one and the call is tried once more.
  // A proof can expire while a tab sits open, or come from another API replica; the student should not see an error for that.
  it("retries once with a fresh proof when the API refuses one", async () => {
    const proofs: Array<string | null> = [];
    stubFetch((_url, init) => {
      proofs.push(new Headers(init?.headers).get("x-altcha"));
      if (proofs.length === 1) return apiError("human_check_failed", "Could not confirm.", 403);
      return Response.json(sentenceBody);
    });
    const sentences = await generateSentences(GENERATE_REQUEST);
    assert.equal(sentences.length, 1);
    assert.equal(proofs.length, 2);
    assert.notEqual(proofs[0], proofs[1]);
  });

  // Checks that a second refusal ends with an error instead of another retry.
  // Retrying forever would hammer the API and leave the student waiting.
  it("gives up after the second refusal", async () => {
    let calls = 0;
    stubFetch(() => {
      calls += 1;
      return apiError("human_check_failed", "Could not confirm.", 403);
    });
    await rejectsWithApiError(generateSentences(GENERATE_REQUEST), TUTOR_UNAVAILABLE_MESSAGE);
    assert.equal(calls, 2);
  });

  // Checks that a throttled challenge request shows the cap message and never calls the tutor.
  // The challenge route shares the per-IP request limit, so it can be the one that is throttled.
  it("shows the cap message when the challenge is throttled", async () => {
    setHumanProofSolver(async () => {
      throw new HumanCheckError("challenge request answered 429", 429);
    });
    const paths: string[] = [];
    stubFetch((url) => {
      paths.push(new URL(url).pathname);
      return new Response(null, { status: 204 });
    });
    await rejectsWithApiError(generateSentences(GENERATE_REQUEST), CAP_MESSAGE);
    await assert.rejects(translateToLatin("Hello"), (err: Error) => err.message === CAP_MESSAGE);
    // Only failure reports to this site, never the tutor routes.
    assert.ok(
      paths.every((path) => !path.startsWith("/api/")),
      paths.join(", "),
    );
  });

  // Checks that an unreachable challenge route shows the offline message for the tab in use.
  // Without a proof the call cannot succeed, so it should fail the way an offline tutor does.
  it("reports the tutor or translator offline when no challenge can be fetched", async () => {
    setHumanProofSolver(async () => {
      throw new HumanCheckError("network down");
    });
    stubFetch(() => new Response(null, { status: 204 }));
    await rejectsWithApiError(generateSentences(GENERATE_REQUEST), "Could not reach the tutor.");
    await assert.rejects(translateToLatin("Hello"), (err: Error) => err.message === "Could not reach the translator.");
  });

  // Checks that no X-Altcha header is sent when the API serves no challenges.
  // With HUMAN_CHECK=off (local scripts and development) the API answers 404 there and needs no proof.
  it("sends no proof when the API needs none", async () => {
    setHumanProofSolver(async () => ({ payload: null, expiresAtMs: 0 }));
    let proof: string | null = "unset";
    stubFetch((_url, init) => {
      proof = new Headers(init?.headers).get("x-altcha");
      return Response.json(sentenceBody);
    });
    await generateSentences(GENERATE_REQUEST);
    assert.equal(proof, null);
  });
});

describe("searchWords", () => {
  const answer = (key: string) => Response.json({ ok: true, query: key, matches: [] });

  // Checks that asking for the same search again, at once or later, sends one request.
  // The search bar and the results page both ask, and so does going back from a word; each repeat used a request of the per-minute cap.
  it("reuses a recent answer to the same search", async () => {
    const asked: string[] = [];
    globalThis.fetch = (async (input) => {
      asked.push(String(input));
      return answer("amo");
    }) as typeof fetch;
    const [first, second] = await Promise.all([searchWords("amo", "both"), searchWords("amo", "both")]);
    assert.equal(first, second);
    assert.equal(await searchWords("amo", "both"), first);
    assert.equal(asked.length, 1);
  });

  // Checks that another language or part-of-speech filter is asked for separately.
  // Reusing the answer across filters would show the wrong words.
  it("asks again when the filters differ", async () => {
    const asked: string[] = [];
    globalThis.fetch = (async (input) => {
      asked.push(String(input));
      return answer("rego");
    }) as typeof fetch;
    await searchWords("rego", "both");
    await searchWords("rego", "latin");
    await searchWords("rego", "latin", ["verb"]);
    assert.equal(new Set(asked).size, 3);
  });

  // Checks that a failed search is asked again next time.
  // Keeping a failure would leave the student with an error after the connection is back.
  it("does not keep a failed search", async () => {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      return calls === 1 ? new Response("busy", { status: 429 }) : answer("video");
    }) as typeof fetch;
    await assert.rejects(searchWords("video", "both"), ApiError);
    assert.equal((await searchWords("video", "both")).query, "video");
    assert.equal(calls, 2);
  });
});
