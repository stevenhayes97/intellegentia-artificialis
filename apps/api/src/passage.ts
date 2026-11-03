import type { Sentence } from "./magister.ts";

/** Join source-language sentences into one passage the student translates as a block. */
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

/** When Magister returns multiple items, present them as one connected passage. */
export function mergeGeneratedPassage(sentences: Sentence[]): Sentence[] {
  if (sentences.length <= 1) return sentences;

  const first = sentences[0];
  const theme = sentences.find((s) => s.theme)?.theme ?? first.theme;

  const merged: Sentence = {
    id: first.id.startsWith("sent_") ? `${first.id}_passage` : `sent_${first.id}_passage`,
    sourceLanguage: first.sourceLanguage,
    targetLanguage: first.targetLanguage,
    difficulty: first.difficulty,
    sourceText: joinPassageText(sentences.map((s) => s.sourceText)),
    referenceTranslation: joinPassageText(sentences.map((s) => s.referenceTranslation)),
    hints: mergeHints(sentences),
    ...(theme ? { theme } : {}),
  };

  return [merged];
}

export const PASSAGE_GENERATE_CONTEXT =
  "When count is greater than 1, write exactly that many source-language sentences that form one continuous mini-story or connected scene in order — same characters, setting, and narrative thread. Each sentence must follow logically from the previous. The student translates the whole passage as one block, not unrelated one-liners.";
