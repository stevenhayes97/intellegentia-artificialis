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
const english = (year: number, month: number, day: number) => on(year, month, day).english;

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
  });

  it("places the movable days", () => {
    assert.equal(english(2026, 4, 5), "Easter Sunday of the Resurrection of the Lord");
    assert.equal(english(2026, 4, 3), "Good Friday of the Passion of the Lord");
    assert.equal(english(2026, 5, 17), "The Ascension of the Lord");
    assert.equal(english(2026, 5, 24), "Pentecost Sunday");
    assert.equal(english(2026, 5, 25), "The Blessed Virgin Mary, Mother of the Church");
    assert.equal(english(2026, 6, 7), "The Most Holy Body and Blood of Christ");
    assert.equal(english(2026, 11, 22), "Our Lord Jesus Christ, King of the Universe");
    assert.equal(english(2026, 1, 11), "The Baptism of the Lord");
    // 2022: Christmas on a Sunday, so no Sunday in the octave and the Holy Family is on 30 December.
    assert.equal(english(2022, 12, 30), "The Holy Family of Jesus, Mary and Joseph");
  });

  // Impeded solemnities move as the rubrics (and the Holy See's notices for these years) moved them.
  it("transfers impeded solemnities", () => {
    // 2024: Annunciation in Holy Week moves to the Monday after the Second Sunday of Easter.
    assert.notEqual(english(2024, 3, 25), "The Annunciation of the Lord");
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

describe("US calendar", () => {
  // Epiphany on the Sunday from 2 to 8 January; Baptism the next day when Epiphany is on the 7th or 8th.
  it("moves Epiphany, Ascension and Corpus Christi to Sundays", () => {
    assert.equal(english(2026, 1, 4), "The Epiphany of the Lord");
    assert.equal(english(2026, 1, 11), "The Baptism of the Lord");
    assert.equal(english(2029, 1, 7), "The Epiphany of the Lord");
    assert.equal(english(2029, 1, 8), "The Baptism of the Lord");
    assert.equal(english(2026, 1, 6), "Saint André Bessette, religious");
  });

  it("keeps the US proper saints", () => {
    assert.equal(english(2027, 1, 4), "Saint Elizabeth Ann Seton, religious");
    assert.equal(english(2026, 7, 14), "Saint Kateri Tekakwitha, virgin");
    assert.equal(english(2026, 12, 12), "Our Lady of Guadalupe");
    assert.equal(on(2026, 12, 12).rank, "feast");
    assert.equal(english(2026, 1, 23), "Saint Vincent, deacon and martyr");
  });
});

describe("seasonal fallback", () => {
  // A date with no saint or feast names its Sunday or weekday of the season, as the Missal does.
  it("names the liturgical day when no celebration is kept", () => {
    const day = (year: number, month: number, d: number) => {
      const { latin, english: en, kind } = on(year, month, d);
      assert.equal(kind, "season", `${year}-${month}-${d}`);
      return `${latin} | ${en}`;
    };
    assert.equal(day(2026, 12, 20), "Dominica IV Adventus | Fourth Sunday of Advent");
    assert.equal(day(2026, 12, 18), "Die 18 decembris | Advent Weekday, December 18");
    // Advent can begin in November, whose late weekdays are named by the week, not the date.
    assert.equal(day(2027, 11, 29), "Feria II hebdomadae I Adventus | Monday of the First Week of Advent");
    assert.equal(
      day(2026, 12, 30),
      "Dies VI infra octavam Nativitatis Domini | Sixth Day within the Octave of the Nativity of the Lord",
    );
    assert.equal(day(2026, 1, 18), "Dominica II per annum | Second Sunday in Ordinary Time");
    assert.equal(day(2026, 2, 4), "Feria IV hebdomadae IV per annum | Wednesday of the Fourth Week in Ordinary Time");
    assert.equal(day(2026, 2, 18), "Feria IV Cinerum | Ash Wednesday");
    assert.equal(day(2026, 4, 8), "Feria IV infra octavam Paschae | Wednesday within the Octave of Easter");
    assert.equal(
      day(2026, 4, 12),
      "Dominica II Paschae seu de divina Misericordia | Second Sunday of Easter (Divine Mercy Sunday)",
    );
    assert.equal(day(2026, 7, 12), "Dominica XV per annum | Fifteenth Sunday in Ordinary Time");
    assert.equal(day(2026, 11, 8), "Dominica XXXII per annum | Thirty-second Sunday in Ordinary Time");
  });
});

describe("feastBannerOn", () => {
  it("shows a banner only on the great feasts of the Lord", () => {
    const banner = (year: number, month: number, day: number) =>
      feastBannerOn(dayIndexOf(year, month, day))?.id ?? null;
    assert.equal(banner(2026, 12, 25), "christmas");
    assert.equal(banner(2027, 1, 3), "epiphany");
    assert.equal(banner(2026, 3, 29), "palm-sunday");
    assert.equal(banner(2026, 4, 2), "holy-thursday");
    assert.equal(banner(2026, 4, 3), "good-friday");
    assert.equal(banner(2026, 4, 5), "easter");
    assert.equal(banner(2026, 5, 17), "ascension");
    assert.equal(banner(2026, 5, 24), "pentecost");
    assert.equal(banner(2026, 6, 7), "corpus-christi");
    assert.equal(banner(2026, 3, 25), "annunciation");
    assert.equal(banner(2026, 2, 2), "presentation");
    assert.equal(banner(2026, 1, 11), "baptism");
    assert.equal(banner(2026, 8, 6), "transfiguration");
    assert.equal(banner(2026, 9, 14), "exaltation");
    assert.equal(banner(2026, 5, 31), "trinity");
    assert.equal(banner(2026, 6, 12), "sacred-heart");
    assert.equal(banner(2026, 12, 27), "holy-family");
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
