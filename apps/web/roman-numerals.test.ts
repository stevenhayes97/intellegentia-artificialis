import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatRomanNumeral,
  formatRomanOfTotal,
  formatRomanRange,
  normalizeRomanDisplay,
} from "./src/roman.ts";

describe("formatRomanNumeral", () => {
  // Checks that common values used in the UI are written correctly as Roman numerals, including subtractive forms like XL.
  // The interface shows counts and levels in Roman numerals, and a wrong numeral would look careless on a Latin site.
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

  // Checks that zero, negative, too large and fractional values give null.
  // Roman numerals have no zero or fractions, and the UI must fall back to normal numbers instead of showing nonsense.
  it("rejects non-positive and out-of-range values", () => {
    assert.equal(formatRomanNumeral(0), null);
    assert.equal(formatRomanNumeral(-1), null);
    assert.equal(formatRomanNumeral(4000), null);
    assert.equal(formatRomanNumeral(1.5), null);
  });
});

describe("formatRomanOfTotal", () => {
  // Checks that a position and total are shown as II of III.
  // This is the format used for sentence counters in a passage.
  it("joins position and total", () => {
    assert.equal(formatRomanOfTotal(2, 3), "II of III");
    assert.equal(formatRomanOfTotal(4, 5), "IV of V");
  });
});

describe("formatRomanRange", () => {
  // Checks that a range is shown as I to V.
  // Ranges appear in UI labels, and the wording must use to rather than a dash.
  it("joins low and high", () => {
    assert.equal(formatRomanRange(1, 5), "I to V");
  });
});

describe("normalizeRomanDisplay", () => {
  // Checks that Roman letter runs in a label are uppercased (iv to IV) without changing other text.
  // Dictionary labels write conjugation numbers in lowercase, which would look inconsistent next to the uppercase numerals.
  it("uppercases Roman letter runs", () => {
    assert.equal(normalizeRomanDisplay("iv"), "IV");
    assert.equal(normalizeRomanDisplay("iii (-iō)"), "III (-iō)");
    assert.equal(normalizeRomanDisplay("noun (iv)"), "noun (IV)");
  });

  // Checks that numeral letters inside an ordinary word are not uppercased.
  // The Conjugations tab "Irregular" once showed as "IrreguLar" because the lone l was read as fifty.
  it("leaves numeral letters inside words alone", () => {
    assert.equal(normalizeRomanDisplay("Irregular"), "Irregular");
    assert.equal(normalizeRomanDisplay("mild"), "mild");
    assert.equal(normalizeRomanDisplay("civil (ii)"), "civil (II)");
    assert.equal(normalizeRomanDisplay("I/II"), "I/II");
    const decomposed = "-ī".normalize("NFD");
    assert.equal(normalizeRomanDisplay(decomposed), decomposed);
    assert.equal(normalizeRomanDisplay("iii (-iō)".normalize("NFD")), "III (-iō)".normalize("NFD"));
  });
});
