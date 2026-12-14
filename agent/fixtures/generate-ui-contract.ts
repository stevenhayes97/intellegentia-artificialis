import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export type GenerateUiContractFixture = {
  description: string;
  request: {
    direction: "en-la" | "la-en";
    difficulty: "beginner" | "elementary" | "intermediate" | "upper-intermediate" | "advanced";
    count: number;
    theme?: string;
  };
  magisterSuccess: {
    ok: true;
    workflow: "generate";
    sentences: Array<{
      id: string;
      sourceLanguage: "en" | "la";
      targetLanguage: "en" | "la";
      difficulty: "beginner" | "elementary" | "intermediate" | "upper-intermediate" | "advanced";
      theme?: string;
      sourceText: string;
      hints: string[];
      referenceTranslation: string;
    }>;
  };
};

const fixturePath = join(dirname(fileURLToPath(import.meta.url)), "generate-ui-contract.json");

export function loadGenerateUiContractFixture(): GenerateUiContractFixture {
  return JSON.parse(readFileSync(fixturePath, "utf8")) as GenerateUiContractFixture;
}

/** Body the web app POSTs to `/api/generate` for the golden case. */
export function generateUiContractRequestBody(fixture = loadGenerateUiContractFixture()): Record<string, unknown> {
  const { request } = fixture;
  const body: Record<string, unknown> = {
    direction: request.direction,
    difficulty: request.difficulty,
    count: request.count,
  };
  if (request.theme?.trim()) body.theme = request.theme.trim();
  return body;
}

/** Success envelope the Sentences page reads from `/api/generate`. */
export function generateUiContractApiResponse(fixture = loadGenerateUiContractFixture()): Record<string, unknown> {
  return {
    ok: true,
    workflow: "generate",
    sentences: fixture.magisterSuccess.sentences,
  };
}
