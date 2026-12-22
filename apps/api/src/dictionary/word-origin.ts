import { dictionaryDb } from "./db.ts";
import { DEFAULT_LATIN_LETTERFORM, formatLatin, type LatinLetterform } from "./latin.ts";

/**
 * How a word came into Latin (db-fixes/0063 builds the table):
 * - `borrowed`: taken from another language
 * - `greek_name`: a proper name, given with its Greek form
 * - `formed`: built from other Latin words
 * - `inherited`: part of Latin's own stock, never borrowed
 * - `unknown`: no accepted explanation
 */
export type OriginRelation = "borrowed" | "greek_name" | "formed" | "inherited" | "unknown";

export type OriginRoot = {
  /** The Latin word as printed. */
  form: string;
  /** Its entry key; null when several entries share the spelling (link a search instead). */
  key: string | null;
  gloss: string | null;
};

export type WordOrigin = {
  /** Null when only Lewis & Short's own wording is available. */
  relation: OriginRelation | null;
  language: string | null;
  /** The word in the source language, and what it means there. */
  form: string | null;
  meaning: string | null;
  certainty: "probable" | "possible" | null;
  /** The language that passed the word on to Latin (Hebrew, via Greek). */
  via: string | null;
  viaForm: string | null;
  roots: OriginRoot[];
  note: string | null;
  /** References a reviewed origin was checked against; null when it comes from Lewis & Short alone. */
  sources: string | null;
  /** Lewis & Short's own etymology, as printed. */
  lewisShort: string | null;
};

type OriginRow = {
  relation: OriginRelation | null;
  language: string | null;
  form: string | null;
  meaning: string | null;
  certainty: "probable" | "possible" | null;
  via: string | null;
  via_form: string | null;
  roots: string | null;
  note: string | null;
  sources: string | null;
  lewis_short: string | null;
};

const originByKey = dictionaryDb.prepare(`
  SELECT relation, language, form, meaning, certainty, via, via_form, roots, note, sources, lewis_short
  FROM word_origins
  WHERE entry_key = ?
`);

const firstGloss = dictionaryDb.prepare(`
  SELECT definition FROM curated_definitions WHERE entry_key = ? ORDER BY rank LIMIT 1
`);

/** Where the word comes from, or null when neither Lewis & Short nor a review says. */
export function wordOrigin(
  entryKey: string,
  letterform: LatinLetterform = DEFAULT_LATIN_LETTERFORM,
): WordOrigin | null {
  const row = originByKey.get(entryKey) as OriginRow | undefined;
  if (!row) return null;
  return {
    relation: row.relation,
    language: row.language,
    form: row.form,
    meaning: row.meaning,
    certainty: row.certainty,
    via: row.via,
    viaForm: row.via_form,
    // Stored as "ob>ob|caput>caput": printed form, then entry key when one entry matches.
    roots: (row.roots ? row.roots.split("|") : []).map((root) => {
      const [form = "", key = null] = root.split(">");
      const gloss = key ? (firstGloss.get(key) as { definition: string } | undefined) : undefined;
      return { form: formatLatin(form, letterform), key, gloss: gloss?.definition ?? null };
    }),
    // English prose with Latin in it: the letterform is not applied, or "object" would lose its j.
    note: row.note,
    sources: row.sources,
    lewisShort: row.lewis_short,
  };
}
