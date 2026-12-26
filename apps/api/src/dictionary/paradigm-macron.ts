import { adjectiveDegreeTables } from "./adjective-degrees.ts";
import { isAttestedDegreeForm } from "./degree-attestation.ts";
import { irregularVerb } from "./irregular-verbs.ts";
import { irregularNounTable } from "./irregular-nouns.ts";
import { formatLatin } from "./latin.ts";
import { formatParadigmTable, markParadigmTable, type ParadigmMarkInput } from "./marked-latin.ts";
import { paradigmTableFromEntry } from "./paradigm-lookup.ts";
import { withLocative } from "./locative.ts";
import { pronounParadigm } from "./pronouns.ts";
import { conjugationTable, declensionTable, parseVerbHeader, tableClass, type ParadigmTable } from "./paradigm.ts";

/** Precomposed long vowels or a vowel with combining macron (NFD). */
export const LATIN_MACRON_PATTERN = /(?:[āēīōūȳĀĒĪŌŪȲ]|[aeiouyAEIOUY]\u0304)/u;

export type DictionaryEntryRow = {
  entry_key: string;
  part_of_speech: string | null;
  title_orthography: string | null;
  title_genitive: string | null;
  declension: number | bigint | null;
  gender: string | null;
  main_notes: string | null;
};

export type MacronViolation = {
  entryKey: string;
  form: string;
  message: string;
};

export function hasLatinMacron(text: string): boolean {
  return LATIN_MACRON_PATTERN.test(text);
}

/** Count vowels marked long in Lewis & Short style (macron or precomposed). */
export function countMarkedLongVowels(text: string): number {
  return (text.match(/[āēīōūȳĀĒĪŌŪȲ]|[aeiouyAEIOUY]\u0304/giu) ?? []).length;
}

/**
 * Split a paradigm cell into Latin tokens, including expanded forms like
 * `ductus, -a, -um` → `ductus`, `ducta`, `ductum`.
 */
export function latinTokensInParadigmValue(value: string): string[] {
  if (!value.trim()) return [];
  const tokens: string[] = [];
  let stem = "";
  for (const part of value.split(",").map((piece) => piece.trim())) {
    if (!part || part === "-") continue;
    if (part.startsWith("-")) {
      const suffix = part.slice(1);
      if (stem) {
        if (suffix === "a" && /us$/i.test(stem)) tokens.push(stem.replace(/us$/i, "a"));
        else if (suffix === "um" && /us$/i.test(stem)) tokens.push(stem.replace(/us$/i, "um"));
        else tokens.push(`${stem}${suffix}`);
      } else tokens.push(suffix);
    } else {
      stem = part;
      tokens.push(part);
    }
  }
  return tokens;
}

/** Grid cells, then imperative cells, in order. */
function paradigmCells(table: ParadigmTable): string[] {
  return [...table.rows, ...(table.imperative?.rows ?? [])].flatMap((row) => row.cells);
}

export function collectParadigmLatinStrings(table: ParadigmTable): string[] {
  const out: string[] = [];
  for (const cell of paradigmCells(table)) out.push(...latinTokensInParadigmValue(cell));
  for (const form of table.forms ?? []) out.push(...latinTokensInParadigmValue(form.value));
  return out;
}

/** Generator output must not drop macrons that were already present before marking. */
export function droppedExplicitMacronViolations(before: string, after: string): string | null {
  if (countMarkedLongVowels(after) < countMarkedLongVowels(before)) {
    return `lost macrons: "${before}" → "${after}"`;
  }
  return null;
}

export function paradigmTableLongVowelViolations(
  unmarked: ParadigmTable,
  marked: ParadigmTable,
): Array<{ form: string; message: string }> {
  const violations: Array<{ form: string; message: string }> = [];
  const unmarkedCells = paradigmCells(unmarked);
  const markedCells = paradigmCells(marked);
  for (let index = 0; index < unmarkedCells.length; index += 1) {
    const before = unmarkedCells[index] ?? "";
    const after = markedCells[index] ?? "";
    const message = droppedExplicitMacronViolations(before, after);
    if (message) violations.push({ form: after, message });
  }
  const unmarkedForms = (unmarked.forms ?? []).map((item) => item.value);
  const markedForms = (marked.forms ?? []).map((item) => item.value);
  for (let index = 0; index < Math.min(unmarkedForms.length, markedForms.length); index += 1) {
    const message = droppedExplicitMacronViolations(unmarkedForms[index] ?? "", markedForms[index] ?? "");
    if (message) violations.push({ form: markedForms[index] ?? "", message });
  }
  return violations;
}

function asInt(value: number | bigint | null): number | null {
  const number = typeof value === "bigint" ? Number(value) : value;
  return typeof number === "number" && Number.isFinite(number) ? number : null;
}

function blankToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function paradigmMarkInputFromEntry(entry: DictionaryEntryRow): ParadigmMarkInput {
  return {
    className: tableClass(entry.part_of_speech, entry.main_notes, entry.entry_key, asInt(entry.declension)),
    orthography: blankToNull(entry.title_orthography),
    genitive: blankToNull(entry.title_genitive),
    gender: blankToNull(entry.gender),
    declension: asInt(entry.declension),
    mainNotes: entry.main_notes,
    key: entry.entry_key,
  };
}

/** Paradigm table as built by generation code before Lewis & Short marking. */
export function unmarkedParadigmTableFromEntry(entry: DictionaryEntryRow): ParadigmTable | null {
  const input = paradigmMarkInputFromEntry(entry);
  // Irregular verbs ship hand-marked tables that skip generation and marking.
  if (irregularVerb(entry.entry_key, { isVerb: input.className === "verb" })) return null;
  if (
    pronounParadigm({
      key: entry.entry_key,
      orthography: entry.title_orthography,
      genitive: entry.title_genitive,
      mainNotes: entry.main_notes,
    })
  )
    return null;
  if (input.className === "noun" && irregularNounTable(entry.entry_key)) return null;
  if (input.className === "verb") {
    return conjugationTable(parseVerbHeader(entry.main_notes, entry.entry_key));
  }
  const fromDeclension = declensionTable(input);
  if (fromDeclension) return fromDeclension;
  if (input.className === "noun") return paradigmTableFromEntry(entry);
  return null;
}

export function markedParadigmTableFromEntry(entry: DictionaryEntryRow): ParadigmTable | null {
  const unmarked = unmarkedParadigmTableFromEntry(entry);
  if (!unmarked) return null;
  const input = paradigmMarkInputFromEntry(entry);
  const formatted = formatParadigmTable(markParadigmTable(unmarked, input), "i");
  // loadWord() adds the locative row after marking; match it.
  return input.className === "noun" ? withLocative(formatted, entry.entry_key) : formatted;
}

function paradigmTableCellsEqual(left: ParadigmTable | null, right: ParadigmTable | null): boolean {
  if (!left || !right) return left === right;
  const l = paradigmCells(left).concat((left.forms ?? []).map((item) => item.value));
  const r = paradigmCells(right).concat((right.forms ?? []).map((item) => item.value));
  if (l.length !== r.length) return false;
  for (let index = 0; index < l.length; index += 1) {
    if (formatLatin(l[index] ?? "", "i") !== formatLatin(r[index] ?? "", "i")) return false;
  }
  return true;
}

export function macronViolationsForGeneratedParadigm(
  entry: DictionaryEntryRow,
  loadedTable: ParadigmTable | null,
): MacronViolation[] {
  const violations: MacronViolation[] = [];
  const unmarked = unmarkedParadigmTableFromEntry(entry);
  const marked = markedParadigmTableFromEntry(entry);
  if (!unmarked || !marked || !loadedTable) return violations;

  for (const item of paradigmTableLongVowelViolations(unmarked, marked)) {
    violations.push({ entryKey: entry.entry_key, form: item.form, message: item.message });
  }
  if (!paradigmTableCellsEqual(marked, loadedTable)) {
    violations.push({
      entryKey: entry.entry_key,
      form: entry.entry_key,
      message: "marked generated table does not match loadWord() table",
    });
  }

  return violations;
}

export function macronViolationsForGeneratedDegrees(
  entry: DictionaryEntryRow,
  loaded: { comparative: ParadigmTable | null; superlative: ParadigmTable | null } | null,
): MacronViolation[] {
  if (!loaded) return [];
  const expected = expectedDegreeTables(entry);
  if (!expected) return [];
  const violations: MacronViolation[] = [];
  const formatted = {
    comparative: expected.comparative ? formatParadigmTable(expected.comparative, "i") : null,
    superlative: expected.superlative ? formatParadigmTable(expected.superlative, "i") : null,
  };
  for (const [label, loadedTable, expectedTable] of [
    ["comparative", loaded.comparative, formatted.comparative],
    ["superlative", loaded.superlative, formatted.superlative],
  ] as const) {
    if (!loadedTable || !expectedTable) continue;
    if (!paradigmTableCellsEqual(loadedTable, expectedTable)) {
      violations.push({
        entryKey: entry.entry_key,
        form: label,
        message: `${label} degree table does not match generated output`,
      });
    }
  }
  return violations;
}

export function expectedDegreeTables(entry: DictionaryEntryRow) {
  return adjectiveDegreeTables(
    {
      declension: asInt(entry.declension),
      orthography: blankToNull(entry.title_orthography),
      genitive: entry.title_genitive,
      mainNotes: entry.main_notes,
      key: entry.entry_key,
    },
    { isAttested: isAttestedDegreeForm },
  );
}
