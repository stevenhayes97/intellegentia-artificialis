import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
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
    // A curated entry wins over the code's leading F.
    assert.equal(generalAgreementGender("canis1", "F.comm"), "masculine");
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