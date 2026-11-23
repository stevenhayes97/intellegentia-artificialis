import type { WordTable } from "./api";

/** Lewis & Short gender codes as stored on dictionary entries. */
export function genderDisplayLabel(gender: string): string {
  const trimmed = gender.trim();
  if (!trimmed) return trimmed;
  if (isCommonGender(trimmed)) return "common";
  const head = trimmed[0]?.toUpperCase();
  switch (head) {
    case "M":
      return "masculine";
    case "F":
      return "feminine";
    case "N":
      return "neuter";
    default:
      return trimmed;
  }
}

export function isCommonGender(gender: string): boolean {
  const trimmed = gender.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (lower === "comm" || lower === "com") return true;
  if (lower.startsWith("comm.") || lower.startsWith("com.")) return true;
  if (/^comm\b/.test(lower) || /^com\b/.test(lower)) return true;
  return /\.comm\b/.test(lower) || lower.endsWith(".comm");
}

type AgreementGender = "masculine" | "feminine";

/**
 * Curated gender for general statements (the kind as a whole, sex unspecified) where it
 * differs from the masculine default or the dictionary code is misleading.
 */
export const GENERAL_REFERENCE_AGREEMENT: Readonly<Record<string, AgreementGender>> = {
  canis1: "masculine",
};

/**
 * The noun's given gender for general statements. Curated entries win; then a leading
 * M/F in the code ("M.comm", "F.comm"); otherwise masculine, the Latin default for
 * common nouns used generically. Trailing letters ("Comm.f") are not trusted: the import
 * appended every m./f. it found in the article.
 */
export function generalAgreementGender(entryKey: string, gender: string): AgreementGender {
  const curated = GENERAL_REFERENCE_AGREEMENT[entryKey];
  if (curated) return curated;
  const head = gender.trim()[0]?.toUpperCase();
  return head === "F" ? "feminine" : "masculine";
}

export type GenderAgreement =
  | {
      kind: "common";
      /** Given gender: agreement when speaking of the kind in general. */
      general: AgreementGender;
      /** e.g. "mīlitēs bonī"; null when the paradigm has no plural. */
      generalExample: string | null;
      /** e.g. ["mīles bonus", "mīles bona"]; null without a nominative singular. */
      specificExamples: [string, string] | null;
    }
  | { kind: "note"; text: string };

function firstForm(cell: string | undefined): string | null {
  const form = cell?.split(/\s*(?:,|\/|\bor\b)\s*/)[0]?.trim();
  return form && form !== "—" && form !== "-" ? form : null;
}

function nominatives(table: WordTable | null): { singular: string | null; plural: string | null } {
  if (!table || table.kind !== "declension") return { singular: null, plural: null };
  const row = table.rows.find((r) => r.label === "Nominative");
  if (!row) return { singular: null, plural: null };
  const sgIndex = table.columns.indexOf("Singular") - 1;
  const plIndex = table.columns.indexOf("Plural") - 1;
  return {
    singular: sgIndex >= 0 ? firstForm(row.cells[sgIndex]) : null,
    plural: plIndex >= 0 ? firstForm(row.cells[plIndex]) : null,
  };
}

/**
 * Agreement guidance shown under a noun's meta line. Common-gender nouns get the given
 * (general) gender plus examples built from the word's own forms; felēs gets a short note.
 * Returns null when there is nothing useful to say.
 */
export function genderAgreement(
  entryKey: string,
  gender: string | null,
  table: WordTable | null = null,
): GenderAgreement | null {
  if (entryKey === "feles") {
    return {
      kind: "note",
      text: "Feminine even for a tomcat or cats in general: felēs bonae.",
    };
  }
  if (!gender || !isCommonGender(gender)) return null;

  const general = generalAgreementGender(entryKey, gender);
  const { singular, plural } = nominatives(table);
  return {
    kind: "common",
    general,
    generalExample: plural ? `${plural} ${general === "masculine" ? "bonī" : "bonae"}` : null,
    specificExamples: singular ? [`${singular} bonus`, `${singular} bona`] : null,
  };
}
