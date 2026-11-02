import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { genderDisplayLabel, isCommonGender } from "./src/gender.ts";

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
