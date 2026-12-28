import { NO_ATTEMPT_FEEDBACK } from "./attempt.ts";
import { fail } from "./errors.ts";
import { rectifyBilingualFields } from "./generate-context.ts";
import { CORRECT_GRADE_FEEDBACK, GENERIC_GRADE_FEEDBACK } from "./grade-pedagogy.ts";
import { reconcileVerdictWithScore, VERDICTS, verdictFromScore } from "./grade-scale.ts";
import { asRecord, asString, firstString, stringItems } from "./json-values.ts";
import { tutorTrace } from "./magister-log.ts";
import { fitPassageToCount, splitMultiSentenceItems, stripSelfCorrections } from "./passage.ts";
import { mottoForGrade } from "./phrases.ts";
import type {
  Difficulty,
  Direction,
  GenerateInput,
  GradeError,
  GradeResult,
  Language,
  Sentence,
  Verdict,
} from "./tutor-types.ts";

/**
 * Reads what the model sends back. Replies are untyped JSON that is usually, but not always, the
 * shape the schema asks for: this file finds the JSON, repairs the known near-misses (`text` for
 * `sourceText`, `grade` for `verdict`, a score out of 100), and turns the rest into typed
 * sentences and grades. magister.ts makes the calls.
 */

type JsonRecord = Record<string, unknown>;

export function sourceLanguage(direction: Direction): Language {
  return direction === "en-la" ? "en" : "la";
}

// --- Finding the JSON ---

/** The `{...}` starting at `start`, skipping braces inside strings. */
function sliceBalancedJsonObject(text: string, start: number): string {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  throw new Error("Unclosed JSON object in agent text.");
}

export function extractJsonObject(text: string): string {
  const unfenced = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/m, "")
    .trim();
  const start = unfenced.indexOf("{");
  if (start < 0) throw new Error("No JSON object in agent text.");
  return sliceBalancedJsonObject(unfenced, start);
}

export function parseModelJson(text: string | undefined): unknown {
  if (!text) throw new Error("Magister returned no text.");
  return JSON.parse(extractJsonObject(text));
}

// --- Scores and verdicts ---

/** An integer from 0 to 10, or null. A score out of 100 is scaled down. */
function normalizeScore(raw: unknown): number | null {
  const value = Number(raw);
  if (!Number.isFinite(value)) return null;
  const score = Math.round(value > 10 && value <= 100 ? value / 10 : value);
  return score < 0 || score > 10 ? null : score;
}

function normalizeVerdictLabel(raw: string): Verdict | null {
  const key = raw.toLowerCase().replace(/\s+/g, "_");
  return VERDICTS.has(key as Verdict) ? (key as Verdict) : null;
}

/** The first field that names a known verdict: replies sometimes use `grade` or `category`. */
function readVerdict(rec: JsonRecord): Verdict | null {
  return (
    normalizeVerdictLabel(asString(rec.verdict)) ||
    normalizeVerdictLabel(asString(rec.grade)) ||
    normalizeVerdictLabel(asString(rec.category))
  );
}

function readGradeErrors(errors: unknown): GradeError[] {
  if (!Array.isArray(errors)) return [];
  return errors
    .map((entry) => {
      const err = asRecord(entry) ?? {};
      return {
        span: firstString(err.span, err.student, err.given),
        issue: firstString(err.issue, err.reason, err.detail, err.message),
        fix: firstString(err.fix, err.expected, err.suggestion),
      };
    })
    .filter((error) => error.issue || error.span);
}

// --- Is this a usable reply? ---

function isGenerateSuccess(rec: JsonRecord): boolean {
  return (
    rec.ok === true && asString(rec.workflow) === "generate" && Array.isArray(rec.sentences) && rec.sentences.length > 0
  );
}

function isGradeSuccess(rec: JsonRecord): boolean {
  if (rec.ok !== true || asString(rec.workflow) !== "grade") return false;
  if (normalizeScore(rec.score) === null) return false;
  const verdict = readVerdict(rec);
  if (!verdict) return false;
  return verdict === "needs_attempt" || asString(rec.feedback).length > 0;
}

/** A complete generate or grade reply, or an explicit `ok: false`. */
function isMagisterPayload(parsed: unknown): boolean {
  const rec = asRecord(parsed);
  if (!rec) return false;
  return rec.ok === false || isGenerateSuccess(rec) || isGradeSuccess(rec);
}

function isNoAttemptPayload(raw: unknown): boolean {
  const rec = asRecord(raw);
  if (!rec) return false;
  if (asString(rec.verdict) === "needs_attempt") return true;
  if (rec.ok !== false) return false;
  const code = asString(asRecord(rec.error)?.code);
  return code === "no_attempt" || code === "needs_attempt";
}

/** Returns the reply when it can be used, and throws when it is incomplete or a refusal. */
export function validateMagisterPayload(parsed: unknown): unknown {
  if (!isMagisterPayload(parsed)) throw new Error("Magister returned incomplete JSON.");
  const rec = asRecord(parsed);
  if (rec?.ok === false && !isNoAttemptPayload(rec)) {
    const message = asRecord(rec.error)?.message;
    fail(typeof message === "string" ? message : "Magister rejected the request.");
  }
  return parsed;
}

// --- Repairing near-misses ---

/** The two sides of an item, whichever field names the reply used, including `latin` / `english` pairs. */
function readBilingualFields(rec: JsonRecord, source: Language): { sourceText: string; referenceTranslation: string } {
  const sourceText = firstString(rec.sourceText, rec.text, rec.sentence);
  const referenceTranslation = firstString(rec.referenceTranslation, rec.translation, rec.targetText, rec.target);
  const latin = asString(rec.latin);
  const english = asString(rec.english);
  if (!latin || !english) return { sourceText, referenceTranslation };
  return {
    sourceText: sourceText || (source === "la" ? latin : english),
    referenceTranslation: referenceTranslation || (source === "la" ? english : latin),
  };
}

function isSentenceLike(value: unknown): boolean {
  const rec = asRecord(value);
  return Boolean(rec && firstString(rec.sourceText, rec.text));
}

function isBilingualLessonItem(value: unknown): boolean {
  const rec = asRecord(value);
  return Boolean(rec && asString(rec.latin) && asString(rec.english));
}

/** Map lesson-style `latin`/`english` pairs into Magister sentence fields. */
function mapLessonItemToSentence(item: unknown, source: Language): JsonRecord | null {
  const rec = asRecord(item);
  if (!rec) return null;
  const fields = readBilingualFields(rec, source);
  if (!fields.sourceText || !fields.referenceTranslation) return null;
  return { ...rec, ...fields };
}

/** Some replies list sentences under `items` or `exercises`, or send one bare sentence. */
function sentenceLikeItems(rec: JsonRecord, source: Language): unknown[] {
  for (const value of Object.values(rec)) {
    if (!Array.isArray(value) || value.length === 0) continue;
    if (value.every(isSentenceLike)) return value;
    if (value.every((entry) => isSentenceLike(entry) || isBilingualLessonItem(entry))) {
      const mapped = value.map((entry) => mapLessonItemToSentence(entry, source));
      if (mapped.every((sentence) => sentence !== null)) return mapped;
    }
  }
  const flat = mapLessonItemToSentence(rec, source);
  return flat && (isSentenceLike(flat) || isBilingualLessonItem(rec)) ? [flat] : [];
}

/** A grade with its missing envelope, verdict, or feedback filled in; null without a usable score. */
function coerceGrade(rec: JsonRecord): JsonRecord | null {
  const score = normalizeScore(rec.score);
  if (score === null) return null;
  const verdict = reconcileVerdictWithScore(readVerdict(rec) ?? verdictFromScore(score), score);
  const errors = readGradeErrors(rec.errors).map((error) => ({
    ...error,
    issue: error.issue || "See feedback for what to change.",
  }));
  const feedback =
    asString(rec.feedback) ||
    errors.map((error) => error.issue).join(" ") ||
    (verdict === "correct" ? CORRECT_GRADE_FEEDBACK : GENERIC_GRADE_FEEDBACK);

  return {
    ok: true,
    workflow: "grade",
    score,
    verdict,
    correctedTranslation: asString(rec.correctedTranslation),
    feedback,
    nuanceNotes: stringItems(rec.nuanceNotes),
    errors,
  };
}

/** Some model replies omit ok/workflow or use grade/category instead of verdict. */
export function coerceMagisterReply(parsed: unknown, prompt: unknown): unknown {
  const request = asRecord(prompt);
  const rec = asRecord(parsed);
  if (!request || !rec) return parsed;

  const workflow = asString(request.workflow);
  const hasSentences = Array.isArray(rec.sentences) && rec.sentences.length > 0;

  if (workflow === "generate" && rec.ok !== false && !hasSentences) {
    const source = asString(request.sourceLanguage) === "la" ? "la" : "en";
    const sentences = sentenceLikeItems(rec, source);
    if (sentences.length > 0) return { ok: true, workflow: "generate", sentences };
  }
  if (isMagisterPayload(parsed)) return parsed;
  if (workflow === "grade") return coerceGrade(rec) ?? parsed;
  if (workflow === "generate" && hasSentences) {
    return { ok: true, workflow: "generate", sentences: rec.sentences };
  }
  return parsed;
}

// --- Typed sentences ---

function readHints(rec: JsonRecord): string[] {
  const notes = asString(rec.notes);
  const hints = Array.isArray(rec.hints) ? stringItems(rec.hints) : notes ? [notes] : [];
  return hints.map(stripSelfCorrections).filter((hint) => hint.length > 0);
}

function normalizeSentence(item: unknown, source: Language, difficulty: Difficulty): Sentence | null {
  const rec = asRecord(item);
  if (!rec) return null;

  const drafted = readBilingualFields(rec, source);
  const cleaned = {
    sourceText: stripSelfCorrections(drafted.sourceText),
    referenceTranslation: stripSelfCorrections(drafted.referenceTranslation),
  };
  const strippedFields = {
    sourceText: cleaned.sourceText !== drafted.sourceText,
    referenceTranslation: cleaned.referenceTranslation !== drafted.referenceTranslation,
  };
  if (strippedFields.sourceText || strippedFields.referenceTranslation) {
    tutorTrace("generate.self_correction_stripped", strippedFields);
  }
  if (!cleaned.sourceText || !cleaned.referenceTranslation) return null;

  const { sourceText, referenceTranslation } = rectifyBilingualFields(
    cleaned.sourceText,
    cleaned.referenceTranslation,
    source,
  );
  const id = asString(rec.id) || `sent_${Date.now()}`;
  const theme = asString(rec.theme);
  return {
    id: id.startsWith("sent_") ? id : `sent_${id}`,
    sourceLanguage: source,
    targetLanguage: source === "en" ? "la" : "en",
    difficulty,
    sourceText,
    hints: readHints(rec),
    referenceTranslation,
    ...(theme ? { theme } : {}),
  };
}

export function readGeneratedSentences(raw: unknown, input: GenerateInput): Sentence[] {
  const source = sourceLanguage(input.direction);
  const rec = asRecord(raw);
  let items: unknown[] = [];
  if (rec && Array.isArray(rec.sentences)) items = rec.sentences;
  else if (rec && ("sourceText" in rec || "text" in rec)) items = [rec];

  const sentences = items.flatMap((item) => {
    const sentence = normalizeSentence(item, source, input.difficulty);
    if (!sentence) return [];
    if (!sentence.theme && input.theme) sentence.theme = input.theme;
    return [sentence];
  });
  return fitPassageToCount(splitMultiSentenceItems(sentences), input.count ?? 3);
}

/** What a generate reply looked like, for the log when no sentence could be read from it. */
export function summarizeGeneratePayload(raw: unknown): Record<string, string | number | boolean | null> {
  const rec = asRecord(raw);
  if (!rec) return { payloadType: typeof raw };
  const sentences = Array.isArray(rec.sentences) ? rec.sentences : null;
  const first = asRecord(sentences?.[0]);
  return {
    workflow: asString(rec.workflow) || null,
    ok: typeof rec.ok === "boolean" ? rec.ok : null,
    sentencesInPayload: sentences?.length ?? 0,
    firstItemKeys: first ? Object.keys(first).join(",") : "",
  };
}

// --- Typed grades ---

/** The grade for an empty or give-up answer: no score, no answer revealed. */
export function noAttemptResult(feedback = NO_ATTEMPT_FEEDBACK): GradeResult {
  return {
    ok: true,
    workflow: "grade",
    score: 0,
    verdict: "needs_attempt",
    correctedTranslation: "",
    feedback: asString(feedback) || NO_ATTEMPT_FEEDBACK,
    nuanceNotes: [],
    errors: [],
    motto: mottoForGrade({ verdict: "needs_attempt", score: 0 }),
  };
}

export function normalizeGrade(raw: unknown, referenceTranslation?: string): GradeResult {
  const rec = asRecord(raw) ?? {};
  if (isNoAttemptPayload(raw)) {
    return noAttemptResult(firstString(rec.feedback, asRecord(rec.error)?.message));
  }

  const score = normalizeScore(rec.score);
  const feedback = asString(rec.feedback);
  if (score === null || !feedback) fail("Grade response was missing required fields.");

  const modelVerdict = normalizeVerdictLabel(firstString(rec.verdict, rec.grade, rec.category));
  const verdict = reconcileVerdictWithScore(modelVerdict ?? verdictFromScore(score), score);
  if (verdict === "needs_attempt") return noAttemptResult(feedback);

  return {
    ok: true,
    workflow: "grade",
    score,
    verdict,
    correctedTranslation: asString(rec.correctedTranslation) || referenceTranslation || "",
    feedback,
    nuanceNotes: stringItems(rec.nuanceNotes),
    errors: readGradeErrors(rec.errors),
    motto: mottoForGrade({ verdict, score }),
  };
}
