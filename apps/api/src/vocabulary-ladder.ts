import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Difficulty } from "./magister.ts";

/**
 * Graded vocabulary, in the spirit of Lingua Latina per se Illustrata: thematic units, four to six
 * per level, each adding a small set of common words to everything before it. Generated sentences
 * used to pick a random scene from one flat list at every level, so a beginner could get a
 * philosopher at a moneychanger's table and an advanced student a girl in a garden. Now each
 * level draws its scenes from its own units, and its words from those units and every earlier one.
 *
 * The data lives in `tutor/vocabulary-ladder.json`. `npm run tutor:sync` writes the word lists
 * into the cached system prompt; requests only name the unit to feature.
 */
export type VocabularyUnit = {
  /** 1-based position on the whole ladder. */
  number: number;
  level: Difficulty;
  title: string;
  topic: string;
  words: readonly string[];
  settings: readonly string[];
  leads: readonly string[];
};

export const LADDER_LEVELS: readonly Difficulty[] = ["beginner", "elementary", "intermediate", "upper-intermediate", "advanced"];

/** How each level is named in prompts and logs. */
export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  beginner: "Beginner",
  elementary: "Elementary",
  intermediate: "Intermediate",
  "upper-intermediate": "Upper intermediate",
  advanced: "Advanced",
};

const ladderPath = join(dirname(fileURLToPath(import.meta.url)), "../tutor/vocabulary-ladder.json");

type LadderFile = { units: Array<Omit<VocabularyUnit, "number">> };

export const VOCABULARY_UNITS: readonly VocabularyUnit[] = (
  JSON.parse(readFileSync(ladderPath, "utf8")) as LadderFile
).units.map((unit, index) => ({ ...unit, number: index + 1 }));

export function unitsForLevel(level: Difficulty): VocabularyUnit[] {
  return VOCABULARY_UNITS.filter((unit) => unit.level === level);
}

/** The last unit a student at `level` has met: the ceiling for that level's vocabulary. */
export function lastUnitNumber(level: Difficulty): number {
  const units = unitsForLevel(level);
  return units.at(-1)?.number ?? VOCABULARY_UNITS.length;
}

export type LadderScene = { unit: VocabularyUnit; scene: string };

function pick<T>(items: readonly T[], random: () => number): T {
  return items[Math.floor(random() * items.length)]!;
}

/** A unit at the requested level, then a lead and a setting from that unit. */
export function pickLadderScene(level: Difficulty, random: () => number = Math.random): LadderScene {
  const units = unitsForLevel(level);
  const unit = pick(units.length > 0 ? units : VOCABULARY_UNITS, random);
  return { unit, scene: `${pick(unit.leads, random)} at ${pick(unit.settings, random)}` };
}

/** How far outside the ladder each level may reach. Tight at the bottom, open at the top. */
export const OFF_LADDER_RULE: Record<Difficulty, string> = {
  beginner:
    "Use no content word from outside those units: if the scene seems to need one, change the action or the object instead.",
  elementary:
    "At most one word from outside those units in the whole passage, only when the scene cannot do without it, and gloss it in hints (word = meaning).",
  intermediate:
    "At most one word from outside those units per sentence, only when the scene needs it, and gloss it in hints (word = meaning).",
  "upper-intermediate":
    "At most two words from outside those units per sentence, only when the scene needs them, and gloss them in hints (word = meaning).",
  advanced:
    "Those units are the core; wider classical vocabulary is welcome where the style calls for it. Gloss any uncommon word in hints (word = meaning).",
};

/**
 * The per-request vocabulary line. Without a theme, the sentences are built around a featured
 * unit's words and stay within the level's units. With a theme, the theme wins.
 */
export function buildVocabularyContext(
  level: Difficulty,
  options: { unit?: VocabularyUnit; theme?: boolean; studentVocabulary?: boolean } = {},
): string {
  const last = lastUnitNumber(level);
  // A student-chosen theme is their call: it decides the words, and the ladder is only a preference.
  if (options.theme) {
    return `Vocabulary: the student's theme decides the words. Where a ladder word from units 1 to ${last} (in the rules) fits the theme, prefer it over a rarer one.`;
  }
  const parts = [
    `Vocabulary ladder (in the rules): this request is ${DIFFICULTY_LABEL[level]}, so take Latin words from units 1 to ${last}.`,
  ];
  if (options.unit) {
    const { unit } = options;
    parts.push(
      `Feature unit ${unit.number}, ${unit.title} (${unit.topic}): build the sentences around its words, and reuse words from earlier units as review.`,
    );
  }
  parts.push(OFF_LADDER_RULE[level]);
  if (options.studentVocabulary) {
    parts.push("Lemmas the student listed under vocabulary are allowed even when they are not on the ladder.");
  }
  return parts.join(" ");
}
