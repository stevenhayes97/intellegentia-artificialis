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

const SYSTEM = `You are Magister, a Latin instructor for a web tutor.
Return a single JSON object. No markdown. No extra keys.
Classical Latin spelling. Macrons are optional.
Prefer common textbook vocabulary (Wheelock / Cambridge / Ecce Romani).
Grade meaning and context first, then grammar.`;

function sourceLanguage(direction: Direction): "en" | "la" {
  return direction === "en-la" ? "en" : "la";
}

function parseModelJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(trimmed);
}

async function askGrok(user: string): Promise<unknown> {
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) {
    throw Object.assign(new Error("Set XAI_API_KEY to call Grok."), { status: 503 });
  }

  const response = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "grok-4.6",
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: user },
      ],
    }),
    signal: AbortSignal.timeout(55_000),
  });

  const body = (await response.json()) as {
    error?: { message?: string };
    choices?: Array<{ message?: { content?: string } }>;
  };

  if (!response.ok) {
    throw Object.assign(
      new Error(body.error?.message ?? `xAI returned ${response.status}`),
      { status: 502 },
    );
  }

  const text = body.choices?.[0]?.message?.content;
  if (!text) {
    throw Object.assign(new Error("Grok returned an empty reply."), { status: 502 });
  }

  try {
    return parseModelJson(text);
  } catch {
    throw Object.assign(new Error("Grok did not return valid JSON."), { status: 502 });
  }
}

export async function generateSentence(
  direction: Direction,
  difficulty: Difficulty,
): Promise<Sentence> {
  const source = sourceLanguage(direction);
  const target = source === "en" ? "la" : "en";
  const raw = await askGrok(
    `Create one practice sentence.
sourceLanguage: ${source}
targetLanguage: ${target}
difficulty: ${difficulty}

Return JSON:
{
  "id": "sent_...",
  "sourceLanguage": "${source}",
  "targetLanguage": "${target}",
  "difficulty": "${difficulty}",
  "sourceText": string,
  "hints": string[],
  "referenceTranslation": string
}`,
  );

  const item =
    raw && typeof raw === "object" && "sentences" in raw
      ? (raw as { sentences: Sentence[] }).sentences?.[0]
      : (raw as Sentence);

  if (!item?.sourceText || !item.referenceTranslation) {
    throw Object.assign(new Error("Generate response was missing the sentence."), {
      status: 502,
    });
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

  const source = sourceLanguage(input.direction);
  const raw = (await askGrok(
    `Grade this translation.
sourceLanguage: ${source}
difficulty: ${input.difficulty ?? "beginner"}
sourceText: ${JSON.stringify(input.sourceText)}
referenceTranslation: ${JSON.stringify(input.referenceTranslation ?? "")}
studentTranslation: ${JSON.stringify(attempt)}

Return JSON:
{
  "score": 0,
  "verdict": "correct" | "mostly_correct" | "partial" | "incorrect",
  "correctedTranslation": string,
  "feedback": string,
  "nuanceNotes": string[],
  "errors": [{ "span": string, "issue": string, "fix": string }]
}`,
  )) as Partial<GradeResult>;

  const score = Number(raw.score);
  if (!Number.isInteger(score) || score < 0 || score > 10 || !raw.verdict || !raw.feedback) {
    throw Object.assign(new Error("Grade response was missing required fields."), {
      status: 502,
    });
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
