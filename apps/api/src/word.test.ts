import assert from "node:assert/strict";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { createApp } from "./app.ts";
import type { SenseNode, WordDetail } from "./dictionary/word.ts";

describe("GET /api/words/:key", () => {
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

  it("returns puella with a first-declension table, custom text, and Lewis & Short", async () => {
    const body = await getWord(base, "puella");
    assert.equal(body.word.key, "puella");
    assert.equal(body.word.headword, "pŭella");
    assert.equal(body.word.principal, "pŭella, ae");
    assert.equal(body.word.class, "noun");
    assert.equal(body.word.gloss, "girl");
    assert.equal(body.word.declension, 1);
    assert.equal(body.word.conjugation, null);

    assert.equal(body.table?.kind, "declension");
    const nominative = body.table?.rows.find((row) => row.label === "Nominative");
    const accusative = body.table?.rows.find((row) => row.label === "Accusative");
    assert.deepEqual(nominative?.cells, ["puella", "puellae"]);
    assert.equal(accusative?.cells[0], "puellam");

    assert.deepEqual(
      body.customDefinition.map((item) => item.rank),
      [1, 3, 4],
    );
    assert.equal(body.customSentence?.latin, "Puella rosam in horto carpit");
    assert.equal(body.customSentence?.english, "The girl picks a rose in the garden");

    const literal = findSense(body.lewisShort, "Lit.");
    assert.ok(literal);
    assert.ok(literal.children.length > 0);
  });

  it("accepts a unique case-insensitive key", async () => {
    const body = await getWord(base, "Puella");
    assert.equal(body.word.key, "puella");
  });

  it("returns a fourth-conjugation table for audio", async () => {
    const body = await getWord(base, "audio");
    assert.equal(body.word.class, "verb");
    assert.equal(body.word.conjugation, 4);
    assert.equal(body.word.principal, "audĭo, īvi or ii, itum, 4");
    assert.equal(body.table?.kind, "conjugation");
    assert.deepEqual(body.table?.columns, ["Person", "Present", "Imperfect", "Future"]);
    assert.equal(body.table?.rows[0]?.cells[0], "audio");
    assert.equal(body.table?.rows[1]?.cells[0], "audis");
    assert.equal(body.table?.rows[2]?.cells[0], "audit");
  });

  it("returns corpus without a table", async () => {
    const body = await getWord(base, "corpus");
    assert.equal(body.word.declension, 3);
    assert.equal(body.table, null);
    assert.ok(body.customDefinition.length > 0);
  });

  it("treats amicus as missing and amicus2 as the noun", async () => {
    const missing = await fetch(`${base}/api/words/amicus`);
    assert.equal(missing.status, 404);
    const missingBody = (await missing.json()) as { ok: boolean; error: { code: string } };
    assert.equal(missingBody.ok, false);
    assert.equal(missingBody.error.code, "not_found");

    const body = await getWord(base, "amicus2");
    assert.equal(body.word.key, "amicus2");
    assert.equal(body.word.class, "noun");
    assert.equal(body.word.partOfSpeech, "noun");
    assert.equal(body.table?.kind, "declension");
    assert.equal(body.table?.rows[0]?.cells[0], "amicus");
  });

  it("404s an unknown key", async () => {
    const response = await fetch(`${base}/api/words/not-a-word-zz`);
    assert.equal(response.status, 404);
    const body = (await response.json()) as { error: { code: string; message: string } };
    assert.equal(body.error.code, "not_found");
    assert.equal(body.error.message, "No entry for that word.");
  });
});

async function getWord(base: string, key: string): Promise<WordDetail> {
  const response = await fetch(`${base}/api/words/${encodeURIComponent(key)}`);
  assert.equal(response.status, 200);
  return (await response.json()) as WordDetail;
}

function findSense(nodes: SenseNode[], text: string): SenseNode | undefined {
  for (const node of nodes) {
    if (node.text === text) return node;
    const child = findSense(node.children, text);
    if (child) return child;
  }
  return undefined;
}
