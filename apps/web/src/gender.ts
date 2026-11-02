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

/** Default adjective agreement for general statements (sex unspecified), when curated. */
export const GENERAL_REFERENCE_AGREEMENT: Readonly<Record<string, "masculine" | "feminine">> = {
  canis1: "masculine",
};

const CANIS_FELES_COMPARISON =
  "Canis is common gender and usually takes masculine agreement for dogs in general (canēs bonī). Felēs is feminine, so general statements about cats use the feminine (felēs bonae).";

/**
 * Pedagogical note for agreement in general statements (not a particular named animal).
 * Returns null when we have nothing useful to say for this entry.
 */
export function genderAgreementNote(entryKey: string, gender: string | null): string | null {
  if (entryKey === "feles") {
    return (
      "Felēs is feminine; general statements about cats—even without a particular cat—use feminine agreement (felēs bonae). " +
      CANIS_FELES_COMPARISON
    );
  }

  const general = GENERAL_REFERENCE_AGREEMENT[entryKey];
  if (general && gender && isCommonGender(gender)) {
    const generalLabel = general === "masculine" ? "masculine" : "feminine";
    return (
      `Common gender: one animal may be masculine or feminine (canis bonus or canis bona). ` +
      `For dogs in general—not a particular dog—agreement is usually ${generalLabel} (canēs bonī). ` +
      `Felēs is feminine for cats in general (felēs bonae).`
    );
  }

  if (gender && isCommonGender(gender)) {
    return (
      "Common gender: the noun may be masculine or feminine for a particular person or animal. " +
      "When you mean the kind in general or sex is unspecified, agreement depends on the word—for example, " +
      CANIS_FELES_COMPARISON.toLowerCase()
    );
  }

  return null;
}
