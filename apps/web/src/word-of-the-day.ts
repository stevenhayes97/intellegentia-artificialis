export const DECLENSIONS = {
  I: "First declension",
  II: "Second declension",
  III: "Third declension",
  IV: "Fourth declension",
  V: "Fifth declension",
} as const;

export type Declension = keyof typeof DECLENSIONS;

export type DailyNoun = {
  nominative: string;
  genitive: string;
  declension: Declension;
  definition: string;
};

export const PLACEHOLDER_NOUNS: readonly DailyNoun[] = [
  { nominative: "puella", genitive: "puellae", declension: "I", definition: "girl" },
  { nominative: "amīcus", genitive: "amīcī", declension: "II", definition: "friend" },
  { nominative: "rēx", genitive: "rēgis", declension: "III", definition: "king" },
  { nominative: "manus", genitive: "manūs", declension: "IV", definition: "hand" },
  { nominative: "diēs", genitive: "diēī", declension: "V", definition: "day" },
];

const CHICAGO = "America/Chicago";
const DAY_MS = 86_400_000;

const chicagoDate = new Intl.DateTimeFormat("en-US", {
  timeZone: CHICAGO,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function civilPart(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): number {
  const found = parts.find((part) => part.type === type);
  if (!found) throw new Error(`Missing ${type} in the Chicago date`);
  return Number(found.value);
}

/** Days from 1970-01-01 to the America/Chicago civil date of `instant`. */
function chicagoDayIndex(instant: Date): number {
  const parts = chicagoDate.formatToParts(instant);
  const year = civilPart(parts, "year");
  const month = civilPart(parts, "month");
  const day = civilPart(parts, "day");
  return Math.floor(Date.UTC(year, month - 1, day) / DAY_MS);
}

export function wordOfTheDay(instant: Date): DailyNoun {
  const dayIndex = chicagoDayIndex(instant);
  const length = PLACEHOLDER_NOUNS.length;
  const index = ((dayIndex % length) + length) % length;
  return PLACEHOLDER_NOUNS[index];
}

/** First instant of the next America/Chicago civil date, daylight saving included. */
export function nextChicagoMidnight(instant: Date): Date {
  const today = chicagoDayIndex(instant);
  let lo = instant.getTime();
  let hi = lo + 36 * 60 * 60 * 1000;
  while (chicagoDayIndex(new Date(hi)) === today) hi += DAY_MS;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (chicagoDayIndex(new Date(mid)) === today) lo = mid;
    else hi = mid;
  }
  return new Date(hi);
}
