import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hashForSingleSearchMatch, submitDictionarySearch } from "./src/search-route.ts";

describe("hashForSingleSearchMatch", () => {
  // Checks that a single search match gives a #word hash for that entry.
  // When a search has only one result, the app opens the word directly instead of showing a list of one.
  it("returns a word hash for one match", () => {
    assert.equal(hashForSingleSearchMatch([{ key: "gladius" }]), "#word/gladius");
  });

  // Checks that entry keys are URL-encoded in the hash (res publica becomes res%20publica).
  // Keys with spaces or other characters would break the link otherwise.
  it("encodes entry keys", () => {
    assert.equal(hashForSingleSearchMatch([{ key: "malus1" }]), "#word/malus1");
    assert.equal(hashForSingleSearchMatch([{ key: "res publica" }]), "#word/res%20publica");
  });

  // Checks that no matches gives null.
  // With nothing to open, the app must stay on the results page.
  it("returns null when there are no matches", () => {
    assert.equal(hashForSingleSearchMatch([]), null);
  });

  // Checks that several matches give null.
  // The student has to choose between entries such as malus1 and malus2, so the app must not pick one for them.
  it("returns null when there are multiple matches", () => {
    assert.equal(
      hashForSingleSearchMatch([{ key: "malus1" }, { key: "malus2" }]),
      null,
    );
  });
});

describe("submitDictionarySearch", () => {
  /** Minimal browser globals: the helper only blurs the focused element and sets or replaces the hash. */
  function fakeBrowser() {
    const visits: string[] = [];
    const g = globalThis as Record<string, unknown>;
    g.HTMLElement = class {};
    g.document = { activeElement: null };
    g.location = {
      pathname: "/",
      search: "",
      set hash(value: string) {
        visits.push(`#${value.replace(/^#/, "")}`);
      },
      replace(url: string) {
        visits.push(url.slice(url.indexOf("#")));
      },
    };
    return visits;
  }

  // Checks that one match opens that word page directly.
  // The word page's new search bar uses the same helper as the home, dictionary, and results pages.
  it("opens the word when there is one match", async () => {
    const visits = fakeBrowser();
    await submitDictionarySearch(" gladius ", async () => ({ matches: [{ key: "gladius" }] }));
    assert.deepEqual(visits, ["#word/gladius"]);
  });

  // Checks that several matches go to the results page with the trimmed query.
  it("goes to results when there are several matches", async () => {
    const visits = fakeBrowser();
    await submitDictionarySearch("malus", async () => ({ matches: [{ key: "malus1" }, { key: "malus2" }] }));
    assert.deepEqual(visits, ["#search/malus"]);
  });

  // Checks that a failed lookup still lands on the results page, which shows the error.
  it("goes to results when the lookup fails", async () => {
    const visits = fakeBrowser();
    await submitDictionarySearch("rosa", async () => {
      throw new Error("offline");
    });
    assert.deepEqual(visits, ["#search/rosa"]);
  });

  // Checks that a one-letter query skips the lookup and goes to results, which explains the two-letter minimum.
  it("skips the lookup for queries shorter than two letters", async () => {
    const visits = fakeBrowser();
    let called = false;
    await submitDictionarySearch("a", async () => {
      called = true;
      return { matches: [] };
    });
    assert.equal(called, false);
    assert.deepEqual(visits, ["#search/a"]);
  });
});
