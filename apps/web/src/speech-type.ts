import type { ProperNameKind, WordClass, WordMatch } from "./api";
import { genderDisplayLabel, genderMetaLabel } from "./gender.ts";
import { formatRomanNumeral, normalizeRomanDisplay } from "./roman.ts";

export { formatRomanNumeral, formatRomanOfTotal, formatRomanRange, normalizeRomanDisplay } from "./roman.ts";

/** Declension for word-detail and search labels (adjectives 1/2 → I/II). */
export function formatDeclensionRoman(wordClass: WordClass, declension: number): string | null {
  if (wordClass === "adjective" && (declension === 1 || declension === 2)) {
    return normalizeRomanDisplay("I/II");
  }
  if (!Number.isInteger(declension) || declension < 1 || declension > 5) return null;
  return formatRomanNumeral(declension);
}

export function formatConjugationRoman(conjugation: number): string | null {
  if (!Number.isInteger(conjugation) || conjugation < 1 || conjugation > 5) return null;
  return formatRomanNumeral(conjugation);
}

/**
 * Lewis & Short principal parts end with the conjugation digit (`ămo, āvi, ātum, 1`).
 * Drop it when the page already shows the conjugation as a Roman numeral.
 */
export function principalWithoutConjugation(principal: string, conjugationRoman: string | null): string {
  if (!conjugationRoman) return principal;
  return principal.replace(/,\s*[1-4]\s*$/, "");
}

/** Declension/conjugation label from the API (word of the day), always uppercase. */
export function formatDeclensionLabel(label: string): string {
  return normalizeRomanDisplay(label.trim());
}

export function properNameSpeechLabel(kind: ProperNameKind): string {
  return kind === "proper_noun" ? "proper noun" : "proper adjective";
}

/** Part of speech word, e.g. "noun", "adverb", "participial adjective"; null when unknown. */
export function speechLabel(word: Pick<WordMatch, "class" | "partOfSpeech" | "properNameKind">): string | null {
  if (word.properNameKind) return properNameSpeechLabel(word.properNameKind);
  const label = word.partOfSpeech?.trim();
  if (label) return label;
  return word.class === "other" ? null : word.class;
}

function baseLabel(match: WordMatch): string {
  return speechLabel(match) ?? "-";
}

function showsParadigmType(match: WordMatch, label: string): boolean {
  return match.class === "noun" || match.class === "verb" || match.class === "adjective" || label === "adverb";
}

/** Part of speech for search tables, with declension or conjugation in Roman numerals when known. */
export function formatSpeechType(match: WordMatch): string {
  const label = baseLabel(match);
  if (!showsParadigmType(match, label)) return label;

  const gender = match.class === "noun" && match.gender?.trim() ? genderDisplayLabel(match.gender) : null;

  const number = match.class === "verb" ? match.conjugation : match.declension;
  const roman =
    number == null
      ? null
      : match.class === "verb"
        ? formatConjugationRoman(number)
        : formatDeclensionRoman(match.class, number);
  const paradigm = roman ? ` (${normalizeRomanDisplay(roman)})` : "";

  if (gender) return `${label} · ${gender}${paradigm}`;
  if (paradigm) return `${label}${paradigm}`;
  return label;
}

export type WordMetaPart = { label: string; numeral?: string };

/**
 * The line under a headword: part of speech, gender, then declension or conjugation in Roman
 * numerals ("noun · masculine · declension III"; "noun (also adjective) · masculine · declension III"
 * for senex). Shared by the word page and the Sentences lookup.
 */
export function wordMetaParts(
  word: Pick<
    WordMatch,
    "key" | "class" | "partOfSpeech" | "properNameKind" | "gender" | "declension" | "conjugation"
  > & {
    alsoPartOfSpeech?: string | null;
  },
): WordMetaPart[] {
  const parts: WordMetaPart[] = [];
  const speech = speechLabel(word);
  // Words Latin uses both ways: "noun (also adjective)" for senex, "adjective (also noun)" for vicinus.
  if (speech) parts.push({ label: word.alsoPartOfSpeech ? `${speech} (also ${word.alsoPartOfSpeech})` : speech });
  if (word.gender) parts.push({ label: genderMetaLabel(word.key, word.gender) });
  const declension = word.declension != null ? formatDeclensionRoman(word.class, word.declension) : null;
  if (declension) parts.push({ label: "declension", numeral: declension });
  const conjugation = word.conjugation != null ? formatConjugationRoman(word.conjugation) : null;
  if (conjugation) parts.push({ label: "conjugation", numeral: conjugation });
  return parts;
}
