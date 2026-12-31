import { isRecord, oneOf, readItems, stringItems, stringOrNull } from "../json.ts";
import { mergePracticePassage } from "../passage.ts";
import { formatRomanNumeral, formatRomanRange } from "../roman.ts";
import {
  ApiError,
  GENERIC_TUTOR_OFFLINE,
  GENERIC_TUTOR_UNAVAILABLE,
  rateLimitMessage,
  reportClientFetchFailure,
  saysNotOk,
  userFacingHttpError,
} from "./client.ts";
import { postTutor } from "./paid-request.ts";
import { TutorRequestCancelled, waitForTutorJob } from "./tutor-job.ts";

/** The Sentences tab's calls: ask for a passage (/api/generate) and have a translation graded (/api/grade). */

export type Direction = "en-la" | "la-en";
export type Difficulty = "beginner" | "elementary" | "intermediate" | "advanced" | "expert";

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  beginner: "Beginner",
  elementary: "Elementary",
  intermediate: "Intermediate",
  advanced: "Advanced",
  expert: "Expert",
};
/** Easiest first. */
export const DIFFICULTIES: ReadonlySet<Difficulty> = new Set(Object.keys(DIFFICULTY_LABEL) as Difficulty[]);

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

const GRADINGS = new Set<Grading>(["literal", "loose"]);
const VERDICTS = new Set<Verdict>(["correct", "mostly_correct", "partial", "incorrect", "needs_attempt"]);

const TUTOR_ASYNC_HEADER = "X-Tutor-Async";

/** POSTs to a tutor route and returns the finished answer, polling when the API replies with a job. */
async function postJson(path: string, body: unknown, signal?: AbortSignal): Promise<unknown> {
  if (signal?.aborted) throw new TutorRequestCancelled();
  const headers = { "Content-Type": "application/json", [TUTOR_ASYNC_HEADER]: "1" };
  let response: Response;
  try {
    response = await postTutor(path, headers, JSON.stringify(body), GENERIC_TUTOR_OFFLINE, signal);
  } catch (err) {
    if (err instanceof ApiError || err instanceof TutorRequestCancelled) throw err;
    if (signal?.aborted) throw new TutorRequestCancelled();
    reportClientFetchFailure(path, err);
    throw new ApiError(GENERIC_TUTOR_OFFLINE);
  }

  if (response.status === 429) throw new ApiError(await rateLimitMessage(response));

  const startedJob = response.status === 202;
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    if (signal?.aborted) throw new TutorRequestCancelled();
    reportClientFetchFailure(path, startedJob ? "async_response_not_json" : "response_not_json");
    throw new ApiError(GENERIC_TUTOR_UNAVAILABLE);
  }

  if (startedJob) {
    const jobId = isRecord(data) ? stringOrNull(data.jobId)?.trim() : undefined;
    if (!jobId) throw new ApiError(GENERIC_TUTOR_UNAVAILABLE);
    return waitForTutorJob(jobId, GENERIC_TUTOR_UNAVAILABLE, signal);
  }
  if (!response.ok || saysNotOk(data)) {
    throw new ApiError(userFacingHttpError(data, response.status, GENERIC_TUTOR_UNAVAILABLE));
  }
  return data;
}

const TEXT_LIMITS = { theme: 160, vocabulary: 240, notes: 600 } as const;
const LIST_ITEM_LIMIT = 80;
const LIST_LIMIT = 12;

function requireCount(count: number | null | undefined): number {
  if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > 5) {
    throw new ApiError(`count must be an integer from ${formatRomanRange(1, 5)}.`);
  }
  return count;
}

function optionalText(value: string | undefined, field: keyof typeof TEXT_LIMITS): string | undefined {
  const text = value?.trim();
  if (!text) return undefined;
  const max = TEXT_LIMITS[field];
  if (text.length > max) throw new ApiError(`${field} must be ${formatRomanNumeral(max)} characters or fewer.`);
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
    throw new ApiError(`${label} can include at most ${formatRomanNumeral(LIST_LIMIT)} entries.`);
  }
  if (items.some((item) => item.length > LIST_ITEM_LIMIT)) {
    throw new ApiError(`${label} entries must be ${formatRomanNumeral(LIST_ITEM_LIMIT)} characters or fewer.`);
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
  const optional = {
    theme: optionalText(request.theme, "theme"),
    vocabulary: optionalText(request.vocabulary, "vocabulary"),
    notes: optionalText(request.notes, "notes"),
    partsOfSpeech: optionalList(request.partsOfSpeech, "Parts of speech"),
    constructions: optionalList(request.constructions, "Constructions"),
    tenses: optionalList(request.tenses, "Tenses"),
  };
  // A field the student left blank is not sent at all.
  for (const [field, value] of Object.entries(optional)) {
    if (value !== undefined) body[field] = value;
  }
  return body;
}

function readLanguage(value: unknown): "en" | "la" | null {
  return value === "en" || value === "la" ? value : null;
}

function readSentence(value: unknown): Sentence | null {
  if (!isRecord(value)) return null;
  const sourceLanguage = readLanguage(value.sourceLanguage);
  const targetLanguage = readLanguage(value.targetLanguage);
  const difficulty = oneOf(DIFFICULTIES, value.difficulty);
  if (
    typeof value.id !== "string" ||
    !sourceLanguage ||
    !targetLanguage ||
    !difficulty ||
    typeof value.sourceText !== "string" ||
    typeof value.referenceTranslation !== "string"
  ) {
    return null;
  }

  const theme = stringOrNull(value.theme)?.trim();
  return {
    id: value.id,
    sourceLanguage,
    targetLanguage,
    difficulty,
    sourceText: value.sourceText,
    hints: stringItems(value.hints),
    referenceTranslation: value.referenceTranslation,
    ...(theme ? { theme } : {}),
  };
}

function readMotto(value: unknown): Motto | null {
  if (!isRecord(value)) return null;
  if (typeof value.latin !== "string" || typeof value.english !== "string") return null;
  return { latin: value.latin, english: value.english };
}

function readGradeError(value: unknown): GradeError | null {
  if (!isRecord(value)) return null;
  const { span, issue, fix } = value;
  if (typeof span !== "string" || typeof issue !== "string" || typeof fix !== "string") return null;
  return { span, issue, fix };
}

function readGrade(value: unknown): GradeResult | null {
  if (!isRecord(value) || value.ok !== true || value.workflow !== "grade") return null;
  const { score, correctedTranslation, feedback } = value;
  const verdict = oneOf(VERDICTS, value.verdict);
  if (typeof score !== "number" || !Number.isInteger(score) || score < 0 || score > 10) return null;
  if (!verdict || typeof correctedTranslation !== "string" || typeof feedback !== "string") return null;

  return {
    ok: true,
    workflow: "grade",
    score,
    verdict,
    correctedTranslation,
    feedback,
    nuanceNotes: stringItems(value.nuanceNotes),
    errors: readItems(value.errors, readGradeError),
    motto: readMotto(value.motto),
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
