import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  cadenceSteps,
  ipaSyllableChunks,
  stressSyllableLabel,
  syllableParts,
  syllableVowelLong,
} from "./src/pronunciation.ts";
import type { PronunciationGuide } from "./src/pronunciation.ts";

describe("pronunciation helpers", () => {
  it("splits dotted syllables and keeps multi-word phrases", () => {
    assert.deepEqual(syllableParts("pu·el·la"), [["pu", "el", "la"]]);
    assert.deepEqual(syllableParts("co·quī·na"), [["co", "quī", "na"]]);
    assert.deepEqual(syllableParts("Al·ba Ae·mi·lus"), [
      ["Al", "ba"],
      ["Ae", "mi", "lus"],
    ]);
  });

  it("labels stressed syllable with Roman numerals", () => {
    assert.equal(stressSyllableLabel(2, 3), "II of III");
    assert.equal(stressSyllableLabel(4, 5), "IV of V");
    assert.equal(stressSyllableLabel(null, 3), null);
  });

  it("reads vowel quantity from macrons and diphthongs", () => {
    assert.equal(syllableVowelLong("quī"), true);
    assert.equal(syllableVowelLong("el"), null);
    assert.equal(syllableVowelLong("Ae"), true);
  });

  it("splits IPA into syllable chunks with stress and length", () => {
    assert.deepEqual(ipaSyllableChunks("[pʊˈɛl.la]"), [
      { phones: "pʊ", stressed: false, longVowel: false },
      { phones: "ɛl", stressed: true, longVowel: false },
      { phones: "la", stressed: false, longVowel: false },
    ]);
    assert.deepEqual(ipaSyllableChunks("[kɔˈkʷiː.na]"), [
      { phones: "kɔ", stressed: false, longVowel: false },
      { phones: "kʷiː", stressed: true, longVowel: true },
      { phones: "na", stressed: false, longVowel: false },
    ]);
  });

  it("builds cadence steps aligned with dictionary syllables", () => {
    const guide: PronunciationGuide = {
      headword: "puella",
      syllables: "pu·el·la",
      syllableCount: 3,
      stressSyllable: 2,
      ipa: "[pʊˈɛl.la]",
      simplified: "pu-EHL-lah",
      stressCertain: true,
      source: "title_orthography",
    };
    const steps = cadenceSteps(guide);
    assert.equal(steps.length, 3);
    assert.equal(steps[1].text, "el");
    assert.equal(steps[1].stressed, true);
    assert.equal(steps[1].longVowel, false);
    assert.equal(steps[1].durationMs, 420);
    assert.equal(steps[2].durationMs, 420);
  });

  it("marks long vowels from IPA for kitchen", () => {
    const guide: PronunciationGuide = {
      headword: "coquīna",
      syllables: "co·quī·na",
      syllableCount: 3,
      stressSyllable: 2,
      ipa: "[kɔˈkʷiː.na]",
      simplified: "ko-KWEE-nah",
      stressCertain: true,
      source: "title_orthography",
    };
    const steps = cadenceSteps(guide);
    assert.equal(steps[1].longVowel, true);
    assert.equal(steps[1].durationMs, 760);
  });
});
