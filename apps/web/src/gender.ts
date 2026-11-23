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

/**
 * Gender label for a word's meta line. Common nouns show their given gender too
 * ("common / masculine"): that gender is used for the kind in general, the actual
 * sex for a particular person or animal.
 */
export function genderMetaLabel(entryKey: string, gender: string): string {
  const label = genderDisplayLabel(gender);
  if (label !== "common") return label;
  return `common / ${generalAgreementGender(entryKey, gender)}`;
}

/** Short agreement note for nouns that need one (felēs). Null otherwise. */
export function genderAgreementNote(entryKey: string): string | null {
  if (entryKey === "feles") return "Feminine even for a tomcat or cats in general: felēs bonae.";
  return null;
}
