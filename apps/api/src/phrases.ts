export type Verdict = "correct" | "mostly_correct" | "partial" | "incorrect" | "needs_attempt";

export type Motto = {
  latin: string;
  english: string;
};

/**
 * Short mottos shown at the top of a grade result.
 * Add phrases here; the UI picks one at random for the verdict.
 * The verdict follows the score (see reconcileVerdictWithScore in magister.ts):
 * `correct` is a 9, `mostly_correct` 7-8, `partial` 4-6, `incorrect` 0-3,
 * and `needs_attempt` is an empty or non-attempt. A 10 uses PERFECT_MOTTOS.
 *
 * New lines are well-known classical, Roman, or Ecclesiastical (Vulgate)
 * Latin that speak to the student with a second-person singular verb.
 * Lower scores get lines about persevering, never mockery.
 */
export const MOTTOS: Record<Verdict, readonly Motto[]> = {
  correct: [
    // Roman comedy (Plautus, Terence).
    { latin: "Bene fēcistī!", english: "You have done well!" },
    // Horace, Satires 1.2.31.
    { latin: "Macte virtūte estō!", english: "Well done, keep it up!" },
    // Matthew 25:21 (Vulgate).
    { latin: "Euge! Super pauca fuistī fidēlis.", english: "Well done! You have been faithful in a few things." },
    // Vergil, Aeneid 1.401.
    { latin: "Perge modo!", english: "Just keep going!" },
  ],
  mostly_correct: [
    { latin: "Nīl dēspērandum", english: "Never despair" },
    { latin: "Ad astra per aspera", english: "To the stars through hardship" },
    // Augustus's saying (Suetonius, Augustus 25).
    { latin: "Festīnā lentē", english: "Make haste slowly" },
    // Plautus; later a monastic rule.
    { latin: "Age quod agis", english: "Mind what you are doing" },
  ],
  partial: [
    { latin: "Nīl dēspērandum", english: "Never despair" },
    // Horace, Satires 2.5.39.
    { latin: "Perstā atque obdūrā", english: "Stand firm and hold out" },
    // The Roman call to attention at a sacrifice; Horace, Seneca.
    { latin: "Hoc age", english: "Give this your attention" },
    // The Benedictine motto.
    { latin: "Ōrā et labōrā", english: "Pray and work" },
  ],
  incorrect: [
    // Ovid, Amores 3.11.7.
    {
      latin: "Perfer et obdūrā: dolor hic tibi prōderit ōlim",
      english: "Bear it and endure: one day this pain will help you",
    },
    // Vergil, Aeneid 6.95.
    {
      latin: "Tū nē cēde malīs, sed contrā audentior ītō",
      english: "Do not yield to setbacks, but go against them more boldly",
    },
    // Matthew 9:5 (Vulgate).
    { latin: "Surge et ambulā", english: "Get up and walk" },
    // Luke 5:10 (Vulgate).
    { latin: "Nōlī timēre", english: "Do not be afraid" },
  ],
  needs_attempt: [
    // Horace, Epistles 1.2.40.
    { latin: "Sapere audē, incipe!", english: "Dare to be wise: begin!" },
    // Augustine, Confessions 8.12.
    { latin: "Tolle, lege!", english: "Take it up and read!" },
    // Luke 5:4 (Vulgate).
    { latin: "Dūc in altum!", english: "Put out into the deep!" },
  ],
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
  // Horace, Ars Poetica 343.
  { latin: "Omne tulistī pūnctum!", english: "You have won every vote!" },
  // Cicero's idiom palmam ferre.
  { latin: "Palmam tulistī!", english: "You have carried off the palm!" },
];

export function pickMotto(options: readonly Motto[], random: () => number = Math.random): Motto | null {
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
