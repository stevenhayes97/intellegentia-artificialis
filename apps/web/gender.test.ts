import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { WordTable } from "./src/api.ts";
import {
  genderAgreement,
  genderDisplayLabel,
  generalAgreementGender,
  isCommonGender,
} from "./src/gender.ts";

function nounTable(singular: string, plural: string): WordTable {
  return {
    kind: "declension",
    columns: ["Case", "Singular", "Plural"],
    rows: [{ label: "Nominative", cells: [singular, plural] }],
    groups: [],
    imperative: null,
    forms: [],
    note: null,
  };
}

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

describe("generalAgreementGender", () => {
  it("defaults common nouns to masculine", () => {
    assert.equal(generalAgreementGender("miles", "Comm"), "masculine");
    assert.equal(generalAgreementGender("judex", "Com.f"), "masculine");
  });

  it("uses a leading F and curated entries", () => {
    assert.equal(generalAgreementGender("x", "F.comm"), "feminine");
    assert.equal(generalAgreementGender("canis1", "Comm"), "masculine");
  });
});

describe("genderAgreement", () => {
  it("gives general and particular agreement from the word's own forms", () => {
    const note = genderAgreement("miles", "Comm", nounTable("mīles", "mīlitēs"));
    assert.deepEqual(note, {
      kind: "common",
      general: "masculine",
      generalExample: "mīlitēs bonī",
      specificExamples: ["mīles bonus", "mīles bona"],
    });
  });

  it("covers canis with masculine general agreement", () => {
    const note = genderAgreement("canis1", "Comm", nounTable("canis", "canēs"));
    assert.equal(note?.kind, "common");
    if (note?.kind !== "common") return;
    assert.equal(note.generalExample, "canēs bonī");
  });

  it("omits examples without a paradigm", () => {
    const note = genderAgreement("civis", "Comm");
    assert.deepEqual(note, {
      kind: "common",
      general: "masculine",
      generalExample: null,
      specificExamples: null,
    });
  });

  it("keeps a short note for felēs", () => {
    const note = genderAgreement("feles", "F");
    assert.equal(note?.kind, "note");
    if (note?.kind !== "note") return;
    assert.match(note.text, /felēs bonae/);
  });

  it("returns null for ordinary masculine nouns", () => {
    assert.equal(genderAgreement("puer", "M"), null);
  });
});
