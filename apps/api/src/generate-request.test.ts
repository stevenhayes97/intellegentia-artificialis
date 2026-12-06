import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseGenerateBody } from "./generate-request.ts";
import {
  GENERATE_DICTIONARY_CONTEXT,
  GENERATE_ENGLISH_NUMBER_MARKING_CONTEXT,
  GENERATE_THEME_CONTEXT,
} from "./generate-context.ts";
import { PASSAGE_GENERATE_CONTEXT } from "./passage.ts";
import { generatePrompt, readGeneratedSentences } from "./magister.ts";

describe("parseGenerateBody", () => {
  it("defaults count and difficulty and drops blank optional text", () => {
    const parsed = parseGenerateBody({
      direction: "en-la",
      theme: "   ",
      vocabulary: "",
      notes: "  ",
      partsOfSpeech: [" noun ", ""],
    });
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.deepEqual(parsed.value, {
      direction: "en-la",
      difficulty: "beginner",
      count: 3,
      partsOfSpeech: ["noun"],
    });
  });

  it("accepts elementary difficulty", () => {
    const parsed = parseGenerateBody({ direction: "en-la", difficulty: "elementary" });
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(parsed.value.difficulty, "elementary");
  });

  it("keeps a full generate request", () => {
    const parsed = parseGenerateBody({
      direction: "la-en",
      difficulty: "advanced",
      count: 3,
      theme: " daily life in the forum ",
      partsOfSpeech: ["noun", "verb"],
      constructions: ["purpose clause"],
      tenses: ["present", "imperfect"],
      vocabulary: "puella, forum, ambulo",
      notes: "Keep each sentence short.",
    });
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(parsed.value.theme, "daily life in the forum");
    assert.equal(parsed.value.count, 3);
    assert.deepEqual(parsed.value.tenses, ["present", "imperfect"]);
    assert.equal(parsed.value.notes, "Keep each sentence short.");
  });

  it("accepts five sentences and rejects six", () => {
    const accepted = parseGenerateBody({ direction: "en-la", count: 5 });
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    assert.equal(accepted.value.count, 5);

    const parsed = parseGenerateBody({ direction: "en-la", count: 6 });
    assert.equal(parsed.ok, false);
    if (parsed.ok) return;
    assert.equal(parsed.message, "count must be an integer from 1 to 5.");
  });

  it("rejects a theme that is not text", () => {
    const parsed = parseGenerateBody({ direction: "en-la", theme: 4 });
    assert.equal(parsed.ok, false);
    if (parsed.ok) return;
    assert.equal(parsed.message, "theme must be text.");
  });

  it("rejects a parts-of-speech value that is not a list", () => {
    const parsed = parseGenerateBody({ direction: "en-la", partsOfSpeech: "noun" });
    assert.equal(parsed.ok, false);
    if (parsed.ok) return;
    assert.equal(parsed.message, "Parts of speech must be a list of short labels.");
  });
});

describe("generate prompt", () => {
  it("sends only the fields the menu set", () => {
    const prompt = generatePrompt({
      direction: "la-en",
      difficulty: "intermediate",
      count: 2,
      theme: "the farm",
      tenses: ["present"],
      vocabulary: "agricola",
    });
    assert.deepEqual(
      {
        workflow: prompt.workflow,
        sourceLanguage: prompt.sourceLanguage,
        count: prompt.count,
        theme: prompt.theme,
        difficulty: prompt.difficulty,
        tenses: prompt.tenses,
        vocabulary: prompt.vocabulary,
      },
      {
        workflow: "generate",
        sourceLanguage: "la",
        count: 2,
        theme: "the farm",
        difficulty: "intermediate",
        tenses: ["present"],
        vocabulary: "agricola",
      },
    );
    assert.equal(typeof prompt.context, "string");
    assert.ok(String(prompt.context).includes(GENERATE_DICTIONARY_CONTEXT));
    assert.ok(String(prompt.context).includes(GENERATE_THEME_CONTEXT));
    assert.ok(String(prompt.context).includes("agricola"));
    assert.ok(String(prompt.context).includes("the farm"));
    assert.match(String(prompt.context), /practice theme/i);
  });

  it("leaves theme off when the request has none", () => {
    const prompt = generatePrompt({ direction: "en-la", difficulty: "beginner", count: 1 });
    assert.equal("theme" in prompt, false);
    assert.equal(prompt.sourceLanguage, "en");
    assert.equal(prompt.count, 1);
    assert.doesNotMatch(String(prompt.context), /practice theme/i);
    assert.match(String(prompt.context), /Scene for this request: .+ at .+\./);
    assert.ok(String(prompt.context).includes(GENERATE_ENGLISH_NUMBER_MARKING_CONTEXT));
  });

  it("asks for a connected passage when count is greater than 1", () => {
    const prompt = generatePrompt({ direction: "en-la", difficulty: "beginner", count: 3 });
    assert.ok(String(prompt.context).includes(PASSAGE_GENERATE_CONTEXT));
  });

  it("keeps a model theme and falls back to the requested theme", () => {
    const sentences = readGeneratedSentences(
      {
        sentences: [
          {
            id: "sent_farm",
            sourceText: "The farmer walks.",
            referenceTranslation: "Agricola ambulat.",
            theme: "the farm",
            hints: ["agricola"],
          },
          {
            sourceText: "The girl walks into the forum.",
            referenceTranslation: "Puella in forum ambulat.",
          },
          {
            sourceText: "This one is past count.",
            referenceTranslation: "Hic non numeratur.",
          },
        ],
      },
      { direction: "en-la", difficulty: "beginner", count: 2, theme: "daily life in the forum" },
    );
    assert.equal(sentences.length, 2);
    assert.equal(sentences[0]?.theme, "the farm");
    assert.equal(sentences[1]?.theme, "daily life in the forum");
    assert.equal(sentences[1]?.sourceLanguage, "en");
    assert.equal(sentences[1]?.targetLanguage, "la");
  });

  it("returns count sentences when one item holds two sentences", () => {
    const sentences = readGeneratedSentences(
      {
        sentences: [
          {
            sourceText: "Mars is a god. He is in the stable.",
            referenceTranslation: "Mars est deus. In stabulo est.",
          },
          {
            sourceText: "Now he sees a big horse.",
            referenceTranslation: "Nunc equum magnum videt.",
          },
        ],
      },
      { direction: "en-la", difficulty: "beginner", count: 2 },
    );
    assert.deepEqual(
      sentences.map((s) => s.sourceText),
      ["Mars is a god and he is in the stable.", "Now he sees a big horse."],
    );
    assert.deepEqual(
      sentences.map((s) => s.referenceTranslation),
      ["Mars est deus et in stabulo est.", "Nunc equum magnum videt."],
    );
  });

  it("accepts common alternate field names on each sentence", () => {
    const sentences = readGeneratedSentences(
      {
        sentences: [
          {
            sentence: "Puella in horto ambulat.",
            targetText: "The girl walks in the garden.",
          },
        ],
      },
      { direction: "la-en", difficulty: "beginner", count: 1 },
    );
    assert.equal(sentences.length, 1);
    assert.equal(sentences[0]?.sourceText, "Puella in horto ambulat.");
    assert.equal(sentences[0]?.referenceTranslation, "The girl walks in the garden.");
  });

  it("skips a sentence that has no translation", () => {
    const sentences = readGeneratedSentences(
      {
        sentences: [
          { sourceText: "The farmer walks." },
          { sourceText: "The sailor sails.", referenceTranslation: "Nauta navigat." },
        ],
      },
      { direction: "la-en", difficulty: "advanced", count: 2 },
    );
    assert.equal(sentences.length, 1);
    assert.equal(sentences[0]?.sourceText, "Nauta navigat.");
    assert.equal(sentences[0]?.referenceTranslation, "The sailor sails.");
    assert.equal(sentences[0]?.sourceLanguage, "la");
    assert.equal(sentences[0]?.targetLanguage, "en");
  });

  it("reads latin and english field names for Latin source", () => {
    const sentences = readGeneratedSentences(
      {
        sentences: [
          {
            latin: "Puer in via ambulat.",
            english: "The boy walks on the road.",
          },
        ],
      },
      { direction: "la-en", difficulty: "beginner", count: 1 },
    );
    assert.equal(sentences.length, 1);
    assert.equal(sentences[0]?.sourceText, "Puer in via ambulat.");
    assert.equal(sentences[0]?.referenceTranslation, "The boy walks on the road.");
  });
});
