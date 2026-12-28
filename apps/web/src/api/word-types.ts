import type { EntryReference } from "../entry-reference.ts";
import type { WordOrigin } from "../word-origin.ts";

/** What the dictionary routes return, as the pages use it. */

export type WordClass = "noun" | "verb" | "adjective" | "other";

export type ProperNameKind = "proper_noun" | "proper_adjective";

export type WordMatch = {
  key: string;
  headword: string;
  partOfSpeech: string | null;
  class: WordClass;
  gloss: string | null;
  gender: string | null;
  declension: number | null;
  conjugation: number | null;
  properNameKind: ProperNameKind | null;
  /** Set for false readings and cross-reference entries; absent or null for ordinary words. */
  reference?: EntryReference | null;
};

export type WordSuggestions = {
  query: string;
  matches: WordMatch[];
};

export type SenseNode = {
  path: string;
  text: string;
  children: SenseNode[];
};

export type TableRow = { label: string; cells: string[] };

export type WordTable = {
  kind: "declension" | "conjugation";
  columns: string[];
  rows: TableRow[];
  /** Header cells spanning the columns after the first ("Indicative active" over six tenses). */
  groups: Array<{ label: string; span: number }>;
  /** Present imperative (amā, amāte): one row per tense, singular and plural columns; null when the verb has none. */
  imperative: WordImperative | null;
  /** Forms outside the person grid: infinitives, participles. */
  forms: Array<{ label: string; value: string }>;
  note: string | null;
};

export type WordImperative = {
  /** Header cells: the row-label column, then "you (sg.)" and "you (pl.)". */
  columns: string[];
  rows: TableRow[];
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

export type GovernedCase = "nominative" | "genitive" | "dative" | "accusative" | "ablative";

export type GovernmentUsage = "common" | "rare" | "poetic" | "ante-classical" | "post-classical";

export type GovernmentPattern = {
  cases: GovernedCase[];
  role: string;
  usage: GovernmentUsage | null;
};

/** A run of an example sentence; `case` is set on the words the verb governs. */
export type GovernmentExampleSegment = { text: string; case: GovernedCase | null };

export type GovernmentExample = {
  latin: string;
  english: string;
  segments: GovernmentExampleSegment[];
};

/** Cases a verb takes: curated textbook patterns, or constructions Lewis & Short names. */
export type VerbGovernment = {
  source: "curated" | "lewis_short";
  patterns: GovernmentPattern[];
  examples: GovernmentExample[];
  note: string | null;
};

/** A run of an example sentence; `marked` is set on the plural word. */
export type PluralExampleSegment = { text: string; marked: boolean };

export type PluralForm = {
  /** The plural form, e.g. castra. */
  plural: string;
  /** What the plural means, e.g. "a military camp". */
  meaning: string;
  example: { latin: string; english: string; segments: PluralExampleSegment[] } | null;
};

/** A noun whose plural has its own meaning (castrum, a fort; castra, a camp). */
export type PluralSenses = {
  singular: string | null;
  forms: PluralForm[];
  note: string | null;
};

export type NounPrincipalHighlight = {
  genitiveStem: string;
  genitiveEnding: string;
};

/** A word's other part of speech, for words Latin uses both ways (senex, vicinus). */
export type SecondaryPartOfSpeech = "noun" | "adjective";

export type SentencePair = { latin: string; english: string };

export type WordPage = {
  word: {
    key: string;
    headword: string;
    principal: string | null;
    principalHighlight: NounPrincipalHighlight | null;
    partOfSpeech: string | null;
    /** The word's other use (senex: noun, also adjective); null for most words. */
    alsoPartOfSpeech: SecondaryPartOfSpeech | null;
    class: WordClass;
    gender: string | null;
    declension: number | null;
    conjugation: number | null;
    gloss: string | null;
    properNameKind: ProperNameKind | null;
  };
  pronunciation: PronunciationGuide | null;
  table: WordTable | null;
  /** Comparative and superlative tables, shown under the positive for adjectives. */
  degrees: { comparative: WordTable | null; superlative: WordTable | null } | null;
  government: VerbGovernment | null;
  /** What the noun means in the plural, when that differs from the singular. */
  plural: PluralSenses | null;
  customDefinition: CustomDefinition[];
  customSentence: SentencePair | null;
  /** The article's opening line as printed, when the senses leave it out. */
  lewisShortHeader: string | null;
  lewisShort: SenseNode[];
  /** Set for false readings and cross-reference entries; null for ordinary words. */
  reference: EntryReference | null;
  /** Where the word comes from; null when no source says. */
  origin: WordOrigin | null;
};

/** A Latin phrase or quotation showing a definition in use; `english` is null for a bare list of forms. */
export type DefinitionExample = { latin: string; english: string | null };

/** A curated definition: plain English meaning, with its usage examples kept apart. */
export type CustomDefinition = { rank: number; text: string; examples: DefinitionExample[] };

export type CuratedLookupWord = {
  key: string;
  headword: string;
  definitions: Array<{ rank: number; text: string }>;
  /** Principal parts as on the word page ("rex, rēgis"); the noun genitive's stem is in principalHighlight. */
  principal: string | null;
  principalHighlight: NounPrincipalHighlight | null;
  partOfSpeech: string | null;
  /** The word's other use (senex: noun, also adjective); null for most words. */
  alsoPartOfSpeech: SecondaryPartOfSpeech | null;
  class: WordClass;
  gender: string | null;
  declension: number | null;
  conjugation: number | null;
  properNameKind: ProperNameKind | null;
};

export type CuratedLookup = {
  query: string;
  stopword: boolean;
  matches: WordMatch[];
  word: CuratedLookupWord | null;
};

export type ParadigmHit = {
  word: Pick<WordPage["word"], "key" | "headword" | "principal" | "class" | "gloss" | "declension" | "conjugation">;
  table: WordTable | null;
};
