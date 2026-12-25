import { readEntryReference, type EntryReference } from "./entry-reference.ts";
import { readWordOrigin, type WordOrigin } from "./word-origin.ts";
import type { DailyNoun, Declension } from "./word-of-the-day";
import { CLIENT_REPORT_PATH } from "./client-report-path.ts";
import {
  flashcardQuery,
  readFlashcardDeck,
  readFlashcardThemes,
  type FlashcardDeck,
  type FlashcardSettings,
  type FlashcardTheme,
} from "./flashcards.ts";
import type { GradeReportPayload } from "./grade-report.ts";
import {
  ALTCHA_CHALLENGE_PATH,
  ALTCHA_HEADER,
  HUMAN_CHECK_FAILED,
  HumanCheckError,
  takeHumanProof,
  warmHumanProof,
} from "./human-check.ts";
import { mergePracticePassage } from "./passage.ts";
import { formatRomanNumeral, formatRomanRange } from "./roman.ts";
import { partsOfSpeechParam } from "./search-language.ts";

export type Direction = "en-la" | "la-en";
export type Difficulty = "beginner" | "elementary" | "intermediate" | "advanced" | "expert";

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  beginner: "Beginner",
  elementary: "Elementary",
  intermediate: "Intermediate",
  advanced: "Advanced",
  expert: "Expert",
};
export type Grading = "literal" | "loose";
export type Verdict = "correct" | "mostly_correct" | "partial" | "incorrect" | "needs_attempt";

export type Sentence = {
  id: string;
  sourceLanguage: "en" | "la";
  targetLanguage: "en" | "la";
  difficulty: Difficulty;
  sourceText: string;
  hints: string[];
  referenceTranslation: string;
  theme?: string;
};

export type SentenceRequest = {
  direction: Direction;
  difficulty: Difficulty;
  count?: number;
  theme?: string;
  partsOfSpeech?: string[];
  constructions?: string[];
  tenses?: string[];
  vocabulary?: string;
  notes?: string;
};

export type PracticeForm = {
  sourceLanguage: "en" | "la";
  difficulty: Difficulty;
  count: number | null;
  theme: string;
  vocabulary: string;
  notes: string;
  partsOfSpeech: string;
  constructions: string;
  tenses: string;
};

export type GradeError = {
  span: string;
  issue: string;
  fix: string;
};

export type Motto = {
  latin: string;
  english: string;
};

export type GradeResult = {
  ok: true;
  workflow: "grade";
  score: number;
  verdict: Verdict;
  correctedTranslation: string;
  feedback: string;
  nuanceNotes: string[];
  errors: GradeError[];
  motto: Motto | null;
};

const RATE_LIMIT_MESSAGE = `Try again in ${formatRomanNumeral(60)} seconds, since you have reached your current cap.`;
/** The API's hourly ceiling on paid tutor calls for all users (not this browser's per-minute cap). */
export const TUTOR_BUSY_MESSAGE = "The tutor has reached its hourly limit for everyone. Try again later.";
/** The API's daily ceiling on paid tutor calls for all users. */
export const TUTOR_DAILY_LIMIT_MESSAGE = "The tutor has reached its daily limit for everyone. Try again later.";
/** The API's daily ceiling on grading reports filed from the app for all users. */
export const REPORT_LIMIT_MESSAGE = "The daily limit for grading reports has been reached. Try again later.";
const GENERIC_TUTOR_UNAVAILABLE = "The tutor is temporarily unavailable. Try again in a moment.";
const GENERIC_TUTOR_OFFLINE = "Could not reach the tutor.";
const GENERIC_DICTIONARY_UNAVAILABLE = "The dictionary is temporarily unavailable.";

/** Poll long-running generate/grade jobs so mobile tab suspension does not drop tutor work. */
const TUTOR_JOB_POLL_MS = 1_500;
const TUTOR_JOB_MAX_WAIT_MS = 600_000;
const TUTOR_ASYNC_HEADER = "X-Tutor-Async";

let resumeTutorJobPoll: (() => void) | null = null;

function tutorRequestHeaders(): Record<string, string> {
  return { "Content-Type": "application/json", [TUTOR_ASYNC_HEADER]: "1" };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function waitUntilPageVisible(): Promise<void> {
  if (typeof document === "undefined" || document.visibilityState === "visible") {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        document.removeEventListener("visibilitychange", onVisible);
        resolve();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
  });
}

/** Call when the tab becomes visible again so an in-flight tutor job keeps polling. */
export function resumeTutorJobPolling(): void {
  resumeTutorJobPoll?.();
}

const DIFFICULTIES = new Set<Difficulty>(["beginner", "elementary", "intermediate", "advanced", "expert"]);
const GRADINGS = new Set<Grading>(["literal", "loose"]);
const DECLENSION_NAMES = new Set<Declension>(["I", "II", "III", "IV", "V"]);

/** Web app always uses classical I; matches the API default when the param is omitted. */
function withLatinLetterform(path: string): string {
  return `${path}${path.includes("?") ? "&" : "?"}letterform=i`;
}
const VERDICTS = new Set<Verdict>(["correct", "mostly_correct", "partial", "incorrect", "needs_attempt"]);

export class ApiError extends Error {
  /** HTTP status of the failed response, when there was one. */
  readonly status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export const WORD_NOT_FOUND_MESSAGE = "No dictionary entry matches that word.";

export function apiBase(): string {
  const raw = window.API_URL?.trim();
  if (raw === "") {
    return window.location.origin.replace(/\/+$/, "");
  }
  if (raw) {
    return raw.replace(/\/+$/, "");
  }
  return "http://localhost:3000";
}

/** Diagnostics for Railway web logs; never shown in the UI. */
export function clientFetchFailureDetail(path: string, cause: unknown): string {
  const pageHost = typeof window.location?.hostname === "string" ? window.location.hostname : "";
  const pageIsLocal = pageHost === "localhost" || pageHost === "127.0.0.1";
  const pageOrigin = typeof window.location?.origin === "string" ? window.location.origin : null;
  const base = apiBase();
  let apiHost = "";
  try {
    apiHost = new URL(base).hostname;
  } catch {
    apiHost = base;
  }
  const crossHost = !pageIsLocal && apiHost && pageHost !== apiHost;
  const causeText = cause instanceof Error ? cause.message : String(cause);
  return JSON.stringify({
    path,
    apiBase: base,
    pageOrigin,
    crossHost,
    cause: causeText,
  });
}

export function reportClientFetchFailure(path: string, cause: unknown): void {
  const detail = clientFetchFailureDetail(path, cause);
  try {
    const pageOrigin = typeof window.location?.origin === "string" ? window.location.origin.replace(/\/+$/, "") : "";
    if (!pageOrigin) {
      console.error("[tutor] fetch failed", detail);
      return;
    }
    void fetch(`${pageOrigin}${CLIENT_REPORT_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "fetch_failed",
        path,
        pageOrigin,
        apiBase: apiBase(),
        detail,
      }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Best-effort logging only.
  }
  console.error("[tutor] fetch failed", detail);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

function readStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function invalidRequestMessage(data: unknown, fallback: string): string {
  if (!isRecord(data) || !isRecord(data.error) || typeof data.error.message !== "string") {
    return fallback;
  }
  if (data.error.code !== "invalid_request") {
    return fallback;
  }
  const message = data.error.message.trim();
  return message || fallback;
}

function userFacingHttpError(data: unknown, status: number, generic: string): string {
  if (status === 400) {
    return invalidRequestMessage(data, generic);
  }
  return generic;
}

async function getJson(path: string): Promise<unknown> {
  return requestJson(path, { method: "GET" }, GENERIC_DICTIONARY_UNAVAILABLE, GENERIC_DICTIONARY_UNAVAILABLE);
}

function tutorJobStatus(data: unknown): string {
  if (!isRecord(data) || typeof data.status !== "string") return "";
  return data.status;
}

/** Thrown when the caller aborts a tutor request (e.g. the student cancels grading). */
export class TutorRequestCancelled extends Error {
  constructor() {
    super("Request cancelled.");
    this.name = "TutorRequestCancelled";
  }
}

async function waitForTutorJob(jobId: string, invalidMessage: string, signal?: AbortSignal): Promise<unknown> {
  const started = Date.now();

  return new Promise((resolve, reject) => {
    let settled = false;

    const onAbort = () => finish(() => reject(new TutorRequestCancelled()));

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      resumeTutorJobPoll = null;
      fn();
    };

    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener("abort", onAbort);

    const poll = async (): Promise<void> => {
      if (settled) return;
      try {
        while (Date.now() - started < TUTOR_JOB_MAX_WAIT_MS) {
          if (typeof document !== "undefined" && document.visibilityState === "hidden") {
            await waitUntilPageVisible();
            if (settled) return;
          }

          const data = await requestJson(
            `/api/tutor/job/${encodeURIComponent(jobId)}`,
            { method: "GET" },
            GENERIC_TUTOR_OFFLINE,
            invalidMessage,
          );
          if (settled) return;

          const status = tutorJobStatus(data);
          if (status === "done") {
            finish(() => resolve(data));
            return;
          }
          if (status === "failed" || (isRecord(data) && data.ok === false)) {
            finish(() => reject(new ApiError(userFacingHttpError(data, 500, invalidMessage))));
            return;
          }

          await sleep(TUTOR_JOB_POLL_MS);
          if (settled) return;
        }
        finish(() => reject(new ApiError(invalidMessage)));
      } catch (err) {
        if (typeof document !== "undefined" && document.visibilityState === "hidden") {
          await waitUntilPageVisible();
          if (!settled) {
            await poll();
          }
          return;
        }
        finish(() => reject(err instanceof ApiError ? err : new ApiError(invalidMessage)));
      }
    };

    resumeTutorJobPoll = () => {
      void poll();
    };
    void poll();
  });
}

/** Solves the next tutor call's proof of work in the background; call when a tutor page opens. */
export function prepareTutorProof(): void {
  warmHumanProof(apiBase());
}

/** The X-Altcha header for one paid tutor call, or none when the API asks for no proof. */
async function humanProofHeaders(fresh: boolean, offlineMessage: string): Promise<Record<string, string>> {
  let proof: string | null;
  try {
    proof = await takeHumanProof(apiBase(), fresh);
  } catch (err) {
    reportClientFetchFailure(ALTCHA_CHALLENGE_PATH, err);
    throw new ApiError(err instanceof HumanCheckError && err.status === 429 ? RATE_LIMIT_MESSAGE : offlineMessage);
  }
  return proof ? { [ALTCHA_HEADER]: proof } : {};
}

async function refusedProof(response: Response): Promise<boolean> {
  if (response.status !== 403) return false;
  try {
    const data: unknown = await response.clone().json();
    return isRecord(data) && isRecord(data.error) && data.error.code === HUMAN_CHECK_FAILED;
  } catch {
    return false;
  }
}

/**
 * POSTs to a paid tutor route (generate, grade, translate) with a proof of work. When the API
 * refuses the proof (expired, or issued by another API replica), solves a fresh one and tries
 * once more. Throws ApiError when no proof can be had, and fetch's own error when offline.
 */
async function postTutor(
  path: string,
  headers: Record<string, string>,
  body: string,
  offlineMessage: string,
  signal?: AbortSignal,
): Promise<Response> {
  for (let fresh = false; ; fresh = true) {
    const proof = await humanProofHeaders(fresh, offlineMessage);
    if (signal?.aborted) throw new TutorRequestCancelled();
    const response = await fetch(`${apiBase()}${path}`, {
      method: "POST",
      headers: { ...headers, ...proof },
      body,
      signal,
    });
    if (fresh || !(await refusedProof(response))) return response;
  }
}

async function postJson(path: string, body: unknown, signal?: AbortSignal): Promise<unknown> {
  if (signal?.aborted) throw new TutorRequestCancelled();
  let response: Response;
  try {
    response = await postTutor(path, tutorRequestHeaders(), JSON.stringify(body), GENERIC_TUTOR_OFFLINE, signal);
  } catch (err) {
    if (err instanceof ApiError || err instanceof TutorRequestCancelled) throw err;
    if (signal?.aborted) throw new TutorRequestCancelled();
    reportClientFetchFailure(path, err);
    throw new ApiError(GENERIC_TUTOR_OFFLINE);
  }

  if (response.status === 429) {
    throw new ApiError(await rateLimitMessage(response));
  }

  if (response.status === 202) {
    let data: unknown;
    try {
      data = await response.json();
    } catch {
      if (signal?.aborted) throw new TutorRequestCancelled();
      reportClientFetchFailure(path, "async_response_not_json");
      throw new ApiError(GENERIC_TUTOR_UNAVAILABLE);
    }
    if (isRecord(data) && typeof data.jobId === "string" && data.jobId.trim()) {
      return waitForTutorJob(data.jobId.trim(), GENERIC_TUTOR_UNAVAILABLE, signal);
    }
    throw new ApiError(GENERIC_TUTOR_UNAVAILABLE);
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    if (signal?.aborted) throw new TutorRequestCancelled();
    reportClientFetchFailure(path, "response_not_json");
    throw new ApiError(GENERIC_TUTOR_UNAVAILABLE);
  }

  if (!response.ok || (isRecord(data) && data.ok === false)) {
    throw new ApiError(userFacingHttpError(data, response.status, GENERIC_TUTOR_UNAVAILABLE));
  }

  return data;
}

/** Per-browser cap by default; a shared ceiling for everyone when the API names one. */
async function rateLimitMessage(response: Response): Promise<string> {
  try {
    const data: unknown = await response.json();
    const code = isRecord(data) && isRecord(data.error) ? data.error.code : undefined;
    if (code === "tutor_busy") return TUTOR_BUSY_MESSAGE;
    if (code === "tutor_daily_limit") return TUTOR_DAILY_LIMIT_MESSAGE;
    if (code === "report_limit") return REPORT_LIMIT_MESSAGE;
  } catch {
    // Per-IP limits answer in plain text.
  }
  return RATE_LIMIT_MESSAGE;
}

async function requestJson(
  path: string,
  init: RequestInit,
  offlineMessage: string,
  invalidMessage = GENERIC_TUTOR_UNAVAILABLE,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${apiBase()}${path}`, init);
  } catch (err) {
    reportClientFetchFailure(path, err);
    throw new ApiError(offlineMessage);
  }

  if (response.status === 429) {
    throw new ApiError(await rateLimitMessage(response));
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    reportClientFetchFailure(path, "response_not_json");
    throw new ApiError(invalidMessage);
  }

  if (!response.ok || (isRecord(data) && data.ok === false)) {
    throw new ApiError(userFacingHttpError(data, response.status, invalidMessage), response.status);
  }

  return data;
}

function readSentence(value: unknown): Sentence | null {
  if (!isRecord(value)) return null;
  const difficulty = value.difficulty;
  if (
    typeof value.id !== "string" ||
    (value.sourceLanguage !== "en" && value.sourceLanguage !== "la") ||
    (value.targetLanguage !== "en" && value.targetLanguage !== "la") ||
    typeof difficulty !== "string" ||
    !DIFFICULTIES.has(difficulty as Difficulty) ||
    typeof value.sourceText !== "string" ||
    typeof value.referenceTranslation !== "string"
  ) {
    return null;
  }

  const theme = typeof value.theme === "string" ? value.theme.trim() : "";
  return {
    id: value.id,
    sourceLanguage: value.sourceLanguage,
    targetLanguage: value.targetLanguage,
    difficulty: difficulty as Difficulty,
    sourceText: value.sourceText,
    hints: readStrings(value.hints),
    referenceTranslation: value.referenceTranslation,
    ...(theme ? { theme } : {}),
  };
}

const TEXT_LIMITS = { theme: 160, vocabulary: 240, notes: 600 } as const;
const LIST_ITEM_LIMIT = 80;
const LIST_LIMIT = 12;

const LIST_LABELS = {
  partsOfSpeech: "Parts of speech",
  constructions: "Constructions",
  tenses: "Tenses",
} as const;

function requireCount(count: number | null | undefined): number {
  if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > 5) {
    const range = formatRomanRange(1, 5);
    throw new ApiError(`count must be an integer from ${range ?? "I to V"}.`);
  }
  return count;
}

function optionalText(value: string | undefined, max: number, lengthMessage: string): string | undefined {
  if (value === undefined) return undefined;
  const text = value.trim();
  if (!text) return undefined;
  if (text.length > max) throw new ApiError(lengthMessage);
  return text;
}

function splitLabels(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function optionalList(value: string[] | undefined, label: string): string[] | undefined {
  if (!value || value.length === 0) return undefined;
  const items = value.map((item) => item.trim()).filter((item) => item.length > 0);
  if (items.length > LIST_LIMIT) {
    const limit = formatRomanNumeral(LIST_LIMIT);
    throw new ApiError(`${label} can include at most ${limit ?? String(LIST_LIMIT)} entries.`);
  }
  if (items.some((item) => item.length > LIST_ITEM_LIMIT)) {
    const limit = formatRomanNumeral(LIST_ITEM_LIMIT);
    throw new ApiError(`${label} entries must be ${limit ?? String(LIST_ITEM_LIMIT)} characters or fewer.`);
  }
  return items.length > 0 ? items : undefined;
}

export function practiceRequest(form: PracticeForm): SentenceRequest {
  return {
    direction: form.sourceLanguage === "en" ? "en-la" : "la-en",
    difficulty: form.difficulty,
    count: requireCount(form.count),
    theme: form.theme,
    vocabulary: form.vocabulary,
    notes: form.notes,
    partsOfSpeech: splitLabels(form.partsOfSpeech),
    constructions: splitLabels(form.constructions),
    tenses: splitLabels(form.tenses),
  };
}

export function generateBody(request: SentenceRequest): Record<string, unknown> {
  if (request.direction !== "en-la" && request.direction !== "la-en") {
    throw new ApiError("direction must be en-la or la-en.");
  }
  if (!DIFFICULTIES.has(request.difficulty)) {
    throw new ApiError("difficulty must be beginner, elementary, intermediate, advanced, or expert.");
  }

  const body: Record<string, unknown> = {
    direction: request.direction,
    difficulty: request.difficulty,
    count: request.count === undefined ? 3 : requireCount(request.count),
  };
  const theme = optionalText(
    request.theme,
    TEXT_LIMITS.theme,
    `theme must be ${formatRomanNumeral(TEXT_LIMITS.theme)} characters or fewer.`,
  );
  if (theme) body.theme = theme;
  const vocabulary = optionalText(
    request.vocabulary,
    TEXT_LIMITS.vocabulary,
    `vocabulary must be ${formatRomanNumeral(TEXT_LIMITS.vocabulary)} characters or fewer.`,
  );
  if (vocabulary) body.vocabulary = vocabulary;
  const notes = optionalText(
    request.notes,
    TEXT_LIMITS.notes,
    `notes must be ${formatRomanNumeral(TEXT_LIMITS.notes)} characters or fewer.`,
  );
  if (notes) body.notes = notes;

  const partsOfSpeech = optionalList(request.partsOfSpeech, LIST_LABELS.partsOfSpeech);
  if (partsOfSpeech) body.partsOfSpeech = partsOfSpeech;
  const constructions = optionalList(request.constructions, LIST_LABELS.constructions);
  if (constructions) body.constructions = constructions;
  const tenses = optionalList(request.tenses, LIST_LABELS.tenses);
  if (tenses) body.tenses = tenses;
  return body;
}

function readMotto(value: unknown): Motto | null {
  if (!isRecord(value)) return null;
  if (typeof value.latin !== "string" || typeof value.english !== "string") return null;
  return { latin: value.latin, english: value.english };
}

function readErrors(value: unknown): GradeError[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!isRecord(item)) return [];
    if (typeof item.span !== "string" || typeof item.issue !== "string" || typeof item.fix !== "string") {
      return [];
    }
    return [{ span: item.span, issue: item.issue, fix: item.fix }];
  });
}

function readGrade(value: unknown): GradeResult | null {
  if (!isRecord(value) || value.ok !== true || value.workflow !== "grade") return null;
  if (typeof value.score !== "number" || !Number.isInteger(value.score) || value.score < 0 || value.score > 10) {
    return null;
  }
  if (typeof value.verdict !== "string" || !VERDICTS.has(value.verdict as Verdict)) return null;
  if (typeof value.correctedTranslation !== "string" || typeof value.feedback !== "string") return null;

  return {
    ok: true,
    workflow: "grade",
    score: value.score,
    verdict: value.verdict as Verdict,
    correctedTranslation: value.correctedTranslation,
    feedback: value.feedback,
    nuanceNotes: readStrings(value.nuanceNotes),
    errors: readErrors(value.errors),
    motto: readMotto(value.motto),
  };
}

export async function fetchDailyNoun(): Promise<DailyNoun> {
  let response: Response;
  try {
    response = await fetch(`${apiBase()}${withLatinLetterform("/api/word-of-the-day")}`);
  } catch (err) {
    reportClientFetchFailure(withLatinLetterform("/api/word-of-the-day"), err);
    throw new ApiError(GENERIC_DICTIONARY_UNAVAILABLE);
  }

  if (response.status === 429) {
    throw new ApiError(await rateLimitMessage(response));
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    reportClientFetchFailure(withLatinLetterform("/api/word-of-the-day"), "response_not_json");
    throw new ApiError(GENERIC_DICTIONARY_UNAVAILABLE);
  }

  const noun = readDailyNoun(data);
  if (!response.ok || !noun) {
    throw new ApiError(GENERIC_DICTIONARY_UNAVAILABLE);
  }
  return noun;
}

function readDailyNoun(value: unknown): DailyNoun | null {
  if (!isRecord(value) || value.ok !== true) return null;
  if (typeof value.nominative !== "string" || typeof value.genitive !== "string") return null;
  if (typeof value.definition !== "string" || !value.definition.trim()) return null;
  if (typeof value.declension !== "string") return null;
  const declension = value.declension.trim().toUpperCase();
  if (!DECLENSION_NAMES.has(declension as Declension)) {
    return null;
  }
  const genitiveStem = typeof value.genitiveStem === "string" ? value.genitiveStem : null;
  const genitiveEnding = typeof value.genitiveEnding === "string" ? value.genitiveEnding : null;
  const key = typeof value.key === "string" && value.key.trim() ? value.key : null;
  return {
    key,
    nominative: value.nominative,
    genitive: value.genitive,
    genitiveStem,
    genitiveEnding,
    declension: declension as Declension,
    definition: value.definition,
  };
}

/** Parses a successful `/api/generate` JSON body the way the Sentences UI does. */
export function readGenerateApiResponse(data: unknown, requestedTheme = ""): Sentence[] {
  if (!isRecord(data) || data.workflow !== "generate" || !Array.isArray(data.sentences)) {
    throw new ApiError(GENERIC_TUTOR_UNAVAILABLE);
  }
  const themeFallback = requestedTheme.trim();
  const sentences = data.sentences.flatMap((item) => {
    const sentence = readSentence(item);
    if (!sentence) return [];
    if (!sentence.theme && themeFallback) sentence.theme = themeFallback;
    return [sentence];
  });
  if (sentences.length === 0) {
    throw new ApiError(GENERIC_TUTOR_UNAVAILABLE);
  }
  return mergePracticePassage(sentences);
}

export async function generateSentences(request: SentenceRequest): Promise<Sentence[]> {
  const body = generateBody(request);
  const data = await postJson("/api/generate", body);
  const requestedTheme = typeof body.theme === "string" ? body.theme : "";
  return readGenerateApiResponse(data, requestedTheme);
}

export async function gradeTranslation(
  input: {
    direction: Direction;
    difficulty: Difficulty;
    sourceText: string;
    referenceTranslation: string;
    studentTranslation: string;
    grading?: Grading;
  },
  signal?: AbortSignal,
): Promise<GradeResult> {
  const grading = input.grading ?? "loose";
  if (!GRADINGS.has(grading)) {
    throw new ApiError("grading must be literal or loose.");
  }
  const data = await postJson("/api/grade", { ...input, grading }, signal);
  const grade = readGrade(data);
  if (!grade) {
    throw new ApiError(GENERIC_TUTOR_UNAVAILABLE);
  }
  return grade;
}

/** Longest text the Translate tab sends; the API enforces the same limit. */
export const TRANSLATE_TEXT_LIMIT = 500;
/** Translations each visitor may request every 24 hours (enforced per IP by the API). */
export const TRANSLATE_DAILY_LIMIT = 3;

const TRANSLATE_UNAVAILABLE = "The translator is temporarily unavailable. Try again in a moment.";
const TRANSLATE_OFFLINE = "Could not reach the translator.";

export type TranslateResult = { latin: string; notes: string; remaining: number; limit: number };

/** The API's own message for errors the visitor can act on (bad input, daily limit, refusal). */
function translateErrorMessage(data: unknown, status: number): string {
  if (status !== 400 && status !== 422 && status !== 429) return TRANSLATE_UNAVAILABLE;
  if (status === 429 && !(isRecord(data) && isRecord(data.error) && data.error.code === "translate_limit")) {
    const code = isRecord(data) && isRecord(data.error) ? data.error.code : undefined;
    if (code === "tutor_busy") return "The translator has reached its hourly limit for everyone. Try again later.";
    if (code === "tutor_daily_limit")
      return "The translator has reached its daily limit for everyone. Try again later.";
    return `You can translate ${TRANSLATE_DAILY_LIMIT} texts every 24 hours. Try again later.`;
  }
  if (isRecord(data) && isRecord(data.error) && typeof data.error.message === "string" && data.error.message.trim()) {
    return data.error.message.trim();
  }
  return TRANSLATE_UNAVAILABLE;
}

/** Translates `text` into Latin with `/api/translate`. */
export async function translateToLatin(text: string): Promise<TranslateResult> {
  const trimmed = text.trim();
  if (!trimmed) throw new ApiError("Enter some text to translate.");
  if (trimmed.length > TRANSLATE_TEXT_LIMIT) {
    throw new ApiError(`Text must be at most ${TRANSLATE_TEXT_LIMIT} characters.`);
  }

  const path = "/api/translate";
  let response: Response;
  try {
    response = await postTutor(
      path,
      { "Content-Type": "application/json" },
      JSON.stringify({ text: trimmed }),
      TRANSLATE_OFFLINE,
    );
  } catch (err) {
    if (err instanceof ApiError) throw err;
    reportClientFetchFailure(path, err);
    throw new ApiError(TRANSLATE_OFFLINE);
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    if (response.ok) reportClientFetchFailure(path, "response_not_json");
  }

  if (!response.ok || !isRecord(data) || data.ok !== true) {
    throw new ApiError(translateErrorMessage(data, response.status));
  }
  if (typeof data.latin !== "string" || !data.latin.trim()) throw new ApiError(TRANSLATE_UNAVAILABLE);
  return {
    latin: data.latin.trim(),
    notes: typeof data.notes === "string" ? data.notes.trim() : "",
    remaining: typeof data.remaining === "number" ? data.remaining : 0,
    limit: typeof data.limit === "number" ? data.limit : TRANSLATE_DAILY_LIMIT,
  };
}

export type GradeReportResult =
  | { ok: true; issueUrl: string; issueNumber: number }
  | { ok: false; code: "not_configured" | "invalid_request" | "rate_limited" | "failed"; message: string };

/** Files a grading dispute on GitHub (server) when configured. */
export async function fileGradeReport(payload: GradeReportPayload): Promise<GradeReportResult> {
  let response: Response;
  try {
    response = await fetch(`${apiBase()}/api/grade-report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    reportClientFetchFailure("/api/grade-report", err);
    return { ok: false, code: "failed", message: GENERIC_TUTOR_OFFLINE };
  }

  if (response.status === 429) {
    return { ok: false, code: "rate_limited", message: await rateLimitMessage(response) };
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return { ok: false, code: "failed", message: GENERIC_TUTOR_UNAVAILABLE };
  }

  if (!isRecord(data)) {
    return { ok: false, code: "failed", message: GENERIC_TUTOR_UNAVAILABLE };
  }

  if (response.status === 503 && data.ok === false && isRecord(data.error) && data.error.code === "not_configured") {
    const message = typeof data.error.message === "string" ? data.error.message : "Grade reporting is not configured.";
    return { ok: false, code: "not_configured", message };
  }

  if (response.status === 400 && data.ok === false) {
    return {
      ok: false,
      code: "invalid_request",
      message: invalidRequestMessage(data, "Could not file this report."),
    };
  }

  if (!response.ok || data.ok !== true) {
    const message =
      isRecord(data.error) && typeof data.error.message === "string" ? data.error.message : GENERIC_TUTOR_UNAVAILABLE;
    return { ok: false, code: "failed", message };
  }

  if (typeof data.issueUrl !== "string" || typeof data.issueNumber !== "number") {
    return { ok: false, code: "failed", message: GENERIC_TUTOR_UNAVAILABLE };
  }

  return { ok: true, issueUrl: data.issueUrl, issueNumber: data.issueNumber };
}

export type WordClass = "noun" | "verb" | "adjective" | "other";

export type ProperNameKind = "proper_noun" | "proper_adjective";

export type WordMatch = {
  key: string;
  headword: string;
  partOfSpeech: string | null;
  class: WordClass;
  gloss: string | null;
  gender: string | null;
  declension: number | null;
  conjugation: number | null;
  properNameKind: ProperNameKind | null;
  /** Set for false readings and cross-reference entries; absent or null for ordinary words. */
  reference?: EntryReference | null;
};

export type WordSuggestions = {
  query: string;
  matches: WordMatch[];
};

export type SenseNode = {
  path: string;
  text: string;
  children: SenseNode[];
};

export type WordTable = {
  kind: "declension" | "conjugation";
  columns: string[];
  rows: Array<{ label: string; cells: string[] }>;
  /** Header cells spanning the columns after the first ("Indicative active" over six tenses). */
  groups: Array<{ label: string; span: number }>;
  /** Present imperative (amā, amāte): one row per tense, singular and plural columns; null when the verb has none. */
  imperative: WordImperative | null;
  /** Forms outside the person grid: infinitives, participles. */
  forms: Array<{ label: string; value: string }>;
  note: string | null;
};

export type WordImperative = {
  /** Header cells: the row-label column, then "you (sg.)" and "you (pl.)". */
  columns: string[];
  rows: Array<{ label: string; cells: string[] }>;
};

export type PronunciationGuide = {
  headword: string;
  syllables: string;
  syllableCount: number;
  stressSyllable: number | null;
  ipa: string;
  simplified: string;
  stressCertain: boolean;
  source: "title_orthography" | "main_notes" | "entry_key" | "gaffiot";
};

export type GovernedCase = "nominative" | "genitive" | "dative" | "accusative" | "ablative";

export type GovernmentUsage = "common" | "rare" | "poetic" | "ante-classical" | "post-classical";

export type GovernmentPattern = {
  cases: GovernedCase[];
  role: string;
  usage: GovernmentUsage | null;
};

/** A run of an example sentence; `case` is set on the words the verb governs. */
export type GovernmentExampleSegment = { text: string; case: GovernedCase | null };

export type GovernmentExample = {
  latin: string;
  english: string;
  segments: GovernmentExampleSegment[];
};

/** Cases a verb takes: curated textbook patterns, or constructions Lewis & Short names. */
export type VerbGovernment = {
  source: "curated" | "lewis_short";
  patterns: GovernmentPattern[];
  examples: GovernmentExample[];
  note: string | null;
};

/** A run of an example sentence; `marked` is set on the plural word. */
export type PluralExampleSegment = { text: string; marked: boolean };

export type PluralForm = {
  /** The plural form, e.g. castra. */
  plural: string;
  /** What the plural means, e.g. "a military camp". */
  meaning: string;
  example: { latin: string; english: string; segments: PluralExampleSegment[] } | null;
};

/** A noun whose plural has its own meaning (castrum, a fort; castra, a camp). */
export type PluralSenses = {
  singular: string | null;
  forms: PluralForm[];
  note: string | null;
};

export type NounPrincipalHighlight = {
  genitiveStem: string;
  genitiveEnding: string;
};

/** A word's other part of speech, for words Latin uses both ways (senex, vicinus). */
export type SecondaryPartOfSpeech = "noun" | "adjective";

function readSecondaryPartOfSpeech(value: unknown): SecondaryPartOfSpeech | null {
  return value === "noun" || value === "adjective" ? value : null;
}

export type WordPage = {
  word: {
    key: string;
    headword: string;
    principal: string | null;
    principalHighlight: NounPrincipalHighlight | null;
    partOfSpeech: string | null;
    /** The word's other use (senex: noun, also adjective); null for most words. */
    alsoPartOfSpeech: SecondaryPartOfSpeech | null;
    class: WordClass;
    gender: string | null;
    declension: number | null;
    conjugation: number | null;
    gloss: string | null;
    properNameKind: ProperNameKind | null;
  };
  pronunciation: PronunciationGuide | null;
  table: WordTable | null;
  /** Comparative and superlative tables, shown under the positive for adjectives. */
  degrees: { comparative: WordTable | null; superlative: WordTable | null } | null;
  government: VerbGovernment | null;
  /** What the noun means in the plural, when that differs from the singular. */
  plural: PluralSenses | null;
  customDefinition: CustomDefinition[];
  customSentence: { latin: string; english: string } | null;
  /** The article's opening line as printed, when the senses leave it out. */
  lewisShortHeader: string | null;
  lewisShort: SenseNode[];
  /** Set for false readings and cross-reference entries; null for ordinary words. */
  reference: EntryReference | null;
  /** Where the word comes from; null when no source says. */
  origin: WordOrigin | null;
};

/** A Latin phrase or quotation showing a definition in use; `english` is null for a bare list of forms. */
export type DefinitionExample = { latin: string; english: string | null };

/** A curated definition: plain English meaning, with its usage examples kept apart. */
export type CustomDefinition = { rank: number; text: string; examples: DefinitionExample[] };

const WORD_CLASSES = new Set<WordClass>(["noun", "verb", "adjective", "other"]);
const PROPER_NAME_KINDS = new Set<ProperNameKind>(["proper_noun", "proper_adjective"]);

function readProperNameKind(value: unknown): ProperNameKind | null {
  return typeof value === "string" && PROPER_NAME_KINDS.has(value as ProperNameKind) ? (value as ProperNameKind) : null;
}

export type SearchLanguage = import("./search-language.ts").SearchLanguage;

export type PartOfSpeechFilter = import("./search-language.ts").PartOfSpeechFilter;

export function searchQuerySuffix(
  query: string,
  language?: SearchLanguage,
  partsOfSpeech: readonly PartOfSpeechFilter[] = [],
): string {
  const params = new URLSearchParams({ q: query });
  if (language === "english") params.set("mode", "english");
  else if (language === "latin") params.set("mode", "latin");
  const pos = language ? partsOfSpeechParam(language, partsOfSpeech) : undefined;
  if (pos) params.set("pos", pos);
  return `?${params}`;
}

export async function suggestWords(
  query: string,
  language?: SearchLanguage,
  partsOfSpeech?: readonly PartOfSpeechFilter[],
): Promise<WordSuggestions> {
  return readSuggestions(
    await getJson(withLatinLetterform(`/api/words${searchQuerySuffix(query, language, partsOfSpeech)}`)),
  );
}

/** Recent searches, newest last, kept in this tab's memory only. */
const recentSearches = new Map<string, { at: number; result: Promise<WordSuggestions> }>();
const RECENT_SEARCH_LIMIT = 20;
const RECENT_SEARCH_MS = 5 * 60_000;

/**
 * Full search. The search bar asks first (one match opens the word at once) and the results page
 * then asks the same thing, as does going back from a word, so a recent answer is used again.
 * Failed searches are not kept.
 */
export function searchWords(
  query: string,
  language?: SearchLanguage,
  partsOfSpeech?: readonly PartOfSpeechFilter[],
): Promise<WordSuggestions> {
  const path = withLatinLetterform(`/api/search${searchQuerySuffix(query, language, partsOfSpeech)}`);
  const recent = recentSearches.get(path);
  if (recent && Date.now() - recent.at < RECENT_SEARCH_MS) return recent.result;

  const entry = { at: Date.now(), result: getJson(path).then(readSuggestions) };
  recentSearches.delete(path);
  recentSearches.set(path, entry);
  if (recentSearches.size > RECENT_SEARCH_LIMIT) recentSearches.delete(recentSearches.keys().next().value!);
  entry.result.catch(() => {
    if (recentSearches.get(path) === entry) recentSearches.delete(path);
  });
  return entry.result;
}

export type CuratedLookupWord = {
  key: string;
  headword: string;
  definitions: Array<{ rank: number; text: string }>;
  /** Principal parts as on the word page ("rex, rēgis"); the noun genitive's stem is in principalHighlight. */
  principal: string | null;
  principalHighlight: NounPrincipalHighlight | null;
  partOfSpeech: string | null;
  /** The word's other use (senex: noun, also adjective); null for most words. */
  alsoPartOfSpeech: SecondaryPartOfSpeech | null;
  class: WordClass;
  gender: string | null;
  declension: number | null;
  conjugation: number | null;
  properNameKind: ProperNameKind | null;
};

export type CuratedLookup = {
  query: string;
  stopword: boolean;
  matches: WordMatch[];
  word: CuratedLookupWord | null;
};

export type CuratedLookupOptions = {
  mode?: "dictionary" | "english";
  /** Latin reference translation for English disambiguation on the Sentences page. */
  context?: string;
};

function readCuratedLookupWord(value: unknown): CuratedLookupWord | null {
  if (value === null) return null;
  if (!isRecord(value) || typeof value.key !== "string" || typeof value.headword !== "string") {
    throw new ApiError(GENERIC_DICTIONARY_UNAVAILABLE);
  }
  const definitions = Array.isArray(value.definitions)
    ? value.definitions.flatMap((item) => {
        if (!isRecord(item) || typeof item.rank !== "number" || typeof item.text !== "string") return [];
        const text = item.text.trim();
        if (!text) return [];
        return [{ rank: item.rank, text }];
      })
    : [];
  return {
    key: value.key,
    headword: value.headword,
    definitions,
    principal: typeof value.principal === "string" && value.principal.trim() ? value.principal : null,
    principalHighlight: readPrincipalHighlight(value.principalHighlight),
    partOfSpeech: typeof value.partOfSpeech === "string" ? value.partOfSpeech : null,
    alsoPartOfSpeech: readSecondaryPartOfSpeech(value.alsoPartOfSpeech),
    class:
      typeof value.class === "string" && WORD_CLASSES.has(value.class as WordClass)
        ? (value.class as WordClass)
        : "other",
    gender: typeof value.gender === "string" ? value.gender : null,
    declension: typeof value.declension === "number" ? value.declension : null,
    conjugation: typeof value.conjugation === "number" ? value.conjugation : null,
    properNameKind: readProperNameKind(value.properNameKind),
  };
}

function readCuratedLookup(data: unknown): CuratedLookup {
  if (!isRecord(data) || data.ok !== true) {
    throw new ApiError(GENERIC_DICTIONARY_UNAVAILABLE);
  }
  const query = typeof data.query === "string" ? data.query : "";
  const stopword = data.stopword === true;
  const matches = Array.isArray(data.matches) ? data.matches.flatMap(readMatch) : [];
  const word = readCuratedLookupWord(data.word);
  if (word && word.definitions.length === 0) {
    return { query, stopword, matches, word: null };
  }
  return { query, stopword, matches, word };
}

/** Lightweight dictionary lookup: curated glosses only, when the form matches. */
export async function lookupCuratedWord(query: string, options: CuratedLookupOptions = {}): Promise<CuratedLookup> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { query: "", stopword: false, matches: [], word: null };
  }
  const params = new URLSearchParams({ q: trimmed });
  if (options.mode) params.set("mode", options.mode);
  if (options.context?.trim()) params.set("context", options.context.trim());
  const data = await getJson(withLatinLetterform(`/api/lookup?${params}`));
  return readCuratedLookup(data);
}

function readSuggestions(data: unknown): WordSuggestions {
  if (!isRecord(data) || !Array.isArray(data.matches)) {
    throw new ApiError(GENERIC_DICTIONARY_UNAVAILABLE);
  }
  return {
    query: typeof data.query === "string" ? data.query : "",
    matches: data.matches.flatMap(readMatch),
  };
}

export async function fetchFlashcardThemes(): Promise<FlashcardTheme[]> {
  const themes = readFlashcardThemes(await getJson("/api/flashcards/themes"));
  if (!themes) throw new ApiError(GENERIC_DICTIONARY_UNAVAILABLE);
  return themes;
}

export async function fetchFlashcards(settings: FlashcardSettings): Promise<FlashcardDeck> {
  const deck = readFlashcardDeck(await getJson(withLatinLetterform(`/api/flashcards?${flashcardQuery(settings)}`)));
  if (!deck) throw new ApiError(GENERIC_DICTIONARY_UNAVAILABLE);
  return deck;
}

export async function fetchWord(key: string): Promise<WordPage> {
  let data: unknown;
  try {
    data = await getJson(withLatinLetterform(`/api/words/${encodeURIComponent(key)}`));
  } catch (err) {
    // A 404 means the key names no entry (a hand-typed or stale link), not an outage.
    if (err instanceof ApiError && err.status === 404) throw new ApiError(WORD_NOT_FOUND_MESSAGE, 404);
    throw err;
  }
  const page = readWordPage(data);
  if (!page) throw new ApiError(GENERIC_DICTIONARY_UNAVAILABLE);
  return page;
}

export type ParadigmHit = {
  word: Pick<WordPage["word"], "key" | "headword" | "principal" | "class" | "gloss" | "declension" | "conjugation">;
  table: WordTable | null;
};

export async function fetchParadigm(query: string, kind: "noun" | "verb"): Promise<ParadigmHit> {
  const data = await getJson(withLatinLetterform(`/api/paradigm?q=${encodeURIComponent(query)}&kind=${kind}`));
  const hit = readParadigm(data);
  if (!hit) throw new ApiError(GENERIC_DICTIONARY_UNAVAILABLE);
  return hit;
}

function readParadigm(value: unknown): ParadigmHit | null {
  if (!isRecord(value) || value.ok !== true || !isRecord(value.word)) return null;
  const word = value.word;
  if (typeof word.key !== "string" || typeof word.headword !== "string") return null;
  if (typeof word.class !== "string" || !WORD_CLASSES.has(word.class as WordClass)) return null;
  return {
    word: {
      key: word.key,
      headword: word.headword,
      principal: typeof word.principal === "string" ? word.principal : null,
      class: word.class as WordClass,
      gloss: typeof word.gloss === "string" ? word.gloss : null,
      declension: typeof word.declension === "number" ? word.declension : null,
      conjugation: typeof word.conjugation === "number" ? word.conjugation : null,
    },
    table: readTable(value.table),
  };
}

function readMatch(value: unknown): WordMatch[] {
  if (!isRecord(value)) return [];
  if (typeof value.key !== "string" || typeof value.headword !== "string") return [];
  if (typeof value.class !== "string" || !WORD_CLASSES.has(value.class as WordClass)) return [];
  return [
    {
      key: value.key,
      headword: value.headword,
      partOfSpeech: typeof value.partOfSpeech === "string" ? value.partOfSpeech : null,
      class: value.class as WordClass,
      gloss: typeof value.gloss === "string" ? value.gloss : null,
      gender: typeof value.gender === "string" ? value.gender : null,
      declension: typeof value.declension === "number" ? value.declension : null,
      conjugation: typeof value.conjugation === "number" ? value.conjugation : null,
      properNameKind: readProperNameKind(value.properNameKind),
      reference: readEntryReference(value.reference),
    },
  ];
}

function readPrincipalHighlight(value: unknown): NounPrincipalHighlight | null {
  if (!isRecord(value)) return null;
  if (typeof value.genitiveStem !== "string" || typeof value.genitiveEnding !== "string") return null;
  return { genitiveStem: value.genitiveStem, genitiveEnding: value.genitiveEnding };
}

function readWordPage(value: unknown): WordPage | null {
  if (!isRecord(value) || !isRecord(value.word)) return null;
  const word = value.word;
  if (typeof word.key !== "string" || typeof word.headword !== "string") return null;
  if (typeof word.class !== "string" || !WORD_CLASSES.has(word.class as WordClass)) return null;
  return {
    word: {
      key: word.key,
      headword: word.headword,
      principal: typeof word.principal === "string" ? word.principal : null,
      principalHighlight: readPrincipalHighlight(word.principalHighlight),
      partOfSpeech: typeof word.partOfSpeech === "string" ? word.partOfSpeech : null,
      alsoPartOfSpeech: readSecondaryPartOfSpeech(word.alsoPartOfSpeech),
      class: word.class as WordClass,
      gender: typeof word.gender === "string" ? word.gender : null,
      declension: typeof word.declension === "number" ? word.declension : null,
      conjugation: typeof word.conjugation === "number" ? word.conjugation : null,
      gloss: typeof word.gloss === "string" ? word.gloss : null,
      properNameKind: readProperNameKind(word.properNameKind),
    },
    pronunciation: readPronunciation(value.pronunciation),
    table: readTable(value.table),
    degrees: readDegrees(value.degrees),
    government: readGovernment(value.government),
    plural: readPluralSenses(value.plural),
    customDefinition: readDefinitions(value.customDefinition),
    customSentence: readSentencePair(value.customSentence),
    lewisShortHeader: typeof value.lewisShortHeader === "string" ? value.lewisShortHeader : null,
    lewisShort: readSenses(value.lewisShort),
    reference: readEntryReference(value.reference),
    origin: readWordOrigin(value.origin),
  };
}

function readDegrees(value: unknown): WordPage["degrees"] {
  if (!isRecord(value)) return null;
  const comparative = readTable(value.comparative);
  const superlative = readTable(value.superlative);
  return comparative || superlative ? { comparative, superlative } : null;
}

function readPronunciation(value: unknown): PronunciationGuide | null {
  if (!isRecord(value)) return null;
  const source = value.source;
  if (
    typeof value.headword !== "string" ||
    typeof value.syllables !== "string" ||
    typeof value.syllableCount !== "number" ||
    typeof value.ipa !== "string" ||
    typeof value.simplified !== "string" ||
    typeof value.stressCertain !== "boolean" ||
    (source !== "title_orthography" && source !== "main_notes" && source !== "entry_key" && source !== "gaffiot")
  ) {
    return null;
  }
  return {
    headword: value.headword,
    syllables: value.syllables,
    syllableCount: value.syllableCount,
    stressSyllable: typeof value.stressSyllable === "number" ? value.stressSyllable : null,
    ipa: value.ipa,
    simplified: value.simplified,
    stressCertain: value.stressCertain,
    source,
  };
}

const GOVERNED_CASES = new Set<GovernedCase>(["nominative", "genitive", "dative", "accusative", "ablative"]);
const GOVERNMENT_USAGES = new Set<GovernmentUsage>(["common", "rare", "poetic", "ante-classical", "post-classical"]);

export function readGovernment(value: unknown): VerbGovernment | null {
  if (!isRecord(value) || (value.source !== "curated" && value.source !== "lewis_short")) return null;
  if (!Array.isArray(value.patterns)) return null;
  const patterns = value.patterns.flatMap((item): GovernmentPattern[] => {
    if (!isRecord(item) || !Array.isArray(item.cases)) return [];
    const cases = item.cases.filter(
      (entry): entry is GovernedCase => typeof entry === "string" && GOVERNED_CASES.has(entry as GovernedCase),
    );
    if (cases.length === 0) return [];
    const usage =
      typeof item.usage === "string" && GOVERNMENT_USAGES.has(item.usage as GovernmentUsage)
        ? (item.usage as GovernmentUsage)
        : null;
    return [
      {
        cases,
        role: typeof item.role === "string" ? item.role : "",
        usage,
      },
    ];
  });
  const note = typeof value.note === "string" && value.note.trim() ? value.note : null;
  // A curated intransitive verb has no case pattern, only a note on what follows it instead.
  if (patterns.length === 0 && !(value.source === "curated" && note)) return null;
  return {
    source: value.source,
    patterns,
    examples: readGovernmentExamples(value.examples),
    note,
  };
}

export function readPluralSenses(value: unknown): PluralSenses | null {
  if (!isRecord(value) || !Array.isArray(value.forms)) return null;
  const forms = value.forms.flatMap((item): PluralForm[] => {
    if (!isRecord(item) || typeof item.plural !== "string" || typeof item.meaning !== "string") return [];
    return [{ plural: item.plural, meaning: item.meaning, example: readPluralExample(item.example) }];
  });
  if (forms.length === 0) return null;
  return {
    singular: typeof value.singular === "string" && value.singular.trim() ? value.singular : null,
    forms,
    note: typeof value.note === "string" && value.note.trim() ? value.note : null,
  };
}

function readPluralExample(value: unknown): PluralForm["example"] {
  const pair = readSentencePair(value);
  if (!pair || !isRecord(value)) return null;
  const segments = Array.isArray(value.segments)
    ? value.segments.flatMap((segment): PluralExampleSegment[] =>
        isRecord(segment) && typeof segment.text === "string"
          ? [{ text: segment.text, marked: segment.marked === true }]
          : [],
      )
    : [];
  return { ...pair, segments: segments.length > 0 ? segments : [{ text: pair.latin, marked: false }] };
}

function readGovernmentCase(value: unknown): GovernedCase | null {
  return typeof value === "string" && GOVERNED_CASES.has(value as GovernedCase) ? (value as GovernedCase) : null;
}

function readGovernmentExamples(value: unknown): GovernmentExample[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): GovernmentExample[] => {
    const pair = readSentencePair(item);
    if (!pair || !isRecord(item)) return [];
    const segments = Array.isArray(item.segments)
      ? item.segments.flatMap((segment): GovernmentExampleSegment[] =>
          isRecord(segment) && typeof segment.text === "string"
            ? [{ text: segment.text, case: readGovernmentCase(segment.case) }]
            : [],
        )
      : [];
    return [{ ...pair, segments: segments.length > 0 ? segments : [{ text: pair.latin, case: null }] }];
  });
}

function readRows(value: unknown[]): Array<{ label: string; cells: string[] }> {
  return value.flatMap((row) => {
    if (!isRecord(row) || typeof row.label !== "string" || !Array.isArray(row.cells)) return [];
    const cells = row.cells.filter((cell): cell is string => typeof cell === "string");
    return [{ label: row.label, cells }];
  });
}

function readImperative(value: unknown): WordImperative | null {
  if (!isRecord(value) || !Array.isArray(value.columns) || !Array.isArray(value.rows)) return null;
  const columns = value.columns.filter((item): item is string => typeof item === "string");
  // Every row needs a cell under each header after the first, or the table would misalign.
  const rows = readRows(value.rows).filter((row) => row.cells.length === columns.length - 1);
  return columns.length > 1 && rows.length > 0 ? { columns, rows } : null;
}

export function readTable(value: unknown): WordTable | null {
  if (!isRecord(value) || (value.kind !== "declension" && value.kind !== "conjugation")) return null;
  if (!Array.isArray(value.columns) || !Array.isArray(value.rows)) return null;
  const columns = value.columns.filter((item): item is string => typeof item === "string");
  const rows = readRows(value.rows);
  const groups = Array.isArray(value.groups)
    ? value.groups.flatMap((group) =>
        isRecord(group) && typeof group.label === "string" && typeof group.span === "number" && group.span > 0
          ? [{ label: group.label, span: group.span }]
          : [],
      )
    : [];
  const spanned = groups.reduce((total, group) => total + group.span, 0);
  const forms = Array.isArray(value.forms)
    ? value.forms.flatMap((form) =>
        isRecord(form) && typeof form.label === "string" && typeof form.value === "string"
          ? [{ label: form.label, value: form.value }]
          : [],
      )
    : [];
  return {
    kind: value.kind,
    columns,
    rows,
    // Groups that do not cover the columns after the first would misalign the header.
    groups: spanned === columns.length - 1 ? groups : [],
    imperative: readImperative(value.imperative),
    forms,
    note: typeof value.note === "string" && value.note.trim() ? value.note : null,
  };
}

export function readDefinitions(value: unknown): CustomDefinition[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!isRecord(item) || typeof item.rank !== "number" || typeof item.text !== "string") return [];
    return [{ rank: item.rank, text: item.text, examples: readDefinitionExamples(item.examples) }];
  });
}

function readDefinitionExamples(value: unknown): DefinitionExample[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!isRecord(item) || typeof item.latin !== "string") return [];
    return [{ latin: item.latin, english: typeof item.english === "string" ? item.english : null }];
  });
}

function readSentencePair(value: unknown): { latin: string; english: string } | null {
  if (!isRecord(value) || typeof value.latin !== "string" || typeof value.english !== "string") return null;
  return { latin: value.latin, english: value.english };
}

function readSenses(value: unknown): SenseNode[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!isRecord(item) || typeof item.path !== "string" || typeof item.text !== "string") return [];
    return [{ path: item.path, text: item.text, children: readSenses(item.children) }];
  });
}
