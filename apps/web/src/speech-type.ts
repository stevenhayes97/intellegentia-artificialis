import type { WordClass, WordMatch } from "./api";

const ROMAN = ["", "I", "II", "III", "IV", "V"] as const;

function isAdverb(partOfSpeech: string | null): boolean {
  const lower = partOfSpeech?.trim().toLowerCase() ?? "";
  return lower.includes("adverb") || lower.startsWith("adv");
}

function romanNumeral(value: number): string | null {
  if (!Number.isInteger(value) || value < 1 || value >= ROMAN.length) return null;
  return ROMAN[value];
}

/** Declension for word-detail and search labels (adjectives 1/2 → I/II). */
export function formatDeclensionRoman(wordClass: WordClass, declension: number): string | null {
  if (wordClass === "adjective" && (declension === 1 || declension === 2)) return "I/II";
  return romanNumeral(declension);
}

export function formatConjugationRoman(conjugation: number): string | null {
  return romanNumeral(conjugation);
}

function baseLabel(match: WordMatch): string {
  if (match.class === "noun") return "noun";
  if (match.class === "verb") return "verb";
  if (match.class === "adjective") return "adjective";
  if (isAdverb(match.partOfSpeech)) return "adverb";

  const raw = match.partOfSpeech?.trim();
  if (!raw) return "—";
  return raw.split(/[\s,]/)[0]?.replace(/\.+$/, "").toLowerCase() || "—";
}

function showsParadigmType(match: WordMatch, label: string): boolean {
  return (
    match.class === "noun" ||
    match.class === "verb" ||
    match.class === "adjective" ||
    label === "adverb"
  );
}

/** Part of speech for search tables, with declension or conjugation in Roman numerals when known. */
export function formatSpeechType(match: WordMatch): string {
  const label = baseLabel(match);
  if (!showsParadigmType(match, label)) return label;

  const number = match.class === "verb" ? match.conjugation : match.declension;
  if (number == null) return label;

  const roman =
    match.class === "verb"
      ? formatConjugationRoman(number)
      : formatDeclensionRoman(match.class, number);
  return roman ? `${label} (${roman})` : label;
}
