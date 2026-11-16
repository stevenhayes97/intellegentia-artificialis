export type PrepositionSpellingRow = {
  /** Short label, e.g. "Before a vowel". */
  context: string;
  /** Latin form written as prose (may include macrons). */
  form: string;
  /** Example phrase in Latin. */
  exampleLatin: string;
  /** Gloss for the example. */
  exampleEnglish: string;
};

export type PrepositionSpellingGuide = {
  intro: string;
  rows: PrepositionSpellingRow[];
  /** Optional second rule (e.g. abs for ab). */
  extraNote?: string;
};

const GUIDES: Readonly<Record<string, PrepositionSpellingGuide>> = {
  ab: {
    intro:
      "Classical Latin shortens ăb when the next word begins with a vowel; before most consonants the full form ab is usual.",
    rows: [
      {
        context: "Before a vowel",
        form: "a",
        exampleLatin: "a patre",
        exampleEnglish: "from the father",
      },
      {
        context: "Before a consonant",
        form: "ab",
        exampleLatin: "ab urbe",
        exampleEnglish: "from the city",
      },
    ],
    extraNote:
      "Before c, t, or (often) s, writers also use abs (e.g. abs te, from you). Phrases like ab initio and ab urbe proficisci keep ab even when the next syllable is a vowel sound.",
  },
  ex: {
    intro:
      "Classical Latin shortens ex to ē when the next word begins with a vowel; before consonants ex is usual.",
    rows: [
      {
        context: "Before a vowel",
        form: "e",
        exampleLatin: "e Gallia",
        exampleEnglish: "from Gaul",
      },
      {
        context: "Before a consonant",
        form: "ex",
        exampleLatin: "ex urbe",
        exampleEnglish: "out of the city",
      },
    ],
    extraNote:
      "Fixed phrases often keep one shape regardless of the following word (e.g. ex parte, ex tempore). Lewis & Short notes that prose usage before consonants is not perfectly regular.",
  },
};

/**
 * Pedagogical spelling alternates for prepositions whose form depends on the next word.
 * Returns null when this entry has no curated guide.
 */
export function prepositionSpellingGuide(entryKey: string): PrepositionSpellingGuide | null {
  return GUIDES[entryKey] ?? null;
}