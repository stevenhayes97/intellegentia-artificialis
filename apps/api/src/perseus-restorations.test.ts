// db-fix 0062: text the import lost stays restored.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadWord, type SenseNode } from "./dictionary/word.ts";

const flatten = (nodes: SenseNode[]): string[] => nodes.flatMap((n) => [n.text, ...flatten(n.children)]);
const article = (key: string) => {
  const found = loadWord(key);
  assert.ok(found, `${key} has no entry`);
  return flatten(found.lewisShort).join("\n");
};

test("entries the import left without a definition have one", () => {
  assert.match(article("rite"), /according to religious ceremonies/);
  assert.match(article("criminor"), /to accuse one of crime/);
  assert.match(article("pergula"), /A projection or shed/);
  assert.match(article("diu"), /By day/);
});

test("words cut out of a definition are back", () => {
  assert.match(article("Lycurgus"), /Ly̆-curgīdes, ae/);
  assert.doesNotMatch(article("Aristarchus"), /, , ,/);
});

test("dagger articles have their own entries and no longer trail the word before", () => {
  for (const [key, meaning, host] of [
    ["fucus1", /[Rr]ock-lichen/, "fucosus"],
    ["gaza1", /royal treasure/, "Gavius"],
    ["acanthus1", /bear's-breech/, "Acanthius"],
    ["mannus1", /Gallic horse/, "mannulus"],
  ] as const) {
    assert.match(article(key), meaning);
    assert.doesNotMatch(article(host), meaning);
  }
});
