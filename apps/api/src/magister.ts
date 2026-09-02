import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Agent, CursorAgentError, type AgentOptions } from "@cursor/sdk";
import { applyLexicalFlexibility, buildGradeContext } from "./lexicon.ts";
import { mottoForVerdict, type Motto } from "./phrases.ts";

export type Direction = "en-la" | "la-en";
export type Difficulty = "beginner" | "intermediate" | "advanced";

export type Sentence = {
  id: string;
  sourceLanguage: "en" | "la";
  targetLanguage: "en" | "la";
  difficulty: Difficulty;
  sourceText: string;
  hints: string[];
  referenceTranslation: string;
};

export type GradeResult = {
  ok: true;
  workflow: "grade";
  score: number;
  verdict: "correct" | "mostly_correct" | "partial" | "incorrect";
  correctedTranslation: string;
  feedback: string;
  nuanceNotes: string[];
  errors: Array<{ span: string; issue: string; fix: string }>;
  motto: Motto | null;
};

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");

function sourceLanguage(direction: Direction): "en" | "la" {
  return direction === "en-la" ? "en" : "la";
}

function agentOptions(): AgentOptions {
  const apiKey = process.env.CURSOR_API_KEY;
  if (!apiKey) {
    throw Object.assign(new Error("Set CURSOR_API_KEY to call the Cursor API."), {
      status: 503,
    });
  }

  return {
    apiKey,
    model: { id: "grok-4.6" },
    tools: [],
    local: {
      cwd: repoRoot,
      settingSources: ["project"],
    },
  };
}

function parseModelJson(text: string | undefined): unknown {
  if (!text) {
    throw Object.assign(new Error("Cursor agent returned no text."), { status: 502 });
  }
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(trimmed);
}

function fail(message: string, status = 502): never {
  throw Object.assign(new Error(message), { status });
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

const VERDICTS = new Set<GradeResult["verdict"]>([
  "correct",
  "mostly_correct",
  "partial",
  "incorrect",
]);

function verdictFromScore(score: number): GradeResult["verdict"] {
  if (score >= 9) return "correct";
  if (score >= 7) return "mostly_correct";
  if (score >= 4) return "partial";
  return "incorrect";
}

function normalizeScore(raw: unknown): number | null {
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  let score = n;
  if (score > 10 && score <= 100) score = Math.round(score / 10);
  score = Math.round(score);
  if (score < 0 || score > 10) return null;
  return score;
}

function normalizeSentence(
  item: unknown,
  source: "en" | "la",
  target: "en" | "la",
  difficulty: Difficulty,
): Sentence | null {
  const rec = asRecord(item);
  if (!rec) return null;
  const sourceText = asString(rec.sourceText) || asString(rec.text);
  const referenceTranslation = asString(rec.referenceTranslation) || asString(rec.translation);
  if (!sourceText || !referenceTranslation) return null;

  let hints: string[] = [];
  if (Array.isArray(rec.hints)) {
    hints = rec.hints.filter((h): h is string => typeof h === "string");
  } else if (asString(rec.notes)) {
    hints = [asString(rec.notes)];
  }

  const id = asString(rec.id) || `sent_${Date.now()}`;
  return {
    id: id.startsWith("sent_") ? id : `sent_${id}`,
    sourceLanguage: source,
    targetLanguage: target,
    difficulty,
    sourceText,
    hints,
    referenceTranslation,
  };
}

function normalizeGrade(raw: unknown, referenceTranslation?: string): GradeResult {
  const rec = asRecord(raw) ?? {};
  const score = normalizeScore(rec.score);
  const feedback = asString(rec.feedback);
  const verdictRaw = asString(rec.verdict);
  const verdict = VERDICTS.has(verdictRaw as GradeResult["verdict"])
    ? (verdictRaw as GradeResult["verdict"])
    : score !== null
      ? verdictFromScore(score)
      : null;

  if (score === null || !verdict || !feedback) {
    fail("Grade response was missing required fields.");
  }

  const errors = Array.isArray(rec.errors)
    ? rec.errors
        .map((entry) => {
          const err = asRecord(entry) ?? {};
          return {
            span: asString(err.span),
            issue: asString(err.issue) || asString(err.message),
            fix: asString(err.fix) || asString(err.suggestion),
          };
        })
        .filter((entry) => entry.issue)
    : [];

  const nuanceNotes = Array.isArray(rec.nuanceNotes)
    ? rec.nuanceNotes.filter((note): note is string => typeof note === "string")
    : [];

  return {
    ok: true,
    workflow: "grade",
    score,
    verdict,
    correctedTranslation: asString(rec.correctedTranslation) || referenceTranslation || "",
    feedback,
    nuanceNotes,
    errors,
    motto: mottoForVerdict(verdict),
  };
}

async function askMagister(prompt: unknown): Promise<unknown> {
  let result;
  try {
    result = await Agent.prompt(JSON.stringify(prompt), agentOptions());
  } catch (err) {
    if (err instanceof CursorAgentError) {
      fail(err.message, err.isRetryable ? 503 : 502);
    }
    throw err;
  }

  if (result.status === "error") {
    fail(result.error?.message ?? "Cursor agent run failed.");
  }

  let parsed: unknown;
  try {
    parsed = parseModelJson(result.result);
  } catch (err) {
    if (err && typeof err === "object" && "status" in err) throw err;
    fail("Cursor agent did not return valid JSON.");
  }

  if (parsed && typeof parsed === "object" && "ok" in parsed && parsed.ok === false) {
    const message =
      "error" in parsed &&
      parsed.error &&
      typeof parsed.error === "object" &&
      "message" in parsed.error &&
      typeof parsed.error.message === "string"
        ? parsed.error.message
        : "Magister rejected the request.";
    fail(message);
  }

  return parsed;
}

export async function generateSentence(
  direction: Direction,
  difficulty: Difficulty,
): Promise<Sentence> {
  const source = sourceLanguage(direction);
  const target = source === "en" ? "la" : "en";
  const raw = await askMagister({
    workflow: "generate",
    sourceLanguage: source,
    count: 1,
    difficulty,
  });

  const rec = asRecord(raw);
  const item =
    rec && Array.isArray(rec.sentences)
      ? rec.sentences[0]
      : rec && ("sourceText" in rec || "text" in rec)
        ? rec
        : null;

  const sentence = normalizeSentence(item, source, target, difficulty);
  if (!sentence) {
    fail("Generate response was missing the sentence.");
  }

  return sentence;
}

export async function gradeTranslation(input: {
  direction: Direction;
  difficulty?: Difficulty;
  sourceText: string;
  studentTranslation: string;
  referenceTranslation?: string;
}): Promise<GradeResult> {
  const attempt = input.studentTranslation.trim();
  if (!attempt) {
    return {
      ok: true,
      workflow: "grade",
      score: 0,
      verdict: "incorrect",
      correctedTranslation: input.referenceTranslation ?? "",
      feedback: "The translation was empty. Write a complete sentence and try again.",
      nuanceNotes: [],
      errors: [],
      motto: mottoForVerdict("incorrect"),
    };
  }

  const raw = await askMagister({
    workflow: "grade",
    sourceLanguage: sourceLanguage(input.direction),
    sourceText: input.sourceText,
    studentTranslation: attempt,
    referenceTranslation: input.referenceTranslation,
    difficulty: input.difficulty ?? "beginner",
    context: buildGradeContext({
      direction: input.direction,
      sourceText: input.sourceText,
      studentTranslation: attempt,
      referenceTranslation: input.referenceTranslation,
    }),
  });

  const grade = applyLexicalFlexibility(normalizeGrade(raw, input.referenceTranslation), {
    direction: input.direction,
    sourceText: input.sourceText,
    studentTranslation: attempt,
    referenceTranslation: input.referenceTranslation,
  });
  return { ...grade, motto: mottoForVerdict(grade.verdict) };
}
