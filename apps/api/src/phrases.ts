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
 */
export const MOTTOS: Record<Verdict, readonly Motto[]> = {
  correct: [],
  mostly_correct: [
    { latin: "Nīl dēspērandum", english: "Never despair" },
  ],
  partial: [
    { latin: "Nīl dēspērandum", english: "Never despair" },
  ],
  incorrect: [],
  needs_attempt: [],
};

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

export function mottoForVerdict(
  verdict: Verdict,
  random: () => number = Math.random,
): Motto | null {
  return pickMotto(MOTTOS[verdict], random);
}
