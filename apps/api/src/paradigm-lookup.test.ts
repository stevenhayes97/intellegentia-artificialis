import assert from "node:assert/strict";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { createApp } from "./app.ts";
import { lookupParadigm } from "./dictionary/paradigm-lookup.ts";

function cell(hit: ReturnType<typeof lookupParadigm>, label: string, index: number): string | undefined {
  return hit?.table?.rows.find((row) => row.label === label)?.cells[index];
}

describe("lookupParadigm", () => {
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

  it("finds a dictionary verb and conjugates it", () => {
    const amo = lookupParadigm("amo", "verb");
    assert.equal(amo?.word.class, "verb");
    assert.equal(amo?.table?.kind, "conjugation");
    assert.equal(cell(amo, "I", 0), "amo");
    assert.equal(cell(amo, "they", 2), "āmabunt");

    const sum = lookupParadigm("sum", "verb");
    assert.equal(cell(sum, "I", 0), "sum");
    assert.equal(cell(sum, "he, she, it", 0), "est");
    assert.equal(cell(sum, "they", 2), "erunt");
  });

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

  it("returns the paradigm for a dictionary word", async () => {
    const res = await fetch(`${base}/api/paradigm?q=puella&kind=noun`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { ok: boolean; table: { kind: string } };
    assert.equal(body.ok, true);
    assert.equal(body.table.kind, "declension");
  });

  it("404s an unknown word", async () => {
    const res = await fetch(`${base}/api/paradigm?q=zzzznotlatin&kind=noun`);
    assert.equal(res.status, 404);
    const body = (await res.json()) as { ok: boolean; error: { code: string } };
    assert.equal(body.ok, false);
    assert.equal(body.error.code, "not_found");
  });
});
