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
      "Classical Latin usually writes the shorter a when the next word begins with a consonant; before a vowel the full form ab is common.",
    rows: [
      {
        context: "Before a consonant",
        form: "a",
        exampleLatin: "a patre",
        exampleEnglish: "from the father",
      },
      {
        context: "Before a vowel",
        form: "ab",
        exampleLatin: "ab urbe",
        exampleEnglish: "from the city",
      },
    ],
    extraNote:
      "Before c, t, or (often) s, writers also use abs (e.g. abs te, from you). Phrases like ab initio and ab urbe proficisci keep ab before a vowel.",
  },
  ex: {
    intro:
      "Classical Latin usually writes ex when the next word begins with a vowel; before consonants the shorter e is common.",
    rows: [
      {
        context: "Before a vowel",
        form: "ex",
        exampleLatin: "ex urbe",
        exampleEnglish: "out of the city",
      },
      {
        context: "Before a consonant",
        form: "e",
        exampleLatin: "e Gallia",
        exampleEnglish: "from Gaul",
      },
    ],
    extraNote:
      "Fixed phrases often keep one shape regardless of the following word (e.g. ex parte, ex tempore). Lewis & Short notes that prose usage is not perfectly regular.",
  },
};

/**
 * Pedagogical spelling alternates for prepositions whose form depends on the next word.
 * Returns null when this entry has no curated guide.
 */
export function prepositionSpellingGuide(entryKey: string): PrepositionSpellingGuide | null {
  return GUIDES[entryKey] ?? null;
}
