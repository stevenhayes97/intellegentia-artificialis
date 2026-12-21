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
  // Checks that a generate request defaults to beginner and 3 sentences, and that blank theme, vocabulary, notes and empty part-of-speech entries are dropped.
  // Blank fields from the web form must not be sent to the model as if the student had set them, because custom fields override the ladder.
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

  // Checks that elementary is accepted as a difficulty.
  // Elementary is a ladder level between beginner and intermediate, and the parser must not reject it.
  it("accepts elementary difficulty", () => {
    const parsed = parseGenerateBody({ direction: "en-la", difficulty: "elementary" });
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(parsed.value.difficulty, "elementary");
  });

  // Checks that a full request keeps every field, with the theme trimmed.
  // All the menu options must reach the model, or the student's choices would be silently ignored.
  it("keeps a full generate request", () => {
    const parsed = parseGenerateBody({
      direction: "la-en",
      difficulty: "expert",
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

  // Checks that a count of 5 is accepted and 6 is rejected with a clear message.
  // Five is the largest passage the tutor supports, which keeps each model call bounded.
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

  // Checks that a theme that is not text is rejected with the message theme must be text.
  // The theme is passed into the model request, so only strings may be accepted.
  it("rejects a theme that is not text", () => {
    const parsed = parseGenerateBody({ direction: "en-la", theme: 4 });
    assert.equal(parsed.ok, false);
    if (parsed.ok) return;
    assert.equal(parsed.message, "theme must be text.");
  });

  // Checks that parts of speech sent as a single string instead of a list are rejected.
  // A wrong type would otherwise be misread, for example as a list of characters.
  it("rejects a parts-of-speech value that is not a list", () => {
    const parsed = parseGenerateBody({ direction: "en-la", partsOfSpeech: "noun" });
    assert.equal(parsed.ok, false);
    if (parsed.ok) return;
    assert.equal(parsed.message, "Parts of speech must be a list of short labels.");
  });
});

describe("generate prompt", () => {
  // Checks that the generate prompt sends only the fields the student set, and that the context holds the dictionary rule, the theme rule, the vocabulary and the theme.
  // Unset fields would add noise to the request, and the context must carry the constraints the model is asked to follow.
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

  // Checks that without a theme the prompt has no theme field, picks a ladder scene instead, and includes the English number-marking rule for en-la.
  // Untheme requests rely on the ladder scene for variety, and the sheep* marker rule is needed when English hides the number.
  it("leaves theme off when the request has none", () => {
    const prompt = generatePrompt({ direction: "en-la", difficulty: "beginner", count: 1 });
    assert.equal("theme" in prompt, false);
    assert.equal(prompt.sourceLanguage, "en");
    assert.equal(prompt.count, 1);
    assert.doesNotMatch(String(prompt.context), /practice theme/i);
    assert.match(String(prompt.context), /Scene for this request: .+ at .+\./);
    assert.ok(String(prompt.context).includes(GENERATE_ENGLISH_NUMBER_MARKING_CONTEXT));
  });

  // Checks that a count above 1 adds the connected-passage instruction to the context.
  // Several sentences should form one short story, not unrelated lines.
  it("asks for a connected passage when count is greater than 1", () => {
    const prompt = generatePrompt({ direction: "en-la", difficulty: "beginner", count: 3 });
    assert.ok(String(prompt.context).includes(PASSAGE_GENERATE_CONTEXT));
  });

  // Checks that a sentence keeps the theme the model gave it, falls back to the requested theme otherwise, gets the right languages, and that extra sentences beyond count are dropped.
  // The web app shows a theme on every sentence and expects exactly the number of sentences it asked for.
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

  // Checks that when one item holds two sentences, the result is still count items, with the extra sentence joined into its neighbour.
  // The model often packs two sentences into one item, and the student must still get the passage they asked for.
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

  // Checks that a draft Magister abandoned mid-sentence ("... no:") is cut out of the passage the student sees.
  // A real beginner passage showed "The bull, which is thirsty... no: The bull, which the farmer loves, stands at the well."
  it("removes a self-corrected draft from the generated passage", () => {
    const sentences = readGeneratedSentences(
      {
        sentences: [
          { sourceText: "The farmer has a big bull.", referenceTranslation: "Agricola taurum magnum habet." },
          {
            sourceText: "The bull, which is thirsty... no: The bull, which the farmer loves, stands at the well.",
            referenceTranslation: "Taurus quem agricola amat ad puteum stat.",
            hints: ["relative clause: quem refers back to taurus"],
          },
          {
            sourceText: "Now he drinks water and the farmer watches him.",
            referenceTranslation: "Nunc aquam bibit et agricola eum spectat.",
          },
        ],
      },
      { direction: "en-la", difficulty: "beginner", count: 3 },
    );
    assert.deepEqual(
      sentences.map((s) => s.sourceText),
      [
        "The farmer has a big bull.",
        "The bull, which the farmer loves, stands at the well.",
        "Now he drinks water and the farmer watches him.",
      ],
    );
  });

  // Checks that alternate field names from the model (sentence, targetText) are read as source and reference text.
  // The model sometimes uses other names than the schema asks for, and the sentence should not be lost for that.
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

  // Checks that a sentence without a translation is skipped, and that for la-en the Latin becomes the source and the English the reference.
  // A sentence without a reference cannot be graded, and the direction decides which side the student sees.
  it("skips a sentence that has no translation", () => {
    const sentences = readGeneratedSentences(
      {
        sentences: [
          { sourceText: "The farmer walks." },
          { sourceText: "The sailor sails.", referenceTranslation: "Nauta navigat." },
        ],
      },
      { direction: "la-en", difficulty: "expert", count: 2 },
    );
    assert.equal(sentences.length, 1);
    assert.equal(sentences[0]?.sourceText, "Nauta navigat.");
    assert.equal(sentences[0]?.referenceTranslation, "The sailor sails.");
    assert.equal(sentences[0]?.sourceLanguage, "la");
    assert.equal(sentences[0]?.targetLanguage, "en");
  });

  // Checks that latin and english field names are read correctly for a Latin source request.
  // These are another common naming the model uses, and they map onto source and reference by direction.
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
