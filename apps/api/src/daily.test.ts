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
  rotationHash,
  wordOfTheDay,
  type DailyNoun,
} from "./dictionary/daily.ts";
import { dictionaryDb } from "./dictionary/db.ts";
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

  // Checks that a genitive tail which repeats part of the nominative restarts it there instead of
  // being glued on after the overlap, and that ordinary stems are left whole.
  // Lewis & Short writes compēs, pĕdis and index, dĭcis; these showed as compēpĕdis and indedĭcis.
  it("restarts the nominative where a genitive tail repeats it", () => {
    assert.equal(expandGenitive("compēs", "pĕdis"), "compĕdis");
    assert.equal(expandGenitive("consors", "sortis"), "consortis");
    assert.equal(expandGenitive("praesul", "sŭlis"), "praesŭlis");
    assert.equal(expandGenitive("index", "dĭcis"), "indĭcis");
    assert.equal(expandGenitive("artĭfex", "fĭcis"), "artĭfĭcis");
    assert.equal(expandGenitive("auceps", "cŭpis"), "aucŭpis");
    assert.equal(expandGenitive("intermūnus", "nĕris"), "intermūnĕris");
    assert.equal(expandGenitive("cylindrus", "dri"), "cylindri");
    assert.equal(expandGenitive("lūmĭnāre", "āris"), "lūmĭnāris");
    assert.equal(expandGenitive("Ŏpĭter", "ĭtĕris"), "Ŏpĭtĕris");
    // A consonant-final nominative keeps its whole stem before a vowel tail.
    assert.equal(expandGenitive("sătĭas", "ātis"), "sătĭātis");
    assert.equal(expandGenitive("sŏror", "ōris"), "sŏrōris");
    assert.equal(expandGenitive("Cĕrēs", "ĕris"), "Cĕrĕris");
    assert.equal(expandGenitive("splendĭtĕnens", "entis"), "splendĭtĕnentis");
  });

  // Checks that the word of the day highlights the stem of the genitive it already stores in full.
  // The pool keeps bombi for bombus; reading it as a tail again gave the stem bombubomb.
  it("highlights the stored full genitive without expanding it again", () => {
    const mismatched = nounPool().filter(
      (noun) => noun.genitiveStem != null && noun.genitiveStem + noun.genitiveEnding !== noun.genitive,
    );
    assert.deepEqual(
      mismatched.map((noun) => noun.key),
      [],
    );
    const missing = nounPool().filter((noun) => noun.genitiveStem == null);
    assert.ok(missing.length < 30, `${missing.length} nouns have no highlighted stem`);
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
    for (const lemma of [
      "cunnus",
      "mentula",
      "meretrix",
      "scortum",
      "lupanar",
      "cinaedus",
      "stuprum",
      "adulter",
      "ithyphallus",
    ]) {
      assert.equal(nominatives.has(lemma), false);
    }
    assert.ok(nounPool().length > 1000);
  });

  // Checks that nouns whose short gloss looks harmless but whose next gloss is sexual stay out,
  // and that a numbered exclusion (testis2, testicle) keeps its ordinary homograph (testis1, witness).
  // lumbus showed as "loin" on the card, and its entry page said "genitals".
  it("skips nouns whose second gloss is sexual, by key where a homograph is ordinary", () => {
    const keys = new Set(nounPool().map((noun) => noun.key));
    for (const key of [
      "lumbus",
      "penis",
      "vagina",
      "testis2",
      "inguen",
      "pubes2",
      "sexus",
      "coitus2",
      "compressio",
      "compressus2",
      "mistura",
      "urina",
      "hippomanes",
      "leno2",
      "perductor",
      "conciliatrix",
      "limax",
      "probrum",
      "obscenitas",
    ]) {
      assert.equal(isExcludedLemma(key), true, key);
      assert.equal(keys.has(key), false, key);
    }
    assert.equal(isExcludedLemma("testis1"), false);
    assert.ok(keys.has("testis1"));
    for (const key of ["lupa", "navis", "natura", "toga", "natis", "stercus"]) assert.ok(keys.has(key), key);
  });

  // Checks every pooled noun's first two curated glosses against sexual and sex-trade terms, so a
  // new curated definition cannot put one on the front page unnoticed. A hit is either added to the
  // exclusion lists in daily.ts and daily.rs, or reviewed as ordinary and listed here.
  it("has no pooled noun whose first two glosses are sexual", () => {
    const reviewed = new Set([
      "lupa", // she-wolf, of Romulus and Remus; "prostitute" comes second
      "congressio", // meeting; intercourse, in the sense of dealings
      "commercium", // trade; intercourse, in the sense of dealings
      "ganea", // a dive; a cheap tavern, its prostitutes mentioned in passing
      "quaestus", // gain; a trade, with "prostitution as a trade" as one example
    ]);
    const sexual =
      /\b(genital\w*|private parts|copulat\w*|carnal|intercourse|sexual\w*|prostitut\w*|pimps?|procuress|bawd\w*|harlots?|brothels?|lewd\w*|obscen\w*|testicles?|penis|vagina|semen|pubic)\b/i;
    const glosses = dictionaryDb.prepare(
      "SELECT definition FROM curated_definitions WHERE entry_key = ? AND rank <= 2 ORDER BY rank",
    );
    const flagged = nounPool()
      .filter((noun) => !reviewed.has(noun.key))
      .filter((noun) => (glosses.all(noun.key) as { definition: string }[]).some((row) => sexual.test(row.definition)))
      .map((noun) => noun.key);
    assert.deepEqual(flagged, []);
  });

  // Checks that proper names with a curated gloss (Troia, Apollo, Carthago) stay out of the pool.
  // The word of the day teaches a common noun; db-fix 0042 gave the ladder's names curated glosses.
  it("leaves proper names out of the pool", () => {
    const nominatives = new Set(nounPool().map((noun) => foldLatin(noun.nominative)));
    for (const lemma of ["troia", "apollo", "carthago", "gallia", "athenae"])
      assert.equal(nominatives.has(lemma), false, lemma);
    assert.ok(nominatives.has("vacca"));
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

  // Checks that a full cycle shows every noun exactly once, and that a week of words does not
  // cluster in one corner of the alphabet.
  // The pick used to walk the alphabetical pool (narratio, nassa, nasturtium, nasus...), which felt like repeats.
  it("walks the whole pool in a shuffled order without repeats", () => {
    const size = nounPool().length;
    const start = Date.UTC(2027, 0, 1, 18);
    const keys = new Set<string>();
    for (let day = 0; day < size; day += 1) keys.add(wordOfTheDay(new Date(start + day * 86_400_000)).key);
    assert.equal(keys.size, size);

    const week = Array.from({ length: 7 }, (_, day) => wordOfTheDay(new Date(start + day * 86_400_000)).key);
    assert.ok(new Set(week.map((key) => key[0])).size >= 4, `clustered: ${week.join(", ")}`);
  });

  // Checks the rotation hash against fixed values that the Rust service's test also pins.
  // Both services must pick the same noun on the same day.
  it("pins the rotation hash shared with the Rust service", () => {
    assert.equal(rotationHash(""), 0xab3e7c0b);
    assert.equal(rotationHash("nasus1"), 0x29e2a785);
    assert.equal(rotationHash("nasus2"), 0x121754e3);
    assert.equal(rotationHash("puella"), 0xdb2fafcb);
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
