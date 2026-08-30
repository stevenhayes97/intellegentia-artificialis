import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Agent, CursorAgentError, type AgentOptions } from "@cursor/sdk";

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

  const item =
    raw && typeof raw === "object" && "sentences" in raw
      ? (raw as { sentences: Sentence[] }).sentences?.[0]
      : (raw as Sentence);

  if (!item?.sourceText || !item.referenceTranslation) {
    fail("Generate response was missing the sentence.");
  }

  return {
    id: item.id || `sent_${Date.now()}`,
    sourceLanguage: source,
    targetLanguage: target,
    difficulty,
    sourceText: item.sourceText,
    hints: Array.isArray(item.hints) ? item.hints : [],
    referenceTranslation: item.referenceTranslation,
  };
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
    };
  }

  const raw = (await askMagister({
    workflow: "grade",
    sourceLanguage: sourceLanguage(input.direction),
    sourceText: input.sourceText,
    studentTranslation: attempt,
    referenceTranslation: input.referenceTranslation,
    difficulty: input.difficulty ?? "beginner",
  })) as Partial<GradeResult>;

  const score = Number(raw.score);
  if (!Number.isInteger(score) || score < 0 || score > 10 || !raw.verdict || !raw.feedback) {
    fail("Grade response was missing required fields.");
  }

  return {
    ok: true,
    workflow: "grade",
    score,
    verdict: raw.verdict,
    correctedTranslation: raw.correctedTranslation ?? input.referenceTranslation ?? "",
    feedback: raw.feedback,
    nuanceNotes: Array.isArray(raw.nuanceNotes) ? raw.nuanceNotes : [],
    errors: Array.isArray(raw.errors) ? raw.errors : [],
  };
}
