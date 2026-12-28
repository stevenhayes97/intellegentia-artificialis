import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FEAST_ART, feastArtOn } from "./src/feast-art.ts";
import { celebrationOn, dayIndexOf, easterSunday, feastBannerOn } from "./src/liturgical-calendar.ts";
import { ROMAN_DAYS, romanDayOn } from "./src/roman-days.ts";

const ides = (year: number) => dayIndexOf(year, 3, 15);

describe("romanDayOn", () => {
  it("marks the Ides of March, and only that day", () => {
    assert.equal(romanDayOn(ides(2027))?.id, "ides-of-march");
    assert.equal(feastArtOn(ides(2027))?.file, "death-caesar-gerome.jpg");
    for (const near of [ides(2027) - 1, ides(2027) + 1]) {
      assert.equal(romanDayOn(near), null);
      assert.equal(feastArtOn(near), null);
    }
  });

  it("gives way to a feast with a banner or picture", () => {
    // Easter falls on 22 March in 2285, the earliest it can, so the Ides are Palm Sunday.
    assert.equal(easterSunday(2285), dayIndexOf(2285, 3, 22));
    assert.equal(romanDayOn(ides(2285)), null);
    assert.equal(feastBannerOn(ides(2285))?.id, "palm-sunday");
    assert.equal(feastArtOn(ides(2285))?.file, FEAST_ART["palm-sunday"]?.file);
    for (let year = 2000; year < 2400; year += 1) {
      assert.ok(!(romanDayOn(ides(year)) && feastBannerOn(ides(year))), String(year));
    }
  });

  it("leaves the saint of the day as it was", () => {
    // In 2160 Saint Joseph moves out of Holy Week to 15 March.
    assert.equal(celebrationOn(ides(2160)).english.includes("Joseph"), true);
    assert.equal(romanDayOn(ides(2160))?.id, "ides-of-march");
    assert.equal(celebrationOn(ides(2027)).kind, "season");
  });
});

describe("ROMAN_DAYS", () => {
  it("has a picture and several translated phrases for each day", () => {
    for (const { id, english, banner } of Object.values(ROMAN_DAYS)) {
      assert.ok(FEAST_ART[id], id);
      assert.ok(english.trim(), id);
      assert.ok(banner.phrases.length >= 4, id);
      for (const phrase of banner.phrases) assert.ok(phrase.latin.trim() && phrase.english.trim(), id);
      assert.ok(!JSON.stringify(banner).includes("\u2014"), id);
    }
  });
});
