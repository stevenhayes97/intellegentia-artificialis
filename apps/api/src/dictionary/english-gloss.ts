import { entryReference } from "./entry-reference.ts";
import { readFileSync } from "node:fs";
import { dictionaryDb } from "./db.ts";
import { DEFAULT_LATIN_LETTERFORM, displayHeadword, foldLatin, lemmaFromKey, type LatinLetterform } from "./latin.ts";
import { entriesWithForm } from "./form-index.ts";
import { applyPrimaryGlosses } from "./gloss-loader.ts";
import { primaryGlossParts, type RankedDefinition } from "./primary-glosses.ts";
import { paradigmNumbers } from "./match-meta.ts";
import { partOfSpeechFilterGroups, partOfSpeechLabel, type PartOfSpeechFilter } from "./part-of-speech.ts";
import { classifyPart } from "./paradigm.ts";
import { properNameKind } from "./proper-name.ts";
import { SUGGESTION_LIMIT, type WordSuggestion } from "./suggest.ts";

/**
 * English function words ("that", "and", "you") appear inside thousands of definitions, so a
 * gloss search for them is noise. `english-function-words.json` lists, for each one, the Latin
 * entries it stands for, most common sense first ("that" → ille, is, iste, qui, ut, quod). An
 * empty list means Latin has no word for it ("the", "of"): those are the stopwords.
 * The Rust port (`apps/api-rs`) reads the same file.
 */
export const ENGLISH_FUNCTION_WORDS: ReadonlyMap<string, readonly string[]> = new Map(
  Object.entries(
    JSON.parse(readFileSync(new URL("./english-function-words.json", import.meta.url), "utf8")) as Record<
      string,
      string[]
    >,
  ),
);

/** Lower is better. */
export const GLOSS_TIER_EXACT = 0;
export const GLOSS_TIER_LEADING = 1;
/** A word in rank 1, or a rank-2 gloss tied with rank 1 that is the query (see secondGlossTiedWithFirst). */
export const GLOSS_TIER_BOUNDARY_RANK1 = 2;
export const GLOSS_TIER_BOUNDARY_LOWER = 3;
export const GLOSS_TIER_SUBSTRING = 4;
/**
 * The word in the opening of a Lewis & Short sense, for entries whose curated glosses miss it
 * (tracto: curated "handle", L&S "To touch, take in hand, handle, manage, wield"). Last, and only
 * to fill the list when the curated glosses find fewer than its limit.
 */
export const GLOSS_TIER_LEXICON = 5;

export type GlossMatchScore = {
  tier: number;
  definitionRank: number;
  lemmaLength: number;
  inContext: boolean;
  /**
   * The definition only mentions the query ("the platform where the emperor sat" for emperor):
   * neither it nor any of its comma or semicolon parts is the query, past a leading "a", "an",
   * "the" or "to" ("to wield"). Inside a tier, a gloss that is the query comes first.
   */
  passingMention: boolean;
};

type GlossCandidateRow = {
  entry_key: string;
  title_orthography: string | null;
  part_of_speech: string | null;
  title_genitive: string | null;
  declension: number | null;
  gender: string | null;
  main_notes: string | null;
  gloss: string | null;
  def_rank: number;
  definition: string;
};

/** Cap on substring candidates; high enough that common words like "over" are not cut off arbitrarily. */
const CANDIDATE_LIMIT = 5000;

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

function likeContains(phrase: string): string {
  return `%${escapeLike(phrase)}%`;
}

function normalizeEnglishPhrase(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Keep spaces so multi-word English ("young girl") can match inside a definition. */
export function englishPhrase(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

/** Latin entry keys for a one-word English function word, or null when the query is not one. */
export function englishFunctionWordKeys(phrase: string): readonly string[] | null {
  const normalized = normalizeEnglishPhrase(phrase);
  if (!normalized || normalized.includes(" ")) return null;
  return ENGLISH_FUNCTION_WORDS.get(normalized) ?? null;
}

/** An English word with no Latin counterpart ("the", "a", "of"). */
export function isEnglishStopword(phrase: string): boolean {
  return englishFunctionWordKeys(phrase)?.length === 0;
}

function endsWithDoubledLetter(word: string): boolean {
  return word.length >= 2 && word[word.length - 1] === word[word.length - 2];
}

/** Simple learner English variants (stem) with guards for very short tokens. */
export function englishQueryVariants(raw: string): string[] {
  const phrase = normalizeEnglishPhrase(raw);
  if (!phrase) return [];

  const variants = new Set<string>([phrase]);
  // A compound is written both ways: "pruning hook" and "pruning-hook".
  if (phrase.includes(" ")) return [...variants.add(phrase.replaceAll(" ", "-"))];
  if (phrase.includes("-")) variants.add(phrase.replaceAll("-", " "));

  if (phrase.length >= 5 && phrase.endsWith("ing") && phrase.length > 5) {
    const stem = phrase.slice(0, -3);
    // A doubled final consonant is undone: running → run (and runn), but singing → sing only.
    if (endsWithDoubledLetter(stem)) variants.add(stem.slice(0, -1));
    variants.add(stem);
  }
  if (phrase.length >= 4 && phrase.endsWith("ied")) {
    variants.add(`${phrase.slice(0, -3)}y`);
  }
  if (phrase.length >= 4 && phrase.endsWith("ed")) {
    const base = phrase.slice(0, -2);
    variants.add(base);
    // stopped → stop (and stopp), but walked → walk only.
    if (base.length >= 4 && endsWithDoubledLetter(base)) variants.add(base.slice(0, -1));
  }
  if (phrase.length >= 4 && phrase.endsWith("es")) {
    variants.add(phrase.slice(0, -2));
    variants.add(phrase.slice(0, -1));
  }
  if (phrase.length >= 3 && phrase.endsWith("s") && !phrase.endsWith("ss")) {
    variants.add(phrase.slice(0, -1));
  }

  return [...variants];
}

function foldEnglish(value: string): string {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
}

function leadingSense(definition: string): string {
  const head = definition.split(/[,;]/, 1)[0]?.trim() ?? "";
  return foldEnglish(head);
}

function glossSegments(definition: string): string[] {
  return definition
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function phraseWordBoundaryRegex(phrase: string): RegExp {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const spaced = escaped.replace(/\s+/g, "\\s+");
  return new RegExp(`(?:^|[^\\p{L}])${spaced}(?:[^\\p{L}]|$)`, "iu");
}

/**
 * Score one curated definition against the query. `tiedWithFirst` says whether a rank-2 gloss is
 * tied with rank 1 (secondGlossTiedWithFirst: "command, empire" for imperium). One that is the query
 * ranks with rank 1's word matches, as "home" does in "house, home", and inside that tier a gloss
 * part that is the query comes before one that only mentions it. So a sense tied for first (empire,
 * kingdom, state) is found ahead of "granddaughter's husband" and the like, and a word whose rank 1
 * is or opens with the query still comes first.
 */
export function scoreEnglishDefinition(
  phrase: string,
  variants: readonly string[],
  definitionRank: number,
  definition: string,
  tiedWithFirst = false,
): GlossMatchScore | null {
  const foldedDef = foldEnglish(definition);
  const variantSet = [...new Set(variants.map(foldEnglish))];
  const isMultiWord = variantSet.some((v) => v.includes(" "));
  const rank1 = definitionRank === 1;
  const lead = leadingSense(definition);
  const parts = glossSegments(definition).flatMap((segment) => {
    const part = foldEnglish(segment);
    return [part, part.replace(/^(?:a|an|the|to)\s+/, "")];
  });
  const whole = variantSet.some((variant) => foldedDef === variant || lead === variant || parts.includes(variant));

  let best: GlossMatchScore | null = null;
  const consider = (tier: number) => {
    const candidate: GlossMatchScore = {
      tier,
      definitionRank,
      lemmaLength: 0,
      inContext: false,
      passingMention: !whole,
    };
    if (!best || compareGlossScores(candidate, best) < 0) best = candidate;
  };

  if (rank1) {
    for (const variant of variantSet) {
      if (foldedDef === variant) consider(GLOSS_TIER_EXACT);
    }
    for (const variant of variantSet) {
      if (lead === variant) consider(GLOSS_TIER_LEADING);
    }
  } else if (tiedWithFirst && definitionRank === 2 && whole) {
    consider(GLOSS_TIER_BOUNDARY_RANK1);
  }

  if (!isMultiWord) {
    for (const variant of variantSet) {
      const boundary = phraseWordBoundaryRegex(variant);
      if (glossSegments(definition).some((segment) => boundary.test(segment))) {
        consider(rank1 ? GLOSS_TIER_BOUNDARY_RANK1 : GLOSS_TIER_BOUNDARY_LOWER);
      }
    }
  } else {
    for (const variant of variantSet) {
      const boundary = phraseWordBoundaryRegex(variant);
      if (boundary.test(definition)) {
        consider(rank1 ? GLOSS_TIER_BOUNDARY_RANK1 : GLOSS_TIER_BOUNDARY_LOWER);
      }
    }
  }

  const tierBeforeSubstring = best?.tier;
  if (tierBeforeSubstring === undefined || tierBeforeSubstring > GLOSS_TIER_SUBSTRING) {
    for (const variant of variantSet) {
      if (variant.length < 3) continue;
      if (foldedDef.includes(variant)) consider(GLOSS_TIER_SUBSTRING);
    }
  }

  return best;
}

/** "A sword." → "sword", "To wield or handle a lance" → "wield or handle a lance". */
function leadingLexiconSense(head: string): string {
  return leadingSense(head)
    .replace(/^(?:a|an|the|to)\s+/, "")
    .replace(/[.\s]+$/, "");
}

/**
 * Whether a comma or semicolon part of the text, past a leading article or "to" and a final period,
 * is a variant with its letter case kept: "A sickle, reaping-hook, scythe." for scythe, but not
 * "the isthmus of Corinth" for isthmus. Single letters never count.
 */
export function listsMeaning(variants: readonly string[], text: string): boolean {
  return glossSegments(text).some((segment) => {
    const part = segment.replace(/^(?:a|an|the|to)\s+/i, "").replace(/[.\s]+$/, "");
    return part.length > 1 && variants.includes(part);
  });
}

/** The phrase as a whole word or words, letter case kept. */
function caseSensitiveBoundaryRegex(phrase: string): RegExp {
  return new RegExp(phraseWordBoundaryRegex(phrase).source, "u");
}

/**
 * Score the opening of a Lewis & Short sense (its text before the first colon, where the
 * citations begin): null unless a variant is a whole word or phrase there. Case counts after the
 * first letter, so "cat" does not find the abbreviation "Cat." (Catullus) or "cave" the Latin
 * "CAVE CANEM". definitionRank orders the tier: a sense that opens with the word ("A sword")
 * first, then entries with a curated gloss (the words learners meet), then senses nearer the top.
 */
export function scoreLexiconSense(
  variants: readonly string[],
  rawHead: string,
  depth: number,
  glossed: boolean,
): GlossMatchScore | null {
  const head = rawHead.charAt(0).toLowerCase() + rawHead.slice(1);
  const variantSet = [...new Set(variants.map(foldEnglish))];
  const isMultiWord = variantSet.some((v) => v.includes(" "));
  const hit = variantSet.some((variant) => {
    const boundary = caseSensitiveBoundaryRegex(variant);
    return isMultiWord ? boundary.test(head) : glossSegments(head).some((segment) => boundary.test(segment));
  });
  if (!hit) return null;
  const leading = variantSet.includes(leadingLexiconSense(head));
  return {
    tier: GLOSS_TIER_LEXICON,
    definitionRank: (leading ? 0 : 1000) + (glossed ? 0 : 100) + depth,
    lemmaLength: 0,
    inContext: false,
    passingMention: false,
  };
}

/** Names rank after every common-word sense in the lexicon tier (whose ranks stay under 2000). */
const NAME_SENSE_RANK = 10_000;
/** A name after a kind word ("city of Rome") ranks after names that open the sense ("Rome"). */
const NAME_KIND_RANK = 1000;

/**
 * Words that say what kind of place or deity the name is: "The city of Rome" (Roma), "The river
 * Tiber" (Tiberis), "The goddess Juno". Not "son of", "town in", "temple of": those point at
 * someone or somewhere else.
 */
const NAME_KINDS = [
  "city",
  "town",
  "river",
  "island",
  "country",
  "province",
  "region",
  "mountain",
  "mount",
  "lake",
  "goddess",
  "god",
] as const;
const NAME_KIND = new RegExp(`^(?:${NAME_KINDS.join("|")})(?:\\s+of)?\\s+(\\p{Uppercase}.*)$`, "u");

/**
 * The English names a name's Lewis & Short sense opens with, folded: its first phrase past an
 * article ("Proserpine, daughter of Ceres" under Proserpina, "The Rhine" under Rhenus), and the
 * name after a kind word in it ("The city of Rome", "The river Tiber", see NAME_KINDS), with any
 * "in Sicily" or "(…)" after that cut off. Only the first phrase counts, so "put to death" does
 * not list everyone L&S says was executed, nor "Jupiter" all of his children. A name must start
 * with a capital ("A nymph" is a description), and a phrase that ends in a period is an
 * abbreviation ("Poet.", "Transf."), not a name.
 */
export function senseNames(rawHead: string): { name: string; kind: boolean }[] {
  const lead = (rawHead.split(/[,;]/, 1)[0] ?? "").trim().replace(/^(?:a|an|the)\s+/i, "");
  if (lead.endsWith(".")) return [];
  const names: { name: string; kind: boolean }[] = [];
  if (/^\p{Uppercase}/u.test(lead)) names.push({ name: foldEnglish(lead), kind: false });
  const match = NAME_KIND.exec(lead.charAt(0).toLowerCase() + lead.slice(1));
  const written = match?.[1].split(/\s+(?:in|or)\s+|\s*\(/, 1)[0] ?? "";
  if (/^\p{Uppercase}/u.test(written)) names.push({ name: foldEnglish(written), kind: true });
  return names;
}

/**
 * Score a name's sense that opens with the English name asked for (senseNames). When the Latin
 * headword is spelled like the English (Rome, Roma; Proserpine, Proserpina), the sense says what
 * the entry is: it ranks with the curated glosses that open with the word, so Roma leads a search
 * for Rome that the curated glosses would fill (urbs, arx, augur). Otherwise it fills the list
 * last, the nearest spelling first (Proserpine: Persephone, then Libera). After a kind word the
 * name must be spelled like the headword, since "country of Persia" or "town of Thessaly" can mean
 * a place inside it; those rank after names that open their sense.
 */
export function scoreNameSense(name: string, kind: boolean, entryKey: string, depth: number): GlossMatchScore | null {
  const lemma = lemmaFromKey(entryKey).toLowerCase();
  let shared = 0;
  while (shared < 99 && shared < name.length && name[shared] === lemma[shared]) shared += 1;
  const spelledLike = shared >= 3 && shared >= Math.min(name.length, lemma.length) - 2;
  if (kind && !spelledLike) return null;
  return {
    tier: spelledLike ? GLOSS_TIER_LEADING : GLOSS_TIER_LEXICON,
    definitionRank: NAME_SENSE_RANK + (kind ? NAME_KIND_RANK : 0) + depth * 100 + (99 - shared),
    lemmaLength: 0,
    inContext: false,
    passingMention: false,
  };
}

export function compareGlossScores(left: GlossMatchScore, right: GlossMatchScore): number {
  if (left.tier !== right.tier) return left.tier - right.tier;
  if (left.inContext !== right.inContext) return left.inContext ? -1 : 1;
  if (left.passingMention !== right.passingMention) return left.passingMention ? 1 : -1;
  if (left.definitionRank !== right.definitionRank) return left.definitionRank - right.definitionRank;
  if (left.lemmaLength !== right.lemmaLength) return left.lemmaLength - right.lemmaLength;
  return 0;
}

export function latinContextLemmas(referenceLatin: string | undefined): Set<string> {
  const lemmas = new Set<string>();
  if (!referenceLatin?.trim()) return lemmas;
  const tokens = referenceLatin.match(/[\p{L}]+/gu) ?? [];
  for (const token of tokens) {
    lemmas.add(foldLatin(token).replace(/[0-9]+$/, ""));
  }
  return lemmas;
}

const GLOSS_CANDIDATE_SELECT = `
  SELECT e.entry_key, e.title_orthography, e.part_of_speech, e.title_genitive,
         e.declension, e.gender, e.main_notes, g.definition AS gloss,
         d.rank AS def_rank, d.definition
  FROM curated_definitions d
  JOIN entries e ON e.entry_key = d.entry_key
  LEFT JOIN curated_definitions g ON g.entry_key = e.entry_key AND g.rank = 1
`;

function glossRowKey(row: GlossCandidateRow): string {
  return `${row.entry_key}\0${row.def_rank}`;
}

function mergeGlossCandidates(into: Map<string, GlossCandidateRow>, rows: GlossCandidateRow[]): void {
  for (const row of rows) into.set(glossRowKey(row), row);
}

let tiedSecondGlosses: Set<string> | null = null;

/**
 * Whether the entry's rank-2 gloss is tied with rank 1: both are short headline glosses
 * (primaryGlossParts), which the word page shows together ("command, empire" for imperium,
 * "citizenship, state" for civitas). Only one gloss can hold rank 1, so the other half of a tie
 * waits at rank 2. Read once for the whole dictionary.
 */
export function secondGlossTiedWithFirst(entryKey: string): boolean {
  if (!tiedSecondGlosses) {
    const tied = new Set<string>();
    const rows = dictionaryDb
      .prepare("SELECT entry_key, rank, definition FROM curated_definitions WHERE rank <= 2 ORDER BY entry_key, rank")
      .all() as Array<{ entry_key: string } & RankedDefinition>;
    let start = 0;
    for (let index = 1; index <= rows.length; index += 1) {
      if (index < rows.length && rows[index]!.entry_key === rows[start]!.entry_key) continue;
      if (primaryGlossParts(rows.slice(start, index)).length === 2) tied.add(rows[start]!.entry_key);
      start = index;
    }
    tiedSecondGlosses = tied;
  }
  return tiedSecondGlosses.has(entryKey);
}

/**
 * High-quality gloss hits first: exact and leading-sense equals (at any rank, so a rank-2 gloss
 * tied with rank 1 is among them) are not crowded out by arbitrary LIKE '%eat%' rows under LIMIT.
 */
function fetchGlossCandidates(phrases: readonly string[]): GlossCandidateRow[] {
  const folded = [...new Set(phrases.map((p) => foldEnglish(p)).filter(Boolean))];
  if (folded.length === 0) return [];

  const byRow = new Map<string, GlossCandidateRow>();

  const exactPlaceholders = folded.map(() => "?").join(", ");
  mergeGlossCandidates(
    byRow,
    dictionaryDb
      .prepare(
        `${GLOSS_CANDIDATE_SELECT}
         WHERE LOWER(TRIM(d.definition)) IN (${exactPlaceholders})`,
      )
      .all(...folded) as GlossCandidateRow[],
  );

  const leadingPlaceholders = folded.map(() => "?").join(", ");
  mergeGlossCandidates(
    byRow,
    dictionaryDb
      .prepare(
        `${GLOSS_CANDIDATE_SELECT}
         WHERE LOWER(TRIM(
           CASE
             WHEN INSTR(d.definition, ',') > 0
               THEN SUBSTR(d.definition, 1, INSTR(d.definition, ',') - 1)
             WHEN INSTR(d.definition, ';') > 0
               THEN SUBSTR(d.definition, 1, INSTR(d.definition, ';') - 1)
             ELSE d.definition
           END
         )) IN (${leadingPlaceholders})`,
      )
      .all(...folded) as GlossCandidateRow[],
  );

  const remaining = CANDIDATE_LIMIT - byRow.size;
  if (remaining > 0) {
    const patterns = [...new Set(phrases.map(likeContains))];
    if (patterns.length > 0) {
      const whereParts = patterns.map(() => "UPPER(d.definition) LIKE UPPER(?) ESCAPE '\\'");
      mergeGlossCandidates(
        byRow,
        dictionaryDb
          .prepare(
            `${GLOSS_CANDIDATE_SELECT}
             WHERE ${whereParts.join(" OR ")}
             LIMIT ${remaining}`,
          )
          .all(...patterns) as GlossCandidateRow[],
      );
    }
  }

  return [...byRow.values()];
}

/** The opening of a Lewis & Short sense: its text before the first colon, where citations begin. */
const SENSE_HEAD = "SUBSTR(s.sense_text, 1, INSTR(s.sense_text || ':', ':') - 1)";

type LexiconCandidateRow = Omit<GlossCandidateRow, "def_rank" | "definition"> & { depth: number; head: string };

/**
 * Senses whose opening contains a variant. Skips names (capitalized keys: "put to death" would
 * list everyone L&S says was executed; nameSensesFor finds names) and entries marked as false
 * readings. Run only when the curated glosses come up short, since it scans every sense (about
 * 30 ms).
 */
function fetchLexiconCandidates(phrases: readonly string[]): LexiconCandidateRow[] {
  const patterns = [...new Set(phrases.map(likeContains))];
  if (patterns.length === 0) return [];
  const whereParts = patterns.map(() => `UPPER(${SENSE_HEAD}) LIKE UPPER(?) ESCAPE '\\'`);
  return dictionaryDb
    .prepare(
      `SELECT e.entry_key, e.title_orthography, e.part_of_speech, e.title_genitive,
              e.declension, e.gender, e.main_notes, g.definition AS gloss,
              s.depth, ${SENSE_HEAD} AS head
       FROM senses s
       JOIN entries e ON e.entry_key = s.entry_key
       LEFT JOIN curated_definitions g ON g.entry_key = e.entry_key AND g.rank = 1
       WHERE (${whereParts.join(" OR ")})
         AND UNICODE(e.entry_key) NOT BETWEEN 65 AND 90
         AND NOT EXISTS (
           SELECT 1 FROM entry_references r WHERE r.entry_key = s.entry_key AND r.relation = 'spurious'
         )
       ORDER BY s.sense_id
       LIMIT ${CANDIDATE_LIMIT}`,
    )
    .all(...patterns) as LexiconCandidateRow[];
}

/** A name's sense, filed under an English name it opens with. */
type NameSense = { row: EntryRow; depth: number; kind: boolean };

let nameIndex: Map<string, NameSense[]> | undefined;

/**
 * The senses of names (capitalized keys) filed by the English names they open with (senseNames),
 * built once from every name's senses (about 13,500, in sense order), so a search only looks one up.
 * Skips entries marked as false readings.
 */
function nameSensesFor(name: string): readonly NameSense[] {
  if (!nameIndex) {
    nameIndex = new Map();
    const rows = dictionaryDb
      .prepare(
        `SELECT e.entry_key, e.title_orthography, e.part_of_speech, e.title_genitive,
                e.declension, e.gender, e.main_notes, g.definition AS gloss,
                s.depth, ${SENSE_HEAD} AS head
         FROM senses s
         JOIN entries e ON e.entry_key = s.entry_key
         LEFT JOIN curated_definitions g ON g.entry_key = e.entry_key AND g.rank = 1
         WHERE UNICODE(e.entry_key) BETWEEN 65 AND 90
           AND NOT EXISTS (
             SELECT 1 FROM entry_references r WHERE r.entry_key = s.entry_key AND r.relation = 'spurious'
           )
         ORDER BY s.sense_id`,
      )
      .all() as LexiconCandidateRow[];
    for (const { depth, head, ...row } of rows) {
      for (const { name: written, kind } of senseNames(head ?? "")) {
        const list = nameIndex.get(written);
        if (list) list.push({ row, depth, kind });
        else nameIndex.set(written, [{ row, depth, kind }]);
      }
    }
  }
  return nameIndex.get(name) ?? [];
}

/** The entry columns a match is built from. */
type EntryRow = Omit<GlossCandidateRow, "def_rank" | "definition">;

const functionWordEntry = dictionaryDb.prepare(`
  SELECT e.entry_key, e.title_orthography, e.part_of_speech, e.title_genitive,
         e.declension, e.gender, e.main_notes, g.definition AS gloss
  FROM entries e
  LEFT JOIN curated_definitions g ON g.entry_key = e.entry_key AND g.rank = 1
  WHERE e.entry_key = ?
`);

/** Entry keys the Latin sentence uses through an inflected form (illa → ille, quae → qui). */
function contextEntryKeys(referenceLatin: string | undefined): Set<string> {
  const keys = new Set<string>();
  for (const token of referenceLatin?.match(/[\p{L}]+/gu) ?? []) {
    for (const key of entriesWithForm(token)) keys.add(key);
  }
  return keys;
}

/**
 * The listed entries for an English function word, in the file's order, except that the ones the
 * Latin context sentence uses come first ("that" in "puella quae cantat" puts qui first).
 */
function functionWordMatches(
  keys: readonly string[],
  contextLatin: string | undefined,
  partsOfSpeech: ReadonlySet<PartOfSpeechFilter> | null,
  letterform: LatinLetterform,
): WordSuggestion[] {
  const contextLemmas = latinContextLemmas(contextLatin);
  const contextKeys = contextEntryKeys(contextLatin);
  const inContext = (key: string) => contextKeys.has(key) || contextLemmas.has(lemmaFromKey(key));
  const rows = keys
    .map((key) => functionWordEntry.get(key) as EntryRow | undefined)
    .filter((row): row is EntryRow => row !== undefined)
    .filter((row) => !partsOfSpeech || [...partOfSpeechFilterGroups(row)].some((group) => partsOfSpeech.has(group)));
  const ordered = [
    ...rows.filter((row) => inContext(row.entry_key)),
    ...rows.filter((row) => !inContext(row.entry_key)),
  ];
  return applyPrimaryGlosses(ordered.map((row) => toMatch(row, letterform)));
}

function toMatch(row: EntryRow, letterform: LatinLetterform): WordSuggestion {
  const partOfSpeech = row.part_of_speech?.trim() || null;
  const numbers = paradigmNumbers(row);
  const className = classifyPart(partOfSpeech);
  return {
    key: row.entry_key,
    headword: displayHeadword(row.entry_key, row.title_orthography, letterform),
    partOfSpeech: partOfSpeechLabel(row),
    class: className,
    gloss: row.gloss?.trim() || null,
    gender: row.gender?.trim() || null,
    declension: numbers.declension,
    conjugation: numbers.conjugation,
    properNameKind: properNameKind(row.entry_key, className),
    reference: entryReference(row.entry_key, letterform),
  };
}

function compareKeys(left: string, right: string): number {
  const folded = left.toLowerCase().localeCompare(right.toLowerCase());
  if (folded !== 0) return folded;
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

export type EnglishGlossSearchOptions = {
  letterform?: LatinLetterform;
  /** Boost entries whose lemma appears in the Latin reference sentence. */
  contextLatin?: string;
  limit?: number;
  /** Keep only entries in these part-of-speech groups (all when omitted or empty). */
  partsOfSpeech?: ReadonlySet<PartOfSpeechFilter>;
  /** Drop entries whose best match is a worse (higher) tier than this. */
  maxTier?: number;
  /**
   * Also search the opening of each Lewis & Short sense when the curated glosses find fewer than
   * `limit` entries (default true). Off for a query that is a Latin word (cave, amo):
   * the senses quote Latin, so it would find that word in the quotations. "with-curated" searches
   * them only when a curated gloss already holds the query, which shows it is an English word.
   */
  lexicon?: boolean | "with-curated";
};

export type EnglishGlossSearchResult = {
  phrase: string;
  stopword: boolean;
  /** Lowest (best) gloss tier among returned matches; null when there are no matches. */
  bestTier: number | null;
  /**
   * How far the matches show that the phrase is an English word (scythe, zone) and not only a name
   * (Venus, Mars): 2 when a curated gloss gives it as a meaning (listsMeaning), else the number of
   * entries whose Lewis & Short senses do, up to 2. One sense alone may be quoting Latin.
   */
  englishEvidence: number;
  matches: WordSuggestion[];
};

export function searchEnglishGlosses(
  rawQuery: string,
  options: EnglishGlossSearchOptions = {},
): EnglishGlossSearchResult {
  const letterform = options.letterform ?? DEFAULT_LATIN_LETTERFORM;
  const limit = options.limit ?? SUGGESTION_LIMIT;
  const phrase = englishPhrase(rawQuery);
  if (!phrase) return { phrase: "", stopword: false, bestTier: null, englishEvidence: 0, matches: [] };

  const functionWordKeys = englishFunctionWordKeys(phrase);
  if (functionWordKeys?.length === 0) {
    return { phrase, stopword: true, bestTier: null, englishEvidence: 2, matches: [] };
  }

  const partsOfSpeech = options.partsOfSpeech?.size ? options.partsOfSpeech : null;
  if (functionWordKeys) {
    const matches = functionWordMatches(functionWordKeys, options.contextLatin, partsOfSpeech, letterform).slice(
      0,
      limit,
    );
    const bestTier = matches.length > 0 ? GLOSS_TIER_EXACT : null;
    return { phrase, stopword: false, bestTier, englishEvidence: 2, matches };
  }

  const variants = englishQueryVariants(phrase);
  const rows = fetchGlossCandidates(variants).filter(
    (row) => !partsOfSpeech || [...partOfSpeechFilterGroups(row)].some((group) => partsOfSpeech.has(group)),
  );
  const contextLemmas = latinContextLemmas(options.contextLatin);

  const maxTier = options.maxTier ?? GLOSS_TIER_LEXICON;
  let glossed = false;
  const sensed = new Set<string>();

  const bestByKey = new Map<string, { score: GlossMatchScore; row: EntryRow }>();
  const keep = (row: EntryRow, score: GlossMatchScore) => {
    score.lemmaLength = lemmaFromKey(row.entry_key).length;
    score.inContext = contextLemmas.has(lemmaFromKey(row.entry_key));
    const existing = bestByKey.get(row.entry_key);
    if (!existing || compareGlossScores(score, existing.score) < 0) {
      bestByKey.set(row.entry_key, { score, row });
    }
  };

  for (const row of rows) {
    const tied = row.def_rank === 2 && secondGlossTiedWithFirst(row.entry_key);
    const score = scoreEnglishDefinition(phrase, variants, row.def_rank, row.definition, tied);
    if (!score) continue;
    keep(row, score);
    glossed ||= score.tier <= maxTier && listsMeaning(variants, row.definition);
  }

  const curated = [...bestByKey.values()].filter((item) => item.score.tier <= maxTier).length;
  const lexicon = options.lexicon === "with-curated" ? curated > 0 : options.lexicon !== false;
  if (lexicon && maxTier >= GLOSS_TIER_LEXICON && curated < limit) {
    for (const row of fetchLexiconCandidates(variants)) {
      if (partsOfSpeech && ![...partOfSpeechFilterGroups(row)].some((group) => partsOfSpeech.has(group))) continue;
      const score = scoreLexiconSense(variants, row.head, row.depth, Boolean(row.gloss?.trim()));
      if (!score) continue;
      keep(row, score);
      // A sense opens with a capital: "Cotton, cotton stuff".
      const head = row.head.charAt(0).toLowerCase() + row.head.slice(1);
      if (listsMeaning(variants, head)) sensed.add(row.entry_key);
    }
  }
  // Names whose sense opens with the English name: looked up, so on every search the lexicon may run.
  if (lexicon && maxTier >= GLOSS_TIER_LEADING) {
    for (const name of new Set(variants.map(foldEnglish))) {
      for (const { row, depth, kind } of nameSensesFor(name)) {
        if (partsOfSpeech && ![...partOfSpeechFilterGroups(row)].some((group) => partsOfSpeech.has(group))) continue;
        const score = scoreNameSense(name, kind, row.entry_key, depth);
        if (score) keep(row, score);
      }
    }
  }

  const ranked = [...bestByKey.entries()]
    .filter(([, item]) => item.score.tier <= maxTier)
    .sort((left, right) => {
      const byScore = compareGlossScores(left[1].score, right[1].score);
      if (byScore !== 0) return byScore;
      return compareKeys(left[0], right[0]);
    });

  const scored = ranked.slice(0, limit);
  const matches = applyPrimaryGlosses(scored.map(([, item]) => toMatch(item.row, letterform)));

  const bestTier =
    scored.length === 0
      ? null
      : scored.reduce((best, [, item]) => Math.min(best, item.score.tier), scored[0][1].score.tier);

  return { phrase, stopword: false, bestTier, englishEvidence: glossed ? 2 : Math.min(sensed.size, 2), matches };
}
