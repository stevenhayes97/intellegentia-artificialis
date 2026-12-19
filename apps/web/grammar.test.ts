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
  // Checks that the grammar page has a Verbs section covering the core verb topics (pluperfect, future perfect, passive, deponent, imperative, gerundive, ablative absolute).
  // These are the verb topics students need most often, and a dropped entry would leave a gap in the reference.
  it("starts with a Verbs section covering the core verb forms", () => {
    const verbs = GRAMMAR_SECTIONS.find((section) => section.id === "verbs");
    assert.ok(verbs);
    const names = verbs.groups.flatMap((group) => group.entries.map((entry) => entry.name));
    for (const name of [
      "Pluperfect",
      "Future perfect",
      "Passive",
      "Deponent",
      "Imperative",
      "Gerundive",
      "Ablative absolute",
    ]) {
      assert.ok(names.includes(name), name);
    }
  });

  // Checks that the Nouns section has its five groups in order and covers every case, the fifth declension and neuter gender.
  // The order and coverage define how students move through the noun reference.
  it("has a Nouns section covering cases, declensions, and gender", () => {
    const nouns = GRAMMAR_SECTIONS.find((section) => section.id === "nouns");
    assert.ok(nouns);
    assert.deepEqual(
      nouns.groups.map((group) => group.id),
      ["cases", "declensions", "gender", "case-uses", "place-time"],
    );
    const names = nouns.groups.flatMap((group) => group.entries.map((entry) => entry.name));
    for (const name of [
      "Nominative",
      "Genitive",
      "Dative",
      "Accusative",
      "Ablative",
      "Vocative",
      "Locative",
      "Fifth",
      "Neuter",
    ]) {
      assert.ok(names.includes(name), name);
    }
  });

  // Checks that the Adjectives section covers both declension types, agreement, and comparison, and comes before Adverbs.
  // Adverbs are built from adjectives, so students meet the adjective forms first.
  it("has an Adjectives section before Adverbs covering declensions, agreement, and comparison", () => {
    const ids = GRAMMAR_SECTIONS.map((section) => section.id);
    assert.ok(ids.indexOf("adjectives") >= 0 && ids.indexOf("adjectives") < ids.indexOf("adverbs"));
    const adjectives = GRAMMAR_SECTIONS.find((section) => section.id === "adjectives");
    assert.ok(adjectives);
    assert.deepEqual(
      adjectives.groups.map((group) => group.id),
      ["declensions", "agreement", "comparison"],
    );
    const names = adjectives.groups.flatMap((group) => group.entries.map((entry) => entry.name));
    for (const name of [
      "First and second",
      "Third, two endings",
      "Third, one ending",
      "Comparative",
      "Superlative",
      "Irregular",
    ]) {
      assert.ok(names.includes(name), name);
    }
  });

  // Checks that the Adverbs section shows how adverbs are formed from first-second and third declension adjectives, and how they compare.
  // Students need to see both formation patterns (-ē and -iter) side by side.
  it("has an Adverbs section contrasting first-second and third declension formation", () => {
    const adverbs = GRAMMAR_SECTIONS.find((section) => section.id === "adverbs");
    assert.ok(adverbs);
    assert.deepEqual(
      adverbs.groups.map((group) => group.id),
      ["formation", "comparison"],
    );
    const names = adverbs.groups.flatMap((group) => group.entries.map((entry) => entry.name));
    for (const name of ["First and second", "Third", "Comparative", "Superlative"]) {
      assert.ok(names.includes(name), name);
    }
  });

  // Checks that group and entry names are unique and that every entry has a Latin and English example and a one-sentence explanation of at most 110 characters.
  // The page is meant as a quick reference, so entries must stay short and each must show an example.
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

  // Checks that no grammar text contains an em dash.
  // The project's UI rules forbid em dashes in any user-facing text.
  it("uses no em dashes", () => {
    for (const text of allText(GRAMMAR_SECTIONS)) assert.ok(!text.includes("—"), text);
  });
});
