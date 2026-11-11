import type { WordClass } from "./paradigm.ts";

/** Lewis & Short capitalizes headwords for names and gentilics (`Roma`, `Achaeus2`). */
export type ProperNameKind = "proper_noun" | "proper_adjective";

export function properNameKind(
  entryKey: string,
  wordClass: WordClass,
): ProperNameKind | null {
  const stem = entryKey.replace(/[0-9]+$/, "");
  const first = [...stem][0];
  if (!first || !/\p{Lu}/u.test(first)) return null;
  if (wordClass === "noun") return "proper_noun";
  if (wordClass === "adjective") return "proper_adjective";
  return null;
}
