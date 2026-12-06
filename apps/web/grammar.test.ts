import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GRAMMAR_SECTIONS } from "./src/grammar.ts";

function allText(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(allText);
  if (value && typeof value === "object") return Object.values(value).flatMap(allText);
  return [];
}

describe("grammar", () => {
  it("starts with a Verbs section covering the core verb forms", () => {
    const verbs = GRAMMAR_SECTIONS.find((section) => section.id === "verbs");
    assert.ok(verbs);
    const names = verbs.groups.flatMap((group) => group.entries.map((entry) => entry.name));
    for (const name of ["Pluperfect", "Future perfect", "Passive", "Deponent", "Imperative", "Gerundive", "Ablative absolute"]) {
      assert.ok(names.includes(name), name);
    }
  });

  it("has a Nouns section covering cases, declensions, and gender", () => {
    const nouns = GRAMMAR_SECTIONS.find((section) => section.id === "nouns");
    assert.ok(nouns);
    assert.deepEqual(
      nouns.groups.map((group) => group.id),
      ["cases", "declensions", "gender", "case-uses", "place-time"],
    );
    const names = nouns.groups.flatMap((group) => group.entries.map((entry) => entry.name));
    for (const name of ["Nominative", "Genitive", "Dative", "Accusative", "Ablative", "Vocative", "Locative", "Fifth", "Neuter"]) {
      assert.ok(names.includes(name), name);
    }
  });

  it("keeps every entry to one short sentence and one example", () => {
    const groupIds = new Set<string>();
    for (const section of GRAMMAR_SECTIONS) {
      for (const group of section.groups) {
        assert.ok(!groupIds.has(`${section.id}/${group.id}`), group.id);
        groupIds.add(`${section.id}/${group.id}`);
        const names = new Set<string>();
        for (const entry of group.entries) {
          assert.ok(!names.has(entry.name), `${group.id}: ${entry.name}`);
          names.add(entry.name);
          assert.ok(entry.latin && entry.english, entry.name);
          assert.equal(entry.explain.match(/[.!?](\s|$)/g)?.length, 1, `${entry.name} explanation is one sentence`);
          assert.ok(entry.explain.length <= 110, `${entry.name} explanation is short`);
        }
      }
    }
  });

  it("uses no em dashes", () => {
    for (const text of allText(GRAMMAR_SECTIONS)) assert.ok(!text.includes("—"), text);
  });
});
