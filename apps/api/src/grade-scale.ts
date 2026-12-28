import type { Verdict } from "./tutor-types.ts";

export const VERDICTS = new Set<Verdict>(["correct", "mostly_correct", "partial", "incorrect", "needs_attempt"]);

/** The score bands behind each verdict: 9-10, 7-8, 4-6, 0-3. */
export function verdictFromScore(score: number): Verdict {
  if (score >= 9) return "correct";
  if (score >= 7) return "mostly_correct";
  if (score >= 4) return "partial";
  return "incorrect";
}

/** When the model sets verdict and score inconsistently, trust the score bands. */
export function reconcileVerdictWithScore(verdict: Verdict, score: number): Verdict {
  return verdict === "needs_attempt" ? verdict : verdictFromScore(score);
}
