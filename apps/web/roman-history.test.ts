import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ERAS, RANK_CATEGORIES } from "./src/roman-history.ts";

describe("roman history", () => {
  // Checks the sub-tabs in display order: the two topics, then the four eras each topic is split into.
  // The History page builds its tabs from these lists, so a missing or reordered entry changes the page.
  it("lists military and political ranks for every era", () => {
    assert.deepEqual(
      RANK_CATEGORIES.map((category) => category.id),
      ["military", "political"],
    );
    assert.deepEqual(
      ERAS.map((era) => era.id),
      ["kingdom", "republic", "early-empire", "late-empire"],
    );
    for (const category of RANK_CATEGORIES) {
      assert.deepEqual(Object.keys(category.ranks).sort(), ERAS.map((era) => era.id).sort(), category.id);
      for (const era of ERAS) {
        assert.ok(category.ranks[era.id].length >= 4, `${category.id}/${era.id} has fewer than four ranks`);
      }
    }

    const republic = RANK_CATEGORIES.find((category) => category.id === "political")?.ranks.republic ?? [];
    const consul = republic.find((rank) => rank.latin === "cōnsul");
    assert.ok(consul);
    assert.equal(consul.english, "Consul");
    assert.ok(republic.some((rank) => rank.latin === "tribūnus plēbis" && rank.english === "Tribune of the plebs"));
  });

  // Checks every rank is well formed: Latin, English, and description all present, no padding, no em dashes
  // (the UI text rule), and no Latin title twice in one era, since the table keys its rows by the Latin title.
  it("keeps every rank well formed", () => {
    for (const era of ERAS) {
      for (const field of ["title", "dates", "summary"] as const) {
        assert.ok(era[field].trim() === era[field] && era[field].length > 0, `${era.id}.${field}`);
        assert.ok(!era[field].includes("—"), `${era.id}.${field} has an em dash`);
      }
    }
    for (const category of RANK_CATEGORIES) {
      assert.ok(!category.title.includes("—"));
      for (const era of ERAS) {
        const seen = new Set<string>();
        for (const rank of category.ranks[era.id]) {
          const where = `${category.id}/${era.id}/${rank.latin}`;
          assert.ok(!seen.has(rank.latin), `duplicate ${where}`);
          seen.add(rank.latin);
          for (const field of ["latin", "english", "about"] as const) {
            const value = rank[field];
            assert.ok(value.length > 0 && value === value.trim(), `${where}.${field} is empty or padded`);
            assert.ok(!value.includes("—"), `${where}.${field} has an em dash`);
          }
          // Latin titles are plain words with macrons: no stray English or punctuation.
          assert.match(rank.latin, /^[A-Za-zāēīōūȳĀĒĪŌŪ]+( [A-Za-zāēīōūȳĀĒĪŌŪ]+)*$/, where);
          assert.match(rank.about, /[.!?]$/, `${where}.about should end with a full stop`);
        }
      }
    }
  });
});
