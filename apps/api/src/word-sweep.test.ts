// db-fix 0069: what the sweep of 2,000 Lewis & Short entries repaired stays repaired.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadWord, type SenseNode } from "./dictionary/word.ts";

const page = (key: string) => {
  const found = loadWord(key);
  assert.ok(found, `${key} has no entry`);
  return found;
};
const flatten = (nodes: SenseNode[]): string[] => nodes.flatMap((node) => [node.text, ...flatten(node.children)]);
const text = (key: string) => {
  const found = page(key);
  return [found.lewisShortHeader ?? "", ...flatten(found.lewisShort)].join("\n");
};
const sweep = JSON.parse(
  readFileSync(new URL("../db-fixes/0069-lewis-short-word-sweep.json", import.meta.url), "utf8"),
);

describe("swept Lewis & Short entries", () => {
  // Checks a sample of scan errors, broken words, and lost points that the sweep corrected.
  // Each one is a word a learner could not look up or a citation they could not read.
  it("have no scan errors", () => {
    for (const [key, wrong, right] of [
      ["pater", "quemeunque", "quemcunque"],
      ["statuo", "tempium", "templum"],
      ["custodio", "cu-stōdītē", "custōdītē"],
      ["pagina", "accountbooks", "account-books"],
      ["nummus", "Juv 14", "Juv. 14"],
      // Cicero, Orator 229, as the text has it: the scan lost a letter with the space.
      ["volvo", "traic amus", "traiciamus"],
    ] as const) {
      const all = text(key);
      assert.ok(!all.includes(wrong), `${key}: ${wrong}`);
      assert.ok(all.includes(right), `${key}: ${right}`);
    }
  });

  // Checks that the end of the opening line ("A.", "salus.") is not listed as definition 1.
  // It is not a meaning, and it pushed the real first definition down the page.
  it("start with a definition, and keep the opening line above it", () => {
    for (const [key, header, first] of [
      ["saluto", /\[salus\]/, /To keep safe/],
      ["clamo", /v\. n\. and a\. \[Sanscr/, /./],
      ["subsequor", /v\. n\. and a\.$/, /^To follow close/],
      ["filia", /f\.,?$/, /^\[filius\], a daughter/],
    ] as const) {
      const found = page(key);
      assert.match(found.lewisShortHeader ?? "", header, key);
      assert.match(found.lewisShort[0].text, first, key);
    }
  });

  // Checks that numbered definitions hang from the heading Lewis & Short print them under.
  // Under the wrong one, a phrase such as "optimum est" reads as part of another meaning.
  it("are nested as printed", () => {
    const bonus = page("bonus").lewisShort;
    const predicative = bonus.find((node) => node.text === "Predicative use.");
    const impersonal = predicative?.children.find((node) => node.text === "Impers.");
    assert.deepEqual(
      impersonal?.children.slice(1).map((node) => node.text),
      ["Melius est.", "Optimum est."],
    );
    const tertio = page("tertius")
      .lewisShort.flatMap((node) => node.children)
      .find((node) => node.text === "Tertĭō.");
    assert.equal(tertio?.children.length, 3);
  });

  // Checks intervectus and intervello, whose articles were printed at the end of intervallum.
  // A search for either found nothing, and intervallum had two meanings that were not its own.
  it("hold only their own article", () => {
    assert.doesNotMatch(text("intervallum"), /carried up|to pluck/i);
    assert.match(text("intervectus"), /Carried up/);
    assert.match(text("intervello"), /To pluck/);
  });

  // Checks every rebuilt entry against the number of definitions the data file gives it.
  // The fix skips an entry whose rows no longer match, so a later change could undo it unseen.
  it("have the outline the fix gives them", () => {
    const count = (nodes: SenseNode[]): number => nodes.reduce((n, node) => n + 1 + count(node.children), 0);
    const depths = (nodes: SenseNode[], depth = 0): string =>
      nodes.map((node) => depth + depths(node.children, depth + 1)).join("");
    for (const [key, outline] of Object.entries<string>(sweep.outline)) {
      const found = page(key);
      assert.equal(count(found.lewisShort), outline.length, key);
      assert.equal(depths(found.lewisShort), outline, key);
    }
  });
});
