import type { Sentence } from "./api.ts";

export function joinPassageText(parts: string[]): string {
  return parts
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .join(" ");
}

function mergeHints(sentences: Sentence[]): string[] {
  const seen = new Set<string>();
  const hints: string[] = [];
  for (const sentence of sentences) {
    for (const hint of sentence.hints) {
      const trimmed = hint.trim();
      if (!trimmed || seen.has(trimmed)) continue;
      seen.add(trimmed);
      hints.push(trimmed);
    }
  }
  return hints;
}

/** Collapse multi-sentence generate responses into one practice passage. */
export function mergePracticePassage(sentences: Sentence[]): Sentence[] {
  if (sentences.length <= 1) return sentences;

  const first = sentences[0];
  const theme = sentences.find((s) => s.theme)?.theme ?? first.theme;

  return [
    {
      id: first.id.startsWith("sent_") ? `${first.id}_passage` : `sent_${first.id}_passage`,
      sourceLanguage: first.sourceLanguage,
      targetLanguage: first.targetLanguage,
      difficulty: first.difficulty,
      sourceText: joinPassageText(sentences.map((s) => s.sourceText)),
      referenceTranslation: joinPassageText(sentences.map((s) => s.referenceTranslation)),
      hints: mergeHints(sentences),
      ...(theme ? { theme } : {}),
    },
  ];
}
