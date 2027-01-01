export const DECLENSIONS = {
  I: "Declension I",
  II: "Declension II",
  III: "Declension III",
  IV: "Declension IV",
  V: "Declension V",
} as const;

export type Declension = keyof typeof DECLENSIONS;

export type DailyNoun = {
  /** Dictionary entry key; links to `#word/<key>`. Null if the API omitted it. */
  key: string | null;
  nominative: string;
  genitive: string;
  genitiveStem: string | null;
  genitiveEnding: string | null;
  declension: Declension;
  definition: string;
};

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
export function chicagoDayIndex(instant: Date): number {
  const parts = chicagoDate.formatToParts(instant);
  const year = civilPart(parts, "year");
  const month = civilPart(parts, "month");
  const day = civilPart(parts, "day");
  return Math.floor(Date.UTC(year, month - 1, day) / DAY_MS);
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

/** Calls `onNewDay` at every America/Chicago midnight, when the daily words change. Returns a function that stops it. */
export function onEachChicagoMidnight(onNewDay: (now: Date) => void): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const arm = (now: Date) => {
    const wait = nextChicagoMidnight(now).getTime() - now.getTime();
    timer = setTimeout(
      () => {
        const next = new Date();
        onNewDay(next);
        arm(next);
      },
      Math.max(wait, 1_000),
    );
  };
  arm(new Date());
  return () => clearTimeout(timer);
}
