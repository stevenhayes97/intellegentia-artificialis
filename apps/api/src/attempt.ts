import type { Direction } from "./lexicon.ts";

export const NO_ATTEMPT_FEEDBACK =
  "Please try an honest translation first, even if you only know a couple of words. I will grade what you can piece together; I will not give the answer until you have made an attempt.";

/** Whole-message give-ups and “just tell me” requests - not translations. */
const REFUSAL_MESSAGES = new Set([
  "idk",
  "idc",
  "dk",
  "dunno",
  "i dunno",
  "i dont know",
  "i do not know",
  "i dont even know",
  "dont know",
  "do not know",
  "unsure",
  "not sure",
  "im not sure",
  "i am not sure",
  "i m not sure",
  "no idea",
  "i have no idea",
  "ive no idea",
  "i ve no idea",
  "no clue",
  "i have no clue",
  "beats me",
  "pass",
  "skip",
  "n a",
  "na",
  "none",
  "nothing",
  "help",
  "please help",
  "help me",
  "help please",
  "i need help",
  "can you help",
  "i give up",
  "give up",
]);

const ANSWER_REQUEST =
  /^(please\s+|can you\s+|could you\s+|will you\s+)?(just\s+)?(give|tell|show|say)\s+(me\s+)?(the\s+|an\s+)?(answer|translation|solution|key)s?\s*(please)?$/i;

const WHATS_THE_ANSWER =
  /^(what(?:'?s| is|s)\s+(the\s+)?(answer|translation|solution|latin|english)\??)$/i;

const WANT_THE_ANSWER =
  /^(i\s+)?(need|want|gimme)\s+(the\s+|an\s+)?(answer|translation|solution|key)$/i;

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[''`´\u2018\u2019]/g, "")
    .replace(/[_/\\]+/g, " ")
    .replace(/[^a-z0-9?\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isPlaceholderNoise(normalized: string): boolean {
  if (!normalized) return true;
  return /^[?\s.]+$/.test(normalized) || /^(?:\.\.\.|…)+$/.test(normalized);
}

function looksLikeNescience(sourceText: string): boolean {
  const n = normalize(sourceText);
  if (!n) return false;
  return (
    /\b(nescio|nescis|nescit|nescimus|nescitis|nesciunt|nescire|nescius|ignoro|ignoras|ignorat|ignoramus|ignoratis|ignorant|ignorare)\b/.test(
      n,
    ) ||
    /\bnon\s+sci(o|s|t|mus|tis|unt)\b/.test(n) ||
    /\bi (do not|dont) know\b/.test(n) ||
    /\bi am (not sure|unsure)\b/.test(n)
  );
}

function isAnswerRequest(normalized: string): boolean {
  return (
    ANSWER_REQUEST.test(normalized) ||
    WHATS_THE_ANSWER.test(normalized) ||
    WANT_THE_ANSWER.test(normalized)
  );
}

function isKnowledgeRefusal(normalized: string): boolean {
  return REFUSAL_MESSAGES.has(normalized);
}

/**
 * True when the student has not tried to translate the source.
 * A couple of words pieced together still counts as an attempt.
 */
export function isNonAttempt(
  studentTranslation: string,
  options: { sourceText?: string; direction?: Direction } = {},
): boolean {
  const normalized = normalize(studentTranslation);
  if (isPlaceholderNoise(normalized)) return true;
  if (isAnswerRequest(normalized)) return true;
  if (!isKnowledgeRefusal(normalized)) return false;

  // “I don’t know” can be a real English rendering of nescio / non scio.
  if (options.direction === "la-en" && looksLikeNescience(options.sourceText ?? "")) {
    return false;
  }
  return true;
}
