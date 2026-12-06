import type { Sentence } from "./magister.ts";

/** Join source-language sentences into one passage the student translates as a block. */
export function joinPassageText(parts: string[]): string {
  return parts
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .join(" ");
}

/** Words that end in a period without ending the sentence ("Mr. Smith", "St. Paul"). */
const ABBREVIATION = /(?:^|[\s(])(?:mr|mrs|ms|dr|st|mt|jr|sr|vs|etc|cf|e\.g|i\.e|[a-z])\.$/i;

/**
 * Split text into sentences at `.`, `!`, or `?` followed by a space and a capital letter.
 * Closing quotes or brackets stay with the sentence they end.
 */
export function splitSentenceText(text: string): string[] {
  const boundary = /([.!?]["'”’)\]]*)\s+(?=["'“‘(]?\p{Lu})/gu;
  const parts: string[] = [];
  let start = 0;
  for (const match of text.matchAll(boundary)) {
    const end = (match.index ?? 0) + match[1].length;
    const piece = text.slice(start, end).trim();
    if (ABBREVIATION.test(piece)) continue;
    if (piece) parts.push(piece);
    start = end;
  }
  const rest = text.slice(start).trim();
  if (rest) parts.push(rest);
  return parts;
}

/**
 * Magister sometimes packs two sentences into one item ("Mars is a god. He is in the stable."),
 * so a passage of `count` items holds more than `count` sentences. Split such an item into one
 * item per sentence when its source and reference split into the same number of sentences, so
 * trimming to `count` gives the length the student asked for. An item whose two sides do not
 * line up stays whole.
 */
export function splitMultiSentenceItems(sentences: Sentence[]): Sentence[] {
  const out: Sentence[] = [];
  for (const sentence of sentences) {
    const sources = splitSentenceText(sentence.sourceText);
    const references = splitSentenceText(sentence.referenceTranslation);
    if (sources.length < 2 || sources.length !== references.length) {
      out.push(sentence);
      continue;
    }
    sources.forEach((sourceText, index) => {
      out.push({
        ...sentence,
        id: index === 0 ? sentence.id : `${sentence.id}_${index + 1}`,
        sourceText,
        referenceTranslation: references[index] ?? "",
      });
    });
  }
  return out;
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
  "When count is greater than 1, write exactly that many source-language sentences, one per item (never two sentences in one sourceText), that form one continuous mini-story or connected scene in order - same characters, setting, and narrative thread. Each sentence must follow logically from the previous. The student translates the whole passage as one block, not unrelated one-liners.";
