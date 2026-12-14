import { formatRomanNumeral } from "./roman.ts";

/** Flashcard form and card data. The deck itself is drawn by the API (`GET /api/flashcards`). */

export type FlashcardPart =
  | "noun"
  | "verb"
  | "adjective"
  | "adverb"
  | "pronoun"
  | "preposition"
  | "conjunction"
  | "numeral";

export const FLASHCARD_PARTS: readonly { value: FlashcardPart; label: string }[] = [
  { value: "noun", label: "Nouns" },
  { value: "verb", label: "Verbs" },
  { value: "adjective", label: "Adjectives" },
  { value: "adverb", label: "Adverbs" },
  { value: "pronoun", label: "Pronouns" },
  { value: "preposition", label: "Prepositions" },
  { value: "conjunction", label: "Conjunctions" },
  { value: "numeral", label: "Numerals" },
];

export const FLASHCARD_DECLENSIONS = [1, 2, 3, 4, 5] as const;
/** "irregular" covers sum, eo, fero, volo and the like. */
export const FLASHCARD_CONJUGATIONS = ["1", "2", "3", "4", "irregular"] as const;
export type FlashcardConjugation = (typeof FLASHCARD_CONJUGATIONS)[number];

export const FLASHCARD_MIN_COUNT = 1;
export const FLASHCARD_MAX_COUNT = 100;

export type FlashcardFormat = "english-first";

export const FLASHCARD_FORMATS: readonly { value: FlashcardFormat; label: string }[] = [
  { value: "english-first", label: "English first" },
];

export type FlashcardLevel = "beginner" | "elementary" | "intermediate" | "upper-intermediate" | "advanced";

export type FlashcardTheme = {
  unit: number;
  level: FlashcardLevel;
  title: string;
  topic: string;
  cards: number;
};

export type Flashcard = {
  key: string;
  english: string;
  part: FlashcardPart;
  speech: string;
  forms: string[];
  declension: number | null;
  conjugation: number | null;
  irregular: boolean;
  gender: "masculine" | "feminine" | "neuter" | "common" | null;
  pronunciation: string | null;
  unit: number;
};

export type FlashcardDeck = { cards: Flashcard[]; available: number };

export type FlashcardSettings = {
  count: number;
  /** "all", "level:beginner", or "unit:3". */
  theme: string;
  declensions: number[];
  parts: FlashcardPart[];
  conjugations: FlashcardConjugation[];
  format: FlashcardFormat;
};

export function defaultFlashcardSettings(): FlashcardSettings {
  return {
    count: 25,
    theme: "all",
    declensions: [1, 2],
    parts: FLASHCARD_PARTS.map((part) => part.value),
    conjugations: [...FLASHCARD_CONJUGATIONS],
    format: "english-first",
  };
}

/** The API query for a deck. Empty lists are sent as empty, so nothing of that kind is drawn. */
export function flashcardQuery(settings: FlashcardSettings): string {
  const params = new URLSearchParams({
    count: String(settings.count),
    theme: settings.theme,
    declensions: settings.declensions.join(","),
    parts: settings.parts.join(","),
    conjugations: settings.conjugations.join(","),
  });
  return params.toString();
}

/** Why the form cannot be sent yet, or null when it can. */
export function flashcardSettingsProblem(settings: FlashcardSettings): string | null {
  if (!Number.isInteger(settings.count) || settings.count < FLASHCARD_MIN_COUNT || settings.count > FLASHCARD_MAX_COUNT) {
    return `Choose a length from ${FLASHCARD_MIN_COUNT} to ${FLASHCARD_MAX_COUNT} cards.`;
  }
  if (settings.parts.length === 0) return "Choose at least one part of speech.";
  const onlyDeclined = settings.parts.every((part) => part === "noun" || part === "adjective");
  if (onlyDeclined && settings.declensions.length === 0) return "Choose at least one declension.";
  if (settings.parts.length === 1 && settings.parts[0] === "verb" && settings.conjugations.length === 0) {
    return "Choose at least one conjugation.";
  }
  return null;
}

function ordinalNumeral(value: number | null): string | null {
  return value == null ? null : formatRomanNumeral(value);
}

/**
 * The line under the Latin on the back of a card: declension and gender for nouns,
 * conjugation for verbs, declension for adjectives, and the part of speech otherwise.
 */
export function flashcardGrammar(card: Flashcard): Array<{ label: string; numeral?: string }> {
  if (card.part === "noun") {
    const parts: Array<{ label: string; numeral?: string }> = [];
    const numeral = ordinalNumeral(card.declension);
    if (numeral) parts.push({ label: "declension", numeral });
    if (card.gender) parts.push({ label: card.gender });
    return parts;
  }
  if (card.part === "verb") {
    if (card.irregular) return [{ label: "irregular verb" }];
    const numeral = ordinalNumeral(card.conjugation);
    return numeral ? [{ label: "conjugation", numeral }] : [{ label: "verb" }];
  }
  if (card.part === "adjective") {
    if (card.declension === 1 || card.declension === 2) return [{ label: "adjective, declension", numeral: "I/II" }];
    const numeral = ordinalNumeral(card.declension);
    return numeral ? [{ label: "adjective, declension", numeral }] : [{ label: "indeclinable adjective" }];
  }
  return [{ label: card.speech }];
}

export function flashcardLatin(card: Flashcard): string {
  return card.forms.join(" / ");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const PART_VALUES = new Set<string>(FLASHCARD_PARTS.map((part) => part.value));
const GENDERS = new Set(["masculine", "feminine", "neuter", "common"]);
const LEVELS = new Set(["beginner", "elementary", "intermediate", "upper-intermediate", "advanced"]);

function readNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function readFlashcard(value: unknown): Flashcard | null {
  if (!isRecord(value)) return null;
  const { key, english, part, speech, forms, gender, pronunciation, unit } = value;
  if (typeof key !== "string" || typeof english !== "string" || !english.trim()) return null;
  if (typeof part !== "string" || !PART_VALUES.has(part)) return null;
  if (!Array.isArray(forms) || forms.length === 0 || !forms.every((form) => typeof form === "string")) return null;
  return {
    key,
    english,
    part: part as FlashcardPart,
    speech: typeof speech === "string" && speech ? speech : part,
    forms: forms as string[],
    declension: readNumber(value.declension),
    conjugation: readNumber(value.conjugation),
    irregular: value.irregular === true,
    gender: typeof gender === "string" && GENDERS.has(gender) ? (gender as Flashcard["gender"]) : null,
    pronunciation: typeof pronunciation === "string" && pronunciation ? pronunciation : null,
    unit: readNumber(unit) ?? 0,
  };
}

export function readFlashcardDeck(value: unknown): FlashcardDeck | null {
  if (!isRecord(value) || value.ok !== true || !Array.isArray(value.cards)) return null;
  const cards = value.cards.flatMap((item) => {
    const card = readFlashcard(item);
    return card ? [card] : [];
  });
  return { cards, available: readNumber(value.available) ?? cards.length };
}

export function readFlashcardThemes(value: unknown): FlashcardTheme[] | null {
  if (!isRecord(value) || value.ok !== true || !Array.isArray(value.themes)) return null;
  return value.themes.flatMap((item) => {
    if (!isRecord(item)) return [];
    const unit = readNumber(item.unit);
    const { level, title, topic } = item;
    if (unit == null || typeof level !== "string" || !LEVELS.has(level) || typeof title !== "string") return [];
    return [
      {
        unit,
        level: level as FlashcardLevel,
        title,
        topic: typeof topic === "string" ? topic : "",
        cards: readNumber(item.cards) ?? 0,
      },
    ];
  });
}
