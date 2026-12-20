import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FEAST_BANNERS,
  FIXED_CALENDAR,
  celebrationOn,
  dayIndexOf,
  easterSunday,
  feastBannerOn,
} from "./src/liturgical-calendar.ts";

const on = (year: number, month: number, day: number) => celebrationOn(dayIndexOf(year, month, day));
const english = (year: number, month: number, day: number) => on(year, month, day)?.english ?? null;

describe("easterSunday", () => {
  // Known Gregorian Easter dates, including the earliest (22 March) and latest (25 April) possible.
  it("matches published Easter dates", () => {
    const cases: [number, number, number][] = [
      [2008, 3, 23],
      [2024, 3, 31],
      [2025, 4, 20],
      [2026, 4, 5],
      [2027, 3, 28],
      [2038, 4, 25],
      [2285, 3, 22],
    ];
    for (const [year, month, day] of cases) assert.equal(easterSunday(year), dayIndexOf(year, month, day), `${year}`);
  });
});

describe("FIXED_CALENDAR", () => {
  // Every key must be a real date, and every title present in both languages, so no day silently disappears.
  it("has only real dates and complete entries", () => {
    for (const [key, entries] of Object.entries(FIXED_CALENDAR)) {
      const [month, day] = key.split("-").map(Number);
      const date = new Date(Date.UTC(2024, month - 1, day));
      assert.equal(date.getUTCMonth() + 1, month, key);
      assert.equal(date.getUTCDate(), day, key);
      assert.ok(entries.length > 0, key);
      for (const entry of entries) {
        assert.ok(entry.latin.trim() && entry.english.trim(), key);
      }
    }
  });

  it("uses no em dashes in UI text", () => {
    const text = JSON.stringify([FIXED_CALENDAR, FEAST_BANNERS]);
    assert.ok(!text.includes("\u2014"));
  });
});

describe("celebrationOn", () => {
  // With several saints on one date, the highest rank wins; ties keep the calendar's order.
  it("picks the highest-ranked celebration of the day", () => {
    assert.equal(english(2026, 1, 21), "Saint Agnes, virgin and martyr");
    assert.equal(english(2026, 1, 20), "Saint Fabian, pope and martyr");
    assert.equal(english(2026, 12, 26), "Saint Stephen, the first martyr");
    // 2027: Holy Family falls on Sunday 26 December and outranks St Stephen.
    assert.equal(english(2027, 12, 26), "The Holy Family of Jesus, Mary and Joseph");
    // 2026: the Immaculate Heart (a movable memorial) meets St Anthony's memorial; the tie keeps the fixed saint.
    assert.equal(english(2026, 6, 13), "Saint Anthony of Padua, priest and doctor of the Church");
    // 2024: it falls on 8 June, a date with no fixed saint.
    assert.equal(english(2024, 6, 8), "The Immaculate Heart of the Blessed Virgin Mary");
    // The Sacred Heart (a solemnity) outranks any memorial.
    assert.equal(english(2026, 6, 12), "The Most Sacred Heart of Jesus");
    assert.equal(on(2026, 12, 20), null);
  });

  it("places the movable days", () => {
    assert.equal(english(2026, 4, 5), "Easter Sunday of the Resurrection of the Lord");
    assert.equal(english(2026, 4, 3), "Good Friday of the Passion of the Lord");
    assert.equal(english(2026, 5, 14), "The Ascension of the Lord");
    assert.equal(english(2026, 5, 24), "Pentecost Sunday");
    assert.equal(english(2026, 5, 25), "The Blessed Virgin Mary, Mother of the Church");
    assert.equal(english(2026, 6, 4), "The Most Holy Body and Blood of Christ");
    assert.equal(english(2026, 11, 22), "Our Lord Jesus Christ, King of the Universe");
    assert.equal(english(2026, 1, 11), "The Baptism of the Lord");
    // 2022: Christmas on a Sunday, so no Sunday in the octave and the Holy Family is on 30 December.
    assert.equal(english(2022, 12, 30), "The Holy Family of Jesus, Mary and Joseph");
  });

  // Impeded solemnities move as the rubrics (and the Holy See's notices for these years) moved them.
  it("transfers impeded solemnities", () => {
    // 2024: Annunciation in Holy Week moves to the Monday after the Second Sunday of Easter.
    assert.equal(english(2024, 3, 25), null);
    assert.equal(english(2024, 4, 8), "The Annunciation of the Lord");
    // 2008: St Joseph in Holy Week moves to the Saturday before Palm Sunday.
    assert.equal(english(2008, 3, 15), "Saint Joseph, spouse of the Blessed Virgin Mary");
    // 2023: St Joseph on a Sunday of Lent moves to Monday.
    assert.equal(english(2023, 3, 20), "Saint Joseph, spouse of the Blessed Virgin Mary");
    // 2024: Immaculate Conception on the Second Sunday of Advent moves to Monday.
    assert.equal(english(2024, 12, 9), "The Immaculate Conception of the Blessed Virgin Mary");
    // 2022: the Sacred Heart on 24 June, so the Nativity of St John the Baptist on 23 June.
    assert.equal(english(2022, 6, 24), "The Most Sacred Heart of Jesus");
    assert.equal(english(2022, 6, 23), "The Nativity of Saint John the Baptist");
    // An ordinary Sunday does not move a solemnity.
    assert.equal(english(2027, 8, 15), "The Assumption of the Blessed Virgin Mary");
  });
});

describe("feastBannerOn", () => {
  it("shows a banner only on the great feasts of the Lord", () => {
    const banner = (year: number, month: number, day: number) =>
      feastBannerOn(dayIndexOf(year, month, day))?.id ?? null;
    assert.equal(banner(2026, 12, 25), "christmas");
    assert.equal(banner(2027, 1, 6), "epiphany");
    assert.equal(banner(2026, 3, 29), "palm-sunday");
    assert.equal(banner(2026, 4, 2), "holy-thursday");
    assert.equal(banner(2026, 4, 3), "good-friday");
    assert.equal(banner(2026, 4, 5), "easter");
    assert.equal(banner(2026, 5, 14), "ascension");
    assert.equal(banner(2026, 5, 24), "pentecost");
    assert.equal(banner(2026, 6, 4), "corpus-christi");
    assert.equal(banner(2026, 11, 22), "christ-the-king");
    assert.equal(banner(2026, 12, 20), null);
    assert.equal(banner(2026, 1, 21), null);
  });

  it("has several phrases per banner, each with a translation", () => {
    for (const banner of Object.values(FEAST_BANNERS)) {
      assert.ok(banner.phrases.length >= 4, banner.id);
      for (const phrase of banner.phrases) assert.ok(phrase.latin.trim() && phrase.english.trim(), banner.id);
    }
  });
});
