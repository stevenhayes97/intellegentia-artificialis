import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  onlyPlaceSenses,
  readEntryReference,
  referenceHref,
  referenceLead,
  referenceNote,
  referencePlace,
  referenceTag,
  showReferenceTag,
  spuriousSource,
} from "./src/entry-reference.ts";

describe("readEntryReference", () => {
  // Checks that a well-formed cross-reference from the API is kept as sent.
  // The word page and search results build their link and wording from it.
  it("reads a cross-reference", () => {
    assert.deepEqual(readEntryReference({ relation: "see", target: "abicio", targetKey: "abicio", detail: null }), {
      relation: "see",
      target: "abicio",
      targetKey: "abicio",
      detail: null,
    });
  });

  // Checks that a false reading never carries a target, even if the API sent one.
  // False readings are not words, so the UI must not link them to anything.
  it("drops any target from a false reading", () => {
    assert.deepEqual(readEntryReference({ relation: "spurious", target: "x", targetKey: "x", detail: null }), {
      relation: "spurious",
      target: null,
      targetKey: null,
      detail: null,
    });
  });

  // Checks that missing, unknown or empty references read as ordinary entries.
  // A malformed field must not put a misleading label on a real word.
  it("treats malformed values as no reference", () => {
    assert.equal(readEntryReference(null), null);
    assert.equal(readEntryReference({ relation: "unknown", target: "x" }), null);
    assert.equal(readEntryReference({ relation: "see", target: " " }), null);
  });
});

describe("referenceHref", () => {
  // Checks that a resolved target links to its word page and an unresolved one to a search.
  // When several homographs match (acer1, acer2), the search lists them all.
  it("links the word page or a search", () => {
    assert.equal(
      referenceHref({ relation: "see", target: "abicio", targetKey: "abicio", detail: null }),
      "#word/abicio",
    );
    assert.equal(
      referenceHref({ relation: "see_end", target: "ācer", targetKey: null, detail: null }),
      "#search/%C4%81cer",
    );
    assert.equal(referenceHref({ relation: "see", target: "ambi-", targetKey: null, detail: null }), "#search/ambi");
  });

  // Checks that a false reading gets no link.
  it("never links a false reading", () => {
    assert.equal(referenceHref({ relation: "spurious", target: null, targetKey: null, detail: null }), null);
  });
});

describe("reference wording", () => {
  // Checks the tags and lead words students see, and that the UI text has no em dashes.
  it("labels false readings and cross-references", () => {
    assert.equal(
      referenceTag({ relation: "spurious", target: null, targetKey: null, detail: null }).label,
      "false reading",
    );
    assert.equal(
      referenceTag({ relation: "see", target: "a", targetKey: null, detail: null }).label,
      "cross-reference",
    );
    assert.equal(referenceLead({ relation: "same_as", target: "a", targetKey: null, detail: null }), "Same as");
    assert.equal(referenceLead({ relation: "see_end", target: "a", targetKey: null, detail: null }), "See");
    for (const relation of ["spurious", "see", "same_as", "see_end"] as const) {
      const note = referenceNote({ relation, target: "a", targetKey: null, detail: "II. E." });
      const tag = referenceTag({ relation, target: "a", targetKey: null, detail: null });
      for (const text of [note.before, note.after, tag.label, tag.title]) assert.ok(!text.includes("—"), text);
    }
  });

  // Checks that a word with its own curated definition is not told it has none (plus, v. multus),
  // and that search results tag it only when it has no gloss to show.
  it("words a cross-reference on a defined word", () => {
    const plus = { relation: "see" as const, target: "multus", targetKey: "multus", detail: null };
    assert.match(referenceNote(plus, { hasOwnDefinition: true }).before, /full entry for this word is under $/);
    assert.equal(showReferenceTag(plus, "more"), false);
    assert.equal(showReferenceTag(plus, null), true);
    assert.equal(showReferenceTag({ relation: "spurious", target: null, targetKey: null, detail: null }, "x"), true);
    assert.equal(showReferenceTag(null, null), false);
  });

  // Checks that a named section is shown after the target.
  it("names the section", () => {
    assert.match(
      referenceNote({ relation: "see", target: "accipio", targetKey: "accipio", detail: "II. E." }).after,
      /\(section II\. E\) for it\./,
    );
  });

  // Checks that Lewis & Short's place abbreviations read as words, not "section init": gladium is
  // "v. gladius init.", at the start of the gladius article.
  it("words the place in the target's article", () => {
    assert.equal(referencePlace("init."), "near the start of that entry");
    assert.equal(referencePlace("med."), "in the middle of that entry");
    assert.equal(referencePlace("fin."), "near the end of that entry");
    assert.equal(referencePlace("III. 2 init."), "section III. 2, near the start");
    assert.equal(referencePlace("init. and I. 2. b."), "near the start of that entry and in section I. 2. b");
    assert.equal(referencePlace("init., under magnus."), "near the start of that entry, under magnus");
    assert.equal(referencePlace("II. E."), "section II. E");
    assert.equal(referencePlace("P. a."), "section P. a");
    const gladium = { relation: "see" as const, target: "gladius", targetKey: "gladius", detail: "init." };
    assert.equal(referenceNote(gladium).after, " (near the start of that entry) for it.");
    assert.doesNotMatch(referenceNote(gladium).after, /section init/);
  });

  // Checks that a cross-reference whose only Lewis & Short senses are place stubs ("Init.", "Fin.")
  // hides them, so the page does not show "Init." as the whole entry; real senses always show.
  it("hides senses that only give the place", () => {
    const see = { relation: "see" as const, target: "gladius", targetKey: "gladius", detail: "init." };
    const leaf = (text: string) => ({ text, children: [] });
    assert.equal(onlyPlaceSenses(see, [leaf("Init.")]), true);
    assert.equal(onlyPlaceSenses({ ...see, relation: "see_end" }, [leaf("Fin.")]), true);
    assert.equal(onlyPlaceSenses(see, [leaf("Init. and I. 2.")]), true);
    assert.equal(onlyPlaceSenses({ ...see, detail: "P. a. fin." }, [leaf("P. a. fin.")]), true);
    for (const place of [
      "P a. fin.",
      "P. a. fin",
      "Fin",
      "Ad fin.",
      "V.facio fin.",
      "V.the foll. art. fin.",
      "Advv., v. preced. fin.",
      "adversārĭa, ōrum, see the foll. art. I.",
    ]) {
      assert.equal(onlyPlaceSenses(see, [leaf(place)]), true, place);
    }
    assert.equal(onlyPlaceSenses(see, [leaf("An epithet of Diana; v.the foll. art.")]), false);
    assert.equal(onlyPlaceSenses(see, [leaf("ălid for aliud, v. 2. alius init.")]), false);
    assert.equal(onlyPlaceSenses(see, [leaf("A sword.")]), false);
    assert.equal(onlyPlaceSenses(see, [leaf("Init."), leaf("A sword.")]), false);
    assert.equal(onlyPlaceSenses(see, [{ text: "Init.", children: [leaf("A sword.")] }]), false);
    assert.equal(onlyPlaceSenses(see, []), false);
    assert.equal(onlyPlaceSenses(null, [leaf("Init.")]), false);
    assert.equal(
      onlyPlaceSenses({ relation: "spurious", target: null, targetKey: null, detail: null }, [leaf("Init.")]),
      false,
    );
  });

  // Checks that a false reading shows Lewis & Short's own line, and only points to the entry
  // below when there is one and no line to show.
  it("shows the false reading's source", () => {
    const acclamito = {
      relation: "spurious" as const,
      target: null,
      targetKey: null,
      detail: "acclāmĭto, āre, a false read. for occlamitat.",
    };
    assert.equal(spuriousSource(acclamito), acclamito.detail);
    assert.doesNotMatch(referenceNote(acclamito, { hasSenses: false }).before, /below/);
    assert.match(referenceNote({ ...acclamito, detail: null }, { hasSenses: true }).before, /entry below/);
    assert.equal(spuriousSource({ relation: "see", target: "a", targetKey: null, detail: "II." }), null);
  });
});
