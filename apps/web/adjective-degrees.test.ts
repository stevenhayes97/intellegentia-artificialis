import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { degreeGuides } from "./src/adjective-degrees.ts";
import type { WordTable } from "./src/api.ts";

const table = (...nominative: string[]): WordTable => ({
  kind: "declension",
  columns: ["Case", "M. sg.", "F. sg.", "N. sg.", "M. pl.", "F. pl.", "N. pl."],
  groups: [],
  rows: [
    { label: "Nominative", cells: nominative },
    { label: "Genitive", cells: ["x", "x", "x", "x", "x", "x"] },
  ],
});
const comparative = table("altior", "altior", "altius", "altiōrēs", "altiōrēs", "altiōra");
const superlative = table("altissimus", "altissima", "altissimum", "altissimī", "altissimae", "altissima");

describe("degrees of comparison section", () => {
  // Checks that both degrees are explained, comparative first, each with the word's own singular forms listed once and an English sentence.
  it("explains both degrees with the word's own forms and an English sentence", () => {
    const guides = degreeGuides({ comparative, superlative });
    assert.deepEqual(
      guides.map(({ name, forms }) => [name, forms]),
      [
        ["Comparative", ["altior", "altius"]],
        ["Superlative", ["altissimus", "altissima", "altissimum"]],
      ],
    );
    assert.deepEqual(
      guides.map(({ example }) => example.before + example.marked + example.after),
      ["This mountain is higher than that one.", "This mountain is the highest of all."],
    );
  });

  // Checks that a degree the dictionary does not attest is left out, and that other words get no section.
  it("covers only the degrees the page shows", () => {
    assert.deepEqual(
      degreeGuides({ comparative: null, superlative }).map((guide) => guide.name),
      ["Superlative"],
    );
    assert.deepEqual(degreeGuides(null), []);
  });
});
