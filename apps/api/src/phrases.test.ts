import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mottoForVerdict, pickMotto } from "./phrases.ts";

describe("mottoForVerdict", () => {
  it("returns Nīl dēspērandum when the attempt is close but not quite right", () => {
    assert.deepEqual(mottoForVerdict("mostly_correct", () => 0), {
      latin: "Nīl dēspērandum",
      english: "Never despair",
    });
    assert.deepEqual(mottoForVerdict("partial", () => 0), {
      latin: "Nīl dēspērandum",
      english: "Never despair",
    });
  });

  it("returns null when that verdict has no mottos yet", () => {
    assert.equal(mottoForVerdict("correct"), null);
    assert.equal(mottoForVerdict("incorrect"), null);
    assert.equal(mottoForVerdict("needs_attempt"), null);
  });
});

describe("pickMotto", () => {
  it("picks among mottos using the random source", () => {
    const options = [
      { latin: "Nīl dēspērandum", english: "Never despair" },
      { latin: "Mox", english: "Soon" },
    ];
    assert.deepEqual(pickMotto(options, () => 0), options[0]);
    assert.deepEqual(pickMotto(options, () => 0.99), options[1]);
  });

  it("returns null for an empty list", () => {
    assert.equal(pickMotto([]), null);
  });
});
