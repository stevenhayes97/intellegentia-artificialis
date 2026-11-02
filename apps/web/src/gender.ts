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

export const COMMON_GENDER_ADJECTIVE_NOTE =
  "Common gender: the noun can be masculine or feminine. When you mean the kind in general, or the sex is not specified, adjectives usually agree in the masculine.";
