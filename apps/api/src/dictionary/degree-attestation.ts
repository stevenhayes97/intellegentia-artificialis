import { dictionaryDb } from "./db.ts";
import { foldLatin } from "./latin.ts";

/**
 * Comparative and superlative forms that Lewis & Short actually quotes or names anywhere in
 * the dictionary (headers, definitions and citations), so an adjective is only shown a degree
 * table when its degree is attested. Built once, on first use.
 */
const DEGREE_TOKEN =
  /[a-z]+(?:ior|iorem|iore|iores|ioris|iori|iorum|ioribus|iora|ius|(?:issim|rim|lim)[a-z]{1,4})\b/g;

let tokens: Set<string> | null = null;

function degreeTokens(): Set<string> {
  if (tokens) return tokens;
  const found = new Set<string>();
  const scan = (text: string | null) => {
    if (!text) return;
    for (const match of foldLatin(text).match(DEGREE_TOKEN) ?? []) found.add(match);
  };
  for (const row of dictionaryDb.prepare("SELECT sense_text AS text FROM senses").iterate()) {
    scan((row as { text: string | null }).text);
  }
  for (const row of dictionaryDb.prepare("SELECT main_notes AS text FROM entries").iterate()) {
    scan((row as { text: string | null }).text);
  }
  tokens = found;
  return found;
}

/** True when the dictionary text contains this inflected form (vowel marks and i/j ignored). */
export function isAttestedDegreeForm(form: string): boolean {
  return degreeTokens().has(foldLatin(form));
}
