import { readEntryReference } from "../entry-reference.ts";
import { isRecord, nonBlankOrNull, numberOrNull, oneOf, readItems, stringItems, stringOrNull } from "../json.ts";
import { readWordOrigin } from "../word-origin.ts";
import type {
  CuratedLookup,
  CuratedLookupWord,
  CustomDefinition,
  DefinitionExample,
  GovernedCase,
  GovernmentExample,
  GovernmentExampleSegment,
  GovernmentPattern,
  GovernmentUsage,
  NounPrincipalHighlight,
  ParadigmHit,
  PluralExampleSegment,
  PluralForm,
  PluralSenses,
  PronunciationGuide,
  ProperNameKind,
  SecondaryPartOfSpeech,
  SenseNode,
  SentencePair,
  TableRow,
  VerbGovernment,
  WordClass,
  WordImperative,
  WordMatch,
  WordPage,
  WordSuggestions,
  WordTable,
} from "./word-types.ts";

/** Checks what the dictionary routes return. A reader gives null when a required field is missing. */

const WORD_CLASSES = new Set<WordClass>(["noun", "verb", "adjective", "other"]);
const PROPER_NAME_KINDS = new Set<ProperNameKind>(["proper_noun", "proper_adjective"]);
const SECONDARY_PARTS_OF_SPEECH = new Set<SecondaryPartOfSpeech>(["noun", "adjective"]);
const PRONUNCIATION_SOURCES = new Set<PronunciationGuide["source"]>([
  "title_orthography",
  "main_notes",
  "entry_key",
  "gaffiot",
]);
const GOVERNED_CASES = new Set<GovernedCase>(["nominative", "genitive", "dative", "accusative", "ablative"]);
const GOVERNMENT_USAGES = new Set<GovernmentUsage>(["common", "rare", "poetic", "ante-classical", "post-classical"]);

/** The headword fields that every kind of dictionary answer has. */
function readHeadword(value: Record<string, unknown>) {
  const wordClass = oneOf(WORD_CLASSES, value.class);
  if (typeof value.key !== "string" || typeof value.headword !== "string" || !wordClass) return null;
  return {
    key: value.key,
    headword: value.headword,
    class: wordClass,
    gloss: stringOrNull(value.gloss),
    declension: numberOrNull(value.declension),
    conjugation: numberOrNull(value.conjugation),
  };
}

export function readSuggestions(data: unknown): WordSuggestions | null {
  if (!isRecord(data) || !Array.isArray(data.matches)) return null;
  return { query: stringOrNull(data.query) ?? "", matches: readItems(data.matches, readMatch) };
}

function readMatch(value: unknown): WordMatch | null {
  const headword = isRecord(value) ? readHeadword(value) : null;
  if (!isRecord(value) || !headword) return null;
  return {
    ...headword,
    partOfSpeech: stringOrNull(value.partOfSpeech),
    gender: stringOrNull(value.gender),
    properNameKind: oneOf(PROPER_NAME_KINDS, value.properNameKind),
    reference: readEntryReference(value.reference),
  };
}

export function readWordPage(value: unknown): WordPage | null {
  if (!isRecord(value) || !isRecord(value.word)) return null;
  const word = value.word;
  const headword = readHeadword(word);
  if (!headword) return null;
  return {
    word: {
      ...headword,
      principal: stringOrNull(word.principal),
      principalHighlight: readPrincipalHighlight(word.principalHighlight),
      partOfSpeech: stringOrNull(word.partOfSpeech),
      alsoPartOfSpeech: oneOf(SECONDARY_PARTS_OF_SPEECH, word.alsoPartOfSpeech),
      gender: stringOrNull(word.gender),
      properNameKind: oneOf(PROPER_NAME_KINDS, word.properNameKind),
    },
    pronunciation: readPronunciation(value.pronunciation),
    table: readTable(value.table),
    degrees: readDegrees(value.degrees),
    government: readGovernment(value.government),
    plural: readPluralSenses(value.plural),
    customDefinition: readDefinitions(value.customDefinition),
    customSentence: readSentencePair(value.customSentence),
    lewisShortHeader: stringOrNull(value.lewisShortHeader),
    lewisShort: readItems(value.lewisShort, readSense),
    reference: readEntryReference(value.reference),
    origin: readWordOrigin(value.origin),
  };
}

export function readParadigm(value: unknown): ParadigmHit | null {
  if (!isRecord(value) || value.ok !== true || !isRecord(value.word)) return null;
  const headword = readHeadword(value.word);
  if (!headword) return null;
  return {
    word: { ...headword, principal: stringOrNull(value.word.principal) },
    table: readTable(value.table),
  };
}

export function readCuratedLookup(data: unknown): CuratedLookup | null {
  if (!isRecord(data) || data.ok !== true) return null;
  const word = data.word === null ? null : readCuratedLookupWord(data.word);
  if (data.word !== null && !word) return null;
  return {
    query: stringOrNull(data.query) ?? "",
    stopword: data.stopword === true,
    matches: readItems(data.matches, readMatch),
    // An entry with no curated gloss has nothing to show here.
    word: word?.definitions.length ? word : null,
  };
}

function readCuratedLookupWord(value: unknown): CuratedLookupWord | null {
  if (!isRecord(value) || typeof value.key !== "string" || typeof value.headword !== "string") return null;
  return {
    key: value.key,
    headword: value.headword,
    definitions: readItems(value.definitions, readCuratedGloss),
    principal: nonBlankOrNull(value.principal),
    principalHighlight: readPrincipalHighlight(value.principalHighlight),
    partOfSpeech: stringOrNull(value.partOfSpeech),
    alsoPartOfSpeech: oneOf(SECONDARY_PARTS_OF_SPEECH, value.alsoPartOfSpeech),
    class: oneOf(WORD_CLASSES, value.class) ?? "other",
    gender: stringOrNull(value.gender),
    declension: numberOrNull(value.declension),
    conjugation: numberOrNull(value.conjugation),
    properNameKind: oneOf(PROPER_NAME_KINDS, value.properNameKind),
  };
}

function readCuratedGloss(value: unknown): CuratedLookupWord["definitions"][number] | null {
  if (!isRecord(value) || typeof value.rank !== "number" || typeof value.text !== "string") return null;
  const text = value.text.trim();
  return text ? { rank: value.rank, text } : null;
}

function readPrincipalHighlight(value: unknown): NounPrincipalHighlight | null {
  if (!isRecord(value)) return null;
  if (typeof value.genitiveStem !== "string" || typeof value.genitiveEnding !== "string") return null;
  return { genitiveStem: value.genitiveStem, genitiveEnding: value.genitiveEnding };
}

function readDegrees(value: unknown): WordPage["degrees"] {
  if (!isRecord(value)) return null;
  const comparative = readTable(value.comparative);
  const superlative = readTable(value.superlative);
  return comparative || superlative ? { comparative, superlative } : null;
}

function readPronunciation(value: unknown): PronunciationGuide | null {
  if (!isRecord(value)) return null;
  const { headword, syllables, syllableCount, ipa, simplified, stressCertain } = value;
  const source = oneOf(PRONUNCIATION_SOURCES, value.source);
  if (
    typeof headword !== "string" ||
    typeof syllables !== "string" ||
    typeof syllableCount !== "number" ||
    typeof ipa !== "string" ||
    typeof simplified !== "string" ||
    typeof stressCertain !== "boolean" ||
    !source
  ) {
    return null;
  }
  const stressSyllable = numberOrNull(value.stressSyllable);
  return { headword, syllables, syllableCount, stressSyllable, ipa, simplified, stressCertain, source };
}

export function readGovernment(value: unknown): VerbGovernment | null {
  if (!isRecord(value) || (value.source !== "curated" && value.source !== "lewis_short")) return null;
  if (!Array.isArray(value.patterns)) return null;
  const patterns = readItems(value.patterns, readGovernmentPattern);
  const note = nonBlankOrNull(value.note);
  // A curated intransitive verb has no case pattern, only a note on what follows it instead.
  if (patterns.length === 0 && !(value.source === "curated" && note)) return null;
  return { source: value.source, patterns, examples: readItems(value.examples, readGovernmentExample), note };
}

function readGovernmentPattern(value: unknown): GovernmentPattern | null {
  if (!isRecord(value)) return null;
  const cases = readItems(value.cases, (item) => oneOf(GOVERNED_CASES, item));
  if (cases.length === 0) return null;
  return { cases, role: stringOrNull(value.role) ?? "", usage: oneOf(GOVERNMENT_USAGES, value.usage) };
}

function readGovernmentExample(value: unknown): GovernmentExample | null {
  const pair = readSentencePair(value);
  if (!pair || !isRecord(value)) return null;
  const segments = readItems(value.segments, (segment): GovernmentExampleSegment | null =>
    isRecord(segment) && typeof segment.text === "string"
      ? { text: segment.text, case: oneOf(GOVERNED_CASES, segment.case) }
      : null,
  );
  return { ...pair, segments: segments.length > 0 ? segments : [{ text: pair.latin, case: null }] };
}

export function readPluralSenses(value: unknown): PluralSenses | null {
  if (!isRecord(value)) return null;
  const forms = readItems(value.forms, readPluralForm);
  if (forms.length === 0) return null;
  return { singular: nonBlankOrNull(value.singular), forms, note: nonBlankOrNull(value.note) };
}

function readPluralForm(value: unknown): PluralForm | null {
  if (!isRecord(value) || typeof value.plural !== "string" || typeof value.meaning !== "string") return null;
  return { plural: value.plural, meaning: value.meaning, example: readPluralExample(value.example) };
}

function readPluralExample(value: unknown): PluralForm["example"] {
  const pair = readSentencePair(value);
  if (!pair || !isRecord(value)) return null;
  const segments = readItems(value.segments, (segment): PluralExampleSegment | null =>
    isRecord(segment) && typeof segment.text === "string"
      ? { text: segment.text, marked: segment.marked === true }
      : null,
  );
  return { ...pair, segments: segments.length > 0 ? segments : [{ text: pair.latin, marked: false }] };
}

export function readTable(value: unknown): WordTable | null {
  if (!isRecord(value) || (value.kind !== "declension" && value.kind !== "conjugation")) return null;
  if (!Array.isArray(value.columns) || !Array.isArray(value.rows)) return null;
  const columns = stringItems(value.columns);
  const groups = readItems(value.groups, readColumnGroup);
  const spanned = groups.reduce((total, group) => total + group.span, 0);
  return {
    kind: value.kind,
    columns,
    rows: readItems(value.rows, readRow),
    // Groups that do not cover the columns after the first would misalign the header.
    groups: spanned === columns.length - 1 ? groups : [],
    imperative: readImperative(value.imperative),
    forms: readItems(value.forms, readForm),
    note: nonBlankOrNull(value.note),
  };
}

function readRow(value: unknown): TableRow | null {
  if (!isRecord(value) || typeof value.label !== "string" || !Array.isArray(value.cells)) return null;
  return { label: value.label, cells: stringItems(value.cells) };
}

function readColumnGroup(value: unknown): WordTable["groups"][number] | null {
  if (!isRecord(value) || typeof value.label !== "string") return null;
  return typeof value.span === "number" && value.span > 0 ? { label: value.label, span: value.span } : null;
}

function readForm(value: unknown): WordTable["forms"][number] | null {
  if (!isRecord(value) || typeof value.label !== "string" || typeof value.value !== "string") return null;
  return { label: value.label, value: value.value };
}

function readImperative(value: unknown): WordImperative | null {
  if (!isRecord(value)) return null;
  const columns = stringItems(value.columns);
  // Every row needs a cell under each header after the first, or the table would misalign.
  const rows = readItems(value.rows, readRow).filter((row) => row.cells.length === columns.length - 1);
  return columns.length > 1 && rows.length > 0 ? { columns, rows } : null;
}

export function readDefinitions(value: unknown): CustomDefinition[] {
  return readItems(value, (item) => {
    if (!isRecord(item) || typeof item.rank !== "number" || typeof item.text !== "string") return null;
    return { rank: item.rank, text: item.text, examples: readItems(item.examples, readDefinitionExample) };
  });
}

function readDefinitionExample(value: unknown): DefinitionExample | null {
  if (!isRecord(value) || typeof value.latin !== "string") return null;
  return { latin: value.latin, english: stringOrNull(value.english) };
}

function readSentencePair(value: unknown): SentencePair | null {
  if (!isRecord(value) || typeof value.latin !== "string" || typeof value.english !== "string") return null;
  return { latin: value.latin, english: value.english };
}

function readSense(value: unknown): SenseNode | null {
  if (!isRecord(value) || typeof value.path !== "string" || typeof value.text !== "string") return null;
  return { path: value.path, text: value.text, children: readItems(value.children, readSense) };
}
