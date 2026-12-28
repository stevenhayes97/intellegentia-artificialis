import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { describe, it } from "node:test";
import { FEAST_ART, feastArtOn } from "./src/feast-art.ts";
import { FEAST_BANNERS, dayIndexOf } from "./src/liturgical-calendar.ts";

const folder = new URL("./src/assets/feasts/", import.meta.url);
const file = (year: number, month: number, day: number) => feastArtOn(dayIndexOf(year, month, day))?.file ?? null;

/** Width and height from a JPEG's start-of-frame marker. */
function jpegSize(bytes: Buffer): [number, number] {
  let at = 2;
  while (at < bytes.length) {
    const marker = bytes[at + 1];
    if (marker >= 0xc0 && marker <= 0xc2) return [bytes.readUInt16BE(at + 7), bytes.readUInt16BE(at + 5)];
    at += 2 + bytes.readUInt16BE(at + 2);
  }
  throw new Error("no frame marker");
}

describe("feastArtOn", () => {
  it("shows each great feast, Advent, and the Ides of March its own picture", () => {
    const cases: [number, number, number, string][] = [
      [2026, 11, 29, "john-baptist-granacci.jpg"],
      [2026, 12, 25, "adoration-shepherds-catena.jpg"],
      [2026, 12, 27, "holy-family-giorgione.jpg"],
      [2027, 1, 3, "epiphany-botticelli.jpg"],
      [2027, 1, 10, "baptism-saint-bartholomew-master.jpg"],
      [2027, 2, 2, "presentation-pirez.jpg"],
      [2026, 3, 25, "annunciation-lippi.jpg"],
      [2027, 3, 21, "entry-jerusalem-relief.jpg"],
      [2027, 3, 25, "washing-feet-garofalo.jpg"],
      [2027, 3, 26, "crucifixion-signorelli.jpg"],
      [2027, 3, 28, "resurrection-benvenuto.jpg"],
      [2027, 5, 9, "ascension-koerbecke.jpg"],
      [2027, 5, 16, "pentecost-miniature.jpg"],
      [2027, 5, 23, "trinity-icon-constantinople.jpg"],
      [2027, 5, 30, "last-supper-ricci.jpg"],
      [2027, 6, 4, "sacred-heart-macon.jpg"],
      [2027, 8, 6, "transfiguration-bellini.jpg"],
      [2027, 8, 15, "assumption-poussin.jpg"],
      [2027, 9, 14, "saint-helena-cima.jpg"],
      [2027, 11, 1, "paradise-giovanni-di-paolo.jpg"],
      [2027, 11, 21, "christ-majesty-peterborough.jpg"],
      [2027, 3, 15, "death-caesar-gerome.jpg"],
      [2027, 12, 8, "immaculate-conception-reni.jpg"],
    ];
    for (const [year, month, day, expected] of cases) assert.equal(file(year, month, day), expected);
    assert.equal(cases.length, Object.keys(FEAST_ART).length);
  });

  it("keeps St. Peter's on other days", () => {
    // The days just outside Advent and the two octaves.
    assert.equal(file(2026, 11, 28), null);
    assert.equal(file(2027, 1, 2), null);
    assert.equal(file(2027, 3, 27), null);
    assert.equal(file(2026, 4, 13), null);
    // In 2027 the Annunciation moves out of Holy Week to the day after the octave.
    assert.equal(file(2027, 4, 5), "annunciation-lippi.jpg");
  });

  it("keeps a season's picture up, except on a feast with its own", () => {
    const days = (from: [number, number, number], count: number) =>
      Array.from({ length: count }, (_, i) => feastArtOn(dayIndexOf(...from) + i)?.file);
    const [advent, christmas, easter] = [FEAST_ART.advent, FEAST_ART.christmas, FEAST_ART.easter].map((a) => a?.file);

    // Advent 2026: 29 November to 24 December, with the Immaculate Conception on the tenth day.
    const inAdvent = days([2026, 11, 29], 26);
    assert.equal(inAdvent[9], FEAST_ART["immaculate-conception"]?.file);
    assert.ok(inAdvent.every((shown, i) => i === 9 || shown === advent));

    // The octave of Christmas, across the new year, with Holy Family on 27 December.
    const inChristmas = days([2026, 12, 25], 8);
    assert.equal(inChristmas[2], FEAST_ART["holy-family"]?.file);
    assert.ok(inChristmas.every((shown, i) => i === 2 || shown === christmas));

    // When Christmas is a Sunday, no Sunday falls from 26 to 31 December, so Holy Family is on the 30th.
    const sundayChristmas = days([2033, 12, 25], 8);
    assert.equal(sundayChristmas[5], FEAST_ART["holy-family"]?.file);
    assert.ok(sundayChristmas.every((shown, i) => i === 5 || shown === christmas));

    // The octave of Easter, both Sundays included.
    assert.ok(days([2027, 3, 28], 8).every((shown) => shown === easter));
  });
});

describe("FEAST_ART", () => {
  it("has a picture for every banner feast", () => {
    for (const id of Object.keys(FEAST_BANNERS)) assert.ok(id in FEAST_ART, id);
  });

  it("shows the Holy Family a second picture on wide screens", () => {
    const art = feastArtOn(dayIndexOf(2026, 12, 27));
    assert.equal(art?.file, "holy-family-giorgione.jpg");
    assert.equal(art?.wide?.file, "flight-egypt-carpaccio.jpg");
  });

  it("matches the files on disk, their sizes and the source list", () => {
    const art = Object.values(FEAST_ART).flatMap((entry) => (entry.wide ? [entry, entry.wide] : [entry]));
    const sources = readFileSync(new URL("./images/SOURCES.md", import.meta.url), "utf8");
    assert.deepEqual(art.map((entry) => entry.file).sort(), readdirSync(folder).sort());
    for (const entry of art) {
      assert.deepEqual(jpegSize(readFileSync(new URL(entry.file, folder))), [entry.width, entry.height], entry.file);
      assert.ok(sources.includes(`\`${entry.file}\``) && sources.includes(entry.source), entry.file);
      assert.ok(entry.alt.trim(), entry.file);
      assert.ok(!JSON.stringify(entry).includes("\u2014"), entry.file);
    }
  });
});
