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
 * `fitPassageToCount` can choose where to join. An item whose two sides do not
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

const JOIN_WORD = { en: "and", la: "et" } as const;

/** A sentence that starts with one of these joins with a comma instead of "and" / "et". */
const CONJUNCTIONS = {
  en: new Set(["and", "but", "so", "yet", "or"]),
  la: new Set(["et", "sed", "atque", "ac", "nam", "itaque", "igitur", "tamen"]),
};

/** Ordinary words that often start a sentence and are safe to lowercase mid-sentence. */
const COMMON_OPENERS = {
  en: new Set(
    "he she it they we you the a an his her its their my our your this that these those there here now then today tomorrow yesterday soon later suddenly also still every each all some many no one two three in at on with after before when while from to into near by for next finally meanwhile".split(
      " ",
    ),
  ),
  la: new Set(
    "in ad cum ex e de ab a per post ante sub super inter prope apud nunc tum deinde postea ibi hodie cras heri saepe semper iam etiam quoque tandem subito mox non is ea id ei eae ii eum eam eos eas eius eorum hic haec hoc ille illa illud ego tu nos vos omnes multi".split(
      " ",
    ),
  ),
};

type Lang = "en" | "la";

function firstWord(text: string): string {
  return /^\p{L}+/u.exec(text)?.[0] ?? "";
}

/**
 * Whether the first word of a sentence should keep its capital when the sentence is joined onto
 * the one before. `safe` is false when the guess rests only on the word not being seen elsewhere.
 */
function capitalization(
  word: string,
  lang: Lang,
  ownText: string,
  otherText: string,
): { keep: boolean; safe: boolean } {
  const lower = word.toLowerCase();
  if (word === "I") return { keep: true, safe: true };
  if (COMMON_OPENERS[lang].has(lower) || CONJUNCTIONS[lang].has(lower)) return { keep: false, safe: true };
  const words = (text: string) => text.match(/\p{L}+/gu) ?? [];
  if (words(ownText).includes(lower)) return { keep: false, safe: true };
  // A name shows up capitalized mid-sentence, or unchanged in the other language (Mars, Marcus).
  const midSentence = new RegExp(`[^.!?\\s]\\s+${word}\\b`, "u");
  if (midSentence.test(ownText) || words(otherText).includes(word)) return { keep: true, safe: true };
  return { keep: false, safe: false };
}

/** Join "A." and "B." into "A and b." (or "A, but b."), or null when either is not a plain statement. */
function joinTwoSentences(
  a: string,
  b: string,
  lang: Lang,
  ownText: string,
  otherText: string,
): { text: string; safe: boolean } | null {
  const left = a.trim();
  const right = b.trim();
  if (!left.endsWith(".") || left.endsWith("..")) return null;
  const word = firstWord(right);
  if (!word) return null;
  const { keep, safe } = capitalization(word, lang, ownText, otherText);
  const rest = keep ? right : right.charAt(0).toLowerCase() + right.slice(1);
  const glue = CONJUNCTIONS[lang].has(word.toLowerCase()) ? "," : ` ${JOIN_WORD[lang]}`;
  return { text: `${left.slice(0, -1)}${glue} ${rest}`, safe };
}

/**
 * When a passage has more sentences than the student asked for, join neighbouring sentences
 * ("Mars is a god. He is in the stable." becomes "Mars is a god and he is in the stable.") on both
 * the source and the reference side, so the passage keeps all its content and matches `count`.
 * Each sentence takes part in at most one join; joins whose capitalization is a sure call and
 * shorter results go first. Anything still over `count` after that is dropped.
 */
export function fitPassageToCount(sentences: Sentence[], count: number): Sentence[] {
  const items = sentences.map((sentence) => ({ sentence, joined: false }));
  const sourceAll = sentences.map((s) => s.sourceText).join(" ");
  const referenceAll = sentences.map((s) => s.referenceTranslation).join(" ");
  while (items.length > count) {
    let best: { index: number; sentence: Sentence; rank: number } | null = null;
    for (let i = 0; i + 1 < items.length; i += 1) {
      const first = items[i];
      const second = items[i + 1];
      if (!first || !second || first.joined || second.joined) continue;
      const a = first.sentence;
      const b = second.sentence;
      const source = joinTwoSentences(a.sourceText, b.sourceText, a.sourceLanguage, sourceAll, referenceAll);
      const reference = joinTwoSentences(
        a.referenceTranslation,
        b.referenceTranslation,
        a.targetLanguage,
        referenceAll,
        sourceAll,
      );
      if (!source || !reference) continue;
      const rank = (source.safe && reference.safe ? 0 : 100_000) + source.text.length;
      if (best && best.rank <= rank) continue;
      best = {
        index: i,
        rank,
        sentence: {
          ...a,
          sourceText: source.text,
          referenceTranslation: reference.text,
          hints: [...a.hints, ...b.hints.filter((hint) => !a.hints.includes(hint))],
          ...(a.theme || b.theme ? { theme: a.theme ?? b.theme } : {}),
        },
      };
    }
    if (!best) break;
    items.splice(best.index, 2, { sentence: best.sentence, joined: true });
  }
  return items.slice(0, count).map((item) => item.sentence);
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
