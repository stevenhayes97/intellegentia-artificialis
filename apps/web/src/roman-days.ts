/**
 * Days of Roman history the home page marks with a scrolling banner and a picture, as it does the
 * great feasts. The feasts and seasons in `liturgical-calendar.ts` come first: a Roman day gives way
 * to any day that has its own banner or picture. It never replaces the saint of the day.
 *
 * The picture is in `feast-art.ts`, under the same id.
 */
import { type FeastBanner, celebrationOn, seasonArt } from "./liturgical-calendar.ts";

export type RomanDayId = "ides-of-march";

export type RomanDay = {
  id: RomanDayId;
  english: string;
  banner: Omit<FeastBanner, "id">;
};

/** Keyed by "MM-DD". */
export const ROMAN_DAYS: Readonly<Record<string, RomanDay>> = {
  "03-15": {
    id: "ides-of-march",
    english: "the Ides of March",
    banner: {
      color: "red",
      phrases: [
        // After Suetonius, Divus Iulius 81: Spurinna warned Caesar of a danger no later than the Ides.
        { latin: "Cave Idus Martias!", english: "Beware the Ides of March!" },
        // Not ancient: Suetonius gives the words some reported in Greek ("You too, child?").
        { latin: "Et tu, Brute?", english: "You too, Brutus? (Shakespeare's line)" },
        // Suetonius, Divus Iulius 81, turned from reported into direct speech.
        {
          latin: "Venerunt quidem Idus Martiae, sed non praeterierunt.",
          english: "The Ides of March have indeed come, but they have not passed.",
        },
        // Suetonius, Divus Iulius 82: Caesar's cry as Cimber seized his toga.
        { latin: "Ista quidem vis est!", english: "Why, this is violence!" },
        // Suetonius, Divus Iulius 82.
        {
          latin: "Tribus et viginti plagis confossus est.",
          english: "He was stabbed with twenty-three wounds.",
        },
      ],
    },
  },
};

const DAY_MS = 86_400_000;

/** The Roman day on a civil date (day index as from `chicagoDayIndex`), or null when there is none or a feast or season takes the page. */
export function romanDayOn(index: number): RomanDay | null {
  const day = ROMAN_DAYS[new Date(index * DAY_MS).toISOString().slice(5, 10)];
  if (!day) return null;
  const { banner, art } = celebrationOn(index);
  return banner || art || seasonArt(index) ? null : day;
}
