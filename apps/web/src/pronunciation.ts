import { formatRomanOfTotal } from "./roman.ts";

export type PronunciationGuide = {
  headword: string;
  syllables: string;
  syllableCount: number;
  stressSyllable: number | null;
  ipa: string;
  simplified: string;
  stressCertain: boolean;
  source: "title_orthography" | "main_notes" | "entry_key" | "gaffiot";
};

const SOURCE_LABEL: Record<PronunciationGuide["source"], string> = {
  title_orthography: "Lewis & Short headword spelling",
  main_notes: "Headword taken from the entry text",
  entry_key: "Dictionary key (vowel lengths not marked in the source)",
  gaffiot: "Lewis & Short headword, with vowel lengths checked against Gaffiot",
};

export function pronunciationSourceLabel(source: PronunciationGuide["source"]): string {
  return SOURCE_LABEL[source];
}

/** Split syllables on middle dots; multi-word strings keep spaces between words. */
export function syllableParts(syllables: string): string[][] {
  return syllables
    .trim()
    .split(/\s+/)
    .map((word) => word.split("·").filter(Boolean));
}

export function stressSyllableLabel(stress: number | null, count: number): string | null {
  if (stress == null) return null;
  return formatRomanOfTotal(stress, count);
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

const NASAL = "\u0303"; // combining tilde: vowel + n before s/f, or word-final vowel + m
const NON_SYLLABIC = "\u032F"; // combining inverted breve: second half of a diphthong (ae̯, au̯)
const SHORT_QUALITY = /[ɛɪɔʊʏ]/;

/**
 * Whether an IPA syllable holds a long vowel. Diphthongs and a vowel other
 * than i before geminate consonantal i ([maj.jɔr], "MYE-yor") count as long. Nasal vowels
 * are written with ː: before ns/nf the vowel really is long, but a final -m
 * vowel keeps its own length (dominum [ˈdɔ.mɪ.nʊ̃ː], "DO-mih-num"). For those,
 * pass `finalM` and the length comes from the vowel quality or the macron.
 */
function chunkLongVowel(phones: string, finalM?: { macron: boolean }): boolean {
  const nfd = phones.normalize("NFD");
  if (nfd.includes(NON_SYLLABIC)) return true;
  if (nfd.includes(NASAL) && finalM) return finalM.macron || (!SHORT_QUALITY.test(nfd) && !/a/.test(nfd));
  if (nfd.includes("ː")) return true;
  // i before geminate j stays short ("BIHY-yu-gus"); the other vowels glide like a diphthong.
  return /[aeouyɛɔʊʏ]j$/.test(nfd);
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

/**
 * Timing and stress for each syllable. Vowel length comes from the IPA, the
 * same source as the IPA and Simplified rows, so a long beat always means a
 * long vowel or diphthong there. Stress comes from `stressSyllable` (the
 * Stress row); multi-word entries use each word's IPA accent mark. When the
 * IPA does not split into the same number of syllables, macrons and breves in
 * the dictionary spelling are used instead.
 */
export function cadenceSteps(guide: PronunciationGuide): CadenceStep[] {
  const words = syllableParts(guide.syllables);
  const texts = words.flat();
  const chunks = ipaSyllableChunks(guide.ipa);
  const aligned = chunks.length === texts.length;
  const stressIndex = guide.stressSyllable != null && guide.stressSyllable >= 1 ? guide.stressSyllable - 1 : null;

  const wordFinal = new Set<number>();
  let offset = 0;
  for (const word of words) {
    offset += word.length;
    if (word.length) wordFinal.add(offset - 1);
  }

  return texts.map((text, index) => {
    const chunk = aligned ? chunks[index] : undefined;
    const bare = text.normalize("NFD").toLowerCase();
    const finalM = wordFinal.has(index) && bare.endsWith("m") ? { macron: bare.includes("\u0304") } : undefined;
    const longVowel = chunk ? chunkLongVowel(chunk.phones, finalM) : (syllableVowelLong(text) ?? false);
    const stressed = stressIndex != null ? stressIndex === index : (chunk?.stressed ?? false);
    const durationMs = longVowel ? LONG_BEAT_MS : SHORT_BEAT_MS;
    return { text, stressed, longVowel, durationMs };
  });
}
