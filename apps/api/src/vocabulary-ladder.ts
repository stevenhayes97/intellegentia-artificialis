import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Difficulty } from "./magister.ts";

/**
 * Graded vocabulary, in the spirit of Lingua Latina per se Illustrata: thematic units, six per
 * level, each adding a small set of common words to everything before it. Generated sentences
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

export const LADDER_LEVELS: readonly Difficulty[] = ["beginner", "elementary", "intermediate", "advanced"];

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
  advanced:
    "Those units are the core; wider classical vocabulary is welcome where the style calls for it. Gloss any uncommon word in hints (word = meaning).",
};

function levelLabel(level: Difficulty): string {
  return level.charAt(0).toUpperCase() + level.slice(1);
}

/**
 * The per-request vocabulary line. With a featured unit (no theme), the sentences are built
 * around that unit's words; with a theme, only the level's ceiling applies.
 */
export function buildVocabularyContext(
  level: Difficulty,
  options: { unit?: VocabularyUnit; theme?: boolean; studentVocabulary?: boolean } = {},
): string {
  const last = lastUnitNumber(level);
  const parts = [
    `Vocabulary ladder (in the rules): this request is ${levelLabel(level)}, so take Latin words from units 1 to ${last}.`,
  ];
  if (options.unit) {
    const { unit } = options;
    parts.push(
      `Feature unit ${unit.number}, ${unit.title} (${unit.topic}): build the sentences around its words, and reuse words from earlier units as review.`,
    );
  } else if (options.theme) {
    parts.push("Choose the ladder words that fit the theme.");
  }
  if (options.theme && level !== "advanced") {
    parts.push(
      `When the theme cannot be written without a word beyond unit ${last}, use it, at most one per sentence, and gloss it in hints (word = meaning).`,
    );
  } else {
    parts.push(OFF_LADDER_RULE[level]);
  }
  if (options.studentVocabulary) {
    parts.push("Lemmas the student listed under vocabulary are allowed even when they are not on the ladder.");
  }
  return parts.join(" ");
}
