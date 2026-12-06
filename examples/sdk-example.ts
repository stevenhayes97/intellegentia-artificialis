// Generates one beginner English sentence with Magister (Claude Sonnet 5.5, medium effort), then
// grades a deliberately imperfect Latin translation. Uses the same code path as /api/generate
// and /api/grade, so token usage (including cache reads) prints as "magister.usage" lines.
import { generateSentences, gradeTranslation } from "../apps/api/src/magister.ts";

if (!process.env.ANTHROPIC_API_KEY) {
  console.error("Set ANTHROPIC_API_KEY in apps/api/.env or the environment before running this example.");
  process.exit(1);
}

const [sentence] = await generateSentences({
  direction: "en-la",
  difficulty: "beginner",
  count: 1,
  theme: "daily life in the forum",
});
console.log("generate:", JSON.stringify(sentence, null, 2));

const graded = await gradeTranslation({
  direction: "en-la",
  difficulty: "beginner",
  sourceText: sentence.sourceText,
  studentTranslation: "Puella forum ambulat.",
  referenceTranslation: sentence.referenceTranslation,
  grading: "literal",
});
console.log("grade:", JSON.stringify(graded, null, 2));
