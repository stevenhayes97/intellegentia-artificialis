import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GRAMMAR_SECTIONS, highlightParts } from "./src/grammar.ts";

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
    const topicIds = verbs.groups.flatMap((group) => group.topics.map((topic) => topic.id));
    for (const id of ["pluperfect", "future-perfect", "passive", "deponent", "imperative", "present-infinitive", "gerundive", "ablative-absolute"]) {
      assert.ok(topicIds.includes(id), id);
    }
  });

  it("uses unique ids and gives every topic an English and a Latin example", () => {
    const groupIds = new Set<string>();
    const topicIds = new Set<string>();
    for (const section of GRAMMAR_SECTIONS) {
      for (const group of section.groups) {
        assert.ok(!groupIds.has(`${section.id}/${group.id}`), group.id);
        groupIds.add(`${section.id}/${group.id}`);
        for (const topic of group.topics) {
          assert.ok(!topicIds.has(topic.id), topic.id);
          topicIds.add(topic.id);
          assert.ok(topic.latin.length > 0, topic.id);
          assert.ok(highlightParts(topic.english).some((part) => part.strong), `${topic.id} highlights a word`);
        }
      }
    }
  });

  it("balances the highlight markers and uses no em dashes", () => {
    for (const text of allText(GRAMMAR_SECTIONS)) {
      assert.ok(!text.includes("—"), text);
      assert.equal((text.match(/\*/g) ?? []).length % 2, 0, text);
    }
  });

  it("splits highlighted words from plain text", () => {
    assert.deepEqual(highlightParts("He *had* already *left*."), [
      { text: "He ", strong: false },
      { text: "had", strong: true },
      { text: " already ", strong: false },
      { text: "left", strong: true },
      { text: ".", strong: false },
    ]);
  });
});
