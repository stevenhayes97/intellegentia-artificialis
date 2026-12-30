import type { SetPhrase } from "./set-phrases.ts";

export type PhraseRun = { text: string; entryKey: string | null };

/** Splits "nec ... nec" into runs, giving each Latin word its dictionary entry so the page can link it. */
export function phraseRuns({ latin, words }: Pick<SetPhrase, "latin" | "words">): PhraseRun[] {
  return latin
    .split(/(-?\p{L}+)/u)
    .filter((text) => text !== "")
    .map((text) => ({ text, entryKey: words[text] ?? null }));
}
