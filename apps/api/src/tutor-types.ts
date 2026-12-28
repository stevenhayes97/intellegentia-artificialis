import type { Motto, Verdict } from "./phrases.ts";

/** The shapes the tutor routes, the Magister prompts, and the grading rules share. */

export type { Verdict };

export type Language = "en" | "la";
export type Direction = "en-la" | "la-en";
export type Difficulty = "beginner" | "elementary" | "intermediate" | "advanced" | "expert";
/** `literal` is strict grading, `loose` is lenient. */
export type Grading = "literal" | "loose";

export type Sentence = {
  id: string;
  sourceLanguage: Language;
  targetLanguage: Language;
  difficulty: Difficulty;
  sourceText: string;
  hints: string[];
  referenceTranslation: string;
  theme?: string;
};

export type GenerateInput = {
  direction: Direction;
  difficulty: Difficulty;
  count?: number;
  theme?: string;
  partsOfSpeech?: string[];
  constructions?: string[];
  tenses?: string[];
  vocabulary?: string;
  notes?: string;
};

export type GradeInput = {
  direction: Direction;
  difficulty?: Difficulty;
  sourceText: string;
  studentTranslation: string;
  referenceTranslation?: string;
  grading?: Grading;
};

export type GradeError = { span: string; issue: string; fix: string };

/** The parts of a grade that the grading rules adjust. */
export type GradeLike = {
  score: number;
  verdict: Verdict;
  correctedTranslation: string;
  feedback: string;
  nuanceNotes: string[];
  errors: GradeError[];
};

export type GradeResult = GradeLike & {
  ok: true;
  workflow: "grade";
  motto: Motto | null;
};
