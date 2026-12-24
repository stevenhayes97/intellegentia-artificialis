import { foldLatin } from "./latin.ts";
import type { ParadigmTable } from "./paradigm.ts";
import { allEntryTables } from "./word.ts";

/**
 * Every inflected form in the generated paradigm tables, folded (no macrons, lower case,
 * i/j and u/v as the tables spell them), mapped to the entry keys whose tables contain it.
 * Built once on first use: lets a search for "vidit", "regis" or "cepit" find video, rex
 * and capio, which guessing the lemma from the ending cannot.
 *
 * Imperatives (vide, ama, dic) are kept apart: they are short and often spelled like a
 * form of another word (rege is also the ablative of rex), so search ranks an entry found
 * only through its imperative after one whose person or case grid holds the form. The
 * irregular verbs' imperatives (es, ī, fer, nōlī) count as grid forms: those verbs are the
 * common words the spellings stand for (fer is fero, not the subjunctive of for, fārī).
 *
 * Infinitives stand outside the grid, in the table's list of other forms, and are kept apart too.
 * The active and deponent ones (amare, amavisse, mori) name the verb, so search ranks them first:
 * amare is amo before amarus, mori is morior before mos. The passive ones (regi, duci, ferri) are
 * mostly spelled like a form of a common noun, so they rank with the imperatives. Two-word
 * infinitives (amatus esse) are left out: the grid already holds their participle.
 */
type FormIndex = {
  grid: Map<string, string[]>;
  imperative: Map<string, string[]>;
  infinitive: Map<string, string[]>;
  passiveInfinitive: Map<string, string[]>;
};

let index: FormIndex | null = null;

/** Entries whose declension or conjugation grid holds the form (or an irregular verb's imperative). */
export function entriesWithForm(form: string): readonly string[] {
  index ??= buildIndex();
  return index.grid.get(foldLatin(form)) ?? [];
}

/** Regular verbs that have the form as an imperative and nowhere in their grid. */
export function entriesWithImperative(form: string): readonly string[] {
  index ??= buildIndex();
  return index.imperative.get(foldLatin(form)) ?? [];
}

/** Verbs that have the form as an active or deponent infinitive (amare, amavisse, mori, esse). */
export function entriesWithInfinitive(form: string): readonly string[] {
  index ??= buildIndex();
  return index.infinitive.get(foldLatin(form)) ?? [];
}

/** Verbs that have the form as a present passive infinitive (amari, regi, ferri). */
export function entriesWithPassiveInfinitive(form: string): readonly string[] {
  index ??= buildIndex();
  return index.passiveInfinitive.get(foldLatin(form)) ?? [];
}

/** Build the index now (at server start) so the first search does not pay for it. */
export function warmFormIndex(): void {
  index ??= buildIndex();
}

function buildIndex(): FormIndex {
  const built: FormIndex = {
    grid: new Map(),
    imperative: new Map(),
    infinitive: new Map(),
    passiveInfinitive: new Map(),
  };
  const add = (map: Map<string, string[]>, form: string, key: string) => {
    const keys = map.get(form);
    if (!keys) map.set(form, [key]);
    else if (keys[keys.length - 1] !== key) keys.push(key);
  };
  for (const { key, tables, irregular } of allEntryTables()) {
    const grid = tableForms(tables);
    for (const form of grid) add(built.grid, form, key);
    for (const form of imperativeForms(tables)) {
      if (!grid.has(form)) add(irregular ? built.grid : built.imperative, form, key);
    }
    const infinitives = infinitiveForms(tables);
    for (const form of infinitives.active) add(built.infinitive, form, key);
    for (const form of infinitives.passive) add(built.passiveInfinitive, form, key);
  }
  return built;
}

/** Distinct single-word forms in the tables' grids, folded. */
export function tableForms(tables: readonly ParadigmTable[]): Set<string> {
  return cellForms(tables.flatMap((table) => table.rows));
}

/** Distinct imperative forms in the tables, folded. */
export function imperativeForms(tables: readonly ParadigmTable[]): Set<string> {
  return cellForms(tables.flatMap((table) => table.imperative?.rows ?? []));
}

/** Distinct one-word infinitives in the tables, folded ("futūrus esse, fore" gives fore). */
export function infinitiveForms(tables: readonly ParadigmTable[]): { active: Set<string>; passive: Set<string> } {
  const active = new Set<string>();
  const passive = new Set<string>();
  for (const { label, value } of tables.flatMap((table) => table.forms ?? [])) {
    if (!label.endsWith("infinitive")) continue;
    for (const variant of value.split(/[,/]/)) {
      const word = variant.trim();
      if (/\s/.test(word)) continue;
      const folded = foldLatin(word).replace(/[^a-z]/g, "");
      if (folded) (label.includes("passive") ? passive : active).add(folded);
    }
  }
  return { active, passive };
}

function cellForms(rows: ReadonlyArray<{ cells: readonly string[] }>): Set<string> {
  const forms = new Set<string>();
  for (const row of rows) {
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
  return forms;
}
