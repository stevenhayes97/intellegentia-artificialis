import type { WordMatch } from "./api";

const ROMAN = ["", "I", "II", "III", "IV", "V"] as const;

function isAdverb(partOfSpeech: string | null): boolean {
  const lower = partOfSpeech?.trim().toLowerCase() ?? "";
  return lower.includes("adverb") || lower.startsWith("adv");
}

function romanNumeral(value: number): string | null {
  if (!Number.isInteger(value) || value < 1 || value >= ROMAN.length) return null;
  return ROMAN[value];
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
  // Adjectives are stored as 1 (first/second declension: bonus, a, um) or 3.
  if (match.class === "adjective" && (number === 1 || number === 2)) return `${label} (I/II)`;

  const roman = romanNumeral(number);
  return roman ? `${label} (${roman})` : label;
}
