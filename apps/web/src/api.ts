export type Direction = "en-la" | "la-en";
export type Difficulty = "beginner" | "intermediate" | "advanced";
export type Verdict = "correct" | "mostly_correct" | "partial" | "incorrect" | "needs_attempt";

export type Sentence = {
  id: string;
  sourceLanguage: "en" | "la";
  targetLanguage: "en" | "la";
  difficulty: Difficulty;
  sourceText: string;
  hints: string[];
  referenceTranslation: string;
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

const DIFFICULTIES = new Set<Difficulty>(["beginner", "intermediate", "advanced"]);
const VERDICTS = new Set<Verdict>([
  "correct",
  "mostly_correct",
  "partial",
  "incorrect",
  "needs_attempt",
]);

export class ApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiError";
  }
}

function apiBase(): string {
  const raw = window.API_URL?.trim() || "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

function readStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function errorMessage(data: unknown, fallback: string): string {
  if (!isRecord(data) || !isRecord(data.error) || typeof data.error.message !== "string") {
    return fallback;
  }
  const message = data.error.message.trim();
  return message || fallback;
}

async function postJson(path: string, body: unknown): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${apiBase()}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Could not reach the tutor API.");
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new ApiError("The tutor API returned a response that was not JSON.");
  }

  if (!response.ok || (isRecord(data) && data.ok === false)) {
    throw new ApiError(errorMessage(data, "Request failed."));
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

  return {
    id: value.id,
    sourceLanguage: value.sourceLanguage,
    targetLanguage: value.targetLanguage,
    difficulty: difficulty as Difficulty,
    sourceText: value.sourceText,
    hints: readStrings(value.hints),
    referenceTranslation: value.referenceTranslation,
  };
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

export async function generateSentence(
  direction: Direction,
  difficulty: Difficulty,
  theme?: string,
): Promise<Sentence> {
  const body: { direction: Direction; difficulty: Difficulty; theme?: string } = {
    direction,
    difficulty,
  };
  const trimmed = theme?.trim() ?? "";
  if (trimmed) body.theme = trimmed;
  const data = await postJson("/api/generate", body);
  if (!isRecord(data) || data.workflow !== "generate" || !Array.isArray(data.sentences)) {
    throw new ApiError("The tutor API returned no sentence.");
  }
  const sentence = readSentence(data.sentences[0]);
  if (!sentence) {
    throw new ApiError("The tutor API returned no sentence.");
  }
  return sentence;
}

export async function gradeTranslation(input: {
  direction: Direction;
  difficulty: Difficulty;
  sourceText: string;
  referenceTranslation: string;
  studentTranslation: string;
}): Promise<GradeResult> {
  const data = await postJson("/api/grade", input);
  const grade = readGrade(data);
  if (!grade) {
    throw new ApiError("The tutor API returned a grade the page could not read.");
  }
  return grade;
}
