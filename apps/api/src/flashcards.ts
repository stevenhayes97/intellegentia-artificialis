import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { dictionaryDb } from "./dictionary/db.ts";
import {
  DEFAULT_LATIN_LETTERFORM,
  formatLatin,
  ijKeyVariants,
  normalizeSearch,
  type LatinLetterform,
} from "./dictionary/latin.ts";
import { partOfSpeechFilterGroup, type PartOfSpeechFilter } from "./dictionary/part-of-speech.ts";
import type { PartOfSpeech } from "./dictionary/part-of-speech.ts";
import { loadWord, type WordDetail } from "./dictionary/word.ts";
import type { Difficulty } from "./tutor-types.ts";
import { LADDER_LEVELS, VOCABULARY_UNITS, type VocabularyUnit } from "./vocabulary-ladder.ts";

/**
 * Flashcards drawn from the vocabulary ladder (`tutor/vocabulary-ladder.json`): its units are
 * the themes, and every card's Latin side comes from the dictionary, the same data the word
 * page shows. `flashcard-entries.json` only settles what the dictionary cannot: which homograph
 * a ladder word means (malus "bad", not malus "mast"), English for entries without a curated
 * gloss, and the gender of plural-only nouns the import left blank.
 */

export type FlashcardPart = Exclude<PartOfSpeechFilter, "interjection" | "other">;

/** The parts of speech a deck can draw, in form order. */
export const FLASHCARD_PARTS: readonly FlashcardPart[] = [
  "noun",
  "verb",
  "adjective",
  "adverb",
  "pronoun",
  "preposition",
  "conjunction",
  "numeral",
];

export const FLASHCARD_DECLENSIONS = [1, 2, 3, 4, 5] as const;
/** Conjugations a deck can draw; 0 stands for irregular verbs (sum, eo, volo, fero). */
export const FLASHCARD_CONJUGATIONS = [1, 2, 3, 4, 0] as const;

export const DEFAULT_FLASHCARD_COUNT = 25;
export const MAX_FLASHCARD_COUNT = 100;

export type FlashcardGender = "masculine" | "feminine" | "neuter" | "common";

export type Flashcard = {
  /** Dictionary entry key, for a link to the word page. */
  key: string;
  /** The front of the card. Verbs read "to love". */
  english: string;
  part: FlashcardPart;
  /** Finer label when it differs from `part` ("proper noun", "participial adjective"). */
  speech: string;
  /**
   * Latin forms, shown joined with " / ": nominative and genitive for nouns; the four principal
   * parts for verbs; masculine, feminine and neuter for adjectives (nominative and genitive for
   * one-ending adjectives); the headword for everything else.
   */
  forms: string[];
  /** Nouns and adjectives; first-and-second-declension adjectives are 1. */
  declension: number | null;
  /** Regular verbs; null for irregular verbs and other words. */
  conjugation: number | null;
  irregular: boolean;
  gender: FlashcardGender | null;
  /** Simplified English-letter pronunciation with the stressed syllable in capitals. */
  pronunciation: string | null;
  /** Ladder unit the word is introduced in. */
  unit: number;
};

/** What a card shows where the dictionary entry has no paradigm or no gender. */
type CardOverride = {
  part?: FlashcardPart;
  /** Replaces the dictionary's label, e.g. "noun" for pharus, which the dictionary files as the island Pharos. */
  speech?: string;
  conjugation?: number;
  forms?: string[];
  declension?: number;
  /** M, F, N or C, as the dictionary codes genders. */
  gender?: string;
};

type EntriesFile = {
  entries: Record<string, string>;
  glosses: Record<string, string>;
  cards: Record<string, CardOverride>;
  skip: Record<string, string>;
};

const entriesPath = join(dirname(fileURLToPath(import.meta.url)), "flashcard-entries.json");
export const FLASHCARD_DATA: EntriesFile = JSON.parse(readFileSync(entriesPath, "utf8")) as EntriesFile;

const keysForWord = dictionaryDb.prepare(`
  SELECT entry_key
  FROM entries
  WHERE entry_key = ? OR entry_key GLOB ?
  ORDER BY entry_key
`);

const definitionsByKey = dictionaryDb.prepare(`
  SELECT rank, definition
  FROM curated_definitions
  WHERE entry_key = ?
  ORDER BY rank
`);

/** Entry keys a ladder word may name: itself, its homographs (malus1, malus3), and I/J spellings. */
export function candidateKeys(word: string): string[] {
  const keys = new Set<string>();
  for (const variant of ijKeyVariants(normalizeSearch(word))) {
    // Proper names keep their capital in the key (Roma, Iuppiter).
    const spelled = word[0] === word[0]?.toUpperCase() ? variant[0]!.toUpperCase() + variant.slice(1) : variant;
    for (const form of new Set([spelled, variant])) {
      for (const row of keysForWord.all(form, `${form}[0-9]`) as Array<{ entry_key: string }>) {
        keys.add(row.entry_key);
      }
    }
  }
  return [...keys];
}

/** The card's English: the data file's gloss, else the dictionary's first curated gloss. */
function englishGloss(key: string): string | null {
  const override = FLASHCARD_DATA.glosses[key];
  if (override) return override;
  const rows = definitionsByKey.all(key) as Array<{ rank: number; definition: string }>;
  return rows.find((row) => row.rank === 1)?.definition.trim() || null;
}

export type Resolution =
  | { ok: true; word: string; key: string }
  | { ok: false; word: string; reason: string; candidates: string[]; skipped?: boolean };

/**
 * The entry a ladder word means. A listed entry wins; otherwise the only candidate with
 * English, or the only candidate. Anything else is ambiguous and needs a line in the data file.
 */
export function resolveLadderWord(word: string): Resolution {
  const skip = FLASHCARD_DATA.skip[word];
  if (skip) return { ok: false, word, reason: skip, candidates: [], skipped: true };
  const listed = FLASHCARD_DATA.entries[word];
  if (listed) return { ok: true, word, key: listed };
  const candidates = candidateKeys(word);
  if (candidates.length === 1) return { ok: true, word, key: candidates[0]! };
  if (candidates.length === 0) return { ok: false, word, reason: "no dictionary entry", candidates };
  const glossed = candidates.filter((key) => englishGloss(key));
  if (glossed.length === 1) return { ok: true, word, key: glossed[0]! };
  return { ok: false, word, reason: "several dictionary entries", candidates };
}

/** Latin for a card, without macrons or breves: the dictionary marks some forms and not others. */
export function plainLatin(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").normalize("NFC").trim();
}

function genderLabel(code: string | null | undefined): FlashcardGender | null {
  const trimmed = code?.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower === "c" || /^comm?\b|^comm?\.|\.comm?\b/.test(lower)) return "common";
  switch (trimmed[0]!.toUpperCase()) {
    case "M":
      return "masculine";
    case "F":
      return "feminine";
    case "N":
      return "neuter";
    default:
      return null;
  }
}

type Table = NonNullable<WordDetail["table"]>;

function firstForm(cell: string | undefined): string {
  return plainLatin((cell ?? "").split(/,| or /)[0] ?? "");
}

function caseCell(table: Table, label: string, column = 0): string {
  return firstForm(table.rows.find((row) => row.label === label)?.cells[column]);
}

function tableForm(table: Table, label: string): string {
  return firstForm(table.forms?.find((form) => form.label === label)?.value);
}

/** Nominative and genitive, singular when the noun has one, else plural (liberi, liberorum). */
function nounForms(table: Table | null): string[] {
  if (!table || table.kind !== "declension") return [];
  const nominative = caseCell(table, "Nominative");
  const genitive = caseCell(table, "Genitive");
  return nominative && genitive ? [nominative, genitive] : [];
}

/** bonus / bona / bonum, fortis / forte, felix / felicis. */
function adjectiveForms(table: Table | null): string[] {
  if (!table || table.kind !== "declension") return [];
  const genderColumns = table.columns.slice(1);
  const masculine = genderColumns.findIndex((column) => /^M/.test(column));
  const feminine = genderColumns.findIndex((column) => /^F/.test(column));
  const neuter = genderColumns.findIndex((column) => /^N/.test(column));
  // tres, tria: one column for masculine and feminine.
  if (masculine >= 0 && feminine < 0 && neuter >= 0) {
    const common = caseCell(table, "Nominative", masculine);
    const neuterForm = caseCell(table, "Nominative", neuter);
    return common && common !== neuterForm ? [common, neuterForm] : common ? [common] : [];
  }
  if (masculine < 0 || feminine < 0 || neuter < 0) return nounForms(table);
  const m = caseCell(table, "Nominative", masculine);
  const f = caseCell(table, "Nominative", feminine);
  const n = caseCell(table, "Nominative", neuter);
  if (!m) return [];
  if (m === f && f === n) {
    const genitive = caseCell(table, "Genitive", masculine);
    return genitive ? [m, genitive] : [m];
  }
  if (m === f) return [m, n];
  return [m, f, n];
}

/**
 * amo / amare / amavi / amatum: first person, infinitive, perfect, supine. Without a perfect
 * passive participle the supine comes from the future participle (pugnaturus, pugnatum);
 * deponents stop at the perfect (arbitror / arbitrari / arbitratus sum). Irregular verbs keep
 * their hand-written future participle (sum / esse / fui / futurus).
 */
function verbForms(detail: WordDetail): string[] {
  const table = detail.table;
  if (!table || table.kind !== "conjugation") return [];
  const firstPerson = table.rows.find((row) => row.label === "I");
  const columns = table.columns.slice(1);
  const present = firstForm(firstPerson?.cells[columns.indexOf("Present")]);
  const perfect = firstForm(firstPerson?.cells[columns.indexOf("Perfect")]);
  const infinitive = tableForm(table, "Present infinitive");
  const regular = detail.word.conjugation != null;
  const futureParticiple = tableForm(table, "Future participle");
  const participle = / sum$/.test(perfect)
    ? ""
    : tableForm(table, "Supine") ||
      tableForm(table, "Perfect passive participle").replace(/us$/, "um") ||
      (regular ? futureParticiple.replace(/urus$/, "um") : futureParticiple);
  return [present, infinitive, perfect, participle].filter((form) => form && form !== "-");
}

/**
 * Declension of an adjective the dictionary gives none for, from its forms: participial
 * adjectives (iratus, irata, iratum) are first and second; two endings are third.
 */
export function adjectiveDeclension(forms: readonly string[]): number | null {
  if (forms.length === 3 && /a$/.test(forms[1]!) && /um$/.test(forms[2]!)) return 1;
  if (forms.length >= 2) return 3;
  return null;
}

function flashcardPart(detail: WordDetail): FlashcardPart | null {
  if (detail.word.class === "noun" || detail.word.class === "verb" || detail.word.class === "adjective") {
    return detail.word.class;
  }
  const group = partOfSpeechFilterGroup(detail.word.partOfSpeech as PartOfSpeech | null);
  if (group === "interjection" || group === "other") return null;
  return group;
}

function englishFront(gloss: string, part: FlashcardPart): string {
  const text = gloss.trim();
  if (part !== "verb" || /^to\b/i.test(text)) return text;
  return `to ${text}`;
}

/** What a dictionary entry gives a card, whether or not its word is on the ladder. */
export type EntryCard = Omit<Flashcard, "unit">;
export type EntryCardBuild = { ok: true; card: EntryCard } | { ok: false; reason: string };

export type CardBuild = { ok: true; card: Flashcard } | { ok: false; word: string; reason: string; skipped?: boolean };

/** The Latin side as the entry's paradigm gives it; the headword when it gives none. */
function dictionaryForms(detail: WordDetail, part: FlashcardPart): string[] {
  let forms: string[] = [];
  if (part === "noun") forms = nounForms(detail.table);
  else if (part === "verb") forms = verbForms(detail);
  else if (part === "adjective" || part === "pronoun" || part === "numeral") forms = adjectiveForms(detail.table);
  return forms.length > 0 ? forms : [plainLatin(detail.word.headword)];
}

/** One form repeated says nothing (mille), except that a noun's genitive may match its nominative (domus, domus). */
function withoutRepeats(forms: string[], part: FlashcardPart): string[] {
  return part !== "noun" && new Set(forms).size === 1 ? forms.slice(0, 1) : forms;
}

function speechLabel(detail: WordDetail, part: FlashcardPart): string {
  if (detail.word.properNameKind) return `proper ${part}`;
  const listed = detail.word.partOfSpeech as PartOfSpeech | null;
  return listed && partOfSpeechFilterGroup(listed) === part ? listed : part;
}

function cardDeclension(detail: WordDetail, part: FlashcardPart, forms: string[], override?: number): number | null {
  if (part !== "noun" && part !== "adjective") return null;
  const listed = override ?? detail.word.declension;
  return part === "adjective" ? (listed ?? adjectiveDeclension(forms)) : listed;
}

export function buildCard(
  word: string,
  unit: number,
  letterform: LatinLetterform = DEFAULT_LATIN_LETTERFORM,
): CardBuild {
  const resolved = resolveLadderWord(word);
  if (!resolved.ok) {
    if (resolved.skipped) return { ok: false, word, reason: resolved.reason, skipped: true };
    return { ok: false, word, reason: `${resolved.reason}: ${resolved.candidates.join(", ")}` };
  }
  const built = buildEntryCard(resolved.key, letterform);
  return built.ok ? { ok: true, card: { ...built.card, unit } } : { ...built, word };
}

export function buildEntryCard(
  entryKey: string,
  letterform: LatinLetterform = DEFAULT_LATIN_LETTERFORM,
): EntryCardBuild {
  const detail = loadWord(entryKey, letterform);
  if (!detail) return { ok: false, reason: `entry ${entryKey} not found` };
  const { key } = detail.word;
  const override = FLASHCARD_DATA.cards[key] ?? {};
  const part = override.part ?? flashcardPart(detail);
  if (!part) return { ok: false, reason: `no part of speech (${detail.word.partOfSpeech ?? "none"})` };
  const gloss = englishGloss(key);
  if (!gloss) return { ok: false, reason: `no English gloss for ${key}` };

  const conjugation = part === "verb" ? (override.conjugation ?? detail.word.conjugation) : null;
  const forms = withoutRepeats(override.forms ?? dictionaryForms(detail, part), part).map((form) =>
    formatLatin(form, letterform),
  );

  return {
    ok: true,
    card: {
      key,
      english: englishFront(gloss, part),
      part,
      speech: override.speech || speechLabel(detail, part),
      forms,
      declension: cardDeclension(detail, part, forms, override.declension),
      conjugation,
      irregular: part === "verb" && conjugation == null,
      gender: part === "noun" ? genderLabel(override.gender ?? detail.word.gender) : null,
      pronunciation: detail.pronunciation?.simplified ?? null,
    },
  };
}

export type DeckBuild = {
  cards: Flashcard[];
  /** Ladder words that made no card, other than the data file's deliberate skips. */
  dropped: Array<{ word: string; reason: string }>;
  ms: number;
};

/**
 * Every ladder word as a card. A word that fails (no entry, no gloss, or an error while loading
 * it) is dropped and reported, never allowed to fail the whole deck: one bad dictionary row
 * must not turn every flashcard request into a 500.
 */
export function buildDeck(
  letterform: LatinLetterform = DEFAULT_LATIN_LETTERFORM,
  build: typeof buildCard = buildCard,
): DeckBuild {
  const started = performance.now();
  const cards: Flashcard[] = [];
  const dropped: DeckBuild["dropped"] = [];
  for (const unit of VOCABULARY_UNITS) {
    for (const word of unit.words) {
      let built: CardBuild;
      try {
        built = build(word, unit.number, letterform);
      } catch (err) {
        built = { ok: false, word, reason: `error: ${err instanceof Error ? err.message : String(err)}` };
      }
      if (built.ok) cards.push(built.card);
      else if (!built.skipped) dropped.push({ word, reason: built.reason });
    }
  }
  return { cards, dropped, ms: Math.round(performance.now() - started) };
}

const decks = new Map<LatinLetterform, Flashcard[]>();

/** The deck for a letterform, built once and kept until the process restarts (a database change ships with a deploy). */
export function allFlashcards(letterform: LatinLetterform = DEFAULT_LATIN_LETTERFORM): Flashcard[] {
  const cached = decks.get(letterform);
  if (cached) return cached;
  const { cards, dropped, ms } = buildDeck(letterform);
  console.error(
    JSON.stringify({
      ts: new Date().toISOString(),
      component: "flashcards",
      event: dropped.length > 0 ? "flashcards.dropped_words" : "flashcards.built",
      letterform,
      cards: cards.length,
      ms,
      dropped,
    }),
  );
  decks.set(letterform, cards);
  return cards;
}

/**
 * Builds both decks. The build is synchronous (about 1.5 s for the first letterform), so the
 * server calls this before it starts listening: no request ever waits on it.
 */
export function warmFlashcards(): void {
  allFlashcards("i");
  allFlashcards("j");
}

export type FlashcardTheme = { kind: "all" } | { kind: "level"; level: Difficulty } | { kind: "unit"; unit: number };

export type FlashcardRequest = {
  count: number;
  theme: FlashcardTheme;
  parts: ReadonlySet<FlashcardPart>;
  declensions: ReadonlySet<number>;
  conjugations: ReadonlySet<number>;
};

export function unitsForTheme(theme: FlashcardTheme): VocabularyUnit[] {
  if (theme.kind === "level") return VOCABULARY_UNITS.filter((unit) => unit.level === theme.level);
  if (theme.kind === "unit") return VOCABULARY_UNITS.filter((unit) => unit.number === theme.unit);
  return [...VOCABULARY_UNITS];
}

/**
 * Whether a card passes the filters. Declensions limit nouns and adjectives (a first-and-second
 * adjective such as bonus passes when either 1 or 2 is ticked); conjugations limit verbs, with
 * 0 standing for irregular verbs. Pronouns, numerals and indeclinable words pass any declension.
 */
export function matchesFilters(card: Flashcard, request: Omit<FlashcardRequest, "count" | "theme">): boolean {
  if (!request.parts.has(card.part)) return false;
  if (card.part === "noun") return card.declension != null && request.declensions.has(card.declension);
  if (card.part === "adjective") {
    // Indeclinable adjectives (necesse) have no declension to rule them out.
    if (card.declension == null) return true;
    if (card.declension === 1 || card.declension === 2) return request.declensions.has(1) || request.declensions.has(2);
    return request.declensions.has(card.declension);
  }
  if (card.part === "verb") return request.conjugations.has(card.irregular ? 0 : (card.conjugation ?? 0));
  return true;
}

function shuffle<T>(items: T[], random: () => number): T[] {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [items[index], items[other]] = [items[other]!, items[index]!];
  }
  return items;
}

export type FlashcardDeck = { cards: Flashcard[]; available: number };

export function drawFlashcards(
  request: FlashcardRequest,
  letterform: LatinLetterform = DEFAULT_LATIN_LETTERFORM,
  random: () => number = Math.random,
): FlashcardDeck {
  const units = new Set(unitsForTheme(request.theme).map((unit) => unit.number));
  const pool = allFlashcards(letterform).filter((card) => units.has(card.unit) && matchesFilters(card, request));
  return { cards: shuffle([...pool], random).slice(0, request.count), available: pool.length };
}

function listParam(raw: unknown): string[] | null {
  if (raw === undefined) return null;
  return (Array.isArray(raw) ? raw : [raw])
    .filter((value): value is string => typeof value === "string")
    .flatMap((value) => value.split(","))
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
}

/** "all", "level:beginner", or "unit:3"; null for anything else. */
function parseTheme(raw: unknown): FlashcardTheme | null {
  const text = typeof raw === "string" ? raw.trim().toLowerCase() : "all";
  if (text === "" || text === "all") return { kind: "all" };
  const [, kind, value] = /^(level|unit):(.*)$/.exec(text) ?? [];
  if (kind === "level" && LADDER_LEVELS.includes(value as Difficulty)) {
    return { kind: "level", level: value as Difficulty };
  }
  if (kind === "unit" && /^\d+$/.test(value!) && VOCABULARY_UNITS.some((unit) => unit.number === Number(value))) {
    return { kind: "unit", unit: Number(value) };
  }
  return null;
}

export type ParsedFlashcardQuery = { ok: true; request: FlashcardRequest } | { ok: false; message: string };

/**
 * Query string to a request. Omitted fields take the form's defaults: 25 cards, every theme,
 * declensions 1 and 2, every part of speech, every conjugation.
 */
export function parseFlashcardQuery(query: Record<string, unknown>): ParsedFlashcardQuery {
  const rawCount = typeof query.count === "string" ? query.count.trim() : "";
  const count = rawCount === "" ? DEFAULT_FLASHCARD_COUNT : Number(rawCount);
  if (!Number.isInteger(count) || count < 1 || count > MAX_FLASHCARD_COUNT) {
    return { ok: false, message: `count must be a whole number from 1 to ${MAX_FLASHCARD_COUNT}.` };
  }

  const theme = parseTheme(query.theme);
  if (!theme) return { ok: false, message: "theme must be all, level:<level>, or unit:<number>." };

  const parts = listParam(query.parts);
  const declensions = listParam(query.declensions);
  const conjugations = listParam(query.conjugations);
  return {
    ok: true,
    request: {
      count,
      theme,
      parts: new Set(parts === null ? FLASHCARD_PARTS : FLASHCARD_PARTS.filter((part) => parts.includes(part))),
      declensions: new Set(
        declensions === null ? [1, 2] : FLASHCARD_DECLENSIONS.filter((value) => declensions.includes(String(value))),
      ),
      conjugations: new Set(
        conjugations === null
          ? FLASHCARD_CONJUGATIONS
          : FLASHCARD_CONJUGATIONS.filter((value) => conjugations.includes(value === 0 ? "irregular" : String(value))),
      ),
    },
  };
}

export type FlashcardThemeOption = { unit: number; level: Difficulty; title: string; topic: string; cards: number };

/** The ladder units, for the form's theme list, with how many cards each can give. */
export function flashcardThemes(): FlashcardThemeOption[] {
  const counts = new Map<number, number>();
  for (const card of allFlashcards()) counts.set(card.unit, (counts.get(card.unit) ?? 0) + 1);
  return VOCABULARY_UNITS.map((unit) => ({
    unit: unit.number,
    level: unit.level,
    title: unit.title,
    topic: unit.topic,
    cards: counts.get(unit.number) ?? 0,
  }));
}
