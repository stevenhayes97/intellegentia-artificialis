/** Strip macrons, breves, and case. Hyphens stay; callers drop them when matching a key. */
export function foldLatin(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** `amicus2` and `sum1` share a lemma with the unsuffixed headword. */
export function lemmaFromKey(key: string): string {
  return foldLatin(key).replace(/[0-9]+$/, "").replace(/-/g, "");
}
