import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  genderAgreementNote,
  genderDisplayLabel,
  isCommonGender,
} from "./src/gender.ts";

describe("gender display", () => {
  it("labels canonical and variant common-gender codes", () => {
    assert.equal(genderDisplayLabel("Comm"), "common");
    assert.equal(genderDisplayLabel("Com"), "common");
    assert.equal(genderDisplayLabel("Comm.m.f"), "common");
    assert.equal(genderDisplayLabel("F.comm"), "common");
    assert.ok(isCommonGender("Comm"));
    assert.ok(isCommonGender("M.f.comm"));
  });

  it("labels single-letter genders", () => {
    assert.equal(genderDisplayLabel("M"), "masculine");
    assert.equal(genderDisplayLabel("F"), "feminine");
    assert.equal(genderDisplayLabel("N"), "neuter");
  });
});

describe("genderAgreementNote", () => {
  it("states masculine general agreement for canis with felēs contrast", () => {
    const note = genderAgreementNote("canis1", "Comm");
    assert.ok(note);
    assert.match(note, /canēs bonī/);
    assert.match(note, /felēs bonae/);
    assert.match(note, /masculine/);
  });

  it("covers feles for general feminine agreement", () => {
    const note = genderAgreementNote("feles", "F");
    assert.ok(note);
    assert.match(note, /felēs bonae/);
    assert.match(note, /canēs bonī/);
  });

  it("gives a generic common-gender note with canis and felēs examples", () => {
    const note = genderAgreementNote("civis", "Comm");
    assert.ok(note);
    assert.match(note, /canēs bonī/);
    assert.match(note, /felēs bonae/);
  });

  it("returns null for ordinary masculine nouns", () => {
    assert.equal(genderAgreementNote("puer", "M"), null);
  });
});
