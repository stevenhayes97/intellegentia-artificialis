import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  genderDisplayLabel,
  genderMetaLabel,
  generalAgreementGender,
  isCommonGender,
} from "./src/gender.ts";

describe("gender display", () => {
  // Checks that the many dictionary codes for common gender (Comm, Com, Comm.m.f, F.comm) are all shown as common.
  // Lewis & Short writes common gender in several ways, and students should see one clear label.
  it("labels canonical and variant common-gender codes", () => {
    assert.equal(genderDisplayLabel("Comm"), "common");
    assert.equal(genderDisplayLabel("Com"), "common");
    assert.equal(genderDisplayLabel("Comm.m.f"), "common");
    assert.equal(genderDisplayLabel("F.comm"), "common");
    assert.ok(isCommonGender("Comm"));
    assert.ok(isCommonGender("M.f.comm"));
  });

  // Checks that M, F and N are shown as masculine, feminine and neuter.
  // These are the basic labels on every noun page.
  it("labels single-letter genders", () => {
    assert.equal(genderDisplayLabel("M"), "masculine");
    assert.equal(genderDisplayLabel("F"), "feminine");
    assert.equal(genderDisplayLabel("N"), "neuter");
  });
});

describe("generalAgreementGender", () => {
  // Checks that common-gender nouns default to masculine for agreement (miles, judex).
  // Learners need to know which gender to use for adjectives, and masculine is the usual default.
  it("defaults common nouns to masculine", () => {
    assert.equal(generalAgreementGender("miles", "Comm"), "masculine");
    assert.equal(generalAgreementGender("judex", "Com.f"), "masculine");
  });

  // Checks that a code starting with F gives feminine agreement, but a curated entry (canis1) overrides it.
  // The dictionary code is sometimes misleading, and curated entries fix known cases.
  it("uses a leading F and curated entries", () => {
    assert.equal(generalAgreementGender("x", "F.comm"), "feminine");
    // A curated entry wins over the code's leading F.
    assert.equal(generalAgreementGender("canis1", "F.comm"), "masculine");
  });
});

describe("genderMetaLabel", () => {
  // Checks that common nouns are labelled with both common and the agreement gender (common / masculine).
  // Students need to see both that the noun can be either gender and which one to use by default.
  it("shows common nouns with their given gender", () => {
    assert.equal(genderMetaLabel("miles", "Comm"), "common / masculine");
    assert.equal(genderMetaLabel("x", "F.comm"), "common / feminine");
  });

  // Checks that nouns with a single gender keep a plain label.
  // Adding common to ordinary nouns would be wrong and confusing.
  it("leaves other genders as plain labels", () => {
    assert.equal(genderMetaLabel("puer", "M"), "masculine");
    assert.equal(genderMetaLabel("feles", "F"), "feminine");
  });
});