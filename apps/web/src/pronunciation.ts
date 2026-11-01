export type PronunciationGuide = {
  headword: string;
  syllables: string;
  syllableCount: number;
  stressSyllable: number | null;
  ipa: string;
  simplified: string;
  stressCertain: boolean;
  source: "title_orthography" | "main_notes" | "entry_key";
};

const SOURCE_LABEL: Record<PronunciationGuide["source"], string> = {
  title_orthography: "Lewis & Short headword spelling",
  main_notes: "Headword taken from the entry text",
  entry_key: "Dictionary key (vowel lengths not marked in the source)",
};

export function pronunciationSourceLabel(source: PronunciationGuide["source"]): string {
  return SOURCE_LABEL[source];
}

/** Split syllables on middle dots; multi-word strings keep spaces between words. */
export function syllableParts(syllables: string): string[][] {
  return syllables.trim().split(/\s+/).map((word) => word.split("·").filter(Boolean));
}

export function stressSyllableLabel(stress: number | null, count: number): string | null {
  if (stress == null) return null;
  const ordinals = ["", "1st", "2nd", "3rd"];
  const suffix = stress <= 3 ? ordinals[stress] : `${stress}th`;
  return `${suffix} of ${count}`;
}
