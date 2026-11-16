import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Agent, CursorAgentError, type AgentOptions } from "@cursor/sdk";
import { extractJsonObject, magisterUserMessage } from "../apps/api/src/magister";

const tutorRoot = join(dirname(fileURLToPath(import.meta.url)), "../apps/api/tutor");

if (!process.env.CURSOR_API_KEY) {
  console.error("Set CURSOR_API_KEY in apps/api/.env or the environment before running this example.");
  process.exit(1);
}

const agentOptions: AgentOptions = {
  apiKey: process.env.CURSOR_API_KEY,
  model: { id: "grok-4.7", params: [{ id: "fast", value: "true" }] },
  tools: [],
  local: {
    cwd: tutorRoot,
    settingSources: [],
  },
};

function parseJson(text: string | undefined): unknown {
  if (!text) throw new Error("agent returned no text");
  return JSON.parse(extractJsonObject(text));
}

async function run(prompt: unknown) {
  try {
    const result = await Agent.prompt(magisterUserMessage(prompt), agentOptions);
    if (result.status === "error") {
      console.error("run failed:", result.id, result.error);
      process.exit(2);
    }
    return parseJson(result.result);
  } catch (err) {
    if (err instanceof CursorAgentError) {
      console.error("startup failed:", err.message, "retryable=", err.isRetryable);
      process.exit(1);
    }
    throw err;
  }
}

const generated = (await run({
  workflow: "generate",
  sourceLanguage: "en",
  count: 1,
  theme: "daily life in the forum",
  difficulty: "beginner",
})) as {
  sentences?: Array<{
    id?: string;
    sourceText?: string;
    referenceTranslation?: string;
    difficulty?: string;
  }>;
};

console.log("generate:", JSON.stringify(generated, null, 2));

const sentence = generated.sentences?.[0];
if (!sentence?.sourceText) {
  console.error("generate response missing sentences[0].sourceText");
  process.exit(2);
}

const graded = await run({
  workflow: "grade",
  sourceLanguage: "en",
  sourceText: sentence.sourceText,
  studentTranslation: "Puella forum ambulat.",
  referenceTranslation: sentence.referenceTranslation,
  sentenceId: sentence.id,
  difficulty: sentence.difficulty,
  grading: "literal",
});

console.log("grade:", JSON.stringify(graded, null, 2));
