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

export type CadenceStep = {
  text: string;
  stressed: boolean;
  longVowel: boolean;
  durationMs: number;
};

const SHORT_BEAT_MS = 420;
const LONG_BEAT_MS = 760;

/** Guess vowel quantity from L&S-style syllable spelling (macrons, breves, diphthongs). */
export function syllableVowelLong(syllable: string): boolean | null {
  const lower = syllable.normalize("NFC").toLowerCase();
  if (/[āēīōūȳ]/.test(lower)) return true;
  if (/[ăĕĭŏŭ]/.test(lower)) return false;
  if (/ae|oe|au|eu/.test(lower)) return true;
  return null;
}

function chunkLongVowel(phones: string): boolean {
  return phones.includes("ː") || /(?:aɪ|eɪ|ɔɪ|aʊ|eʊ|iʊ)/.test(phones);
}

/** Split bracketed IPA into one chunk per syllable (words separated by spaces). */
export function ipaSyllableChunks(ipa: string): Array<{ phones: string; stressed: boolean; longVowel: boolean }> {
  const inner = ipa.replace(/^\[|\]$/g, "").trim();
  if (!inner) return [];
  const out: Array<{ phones: string; stressed: boolean; longVowel: boolean }> = [];
  for (const word of inner.split(/\s+/)) {
    let index = 0;
    while (index < word.length) {
      const stressed = word[index] === "ˈ";
      if (stressed) index += 1;
      let end = index;
      while (end < word.length && word[end] !== "." && word[end] !== "ˈ") end += 1;
      const phones = word.slice(index, end);
      if (phones) {
        out.push({ phones, stressed, longVowel: chunkLongVowel(phones) });
      }
      index = end;
      if (word[index] === ".") index += 1;
    }
  }
  return out;
}

function flattenSyllableTexts(words: string[][]): string[] {
  return words.flat();
}

/** Timing and stress for each syllable; pairs dictionary syllables with IPA when counts match. */
export function cadenceSteps(guide: PronunciationGuide): CadenceStep[] {
  const texts = flattenSyllableTexts(syllableParts(guide.syllables));
  const ipa = ipaSyllableChunks(guide.ipa);
  const stressIndex =
    guide.stressSyllable != null && guide.stressSyllable >= 1 ? guide.stressSyllable - 1 : null;

  return texts.map((text, index) => {
    const fromIpa = ipa[index];
    const stressed = fromIpa?.stressed ?? stressIndex === index;
    let longVowel = fromIpa?.longVowel ?? syllableVowelLong(text) ?? false;
    if (!fromIpa && syllableVowelLong(text) != null) {
      longVowel = syllableVowelLong(text)!;
    }
    const durationMs = longVowel ? LONG_BEAT_MS : SHORT_BEAT_MS;
    return { text, stressed, longVowel, durationMs };
  });
}
