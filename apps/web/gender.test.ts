import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  genderAgreementNote,
  genderDisplayLabel,
  genderMetaLabel,
  generalAgreementGender,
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

describe("genderMetaLabel", () => {
  it("shows common nouns with their given gender", () => {
    assert.equal(genderMetaLabel("miles", "Comm"), "common / masculine");
    assert.equal(genderMetaLabel("x", "F.comm"), "common / feminine");
  });

  it("leaves other genders as plain labels", () => {
    assert.equal(genderMetaLabel("puer", "M"), "masculine");
    assert.equal(genderMetaLabel("feles", "F"), "feminine");
  });
});

describe("genderAgreementNote", () => {
  it("keeps a short note for felēs", () => {
    assert.match(genderAgreementNote("feles") ?? "", /felēs bonae/);
  });

  it("returns null for other nouns", () => {
    assert.equal(genderAgreementNote("miles"), null);
    assert.equal(genderAgreementNote("puer"), null);
  });
});
