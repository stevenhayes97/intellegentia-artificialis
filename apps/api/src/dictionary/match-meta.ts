import { classifyPart, parseVerbHeader } from "./paradigm.ts";

function asInt(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

function isAdverb(partOfSpeech: string | null): boolean {
  const lower = partOfSpeech?.trim().toLowerCase() ?? "";
  return lower.includes("adverb") || lower.startsWith("adv");
}

/** Declension and conjugation numbers for dictionary match lists (search, suggest). */
export function paradigmNumbers(row: {
  entry_key: string;
  part_of_speech: string | null;
  declension: number | null;
  main_notes: string | null;
}): { declension: number | null; conjugation: number | null } {
  const className = classifyPart(row.part_of_speech);
  if (className === "verb") {
    const header = parseVerbHeader(row.main_notes, row.entry_key);
    return { declension: null, conjugation: header?.conjugation ?? null };
  }

  const declension =
    className === "noun" || className === "adjective" || isAdverb(row.part_of_speech)
      ? asInt(row.declension)
      : null;
  return { declension, conjugation: null };
}
