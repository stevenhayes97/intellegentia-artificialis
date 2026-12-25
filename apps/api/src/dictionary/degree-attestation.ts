import { backgroundBuild } from "./background-build.ts";
import { dictionaryDb } from "./db.ts";
import { foldLatin } from "./latin.ts";

/**
 * Comparative and superlative forms that Lewis & Short actually quotes or names anywhere in
 * the dictionary (headers, definitions and citations), so an adjective is only shown a degree
 * table when its degree is attested. Built once: ahead of time at server start, or on first use.
 */
const DEGREE_TOKEN = /[a-z]+(?:ior|iorem|iore|iores|ioris|iori|iorum|ioribus|iora|ius|(?:issim|rim|lim)[a-z]{1,4})\b/g;

const degreeTokens = backgroundBuild(function* () {
  const found = new Set<string>();
  for (const source of ["SELECT sense_text AS text FROM senses", "SELECT main_notes AS text FROM entries"]) {
    for (const { text } of dictionaryDb.prepare(source).iterate() as Iterable<{ text: string | null }>) {
      if (text) for (const match of foldLatin(text).match(DEGREE_TOKEN) ?? []) found.add(match);
      yield;
    }
  }
  return found;
});

/** Builds the list of attested forms ahead of time (at server start). */
export function warmDegreeForms(): Promise<void> {
  return degreeTokens.warm();
}

/** True when the dictionary text contains this inflected form (vowel marks and i/j ignored). */
export function isAttestedDegreeForm(form: string): boolean {
  return degreeTokens.get().has(foldLatin(form));
}
