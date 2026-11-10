import { isAttestedLatinForm } from "./dictionary/search.ts";
import { isEncliticQueToken, tokenize } from "./lexicon.ts";
import type { GenerateInput } from "./magister.ts";
import { PASSAGE_GENERATE_CONTEXT } from "./passage.ts";

type GeneratedSentence = {
  id: string;
  sourceLanguage: "en" | "la";
  sourceText: string;
  referenceTranslation: string;
};

export const GENERATE_DICTIONARY_CONTEXT =
  "Latin in every referenceTranslation (English source) or sourceText (Latin source) must use only Lewis & Short vocabulary from this app's dictionary. Every Latin word must appear as an attested inflected form of a dictionary headword (correct case, number, gender, person, tense, and mood). Do not invent words, stems, or endings that are not in the dictionary — no made-up Neo-Latin or modern calques like beginner apps sometimes use. Lewis & Short headwords that happen to be medieval or later Latin are fine when they are in the file; still prefer common classical textbook vocabulary (Wheelock / Cambridge / Ecce Romani range) over rare or modern-sounding lemmas when either works. When the student translates into Latin, the referenceTranslation must be fully grammatical Latin built from those attested forms.";

export type LatinValidationIssue = {
  sentenceId: string;
  field: "sourceText" | "referenceTranslation";
  unknownTokens: string[];
};

/** Latin text the student must produce or read for this item. */
export function latinSurface(
  sentence: GeneratedSentence,
): { field: LatinValidationIssue["field"]; text: string } {
  if (sentence.sourceLanguage === "la") {
    return { field: "sourceText", text: sentence.sourceText };
  }
  return { field: "referenceTranslation", text: sentence.referenceTranslation };
}

/** Accept enclitic particles (-que, -ne, -ve) when the stem is an attested dictionary form. */
function isKnownLatinToken(token: string): boolean {
  if (isAttestedLatinForm(token)) return true;
  if (isEncliticQueToken(token)) {
    const stem = token.slice(0, -3);
    return stem.length >= 2 && isAttestedLatinForm(stem);
  }
  if (token.length > 3 && token.endsWith("ne")) {
    const stem = token.slice(0, -2);
    if (stem.length >= 2 && !isAttestedLatinForm(token) && isAttestedLatinForm(stem)) {
      return true;
    }
  }
  if (token.length > 3 && token.endsWith("ve") && !token.endsWith("que")) {
    const stem = token.slice(0, -2);
    if (stem.length >= 2 && !isAttestedLatinForm(token) && isAttestedLatinForm(stem)) {
      return true;
    }
  }
  return false;
}

/**
 * Magister often leaves English in `sourceText` even when `sourceLanguage` is `la`.
 * Swap fields when the Latin side is clearly in the wrong slot so dictionary checks pass.
 */
export function rectifyBilingualFields(
  sourceText: string,
  referenceTranslation: string,
  expectedSource: "en" | "la",
): { sourceText: string; referenceTranslation: string } {
  if (!sourceText.trim() || !referenceTranslation.trim()) {
    return { sourceText, referenceTranslation };
  }
  const sourceUnknown = unknownLatinTokens(sourceText).length;
  const refUnknown = unknownLatinTokens(referenceTranslation).length;
  if (expectedSource === "la") {
    if (sourceUnknown > refUnknown && refUnknown === 0 && sourceUnknown > 0) {
      return { sourceText: referenceTranslation, referenceTranslation: sourceText };
    }
  } else if (sourceUnknown < refUnknown && sourceUnknown === 0 && refUnknown > 0) {
    return { sourceText: referenceTranslation, referenceTranslation: sourceText };
  }
  return { sourceText, referenceTranslation };
}

export function unknownLatinTokens(text: string): string[] {
  const seen = new Set<string>();
  const unknown: string[] = [];
  for (const token of tokenize(text)) {
    if (seen.has(token)) continue;
    seen.add(token);
    if (!isKnownLatinToken(token)) {
      unknown.push(token);
    }
  }
  return unknown;
}

export function validateGeneratedSentences(sentences: GeneratedSentence[]): LatinValidationIssue[] {
  const issues: LatinValidationIssue[] = [];
  for (const sentence of sentences) {
    const { field, text } = latinSurface(sentence);
    const unknownTokens = unknownLatinTokens(text);
    if (unknownTokens.length === 0) continue;
    issues.push({ sentenceId: sentence.id, field, unknownTokens });
  }
  return issues;
}

export function formatLatinValidationFeedback(issues: LatinValidationIssue[]): string {
  const parts = issues.map(
    (issue) =>
      `${issue.sentenceId} (${issue.field}): not in the Lewis & Short inflection tables — ${issue.unknownTokens.join(", ")}`,
  );
  return `Regenerate every sentence. Fix the Latin so each word is an attested dictionary form with correct endings. Problems: ${parts.join("; ")}.`;
}

export function buildGenerateContext(input: GenerateInput, validationFeedback?: string): string {
  const parts = [GENERATE_DICTIONARY_CONTEXT];
  parts.push(
    input.direction === "la-en"
      ? "Put Latin in sourceText (what the student sees) and English in referenceTranslation."
      : "Put English in sourceText (what the student sees) and Latin in referenceTranslation.",
  );
  const count = input.count ?? 3;
  if (count > 1) {
    parts.push(PASSAGE_GENERATE_CONTEXT);
  }
  if (input.vocabulary?.trim()) {
    parts.push(
      `When possible, include or build around these lemmas: ${input.vocabulary.trim()}. Still use only attested inflected forms from the dictionary.`,
    );
  }
  if (validationFeedback?.trim()) {
    parts.push(validationFeedback.trim());
  }
  return parts.join(" ");
}
