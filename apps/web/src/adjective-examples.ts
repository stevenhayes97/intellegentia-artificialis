/**
 * English sentences for common adjectives, by dictionary entry key. A module of its own so the word
 * page can load it on demand: browsers refuse Vite's JSON modules in a dynamic `type: "json"` import.
 */
import examples from "./adjective-examples.json" with { type: "json" };

/** One adjective's English sentences: "The lion is *braver* than the wolf." */
export type AdjectiveExamples = { comparative?: string; superlative?: string };

export function adjectiveExamples(key: string): AdjectiveExamples | null {
  return Object.hasOwn(examples, key) ? (examples as Record<string, AdjectiveExamples>)[key] : null;
}
