import { dictionaryDb } from "./db.ts";
import { DEFAULT_LATIN_LETTERFORM, formatLatin, type LatinLetterform } from "./latin.ts";

/** A run of an example sentence; `marked` is set on the plural word. */
export type PluralExampleSegment = { text: string; marked: boolean };

export type PluralExample = {
  /** Plain sentence, without marks. */
  latin: string;
  english: string;
  segments: PluralExampleSegment[];
};

export type PluralForm = {
  /** The plural form, e.g. castra. */
  plural: string;
  /** What the plural means, e.g. "a military camp". */
  meaning: string;
  example: PluralExample | null;
};

/** A noun whose plural has its own meaning (castrum, a fort; castra, a camp). */
export type PluralSenses = {
  /** What the singular means, for contrast. */
  singular: string | null;
  /** Usually one form; locus has two (loca, places; loci, passages). */
  forms: PluralForm[];
  note: string | null;
};

type PluralRow = {
  rank: number;
  plural: string;
  singular: string | null;
  meaning: string;
  latin: string | null;
  english: string | null;
  note: string | null;
};

const pluralSensesByKey = dictionaryDb.prepare(`
  SELECT rank, plural, singular, meaning, latin, english, note
  FROM curated_plural_senses
  WHERE entry_key = ?
  ORDER BY rank
`);

/** `[castra]` marks the plural word in an example. */
const PLURAL_MARK = /\[([^\]]+)\]/g;

/** Split `Milites [castra] posuerunt.` into plain and marked runs. */
export function parsePluralExample(marked: string, letterform: LatinLetterform): PluralExampleSegment[] {
  const segments: PluralExampleSegment[] = [];
  let last = 0;
  for (const match of marked.matchAll(PLURAL_MARK)) {
    const index = match.index ?? 0;
    if (index > last) segments.push({ text: formatLatin(marked.slice(last, index), letterform), marked: false });
    segments.push({ text: formatLatin(match[1] ?? "", letterform), marked: true });
    last = index + match[0].length;
  }
  if (last < marked.length) segments.push({ text: formatLatin(marked.slice(last), letterform), marked: false });
  return segments;
}

export function loadPluralSenses(
  entryKey: string,
  letterform: LatinLetterform = DEFAULT_LATIN_LETTERFORM,
): PluralSenses | null {
  const rows = pluralSensesByKey.all(entryKey) as PluralRow[];
  const first = rows[0];
  if (!first) return null;
  return {
    singular: blankToNull(first.singular),
    forms: rows.map((row) => {
      const latin = blankToNull(row.latin);
      const english = blankToNull(row.english);
      const segments = latin && english ? parsePluralExample(latin, letterform) : null;
      return {
        plural: formatLatin(row.plural, letterform),
        meaning: row.meaning,
        example: segments && english
          ? { latin: segments.map((segment) => segment.text).join(""), english, segments }
          : null,
      };
    }),
    note: blankToNull(first.note),
  };
}

function blankToNull(value: string | null): string | null {
  return value != null && value.trim() ? value : null;
}
