import assert from "node:assert/strict";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { createApp } from "./app.ts";
import { dictionaryDb } from "./dictionary/db.ts";
import {
  DEFAULT_FLASHCARD_COUNT,
  FLASHCARD_DATA,
  FLASHCARD_PARTS,
  allFlashcards,
  buildCard,
  buildDeck,
  candidateKeys,
  drawFlashcards,
  flashcardThemes,
  matchesFilters,
  parseFlashcardQuery,
  resolveLadderWord,
  type Flashcard,
  type FlashcardRequest,
} from "./flashcards.ts";
import { VOCABULARY_UNITS } from "./vocabulary-ladder.ts";

const ladderWords = VOCABULARY_UNITS.flatMap((unit) => unit.words.map((word) => ({ word, unit: unit.number })));
const entryExists = dictionaryDb.prepare("SELECT 1 FROM entries WHERE entry_key = ?");

function card(word: string): Flashcard {
  const unit = ladderWords.find((item) => item.word === word)!.unit;
  const built = buildCard(word, unit);
  assert.ok(built.ok, `${word}: ${built.ok ? "" : built.reason}`);
  return built.card;
}

function request(overrides: Partial<FlashcardRequest> = {}): FlashcardRequest {
  const parsed = parseFlashcardQuery({});
  assert.ok(parsed.ok);
  return { ...parsed.request, ...overrides };
}

describe("flashcard data", () => {
  // Checks that every ladder word makes a card, except the few the data file skips with a reason.
  // The deck is the ladder; a word that silently fails to build would never be practised.
  it("makes a card from every ladder word not listed under skip", () => {
    const failures = ladderWords.flatMap(({ word, unit }) => {
      const built = buildCard(word, unit);
      return built.ok || built.skipped ? [] : [`${word}: ${built.reason}`];
    });
    assert.deepEqual(failures, []);
    assert.equal(allFlashcards().length, ladderWords.length - Object.keys(FLASHCARD_DATA.skip).length);
  });

  // Checks that each data-file line names a real ladder word or dictionary entry, and is still needed.
  // Stale lines would hide a typo (a pick that never applies) or keep overrides for words since removed from the ladder.
  it("lists only ladder words and real dictionary entries", () => {
    const words = new Set(ladderWords.map((item) => item.word));
    for (const [word, key] of Object.entries(FLASHCARD_DATA.entries)) {
      assert.ok(words.has(word), `entries: ${word} is not on the ladder`);
      assert.ok(entryExists.get(key), `entries: ${key} is not a dictionary entry`);
    }
    for (const word of Object.keys(FLASHCARD_DATA.skip)) assert.ok(words.has(word), `skip: ${word}`);
    const used = new Set(
      ladderWords.flatMap(({ word }) => {
        const resolved = resolveLadderWord(word);
        return resolved.ok ? [resolved.key] : [];
      }),
    );
    for (const key of [...Object.keys(FLASHCARD_DATA.glosses), ...Object.keys(FLASHCARD_DATA.cards)]) {
      assert.ok(used.has(key), `${key} is not the entry of any ladder word`);
    }
  });

  // Checks that every ladder word with several dictionary entries has its sense chosen in the data file.
  // Picking the first homograph gave malus "mast", volo "want" in the sky unit, and liber "children".
  it("never guesses between homographs", () => {
    const ambiguous = ladderWords.filter(({ word }) => {
      if (FLASHCARD_DATA.entries[word] || FLASHCARD_DATA.skip[word]) return false;
      return candidateKeys(word).length > 1 && !resolveLadderWord(word).ok;
    });
    assert.deepEqual(ambiguous, []);
    assert.equal(card("malus").english, "bad");
    assert.equal(card("volo").english, "to fly");
    assert.equal(card("liber").english, "book");
    assert.equal(card("ius").english, "law");
  });

  // Checks that every card has English, Latin, and pronunciation, every noun a declension and gender,
  // every verb its conjugation or the irregular flag, and every inflected adjective its declension.
  // These are what the back of the card shows; a blank there teaches nothing.
  it("fills the back of every card", () => {
    for (const item of allFlashcards()) {
      const label = `${item.key} (${item.part})`;
      assert.ok(item.english.trim(), label);
      assert.ok(item.forms.length > 0 && item.forms.every((form) => form.trim()), label);
      assert.ok(
        item.forms.every((form) => !/[̀-ͯāēīōūăĕĭŏŭ]/.test(form)),
        `${label}: marked vowels`,
      );
      assert.ok(item.pronunciation, `${label}: pronunciation`);
      if (item.part === "noun") {
        assert.equal(item.forms.length, 2, `${label}: nominative and genitive`);
        assert.ok(item.declension && item.declension >= 1 && item.declension <= 5, `${label}: declension`);
        assert.ok(item.gender, `${label}: gender`);
      }
      if (item.part === "verb") {
        assert.ok(item.irregular || item.conjugation, `${label}: conjugation`);
        assert.ok(item.forms.length >= 2, `${label}: principal parts`);
        assert.ok(item.english.startsWith("to "), `${label}: ${item.english}`);
      }
      if (item.part === "adjective" && item.forms.length > 1) assert.ok(item.declension, `${label}: declension`);
    }
  });

  // Checks the card backs for one word of each kind, in the order the user asked for.
  // nominative / genitive, declension, gender, pronunciation for nouns, and the same idea for verbs and adjectives.
  it("shows the expected forms for each kind of word", () => {
    assert.deepEqual(
      (({ english, forms, declension, gender, pronunciation }) => ({
        english,
        forms,
        declension,
        gender,
        pronunciation,
      }))(card("puella")),
      { english: "girl", forms: ["puella", "puellae"], declension: 1, gender: "feminine", pronunciation: "pu-EHL-lah" },
    );
    assert.deepEqual(card("amo").forms, ["amo", "amare", "amavi", "amatum"]);
    assert.equal(card("amo").conjugation, 1);
    assert.deepEqual(card("capio").forms, ["capio", "capere", "cepi", "captum"]);
    assert.deepEqual(card("sum").forms, ["sum", "esse", "fui", "futurus"]);
    assert.equal(card("sum").irregular, true);
    assert.deepEqual(card("arbitror").forms, ["arbitror", "arbitrari", "arbitratus sum"]);
    assert.deepEqual(card("bonus").forms, ["bonus", "bona", "bonum"]);
    assert.deepEqual(card("fortis").forms, ["fortis", "forte"]);
    assert.deepEqual(card("acer").forms, ["acer", "acris", "acre"]);
    assert.deepEqual(card("velox").forms, ["velox", "velocis"]);
    assert.deepEqual(card("liberi").forms, ["liberi", "liberorum"]);
    assert.deepEqual(card("tres").forms, ["tres", "tria"]);
    assert.deepEqual(card("et").forms, ["et"]);
    assert.equal(card("et").part, "conjunction");
  });

  // Checks the data file's repairs of dictionary import errors.
  // The word page still shows these entries as imported; the cards must not teach the mistakes.
  it("repairs known dictionary errors on the cards", () => {
    assert.deepEqual([card("via").forms, card("via").declension, card("via").gender], [["via", "viae"], 1, "feminine"]);
    assert.equal(card("lux").gender, "feminine");
    assert.deepEqual(card("niger").forms, ["niger", "nigra", "nigrum"]);
    assert.equal(card("polliceor").part, "verb");
    assert.equal(card("medicus").part, "noun");
  });
});

describe("flashcard deck build", () => {
  // Checks that the build drops no ladder word except the data file's deliberate skips, and reports any it does drop.
  // A changed database could otherwise shrink the deck without anyone noticing; the server logs this list at startup.
  it("drops no word beyond the skip list", () => {
    const build = buildDeck();
    assert.deepEqual(build.dropped, []);
    assert.equal(build.cards.length, ladderWords.length - Object.keys(FLASHCARD_DATA.skip).length);
  });

  // Checks that a word whose dictionary entry throws is dropped and reported, and the rest of the deck still builds.
  // One bad row used to fail the whole build, so every flashcard request returned a 500 and rebuilt the deck again.
  it("survives a word that throws while loading", () => {
    const build = buildDeck("i", (word, unit, letterform) => {
      if (word === "puella") throw new Error("corrupt row");
      return buildCard(word, unit, letterform);
    });
    assert.deepEqual(build.dropped, [{ word: "puella", reason: "error: corrupt row" }]);
    assert.equal(build.cards.length, allFlashcards().length - 1);
    assert.ok(!build.cards.some((item) => item.key === "puella"));
  });
});

describe("flashcard filters", () => {
  // Checks the defaults: 25 cards, every theme, declensions 1 and 2, every part of speech, every conjugation.
  // These are the form's defaults; an empty query must give the same deck the untouched form asks for.
  it("defaults to 25 cards, declensions 1 and 2, and every part of speech", () => {
    const parsed = parseFlashcardQuery({});
    assert.ok(parsed.ok);
    assert.equal(parsed.request.count, DEFAULT_FLASHCARD_COUNT);
    assert.equal(DEFAULT_FLASHCARD_COUNT, 25);
    assert.deepEqual(parsed.request.theme, { kind: "all" });
    assert.deepEqual([...parsed.request.declensions], [1, 2]);
    assert.deepEqual([...parsed.request.parts], [...FLASHCARD_PARTS]);
    assert.deepEqual([...parsed.request.conjugations], [1, 2, 3, 4, 0]);
  });

  // Checks that bad counts and themes are refused and that list values are read from comma lists.
  it("parses and validates the query", () => {
    assert.equal(parseFlashcardQuery({ count: "0" }).ok, false);
    assert.equal(parseFlashcardQuery({ count: "101" }).ok, false);
    assert.equal(parseFlashcardQuery({ count: "abc" }).ok, false);
    assert.equal(parseFlashcardQuery({ theme: "unit:99" }).ok, false);
    assert.equal(parseFlashcardQuery({ theme: "level:master" }).ok, false);
    const parsed = parseFlashcardQuery({
      count: "10",
      theme: "level:elementary",
      parts: "noun,verb",
      declensions: "3",
      conjugations: "1,irregular",
    });
    assert.ok(parsed.ok);
    assert.deepEqual(parsed.request.theme, { kind: "level", level: "elementary" });
    assert.deepEqual([...parsed.request.parts], ["noun", "verb"]);
    assert.deepEqual([...parsed.request.declensions], [3]);
    assert.deepEqual([...parsed.request.conjugations], [1, 0]);
    const none = parseFlashcardQuery({ parts: "" });
    assert.ok(none.ok);
    assert.equal(none.request.parts.size, 0);
  });

  // Checks that declensions limit nouns and adjectives, conjugations limit verbs, and other words pass.
  // A first-and-second adjective (bonus) belongs to both 1 and 2; a third-declension one (fortis) only to 3.
  it("applies declensions to nouns and adjectives, conjugations to verbs", () => {
    const only = (declensions: number[], conjugations = [1, 2, 3, 4, 0]) =>
      request({ declensions: new Set(declensions), conjugations: new Set(conjugations) });
    assert.equal(matchesFilters(card("puella"), only([1])), true);
    assert.equal(matchesFilters(card("pater"), only([1, 2])), false);
    assert.equal(matchesFilters(card("bonus"), only([2])), true);
    assert.equal(matchesFilters(card("fortis"), only([1, 2])), false);
    assert.equal(matchesFilters(card("fortis"), only([3])), true);
    assert.equal(matchesFilters(card("et"), only([])), true);
    assert.equal(matchesFilters(card("amo"), only([1, 2], [2])), false);
    assert.equal(matchesFilters(card("sum"), only([1, 2], [0])), true);
    assert.equal(matchesFilters(card("puella"), request({ parts: new Set(["verb"]) })), false);
  });

  // Checks that a deck has the asked number of distinct cards, all passing the filters and from the theme.
  it("draws a deck from the theme and filters", () => {
    const req = request({ count: 25, theme: { kind: "unit", unit: 1 } });
    const deck = drawFlashcards(req);
    assert.equal(deck.cards.length, 25);
    assert.equal(new Set(deck.cards.map((item) => item.key)).size, 25);
    for (const item of deck.cards) {
      assert.equal(item.unit, 1);
      assert.ok(matchesFilters(item, req));
    }
    assert.ok(deck.available >= 25);
  });

  // Checks that a deck asking for more than the filters allow returns every match and says how many there are.
  it("returns every match when the filters allow fewer cards than asked", () => {
    const deck = drawFlashcards(
      request({ count: 100, theme: { kind: "unit", unit: 1 }, parts: new Set(["conjunction"]) }),
    );
    assert.equal(deck.cards.length, deck.available);
    assert.ok(deck.available > 0 && deck.available < 100);
  });

  // Checks that the theme list has every unit with a card count.
  it("lists every ladder unit as a theme", () => {
    const themes = flashcardThemes();
    assert.equal(themes.length, VOCABULARY_UNITS.length);
    assert.ok(themes.every((theme) => theme.cards >= 15));
  });
});

describe("flashcard routes", () => {
  let server: Server;
  let base: string;

  before(async () => {
    server = createApp().listen(0, "127.0.0.1");
    await once(server, "listening");
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(async () => {
    server.close();
    await once(server, "close");
  });

  // Checks that GET /api/flashcards answers a default deck of 25 and refuses a bad count.
  it("GET /api/flashcards", async () => {
    const res = await fetch(`${base}/api/flashcards`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { ok: boolean; cards: Flashcard[]; available: number };
    assert.equal(body.ok, true);
    assert.equal(body.cards.length, 25);
    const bad = await fetch(`${base}/api/flashcards?count=500`);
    assert.equal(bad.status, 400);
  });

  // Checks that the J letterform reaches the cards (iuvenis becomes juvenis).
  it("honours letterform=j", async () => {
    const res = await fetch(`${base}/api/flashcards?theme=unit:9&parts=noun&declensions=3&count=100&letterform=j`);
    const body = (await res.json()) as { cards: Flashcard[] };
    assert.ok(body.cards.some((item) => item.forms[0] === "juvenis"));
  });

  // Checks that GET /api/flashcards/themes lists the units.
  it("GET /api/flashcards/themes", async () => {
    const res = await fetch(`${base}/api/flashcards/themes`);
    const body = (await res.json()) as { ok: boolean; themes: Array<{ unit: number; title: string }> };
    assert.equal(body.ok, true);
    assert.equal(body.themes[0]?.title, "Familia");
  });
});
