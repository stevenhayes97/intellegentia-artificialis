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
  // Checks that dotted syllables are split into parts, with phrases split into words.
  // The pronunciation guide shows each syllable separately, and multi-word names must stay grouped by word.
  it("splits dotted syllables and keeps multi-word phrases", () => {
    assert.deepEqual(syllableParts("pu·el·la"), [["pu", "el", "la"]]);
    assert.deepEqual(syllableParts("co·quī·na"), [["co", "quī", "na"]]);
    assert.deepEqual(syllableParts("Al·ba Ae·mi·lus"), [
      ["Al", "ba"],
      ["Ae", "mi", "lus"],
    ]);
  });

  // Checks that the stressed syllable is labelled in Roman numerals (II of III), and that an unknown stress gives null.
  // The label tells students which syllable to stress, and must be hidden when the stress is not known.
  it("labels stressed syllable with Roman numerals", () => {
    assert.equal(stressSyllableLabel(2, 3), "II of III");
    assert.equal(stressSyllableLabel(4, 5), "IV of V");
    assert.equal(stressSyllableLabel(null, 3), null);
  });

  // Checks that vowel length is read from macrons and diphthongs, and that a vowel without either is unknown.
  // Vowel length changes how a syllable sounds and how long it is held in the cadence.
  it("reads vowel quantity from macrons and diphthongs", () => {
    assert.equal(syllableVowelLong("quī"), true);
    assert.equal(syllableVowelLong("el"), null);
    assert.equal(syllableVowelLong("Ae"), true);
  });

  // Checks that IPA is split into syllable chunks with stress and long-vowel flags.
  // The guide lines up IPA with the dictionary syllables, so the chunks must match.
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

  // Checks that cadence steps follow the dictionary syllables for puella, with the stressed syllable marked and a short-vowel duration.
  // The cadence player highlights each syllable in time, so step order and timing must be right.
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

  // Checks that a long vowel from the IPA (coquīna) gives a longer step.
  // Long vowels are held longer in Latin, which is what the cadence is meant to show.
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

  const guideOf = (fields: Partial<PronunciationGuide>): PronunciationGuide => ({
    headword: "",
    syllables: "",
    syllableCount: 0,
    stressSyllable: null,
    ipa: "",
    simplified: "",
    stressCertain: true,
    source: "title_orthography",
    ...fields,
  });
  const shape = (guide: PronunciationGuide) =>
    cadenceSteps(guide)
      .map((s) => (s.stressed ? "*" : "") + (s.longVowel ? "L" : "s"))
      .join(" ");

  // Checks that diphthongs are held long, matching the simplified respelling.
  // Diphthongs count as long in Latin, and the cadence must agree with the respelling students read.
  it("holds diphthongs long, as the respelling does", () => {
    // Acerrae: ah-KEHR-rye; Aeculanum: eye-ku-LAH-num.
    assert.equal(shape(guideOf({ syllables: "A·cer·rae", stressSyllable: 2, ipa: "[aˈkɛr.rae̯]" })), "s *s L");
    assert.equal(
      shape(guideOf({ syllables: "Ae·cu·lā·num", stressSyllable: 3, ipa: "[ae̯.kʊˈlaː.nʊ̃ː]" })),
      "L s *L s",
    );
  });

  // Checks that a vowel before final -m stays short (the nasal mark in IPA is not length), a vowel before ns is long, and a marked long vowel before -m stays long.
  // These are easy cases to get wrong when reading IPA, and they change the rhythm of common words.
  it("keeps a short vowel short before final -m, but long before ns", () => {
    // Actium: AHK-tih-um. The nasal ː in the IPA is not vowel length here.
    assert.equal(shape(guideOf({ syllables: "Ac·ti·um", stressSyllable: 1, ipa: "[ˈak.tɪ.ʊ̃ː]" })), "*s s s");
    // insidio: een-SIH-dih-oh. A vowel before ns is always long.
    assert.equal(shape(guideOf({ syllables: "in·si·di·o", stressSyllable: 2, ipa: "[ĩːˈsɪ.dɪ.oː]" })), "L *s s L");
    // A marked long vowel before final -m stays long.
    assert.equal(shape(guideOf({ syllables: "ro·sām", stressSyllable: 1, ipa: "[ˈrɔ.sãː]" })), "*s L");
  });

  // Checks that a vowel before a doubled consonantal i (Māiesta) is counted as long.
  // The first syllable is long by position, which the respelling shows and the cadence must match.
  it("counts a vowel before geminate consonantal i as long (mye-YEHS-tah)", () => {
    assert.equal(shape(guideOf({ syllables: "Mā·ies·ta", stressSyllable: 2, ipa: "[majˈjɛs.ta]" })), "L *s s");
  });

  // Checks that a one-syllable word is stressed and that each word in a phrase gets its own stress.
  // Phrases have one accent per word, not one for the whole phrase.
  it("stresses monosyllables and follows each word's accent in phrases", () => {
    assert.equal(shape(guideOf({ syllables: "A", stressSyllable: 1, ipa: "[aː]" })), "*L");
    assert.equal(
      shape(guideOf({ syllables: "Al·ba Ae·mi·lus", stressSyllable: null, ipa: "[ˈal.ba ˈae̯.mɪ.lʊs]" })),
      "*s s *L s s",
    );
  });

  // Checks that when the IPA does not split into the same syllables, vowel length is taken from macrons instead.
  // Mismatched data must still give a sensible cadence rather than a broken one.
  it("falls back to macrons when the IPA does not split into the same syllables", () => {
    assert.equal(shape(guideOf({ syllables: "co·quī·na", stressSyllable: 2, ipa: "[kɔ.kʷiː]" })), "s *L s");
  });
});
