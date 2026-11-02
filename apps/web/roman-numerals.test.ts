import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatRomanNumeral,
  formatRomanOfTotal,
  formatRomanRange,
  normalizeRomanDisplay,
} from "./src/roman.ts";

describe("formatRomanNumeral", () => {
  it("formats common UI values", () => {
    assert.equal(formatRomanNumeral(1), "I");
    assert.equal(formatRomanNumeral(5), "V");
    assert.equal(formatRomanNumeral(10), "X");
    assert.equal(formatRomanNumeral(12), "XII");
    assert.equal(formatRomanNumeral(60), "LX");
    assert.equal(formatRomanNumeral(80), "LXXX");
    assert.equal(formatRomanNumeral(160), "CLX");
    assert.equal(formatRomanNumeral(240), "CCXL");
    assert.equal(formatRomanNumeral(600), "DC");
  });

  it("rejects non-positive and out-of-range values", () => {
    assert.equal(formatRomanNumeral(0), null);
    assert.equal(formatRomanNumeral(-1), null);
    assert.equal(formatRomanNumeral(4000), null);
    assert.equal(formatRomanNumeral(1.5), null);
  });
});

describe("formatRomanOfTotal", () => {
  it("joins position and total", () => {
    assert.equal(formatRomanOfTotal(2, 3), "II of III");
    assert.equal(formatRomanOfTotal(4, 5), "IV of V");
  });
});

describe("formatRomanRange", () => {
  it("joins low and high", () => {
    assert.equal(formatRomanRange(1, 5), "I to V");
  });
});

describe("normalizeRomanDisplay", () => {
  it("uppercases Roman letter runs", () => {
    assert.equal(normalizeRomanDisplay("iv"), "IV");
    assert.equal(normalizeRomanDisplay("iii (-iō)"), "III (-iō)");
    assert.equal(normalizeRomanDisplay("noun (iv)"), "noun (IV)");
  });
});
