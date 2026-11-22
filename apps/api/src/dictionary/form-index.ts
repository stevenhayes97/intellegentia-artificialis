import { foldLatin } from "./latin.ts";
import type { ParadigmTable } from "./paradigm.ts";
import { allEntryTables } from "./word.ts";

/**
 * Every inflected form in the generated paradigm tables, folded (no macrons, lower case,
 * i/j and u/v as the tables spell them), mapped to the entry keys whose tables contain it.
 * Built once on first use: lets a search for "vidit", "regis" or "cepit" find video, rex
 * and capio, which guessing the lemma from the ending cannot.
 */
let index: Map<string, string[]> | null = null;

export function entriesWithForm(form: string): readonly string[] {
  index ??= buildIndex();
  return index.get(foldLatin(form)) ?? [];
}

/** Build the index now (at server start) so the first search does not pay for it. */
export function warmFormIndex(): void {
  index ??= buildIndex();
}

function buildIndex(): Map<string, string[]> {
  const built = new Map<string, string[]>();
  for (const { key, tables } of allEntryTables()) {
    for (const form of tableForms(tables)) {
      const keys = built.get(form);
      if (!keys) built.set(form, [key]);
      else if (keys[keys.length - 1] !== key) keys.push(key);
    }
  }
  return built;
}

/** Distinct single-word forms in the tables, folded. */
export function tableForms(tables: readonly ParadigmTable[]): Set<string> {
  const forms = new Set<string>();
  for (const table of tables) {
    for (const row of table.rows) {
      for (const cell of row.cells) {
        // Variants are separated by commas or slashes; in a phrase ("amātus sum") only the
        // first word belongs to this entry, the rest is an auxiliary.
        for (const variant of cell.split(/[,/]/)) {
          const word = variant.trim().split(/\s+/)[0] ?? "";
          const folded = foldLatin(word).replace(/[^a-z]/g, "");
          if (folded) forms.add(folded);
        }
      }
    }
  }
  return forms;
}
