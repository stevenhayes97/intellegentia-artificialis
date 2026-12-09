export type Verdict =
  | "correct"
  | "mostly_correct"
  | "partial"
  | "incorrect"
  | "needs_attempt";

export type Motto = {
  latin: string;
  english: string;
};

/**
 * Short mottos shown at the top of a grade result.
 * Add phrases here; the UI picks one at random for the verdict.
 * Leave a verdict empty until there is a phrase that fits.
 * Perfect-score shouts live in PERFECT_MOTTOS, not under `correct`.
 */
export const MOTTOS: Record<Verdict, readonly Motto[]> = {
  correct: [],
  mostly_correct: [
    { latin: "Nīl dēspērandum", english: "Never despair" },
    { latin: "Ad astra per aspera", english: "To the stars through hardship" },
  ],
  partial: [
    { latin: "Nīl dēspērandum", english: "Never despair" },
  ],
  incorrect: [],
  needs_attempt: [],
};

/** Only used when the score is 10. */
export const PERFECT_MOTTOS: readonly Motto[] = [
  { latin: "Vīcistī!", english: "You have conquered!" },
  { latin: "Optimē fēcistī!", english: "You have done very well!" },
  { latin: "Rem acū tetigistī!", english: "You have hit the nail on the head!" },
  { latin: "Vēnistī, vīdistī, vīcistī!", english: "You came, you saw, you conquered!" },
  { latin: "Triumphum meruistī!", english: "You have earned a triumph!" },
  { latin: "Iō triumphe!", english: "Hurrah, triumph!" },
  { latin: "Ad astra", english: "To the stars" },
];

export function pickMotto(
  options: readonly Motto[],
  random: () => number = Math.random,
): Motto | null {
  if (!options.length) {
    return null;
  }
  const index = Math.min(options.length - 1, Math.floor(random() * options.length));
  return options[index] ?? null;
}

export function mottoForGrade(
  input: { verdict: Verdict; score: number },
  random: () => number = Math.random,
): Motto | null {
  if (input.verdict === "correct" && input.score === 10) {
    return pickMotto(PERFECT_MOTTOS, random);
  }
  return pickMotto(MOTTOS[input.verdict], random);
}
