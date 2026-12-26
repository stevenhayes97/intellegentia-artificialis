/**
 * The word page's "Degrees of comparison" section: what an adjective's comparative and
 * superlative mean, in English. The forms come from the same tables the page shows below it.
 * adjective-examples.json holds sentences for common adjectives, by dictionary entry key, with
 * the word that shows the degree between asterisks; every other adjective gets a general pair.
 */
import type { AdjectiveExamples } from "./adjective-examples.ts";
import type { WordPage, WordTable } from "./api.ts";

export type DegreeGuide = {
  name: "Comparative" | "Superlative";
  /** Nominative singular forms, each spelling once: altior, altius. */
  forms: string[];
  explain: string;
  /** An English sentence split around the word that shows the degree. */
  example: { before: string; marked: string; after: string };
};

const COMPARATIVE: Omit<DegreeGuide, "forms"> = {
  name: "Comparative",
  explain:
    'Compares two people or things: one has more of the quality than the other. In English, add "-er" or use "more" (a few words are irregular: good, better). With nothing to compare to, it can also mean "rather" or "too".',
  example: { before: "This mountain is ", marked: "higher", after: " than that one." },
};

const SUPERLATIVE: Omit<DegreeGuide, "forms"> = {
  name: "Superlative",
  explain:
    'Says that one of three or more has the most of the quality. In English, add "-est" or use "most" (a few words are irregular: good, best). With nothing to compare to, it often just means "very".',
  example: { before: "This mountain is the ", marked: "highest", after: " of all." },
};

/**
 * The sentences written for an adjective; null when it has none or they fail to load, since the
 * general pair still explains the degrees. Loaded apart from the page's code to keep that small.
 */
export async function loadAdjectiveExamples(key: string): Promise<AdjectiveExamples | null> {
  try {
    const { adjectiveExamples } = await import("./adjective-examples.ts");
    return adjectiveExamples(key);
  } catch {
    return null;
  }
}

function splitExample(sentence: string): DegreeGuide["example"] {
  const [before = "", marked = "", after = ""] = sentence.split("*");
  return { before, marked, after };
}

function nominativeSingular(table: WordTable): string[] {
  const cells = table.rows.find((row) => row.label === "Nominative")?.cells.slice(0, 3) ?? [];
  return [...new Set(cells.filter(Boolean))];
}

/** One guide for each degree the page has a table for, in the order of the tables. */
export function degreeGuides(degrees: WordPage["degrees"], examples: AdjectiveExamples | null = null): DegreeGuide[] {
  const guide = (
    general: Omit<DegreeGuide, "forms">,
    table: WordTable | null | undefined,
    sentence: string | undefined,
  ): DegreeGuide[] =>
    table
      ? [
          {
            ...general,
            forms: nominativeSingular(table),
            example: sentence ? splitExample(sentence) : general.example,
          },
        ]
      : [];
  return [
    ...guide(COMPARATIVE, degrees?.comparative, examples?.comparative),
    ...guide(SUPERLATIVE, degrees?.superlative, examples?.superlative),
  ];
}
