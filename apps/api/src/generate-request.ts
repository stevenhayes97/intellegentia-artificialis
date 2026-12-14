import type { Difficulty, Direction, GenerateInput } from "./magister.ts";
import { findInputInjection, injectionRejectionMessage } from "./prompt-guard.ts";
import { DIFFICULTIES, DIRECTIONS } from "./validate.ts";

const THEME_LIMIT = 160;
const VOCABULARY_LIMIT = 240;
const NOTES_LIMIT = 600;
const LIST_ITEM_LIMIT = 80;
const LIST_LIMIT = 12;

const LIST_LABELS = {
  partsOfSpeech: "Parts of speech",
  constructions: "Constructions",
  tenses: "Tenses",
} as const;

type ListField = keyof typeof LIST_LABELS;

export function parseGenerateBody(
  body: unknown,
): { ok: true; value: GenerateInput } | { ok: false; message: string } {
  if (body === null || typeof body !== "object") {
    return { ok: false, message: "direction must be en-la or la-en." };
  }
  const record = body as Record<string, unknown>;

  if (typeof record.direction !== "string" || !DIRECTIONS.has(record.direction as Direction)) {
    return { ok: false, message: "direction must be en-la or la-en." };
  }

  let difficulty: Difficulty = "beginner";
  if (record.difficulty !== undefined) {
    if (typeof record.difficulty !== "string" || !DIFFICULTIES.has(record.difficulty as Difficulty)) {
      return {
        ok: false,
        message: "difficulty must be beginner, elementary, intermediate, upper-intermediate, or advanced.",
      };
    }
    difficulty = record.difficulty as Difficulty;
  }

  let count = 3;
  if (record.count !== undefined) {
    if (typeof record.count !== "number" || !Number.isInteger(record.count) || record.count < 1 || record.count > 5) {
      return { ok: false, message: "count must be an integer from 1 to 5." };
    }
    count = record.count;
  }

  const theme = readText(record.theme, "theme", THEME_LIMIT);
  if (!theme.ok) return theme;
  const vocabulary = readText(record.vocabulary, "vocabulary", VOCABULARY_LIMIT);
  if (!vocabulary.ok) return vocabulary;
  const notes = readText(record.notes, "notes", NOTES_LIMIT);
  if (!notes.ok) return notes;

  const partsOfSpeech = readList(record.partsOfSpeech, "partsOfSpeech");
  if (!partsOfSpeech.ok) return partsOfSpeech;
  const constructions = readList(record.constructions, "constructions");
  if (!constructions.ok) return constructions;
  const tenses = readList(record.tenses, "tenses");
  if (!tenses.ok) return tenses;

  // Free-text fields reach the Magister agent verbatim. Reject instructions, code, and
  // off-task requests here so the tutor cannot be repurposed (see prompt-guard.ts).
  const injected = findInputInjection({
    theme: theme.value,
    vocabulary: vocabulary.value,
    notes: notes.value,
    partsOfSpeech: partsOfSpeech.value,
    constructions: constructions.value,
    tenses: tenses.value,
  });
  if (injected) {
    return { ok: false, message: injectionRejectionMessage(injected.field) };
  }

  return {
    ok: true,
    value: {
      direction: record.direction as Direction,
      difficulty,
      count,
      ...(theme.value ? { theme: theme.value } : {}),
      ...(vocabulary.value ? { vocabulary: vocabulary.value } : {}),
      ...(notes.value ? { notes: notes.value } : {}),
      ...(partsOfSpeech.value ? { partsOfSpeech: partsOfSpeech.value } : {}),
      ...(constructions.value ? { constructions: constructions.value } : {}),
      ...(tenses.value ? { tenses: tenses.value } : {}),
    },
  };
}

function readText(
  value: unknown,
  name: string,
  max: number,
): { ok: true; value?: string } | { ok: false; message: string } {
  if (value === undefined) return { ok: true };
  if (typeof value !== "string") return { ok: false, message: `${name} must be text.` };
  const text = value.trim();
  if (!text) return { ok: true };
  if (text.length > max) return { ok: false, message: `${name} must be ${max} characters or fewer.` };
  return { ok: true, value: text };
}

function readList(
  value: unknown,
  field: ListField,
): { ok: true; value?: string[] } | { ok: false; message: string } {
  if (value === undefined) return { ok: true };
  const label = LIST_LABELS[field];
  if (!Array.isArray(value)) return { ok: false, message: `${label} must be a list of short labels.` };
  const items: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") return { ok: false, message: `${label} must be a list of short labels.` };
    const text = item.trim();
    if (!text) continue;
    if (text.length > LIST_ITEM_LIMIT) {
      return { ok: false, message: `${label} entries must be ${LIST_ITEM_LIMIT} characters or fewer.` };
    }
    items.push(text);
  }
  if (items.length > LIST_LIMIT) {
    return { ok: false, message: `${label} can include at most ${LIST_LIMIT} entries.` };
  }
  return { ok: true, value: items.length > 0 ? items : undefined };
}
