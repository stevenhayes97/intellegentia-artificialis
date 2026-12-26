import { dictionaryDb } from "./db.ts";
import {
  DEFAULT_LATIN_LETTERFORM,
  displayHeadword,
  formatLatin,
  ijKeyVariants,
  normalizeSearch,
  type LatinLetterform,
} from "./latin.ts";
import { adjectiveDegreeTables } from "./adjective-degrees.ts";
import { irregularVerb } from "./irregular-verbs.ts";
import { irregularNounTable } from "./irregular-nouns.ts";
import { lewisShortHeader } from "./lewis-short-header.ts";
import { withLocative } from "./locative.ts";
import { pronounParadigm } from "./pronouns.ts";
import { isAttestedDegreeForm } from "./degree-attestation.ts";
import { displayMarkedParadigmTable, formatParadigmTable } from "./marked-latin.ts";
import { paradigmTableFromEntry } from "./paradigm-lookup.ts";
import { partOfSpeechLabel } from "./part-of-speech.ts";
import { secondaryPartOfSpeech, type SecondaryPartOfSpeech } from "./secondary-part-of-speech.ts";
import { properNameKind, type ProperNameKind } from "./proper-name.ts";
import {
  conjugationTable,
  declensionTable,
  adjectivePrincipalClause,
  parseVerbHeader,
  tableClass,
  type ParadigmTable,
  type WordClass,
} from "./paradigm.ts";
import { curatedVerbGovernment, lewisShortVerbGovernment, type VerbGovernment } from "./verb-government.ts";
import { formatNounPrincipal, type NounPrincipalHighlight } from "./noun-principal.ts";
import { loadPluralSenses, type PluralSenses } from "./plural-senses.ts";
import { entryReference, type EntryReference } from "./entry-reference.ts";
import { wordOrigin, type WordOrigin } from "./word-origin.ts";

export type SenseNode = {
  path: string;
  text: string;
  children: SenseNode[];
};

export type PronunciationGuide = {
  headword: string;
  syllables: string;
  syllableCount: number;
  stressSyllable: number | null;
  ipa: string;
  simplified: string;
  stressCertain: boolean;
  source: "title_orthography" | "main_notes" | "entry_key" | "gaffiot";
};

export type WordDetail = {
  ok: true;
  word: {
    key: string;
    headword: string;
    principal: string | null;
    /** Genitive principal part split for display (noun stem bold, case ending plain). */
    principalHighlight: NounPrincipalHighlight | null;
    partOfSpeech: string | null;
    /** The word's other use, for words Latin uses both ways (senex: noun, also adjective). */
    alsoPartOfSpeech: SecondaryPartOfSpeech | null;
    class: WordClass;
    gender: string | null;
    declension: number | null;
    conjugation: number | null;
    gloss: string | null;
    properNameKind: ProperNameKind | null;
  };
  pronunciation: PronunciationGuide | null;
  table: ParadigmTable | null;
  /** Attested comparative and superlative tables for adjectives; each is null when the dictionary shows none. */
  degrees: { comparative: ParadigmTable | null; superlative: ParadigmTable | null } | null;
  /** Cases the verb takes (e.g. pareo + dative); null for non-verbs and unknown verbs. */
  government: VerbGovernment | null;
  /** What the noun means in the plural, when that differs from the singular (castra, a camp); null otherwise. */
  plural: PluralSenses | null;
  customDefinition: CustomDefinition[];
  customSentence: { latin: string; english: string } | null;
  /** The article's opening line as printed (forms, etymology, labels), when the senses leave it out; null otherwise. */
  lewisShortHeader: string | null;
  lewisShort: SenseNode[];
  /** Set when the entry is a false reading or only points to another entry; null for ordinary words. */
  reference: EntryReference | null;
  /** Where the word comes from; null when no source says. */
  origin: WordOrigin | null;
};

/** A Latin phrase or quotation showing a definition in use; `english` is null for a bare list of forms. */
export type DefinitionExample = { latin: string; english: string | null };

/** A curated definition: plain English meaning, with its usage examples kept apart. */
export type CustomDefinition = { rank: number; text: string; examples: DefinitionExample[] };

type EntryRow = {
  entry_key: string;
  part_of_speech: string | null;
  title_orthography: string | null;
  title_genitive: string | null;
  declension: number | null;
  gender: string | null;
  main_notes: string | null;
};

const entryByKey = dictionaryDb.prepare(`
  SELECT entry_key, part_of_speech, title_orthography, title_genitive,
         declension, gender, main_notes
  FROM entries
  WHERE entry_key = ?
`);

const keysByFold = dictionaryDb.prepare(`
  SELECT entry_key
  FROM entries
  WHERE entry_key = ? COLLATE NOCASE
`);

const definitionsByKey = dictionaryDb.prepare(`
  SELECT rank, definition
  FROM curated_definitions
  WHERE entry_key = ?
  ORDER BY rank
`);

const definitionExamplesByKey = dictionaryDb.prepare(`
  SELECT rank, latin, english
  FROM curated_definition_examples
  WHERE entry_key = ?
  ORDER BY rank, position
`);

const sentenceByKey = dictionaryDb.prepare(`
  SELECT latin, english
  FROM curated_sentences
  WHERE entry_key = ?
`);

const sensesByKey = dictionaryDb.prepare(`
  SELECT sense_id, parent_sense_id, path, sense_text
  FROM senses
  WHERE entry_key = ?
  ORDER BY sort_key
`);

const pronunciationByKey = dictionaryDb.prepare(`
  SELECT headword, syllables, syllable_count, stress_syllable, academic, simplified,
         stress_certain, source
  FROM pronunciations
  WHERE entry_key = ?
`);

function adjectiveDegrees(
  entry: EntryRow,
  className: WordClass,
  orthography: string | null,
  letterform: LatinLetterform,
): WordDetail["degrees"] {
  if (className !== "adjective") return null;
  const degrees = adjectiveDegreeTables(
    {
      declension: asInt(entry.declension),
      orthography,
      genitive: entry.title_genitive,
      mainNotes: entry.main_notes,
      key: entry.entry_key,
    },
    { isAttested: isAttestedDegreeForm },
  );
  if (!degrees) return null;
  return {
    comparative: degrees.comparative && formatParadigmTable(degrees.comparative, letterform),
    superlative: degrees.superlative && formatParadigmTable(degrees.superlative, letterform),
  };
}

/** Word class and unformatted paradigm for an entry: the same table the word page shows. */
function entryParadigm(entry: EntryRow) {
  const listedClass = tableClass(entry.part_of_speech, entry.main_notes, entry.entry_key, asInt(entry.declension));
  // Irregular verbs are named by entry key; the converter filed some under another label (possum: "P. a.").
  const irregular = irregularVerb(entry.entry_key, { isVerb: listedClass === "verb" });
  const pronoun = irregular
    ? null
    : pronounParadigm({
        key: entry.entry_key,
        orthography: entry.title_orthography,
        genitive: entry.title_genitive,
        mainNotes: entry.main_notes,
      });
  // Pronouns and numerals are not nouns, verbs or adjectives, whatever label the dictionary gave them.
  const className: WordClass = irregular ? "verb" : pronoun ? "other" : listedClass;
  const orthography = blankToNull(entry.title_orthography);
  const genitive = blankToNull(entry.title_genitive);
  const header = className === "verb" ? parseVerbHeader(entry.main_notes, entry.entry_key) : null;
  // Hand-marked tables (irregular verbs, pronouns, numerals) are shipped as written, not run through macron marking.
  const curated: ParadigmTable | null =
    irregular?.table ?? pronoun?.table ?? (className === "noun" ? irregularNounTable(entry.entry_key) : null);
  let table =
    className === "verb"
      ? conjugationTable(header)
      : declensionTable({
          className,
          declension: asInt(entry.declension),
          gender: blankToNull(entry.gender),
          orthography,
          genitive,
          mainNotes: entry.main_notes,
          key: entry.entry_key,
        });
  if (!table && className === "noun") {
    table = paradigmTableFromEntry(entry);
  }
  return { className, irregular, pronoun, orthography, genitive, header, curated, table };
}

const allEntries = dictionaryDb.prepare(`
  SELECT entry_key, part_of_speech, title_orthography, title_genitive,
         declension, gender, main_notes
  FROM entries
`);

/**
 * Every entry with the unformatted tables its word page shows (paradigm, then adjective
 * comparative and superlative). Used to build the inflected-form search index. `irregular`
 * marks the hand-written tables of sum, eo, fero, nolo, fio and their compounds.
 */
export function* allEntryTables(): Generator<{ key: string; tables: ParadigmTable[]; irregular: boolean }> {
  for (const entry of allEntries.iterate() as Iterable<EntryRow>) {
    const { className, orthography, curated, irregular, table } = entryParadigm(entry);
    const tables: ParadigmTable[] = [];
    const main = curated ?? table;
    if (main) tables.push(main);
    if (className === "adjective") {
      const degrees = adjectiveDegreeTables(
        {
          declension: asInt(entry.declension),
          orthography,
          genitive: entry.title_genitive,
          mainNotes: entry.main_notes,
          key: entry.entry_key,
        },
        { isAttested: isAttestedDegreeForm },
      );
      if (degrees?.comparative) tables.push(degrees.comparative);
      if (degrees?.superlative) tables.push(degrees.superlative);
    }
    if (tables.length) yield { key: entry.entry_key, tables, irregular: Boolean(irregular) };
  }
}

type EntryParadigm = ReturnType<typeof entryParadigm>;

/** The word page's summary (headword, principal parts, part of speech, gender, declension or conjugation). */
function wordSummary(
  entry: EntryRow,
  paradigm: EntryParadigm,
  gloss: string | null,
  letterform: LatinLetterform,
): WordDetail["word"] {
  const { className, irregular, pronoun, orthography, genitive, header, curated } = paradigm;
  const nounPrincipal =
    className === "noun" && orthography && genitive
      ? formatNounPrincipal(orthography, genitive, asInt(entry.declension), blankToNull(entry.gender), letterform)
      : null;
  const principalRaw =
    className === "adjective" && orthography && genitive
      ? `${orthography}, ${genitive}`
      : irregular
        ? irregular.principal
        : className === "verb" && header
          ? header.clause
          : className === "adjective"
            ? adjectivePrincipalClause(entry.main_notes, entry.entry_key, asInt(entry.declension))
            : className === "noun" && curated
              ? tablePrincipal(curated)
              : null;
  const principal = nounPrincipal?.principal ?? (principalRaw ? formatLatin(principalRaw, letterform) : null);

  return {
    key: entry.entry_key,
    headword: displayHeadword(entry.entry_key, orthography, letterform),
    principal,
    principalHighlight: nounPrincipal?.highlight ?? null,
    partOfSpeech: irregular
      ? "verb"
      : (pronoun?.partOfSpeech ?? (className === "verb" ? "verb" : partOfSpeechLabel(entry))),
    alsoPartOfSpeech: irregular || pronoun ? null : secondaryPartOfSpeech(entry.entry_key),
    class: className,
    gender: blankToNull(entry.gender),
    declension: asInt(entry.declension),
    conjugation: header?.conjugation ?? null,
    gloss,
    properNameKind: properNameKind(entry.entry_key, className),
  };
}

/**
 * The word page's summary alone, without tables, senses or pronunciation (the Sentences word
 * lookup shows it under the headword). Null when the key is not an entry.
 */
export function loadWordSummary(
  rawKey: string,
  letterform: LatinLetterform = DEFAULT_LATIN_LETTERFORM,
): WordDetail["word"] | null {
  const entry = findEntry(rawKey.trim());
  if (!entry) return null;
  const gloss =
    (definitionsByKey.all(entry.entry_key) as Array<{ rank: number; definition: string }>).find(
      (item) => item.rank === 1,
    )?.definition ?? null;
  return wordSummary(entry, entryParadigm(entry), gloss, letterform);
}

export function loadWord(rawKey: string, letterform: LatinLetterform = DEFAULT_LATIN_LETTERFORM): WordDetail | null {
  const entry = findEntry(rawKey.trim());
  if (!entry) return null;

  const paradigm = entryParadigm(entry);
  const { className, orthography, genitive, curated, table } = paradigm;
  const definitions = definitionsByKey.all(entry.entry_key) as Array<{ rank: number; definition: string }>;
  const examples = definitionExamplesByKey.all(entry.entry_key) as Array<{
    rank: number;
    latin: string;
    english: string | null;
  }>;
  const sentence = sentenceByKey.get(entry.entry_key) as { latin: string; english: string } | undefined;
  const gloss = definitions.find((item) => item.rank === 1)?.definition ?? null;
  const senseRows = sensesByKey.all(entry.entry_key) as SenseRow[];
  const government =
    curatedVerbGovernment(entry.entry_key, letterform) ??
    (className === "verb" ? lewisShortVerbGovernment(senseRows.map((row) => row.sense_text)) : null);

  const formatted = curated
    ? formatParadigmTable(curated, letterform)
    : displayMarkedParadigmTable(
        table,
        {
          className,
          orthography,
          genitive,
          gender: blankToNull(entry.gender),
          declension: asInt(entry.declension),
          mainNotes: entry.main_notes,
          key: entry.entry_key,
        },
        letterform,
      );
  // Added after macron marking so the locative reuses the marked genitive, dative or ablative cell.
  const shipped = className === "noun" ? withLocative(formatted, entry.entry_key) : formatted;

  return {
    ok: true,
    word: wordSummary(entry, paradigm, gloss, letterform),
    pronunciation: loadPronunciation(entry.entry_key, letterform),
    table: shipped,
    degrees: adjectiveDegrees(entry, className, orthography, letterform),
    government,
    plural: loadPluralSenses(entry.entry_key, letterform),
    customDefinition: definitions.map((item) => ({
      rank: item.rank,
      text: item.definition,
      examples: examples
        .filter((example) => example.rank === item.rank)
        .map((example) => ({ latin: formatLatin(example.latin, letterform), english: example.english })),
    })),
    customSentence: sentence ? { latin: formatLatin(sentence.latin, letterform), english: sentence.english } : null,
    lewisShortHeader: lewisShortHeader(entry.entry_key),
    lewisShort: senseTree(senseRows),
    reference: entryReference(entry.entry_key, letterform),
    origin: wordOrigin(entry.entry_key, letterform),
  };
}

/**
 * "Iūppiter, Iovis" from a hand-marked noun table, for nouns whose genitive is not built
 * from the nominative, so the headword fields cannot give the principal parts.
 */
function tablePrincipal(table: ParadigmTable): string | null {
  const cell = (label: string) => table.rows.find((row) => row.label === label)?.cells[0]?.trim() ?? "";
  const nominative = cell("Nominative");
  const genitive = cell("Genitive");
  return nominative && genitive ? `${nominative}, ${genitive}` : null;
}

type PronunciationRow = {
  headword: string;
  syllables: string;
  syllable_count: number;
  stress_syllable: number | null;
  academic: string;
  simplified: string;
  stress_certain: number;
  source: string;
};

function loadPronunciation(
  entryKey: string,
  letterform: LatinLetterform = DEFAULT_LATIN_LETTERFORM,
): PronunciationGuide | null {
  const row = pronunciationByKey.get(entryKey) as PronunciationRow | undefined;
  if (!row) return null;
  const source = row.source;
  if (source !== "title_orthography" && source !== "main_notes" && source !== "entry_key" && source !== "gaffiot") {
    return null;
  }
  return {
    headword: formatLatin(row.headword, letterform),
    syllables: formatLatin(row.syllables, letterform),
    syllableCount: row.syllable_count,
    stressSyllable: asInt(row.stress_syllable),
    ipa: row.academic,
    simplified: row.simplified,
    stressCertain: row.stress_certain === 1,
    source,
  };
}

function findEntry(key: string): EntryRow | null {
  if (!key) return null;
  const exact = entryByKey.get(key) as EntryRow | undefined;
  if (exact) return exact;

  for (const variant of ijKeyVariants(normalizeSearch(key))) {
    const alternate = entryByKey.get(variant) as EntryRow | undefined;
    if (alternate) return alternate;
  }

  const folded = keysByFold.all(key) as Array<{ entry_key: string }>;
  if (folded.length !== 1) return null;
  return (entryByKey.get(folded[0].entry_key) as EntryRow | undefined) ?? null;
}

type SenseRow = {
  sense_id: number;
  parent_sense_id: number | null;
  path: string;
  sense_text: string | null;
};

type LinkedSense = SenseNode & { id: number; parent: number | null };

function senseTree(rows: SenseRow[]): SenseNode[] {
  const nodes = new Map<number, LinkedSense>();
  for (const row of rows) {
    nodes.set(row.sense_id, {
      id: row.sense_id,
      parent: row.parent_sense_id,
      path: row.path,
      text: row.sense_text ?? "",
      children: [],
    });
  }

  const roots: LinkedSense[] = [];
  for (const row of rows) {
    const node = nodes.get(row.sense_id);
    if (!node) continue;
    const parent = node.parent == null ? undefined : nodes.get(node.parent);
    if (parent) parent.children.push(node);
    else roots.push(node);
  }

  return prune(roots);
}

function prune(nodes: LinkedSense[]): SenseNode[] {
  const kept: SenseNode[] = [];
  for (const node of nodes) {
    const children = prune(node.children as LinkedSense[]);
    if (!node.text.trim()) {
      kept.push(...children);
      continue;
    }
    kept.push({ path: node.path, text: node.text, children });
  }
  return kept;
}

function blankToNull(value: string | null): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed || null;
}

function asInt(value: number | null): number | null {
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}
