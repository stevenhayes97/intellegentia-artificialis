import assert from "node:assert/strict";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { createApp } from "./app.ts";
import { dictionaryDb } from "./dictionary/db.ts";
import { lookupParadigm } from "./dictionary/paradigm-lookup.ts";

function cell(hit: ReturnType<typeof lookupParadigm>, label: string, index: number): string | undefined {
  return hit?.table?.rows.find((row) => row.label === label)?.cells[index];
}

describe("lookupParadigm", () => {
  // Checks that dictionary nouns of several declensions (puella, amicus, corpus, manus) are found and declined with the right forms.
  // The paradigm table is a study aid, so each declension type must give correct endings.
  it("finds a dictionary noun and declines it", () => {
    const puella = lookupParadigm("puella", "noun");
    assert.equal(puella?.word.key, "puella");
    assert.equal(puella?.word.gloss, "girl");
    assert.equal(puella?.table?.kind, "declension");
    assert.equal(cell(puella, "Nominative", 0), "puella");
    assert.equal(cell(puella, "Genitive", 0), "puellae");
    assert.equal(cell(puella, "Ablative", 0), "puellā");

    const amicus = lookupParadigm("amicus", "noun");
    assert.equal(amicus?.word.class, "noun");
    assert.equal(cell(amicus, "Nominative", 0), "amīcus");

    const corpus = lookupParadigm("corpus", "noun");
    assert.equal(corpus?.table?.kind, "declension");
    assert.equal(cell(corpus, "Genitive", 0), "corporis");
    assert.equal(cell(corpus, "Nominative", 1), "corpora");

    const manus = lookupParadigm("manus", "noun");
    assert.equal(manus?.word.declension, 4);
    assert.equal(cell(manus, "Dative", 0), "manuī");
    assert.equal(cell(manus, "Ablative", 0), "manū");
    assert.equal(cell(manus, "Genitive", 1), "manuum");
  });

  // Checks that dictionary verbs (amo and irregular sum) are found and conjugated with the right forms.
  // Students look up conjugations here, and sum is irregular, so it must not be built from the regular pattern.
  it("finds a dictionary verb and conjugates it", () => {
    const amo = lookupParadigm("amo", "verb");
    assert.equal(amo?.word.class, "verb");
    assert.equal(amo?.table?.kind, "conjugation");
    assert.equal(cell(amo, "I", 0), "amo");
    assert.equal(cell(amo, "they", 2), "amabunt");

    const sum = lookupParadigm("sum", "verb");
    assert.equal(cell(sum, "I", 0), "sum");
    assert.equal(cell(sum, "he, she, it", 0), "est");
    assert.equal(cell(sum, "they", 2), "erunt");
  });

  // Checks that a word with namesakes gives the usual one, not a rare one that also has a definition.
  // Definitions for the rare namesakes (db-fix 0082) had made anus "anus", litus "a smearing" and meto "measure".
  it("prefers the usual word among namesakes", () => {
    for (const [query, kind, key] of [
      ["litus", "noun", "litus3"],
      ["anus", "noun", "anus3"],
      ["bonum", "noun", "bonum2"],
      ["alius", "noun", "alius2"],
      ["meto", "verb", "meto2"],
      ["desero", "verb", "desero2"],
      ["luo", "verb", "luo2"],
      ["caelum", "noun", "caelum2"],
      ["ius", "noun", "jus2"],
      ["dico", "verb", "dico2"],
      ["Creta", "noun", "Creta1"],
      ["gallus", "noun", "gallus1"],
    ] as const) {
      assert.equal(lookupParadigm(query, kind)?.word.key, key, query);
    }
  });

  // Checks that an entry whose stored part of speech is wrong is still ranked as the verb its word page shows.
  // Lewis & Short's volo (want) is stored as "adj.adv.", so the verb lookup gave volo (fly).
  it("ranks namesakes by the class their word page shows", () => {
    const volo = lookupParadigm("volo", "verb");
    assert.equal(volo?.word.gloss, "want");
    assert.equal(volo?.word.principal, "volō, velle, voluī");
    assert.equal(lookupParadigm("dissero", "verb")?.word.gloss, "discourse");
  });

  // Checks that the reviewed exceptions win where the longer article belongs to the less usual word, and only for their own class.
  // A beginner looking up edo wants "eat", not "give forth"; edo as a noun is still "big eater".
  it("prefers a reviewed usual word over a longer article", () => {
    assert.equal(lookupParadigm("edo", "verb")?.word.gloss, "eat");
    assert.equal(lookupParadigm("edo", "noun")?.word.key, "edo3");
    assert.equal(lookupParadigm("malum", "noun")?.word.gloss, "evil");
    assert.equal(cell(lookupParadigm("malum", "noun"), "Genitive", 0), "malī");
    assert.equal(lookupParadigm("lego", "verb")?.word.gloss, "read");
    assert.equal(lookupParadigm("appello", "verb")?.word.gloss, "call");
    assert.equal(lookupParadigm("liber", "noun")?.word.gloss, "book");
    assert.equal(cell(lookupParadigm("liber", "noun"), "Genitive", 0), "librī");
  });

  // Checks that the exceptions list has no duplicates, that every key is a dictionary entry, and that each spelling has one.
  // A mistyped key would silently do nothing, and two for one spelling would compete.
  it("lists only real entries as usual namesakes", () => {
    const keys = JSON.parse(
      readFileSync(new URL("./dictionary/usual-namesakes.json", import.meta.url), "utf8"),
    ) as string[];
    const entry = dictionaryDb.prepare("SELECT 1 FROM entries WHERE entry_key = ?");
    for (const key of keys) assert.ok(entry.get(key), key);
    assert.equal(new Set(keys.map((key) => key.replace(/\d+$/, ""))).size, keys.length);
  });

  // Checks that a word not in the dictionary, or a blank query, returns null.
  // The tool must not invent a table for a word that does not exist in Latin.
  it("rejects a word that is not in the dictionary", () => {
    assert.equal(lookupParadigm("zzzznotlatin", "noun"), null);
    assert.equal(lookupParadigm("   ", "verb"), null);
  });
});

describe("GET /api/paradigm", () => {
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

  // Checks that GET /api/paradigm returns ok with a declension table for puella.
  // This is the endpoint the web app calls, so it must wire the lookup into an HTTP response.
  it("returns the paradigm for a dictionary word", async () => {
    const res = await fetch(`${base}/api/paradigm?q=puella&kind=noun`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { ok: boolean; table: { kind: string } };
    assert.equal(body.ok, true);
    assert.equal(body.table.kind, "declension");
  });

  // Checks that GET /api/paradigm answers 404 with code not_found for an unknown word.
  // The web app relies on this error code to show a not-found message instead of a broken table.
  it("404s an unknown word", async () => {
    const res = await fetch(`${base}/api/paradigm?q=zzzznotlatin&kind=noun`);
    assert.equal(res.status, 404);
    const body = (await res.json()) as { ok: boolean; error: { code: string } };
    assert.equal(body.ok, false);
    assert.equal(body.error.code, "not_found");
  });
});
