import assert from "node:assert/strict";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { createApp } from "./app.ts";
import {
  deriveDeclension,
  expandGenitive,
  isExcludedLemma,
  nounPool,
  wordOfTheDay,
  type DailyNoun,
} from "./dictionary/daily.ts";
import { foldLatin } from "./dictionary/latin.ts";

function findNoun(lemma: string, definition?: string): DailyNoun | undefined {
  return nounPool().find((noun) => {
    if (foldLatin(noun.nominative) !== lemma) return false;
    return definition == null || noun.definition === definition;
  });
}

describe("genitive and declension", () => {
  // Checks that the full genitive is built from the ending stored in the dictionary for nouns of every declension, including -ius, -er and stem-changing nouns.
  // Lewis & Short often stores only the genitive ending, and the word of the day must show the complete genitive form.
  it("builds the genitive a dictionary entry only stores as an ending", () => {
    assert.equal(expandGenitive("pŭella", "ae"), "pŭellae");
    assert.equal(expandGenitive("ămīcus", "i"), "ămīci");
    assert.equal(expandGenitive("fīlĭus", "ii"), "fīlĭi");
    assert.equal(expandGenitive("sīcārĭus", "i"), "sīcārĭi");
    assert.equal(expandGenitive("corpus", "ŏris"), "corpŏris");
    assert.equal(expandGenitive("mănus", "ūs"), "mănūs");
    assert.equal(expandGenitive("făcĭes", "ēi"), "făcĭēi");
    assert.equal(expandGenitive("ăger", "gri"), "ăgri");
    assert.equal(expandGenitive("Pulcher", "chri"), "Pulchri");
    assert.equal(expandGenitive("ŏlĕaster", "stri"), "ŏlĕastri");
    assert.equal(expandGenitive("măgister", "tri"), "măgistri");
    assert.equal(expandGenitive("hŏmo", "ĭnis"), "hŏmĭnis");
    assert.equal(expandGenitive("frons", "dis"), "frondis");
    assert.equal(expandGenitive("lex", "lēgis"), "lēgis");
    assert.equal(expandGenitive("spes", "spēi"), "spēi");
  });

  // Checks that the declension number (I to V) is derived from the genitive ending, and that text that is not an ending gives null.
  // Some entries have no declension recorded, and the word of the day card always shows one.
  it("derives a missing declension from the genitive ending", () => {
    assert.equal(deriveDeclension("ae"), "I");
    assert.equal(deriveDeclension("i"), "II");
    assert.equal(deriveDeclension("ii"), "II");
    assert.equal(deriveDeclension("ŏris"), "III");
    assert.equal(deriveDeclension("lēgis"), "III");
    assert.equal(deriveDeclension("ūs"), "IV");
    assert.equal(deriveDeclension("ēi"), "V");
    assert.equal(deriveDeclension("like honos"), null);
  });
});

describe("noun pool", () => {
  // Checks that the word-of-the-day noun pool is built from dictionary nouns with correct genitive, declension and definition, and keeps ordinary words.
  // The daily card is shown to every visitor, so the data behind it must be right for common nouns.
  it("uses dictionary nouns and keeps ordinary words", () => {
    const puella = findNoun("puella");
    const corpus = findNoun("corpus");
    const manus = findNoun("manus", "hand");
    const facies = findNoun("facies");

    assert.ok(puella);
    assert.equal(puella.genitive, "pŭellae");
    assert.equal(puella.declension, "I");
    assert.equal(puella.definition, "girl");
    assert.equal(corpus?.definition, "body");
    assert.equal(corpus?.declension, "III");
    assert.equal(manus?.declension, "IV");
    assert.equal(manus?.genitive, "mănūs");
    assert.equal(facies?.declension, "V");
    assert.equal(isExcludedLemma("amor"), false);
    assert.equal(isExcludedLemma("puella"), false);
    assert.equal(isExcludedLemma("corpus"), false);
  });

  // Checks that crude, explicit or sexual nouns are excluded from the pool, while the pool still holds more than 1000 nouns.
  // The word of the day is chosen automatically and shown on the front page, so offensive words must never be picked.
  it("skips crude, explicit, or sexual nouns before the daily pick", () => {
    assert.equal(expandGenitive("cunnus", "i"), "cunni");
    assert.equal(isExcludedLemma("cunnus"), true);
    assert.equal(isExcludedLemma("cinaedus1"), true);
    assert.equal(isExcludedLemma("mentula"), true);
    assert.equal(isExcludedLemma("meretrix"), true);
    assert.equal(isExcludedLemma("scortum"), true);
    assert.equal(isExcludedLemma("adulter1"), true);
    assert.equal(isExcludedLemma("ithyphallus"), true);

    const nominatives = new Set(nounPool().map((noun) => foldLatin(noun.nominative)));
    for (const lemma of ["cunnus", "mentula", "meretrix", "scortum", "lupanar", "cinaedus", "stuprum", "adulter", "ithyphallus"]) {
      assert.equal(nominatives.has(lemma), false);
    }
    assert.ok(nounPool().length > 1000);
  });
});

describe("wordOfTheDay", () => {
  // Checks that the same noun is returned for every moment of one Chicago calendar day.
  // All visitors on the same day should see the same word, regardless of the server's own time zone.
  it("returns the same noun for one Chicago date", () => {
    const early = wordOfTheDay(new Date("2026-10-29T05:00:00.000Z"));
    const late = wordOfTheDay(new Date("2026-10-30T04:59:59.999Z"));
    assert.deepEqual(early, late);
    assert.match(early.nominative, /\p{L}/u);
    assert.match(early.genitive, /\p{L}/u);
    assert.ok(["I", "II", "III", "IV", "V"].includes(early.declension));
    assert.ok(early.definition.length > 0);
    assert.ok(early.key.length > 0);
  });

  // Checks that the word changes at Chicago midnight in both summer and winter time, and does not change at the November clock change.
  // Daylight saving shifts the UTC hour of midnight, and a wrong offset would change the word at the wrong time or twice in one day.
  it("changes at Chicago midnight, including daylight saving", () => {
    const summerBefore = wordOfTheDay(new Date("2026-07-15T04:59:59.999Z"));
    const summerAfter = wordOfTheDay(new Date("2026-07-15T05:00:00.000Z"));
    assert.notEqual(summerBefore.nominative, summerAfter.nominative);

    const winterBefore = wordOfTheDay(new Date("2026-01-15T05:59:59.999Z"));
    const winterAfter = wordOfTheDay(new Date("2026-01-15T06:00:00.000Z"));
    assert.notEqual(winterBefore.nominative, winterAfter.nominative);

    const beforeFallback = wordOfTheDay(new Date("2026-11-01T06:30:00.000Z"));
    const afterFallback = wordOfTheDay(new Date("2026-11-01T07:30:00.000Z"));
    assert.deepEqual(beforeFallback, afterFallback);
  });
});

describe("GET /api/word-of-the-day", () => {
  let server: Server;
  let base: string;

  before(async () => {
    server = createApp().listen(0, "127.0.0.1");
    await once(server, "listening");
    const { port } = server.address() as AddressInfo;
    base = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    server.close();
    await once(server, "close");
  });

  // Checks that GET /api/word-of-the-day returns today's noun with Cache-Control no-store.
  // A cached response could show yesterday's word after midnight.
  it("returns today's noun from the dictionary", async () => {
    const res = await fetch(`${base}/api/word-of-the-day`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.deepEqual(await res.json(), { ok: true, ...wordOfTheDay(new Date()) });
  });
});
