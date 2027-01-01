import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { describe, it } from "node:test";
import { createApp } from "./app.ts";
import {
  DAILY_VOCABULARY_DATA,
  DAILY_VOCABULARY_DAYS,
  DAILY_VOCABULARY_SIZE,
  dailyVocabulary,
  dailyVocabularyRotation,
} from "./daily-vocabulary.ts";
import { dictionaryDb } from "./dictionary/db.ts";
import { allFlashcards } from "./flashcards.ts";

const DAY_MS = 86_400_000;
const NOON = Date.parse("2027-01-04T18:00:00.000Z");

function keysOn(instant: Date): string[] {
  return dailyVocabulary(instant).map((card) => card.key);
}

describe("daily vocabulary", () => {
  // Checks that the five words hold all day and change at midnight in Chicago, as the word of the day does.
  it("changes at Chicago midnight", () => {
    const start = keysOn(new Date("2027-01-04T06:00:00.000Z"));
    assert.deepEqual(keysOn(new Date("2027-01-05T05:59:59.999Z")), start);
    assert.notDeepEqual(keysOn(new Date("2027-01-05T06:00:00.000Z")), start);
  });

  // Checks two years of days: five complete cards each, and no word twice.
  // Words come from the dictionary by rank, so a bad entry would otherwise show as a gap on its day.
  it("gives two years of complete cards without repeating", () => {
    const shown = new Set<string>();
    for (let day = 0; day < DAILY_VOCABULARY_DAYS; day += 1) {
      const cards = dailyVocabulary(new Date(NOON + day * DAY_MS));
      assert.equal(cards.length, DAILY_VOCABULARY_SIZE, `day ${day}`);
      for (const card of cards) {
        shown.add(card.key);
        assert.match(card.forms[0]!, /^[a-z]/, `${card.key}: not a name, and has a first form`);
        assert.ok(card.pronunciation, `${card.key}: pronunciation`);
        if (card.part === "noun") assert.ok(card.forms.length === 2 && card.gender, `${card.key}: genitive and gender`);
        if (card.part === "verb") {
          assert.match(card.english, /^(to (?!(can|may|ought|must)\b)|it )/, `${card.key}: ${card.english}`);
        }
      }
    }
    assert.equal(shown.size, DAILY_VOCABULARY_DAYS * DAILY_VOCABULARY_SIZE);
  });

  // Checks that the graded vocabulary is in the pool, except proper names: those are the words the site teaches first.
  it("includes the graded vocabulary", () => {
    const pool = new Set(dailyVocabularyRotation());
    const missing = allFlashcards().filter((card) => !/^\p{Lu}/u.test(card.key) && !pool.has(card.key));
    assert.deepEqual(
      missing.map((card) => card.key),
      [],
    );
  });

  // Checks that each data-file line still names an entry, so a renamed key cannot leave a correction that never applies.
  it("lists only words it uses or real entries it skips", () => {
    const pool = new Set(dailyVocabularyRotation());
    for (const key of Object.keys(DAILY_VOCABULARY_DATA.english)) assert.ok(pool.has(key), `english: ${key}`);
    for (const key of Object.keys(DAILY_VOCABULARY_DATA.skip)) {
      assert.ok(dictionaryDb.prepare("SELECT 1 FROM entries WHERE entry_key = ?").get(key), `skip: ${key}`);
    }
  });

  // Checks that the route answers the day's five words and is never cached past midnight.
  it("GET /api/daily-vocabulary", async () => {
    const server = createApp().listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      const { port } = server.address() as AddressInfo;
      const res = await fetch(`http://127.0.0.1:${port}/api/daily-vocabulary`);
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("cache-control"), "no-store");
      assert.deepEqual(await res.json(), { ok: true, cards: dailyVocabulary(new Date()) });
    } finally {
      server.close();
      await once(server, "close");
    }
  });
});
