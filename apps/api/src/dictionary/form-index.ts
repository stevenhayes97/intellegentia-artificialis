import { backgroundBuild } from "./background-build.ts";
import { warmDegreeForms } from "./degree-attestation.ts";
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
 *
 * Participles, gerundives, and gerunds stand in the same list, by their dictionary form ("amans,
 * amantis", "amatus, -a, -um", "amandi"). They are filed by stem, and a search takes the case
 * ending off the form: amantem is amant- plus -em. The vocative in -e (capture, from capturus) is
 * left out: it is rare in Latin, and it spells dozens of English words (capture, picture, culture).
 */
type FormIndex = {
  grid: Map<string, string[]>;
  imperative: Map<string, string[]>;
  infinitive: Map<string, string[]>;
  passiveInfinitive: Map<string, string[]>;
  /** By stem and dictionary ending: "amans", "amant-is", "amat-us", "amand-i" (participleStems). */
  participle: Map<string, string[]>;
};

/** Case endings a participle's stem takes, by the ending its dictionary form shows. */
const PARTICIPLE_ENDINGS: ReadonlyArray<[string, readonly string[]]> = [
  ["is", ["is", "i", "em", "e", "es", "ium", "um", "ibus", "ia"]],
  ["us", ["us", "a", "um", "i", "ae", "o", "am", "os", "as", "is", "orum", "arum"]],
  ["i", ["i", "o", "um"]],
];

const index = backgroundBuild(buildIndex);

/** Entries whose declension or conjugation grid holds the form (or an irregular verb's imperative). */
export function entriesWithForm(form: string): readonly string[] {
  return index.get().grid.get(foldLatin(form)) ?? [];
}

/** Regular verbs that have the form as an imperative and nowhere in their grid. */
export function entriesWithImperative(form: string): readonly string[] {
  return index.get().imperative.get(foldLatin(form)) ?? [];
}

/** Verbs that have the form as an active or deponent infinitive (amare, amavisse, mori, esse). */
export function entriesWithInfinitive(form: string): readonly string[] {
  return index.get().infinitive.get(foldLatin(form)) ?? [];
}

/** Verbs that have the form as a present passive infinitive (amari, regi, ferri). */
export function entriesWithPassiveInfinitive(form: string): readonly string[] {
  return index.get().passiveInfinitive.get(foldLatin(form)) ?? [];
}

/** Verbs that have the form as a participle, gerundive, or gerund in any case (amantem, amandum). */
export function entriesWithParticiple(form: string): readonly string[] {
  const { participle } = index.get();
  const folded = foldLatin(form);
  const keys = [...(participle.get(folded) ?? [])];
  for (const [dictionaryEnding, endings] of PARTICIPLE_ENDINGS) {
    for (const ending of endings) {
      if (!folded.endsWith(ending)) continue;
      keys.push(...(participle.get(`${folded.slice(0, -ending.length)}-${dictionaryEnding}`) ?? []));
    }
  }
  return [...new Set(keys)];
}

/** Build the index ahead of time (at server start) so the first search does not pay for it. */
export async function warmFormIndex(): Promise<void> {
  // The adjective tables need this list. Built inside the index, it would be one step of over a second.
  await warmDegreeForms();
  await index.warm();
}

function* buildIndex(): Generator<void, FormIndex, void> {
  const built: FormIndex = {
    grid: new Map(),
    imperative: new Map(),
    infinitive: new Map(),
    passiveInfinitive: new Map(),
    participle: new Map(),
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
    for (const stem of participleStems(tables)) add(built.participle, stem, key);
    yield;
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

/**
 * The participles, gerundive, and gerund in the tables, folded, as stem and dictionary ending:
 * "amans, amantis" gives amans and amant-is, "amatus, -a, -um" gives amat-us, "amandi" amand-i.
 */
function participleStems(tables: readonly ParadigmTable[]): Set<string> {
  const stems = new Set<string>();
  for (const { label, value } of tables.flatMap((table) => table.forms ?? [])) {
    const [first, second] = value.split(",").map((part) => foldLatin(part.trim()));
    if (label === "Present participle") {
      stems.add(first);
      if (second?.endsWith("is")) stems.add(`${second.slice(0, -2)}-is`);
    } else if (label === "Gerund") {
      stems.add(`${first.slice(0, -1)}-i`);
    } else if (label === "Gerundive" || label.endsWith("participle")) {
      stems.add(`${first.slice(0, -2)}-us`);
    }
  }
  return stems;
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
