/** Strip macrons, breves, and case. Hyphens stay; callers drop them when matching a key. */
export function foldLatin(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** `amicus2` and `sum1` share a lemma with the unsuffixed headword. */
export function lemmaFromKey(key: string): string {
  return foldLatin(key).replace(/[0-9]+$/, "").replace(/-/g, "");
}

/** Letters and digits only, so a typed query can prefix-match an entry key. */
export function normalizeSearch(raw: string): string {
  return foldLatin(raw).replace(/-/g, "").replace(/[^a-z0-9]+/g, "");
}

export function displayHeadword(key: string, orthography: string | null | undefined): string {
  const ortho = orthography?.trim();
  if (ortho) return ortho;
  return key.replace(/[0-9]+$/, "");
}
