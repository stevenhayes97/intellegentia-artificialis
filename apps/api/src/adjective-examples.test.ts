import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { loadWord } from "./dictionary/word.ts";

type Examples = { comparative?: string; superlative?: string };

const entries = Object.entries(
  JSON.parse(readFileSync(new URL("../../web/src/adjective-examples.json", import.meta.url), "utf8")) as Record<
    string,
    Examples
  >,
);

// The word page's English sentences for common adjectives (apps/web/src/adjective-examples.json).
describe("adjective example sentences", () => {
  // Checks that every key is an adjective in the dictionary, with a sentence for each degree its page shows and none for a degree it does not.
  // A sentence filed under the wrong key would never appear, and a missing one would leave a page with half its own examples.
  it("gives each adjective exactly the degrees its page shows", () => {
    for (const [key, examples] of entries) {
      const degrees = loadWord(key)?.degrees;
      assert.ok(degrees, `${key} has no degree tables`);
      assert.deepEqual(
        Object.keys(examples).sort(),
        (["comparative", "superlative"] as const).filter((degree) => degrees[degree]),
        key,
      );
    }
  });

  // Checks that each sentence marks one phrase in the right English degree (braver, more bitter; bravest, most bitter), is a full sentence, and is used only once.
  it("marks the English word that shows the degree", () => {
    const degreeWords = {
      comparative: /^(?:more [a-z]+|better known|[a-z]+er|worse)$/,
      superlative: /^(?:most [a-z]+|best known|[a-z]+est|best|worst)$/,
    };
    const seen = new Set<string>();
    for (const [key, examples] of entries) {
      for (const degree of ["comparative", "superlative"] as const) {
        const sentence = examples[degree];
        if (!sentence) continue;
        const parts = sentence.split("*");
        assert.equal(parts.length, 3, `${key}: ${sentence}`);
        assert.match(parts[1] ?? "", degreeWords[degree], `${key}: ${sentence}`);
        assert.match(sentence, /^[A-Z*].*\.$/, `${key}: ${sentence}`);
        assert.doesNotMatch(sentence, /\u2014/, key);
        assert.ok(!seen.has(sentence), `${key} repeats: ${sentence}`);
        seen.add(sentence);
      }
    }
  });
});
