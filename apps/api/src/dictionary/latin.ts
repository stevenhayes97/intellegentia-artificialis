/** Strip punctuation and invisible characters pasted around a query. */
const SEARCH_NOISE = /[\uFEFF\u00AD\u200B-\u200D\u2060\u2061-\u2064]/gu;

const NON_ASCII = /[^\x00-\x7f]/;

/** Strip macrons, breves, and case. Hyphens stay; callers drop them when matching a key. */
export function foldLatin(value: string): string {
  // Most text folded here is plain ASCII, where only the case and j can change.
  if (!NON_ASCII.test(value)) return value.toLowerCase().replaceAll("j", "i");
  return value
    .normalize("NFKD")
    .replace(SEARCH_NOISE, "")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/æ/g, "ae")
    .replace(/œ/g, "oe")
    .replace(/j/g, "i");
}

/** Lewis & Short J vs classical I in API responses (`?letterform=i|j`, default i). */
export type LatinLetterform = "i" | "j";

export const DEFAULT_LATIN_LETTERFORM: LatinLetterform = "i";

/** Query value for `letterform`; omitted or unknown values use classical I. */
export function latinLetterformFromQuery(raw: unknown): LatinLetterform {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value === "string" && value.trim().toLowerCase() === "j") return "j";
  return DEFAULT_LATIN_LETTERFORM;
}

/** Lewis & Short stores consonantal I as J; classical display uses I. */
export function formatLatin(value: string, letterform: LatinLetterform = DEFAULT_LATIN_LETTERFORM): string {
  if (letterform === "j") return value;
  return value.replace(/j/g, "i").replace(/J/g, "I");
}

export function displayLatin(value: string): string {
  return formatLatin(value, "i");
}

/** `amicus2` and `sum1` share a lemma with the unsuffixed headword. */
export function lemmaFromKey(key: string): string {
  return foldLatin(key)
    .replace(/[0-9]+$/, "")
    .replace(/-/g, "");
}

/** Letters and digits only, so a typed query can prefix-match an entry key. */
export function normalizeSearch(raw: string): string {
  return foldLatin(raw.trim())
    .replace(/-/g, "")
    .replace(/[^a-z0-9]+/g, "");
}

/**
 * Entry keys in the database may use J where a query uses I (and vice versa).
 * Returns every i/j spelling variant needed to hit the same keys in SQL.
 */
export function ijKeyVariants(folded: string): string[] {
  const indices: number[] = [];
  for (let index = 0; index < folded.length; index += 1) {
    const character = folded[index];
    if (character === "i" || character === "j") indices.push(index);
  }
  if (indices.length === 0) return [folded];

  const variants = new Set<string>([folded]);
  if (indices.length > 6) {
    variants.add(folded.replace(/i/g, "j"));
    variants.add(folded.replace(/j/g, "i"));
    return [...variants];
  }

  for (let mask = 0; mask < 1 << indices.length; mask += 1) {
    const chars = folded.split("");
    for (let bit = 0; bit < indices.length; bit += 1) {
      if ((mask >> bit) & 1) {
        const at = indices[bit];
        chars[at] = chars[at] === "i" ? "j" : "i";
      }
    }
    variants.add(chars.join(""));
  }
  return [...variants];
}

export function displayHeadword(
  key: string,
  orthography: string | null | undefined,
  letterform: LatinLetterform = DEFAULT_LATIN_LETTERFORM,
): string {
  const ortho = orthography?.trim();
  if (ortho) return formatLatin(ortho, letterform);
  return formatLatin(key.replace(/[0-9]+$/, ""), letterform);
}
