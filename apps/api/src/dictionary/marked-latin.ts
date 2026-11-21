import { expandGenitive } from "./daily.ts";
import { pluraleTantum, thirdDeclensionStem, vocativeInI } from "./noun-stems.ts";
import { foldLatin, formatLatin, type LatinLetterform } from "./latin.ts";
import type { ParadigmTable, WordClass } from "./paradigm.ts";
import { PRONOMINAL_ADJECTIVES, parseAdjectiveHeader, resolveAdjectivePattern } from "./paradigm.ts";

const MACRON = "\u0304";

export type ParadigmMarkInput = {
  className: WordClass;
  orthography: string | null;
  genitive: string | null;
  gender: string | null;
  declension: number | null;
  mainNotes?: string | null;
  key?: string;
};

/** Apply Lewis & Short vowel marks to generated paradigm cells when we can infer them. */
export function markParadigmTable(table: ParadigmTable, input: ParadigmMarkInput): ParadigmTable {
  if (table.kind !== "declension") return table;

  const pattern = buildMarkedDeclensionPattern(input);
  if (pattern) {
    const applied = applyPattern(table, pattern);
    if (applied) return fixFirstDeclensionConfusableSingles(applied, input);
  }

  const references = collectReferences(input);
  if (references.length === 0) return fixFirstDeclensionConfusableSingles(table, input);
  return fixFirstDeclensionConfusableSingles(markByReferences(table, references), input);
}

/**
 * First-declension ablative singular is long (-ā) while the nominative singular
 * may be written with a short final vowel (-ă) in L&S; folded they match
 * "…a". Unmarked generated tables reused the same spelling for both; mark the
 * ablative when the singular cells are still identical strings.
 */
function fixFirstDeclensionConfusableSingles(
  table: ParadigmTable,
  input: ParadigmMarkInput,
): ParadigmTable {
  if (input.className !== "noun") return table;
  if (input.declension !== 1) return table;
  if ((input.gender?.trim()[0] ?? "").toUpperCase() === "N") return table;
  const orthography = input.orthography?.trim().replace(/-/g, "") ?? "";
  if (!orthography || !foldLatin(orthography).endsWith("a")) return table;

  const nomRow = table.rows.find((row) => row.label === "Nominative");
  const ablRow = table.rows.find((row) => row.label === "Ablative");
  if (!nomRow?.cells[0] || !ablRow?.cells[0]) return table;
  const nomSg = nomRow.cells[0];
  const ablSg = ablRow.cells[0];
  if (nomSg !== ablSg) return table;

  const ablativeLong = `${nomSg}${MACRON}`.normalize("NFC");
  const ablativeIndex = table.rows.findIndex((row) => row.label === "Ablative");
  if (ablativeIndex < 0) return table;

  return {
    ...table,
    rows: table.rows.map((row, index) =>
      index === ablativeIndex
        ? {
            ...row,
            cells: row.cells.map((cell, cellIndex) => (cellIndex === 0 ? normalizeDisplay(ablativeLong) : cell)),
          }
        : row,
    ),
  };
}

function collectReferences(input: ParadigmMarkInput): string[] {
  const refs: string[] = [];
  const nominative = input.orthography?.trim().replace(/-/g, "") ?? "";
  if (nominative) refs.push(nominative);
  if (nominative && input.genitive?.trim()) {
    const genitive = expandGenitive(nominative, input.genitive.trim());
    if (genitive) refs.push(genitive);
  }
  if (input.className === "adjective" && input.mainNotes && input.key) {
    const header = parseAdjectiveHeader(input.mainNotes, input.key);
    if (header?.masculine) refs.push(header.masculine);
  }
  return refs;
}

type DeclensionPattern =
  | { layout: "two-column"; singular: string[]; plural: string[] }
  | { layout: "plural-only"; plural: string[] }
  | { layout: "adjective"; columns: string[][] };

function buildMarkedDeclensionPattern(input: ParadigmMarkInput): DeclensionPattern | null {
  if (input.className === "adjective") {
    return buildMarkedAdjectivePattern(input);
  }
  if (input.className !== "noun") return null;

  const nominative = input.orthography?.trim().replace(/-/g, "") ?? "";
  const ending = input.genitive?.trim() ?? "";
  if (!nominative || !ending) return null;

  const plural = pluraleTantum(nominative, ending);
  if (plural) {
    const stem = dropMarkedSuffix(nominative, plural.strip);
    if (!stem) return null;
    return { layout: "plural-only", plural: joinNounSuffixes(stem, plural.endings) };
  }

  const genitive = expandGenitive(nominative, ending);
  if (!genitive) return null;

  const nomFold = foldLatin(nominative);
  const genFold = foldLatin(genitive);
  const gender = (input.gender?.trim()[0] ?? "").toUpperCase();
  const declension = input.declension;

  if (declension === 1 && gender !== "N" && nomFold.endsWith("a") && genFold.endsWith("ae")) {
    const stem = dropMarkedSuffix(nominative, "a");
    if (!stem) return null;
    return twoColumn(
      joinNounSuffixes(stem, ["a", "ae", "ae", "am", "ā", "a"]),
      joinNounSuffixes(stem, ["ae", "ārum", "īs", "ās", "īs", "ae"]),
    );
  }

  if (declension === 2 && gender === "M" && nomFold.endsWith("us") && genFold.endsWith("i")) {
    const stem = dropMarkedSuffix(nominative, "us");
    if (!stem) return null;
    const singular = joinNounSuffixes(stem, ["us", "ī", "ō", "um", "ō", "e"]);
    // fīlius, fīlī; Vergilius, Vergilī: the stem's i becomes long ī.
    const iStem = vocativeInI(nominative) ? dropMarkedSuffix(nominative, "ius") : null;
    if (iStem) singular[5] = `${iStem}ī`;
    return twoColumn(
      singular,
      joinNounSuffixes(stem, ["ī", "ōrum", "īs", "ōs", "īs", "ī"]),
    );
  }

  if (declension === 2 && gender === "N" && nomFold.endsWith("um") && genFold.endsWith("i")) {
    const stem = dropMarkedSuffix(nominative, "um");
    if (!stem) return null;
    return twoColumn(
      joinNounSuffixes(stem, ["um", "ī", "ō", "um", "ō", "um"]),
      joinNounSuffixes(stem, ["a", "ōrum", "īs", "a", "īs", "a"]),
    );
  }

  if (declension === 2 && gender === "M" && (nomFold.endsWith("er") || nomFold.endsWith("ir")) && genFold.endsWith("i")) {
    const stem = dropMarkedSuffix(genitive, "i");
    if (!stem) return null;
    const [genSg, datSg, accSg, ablSg] = joinNounSuffixes(stem, ["i", "o", "um", "o"]);
    return twoColumn(
      [nominative, genSg, datSg, accSg, ablSg, nominative],
      joinNounSuffixes(stem, ["i", "orum", "is", "os", "is", "i"]),
    );
  }

  if (declension === 3 && genFold.endsWith("is") && genFold.length > 2) {
    const stem = dropMarkedSuffix(genitive, "is");
    if (!stem) return null;
    const kind = thirdDeclensionStem(nominative, genitive, input.gender);
    const genPl = kind === "consonant" ? "um" : "ium";
    if (gender === "N" && kind === "pure") {
      const [dative, ablative] = joinNounSuffixes(stem, ["i", "ī"]);
      return twoColumn(
        [nominative, genitive, dative, nominative, ablative, nominative],
        joinNounSuffixes(stem, ["ia", genPl, "ibus", "ia", "ibus", "ia"]),
      );
    }
    if (gender === "N") {
      const [dative] = joinNounSuffixes(stem, ["i"]);
      const [ablative] = joinNounSuffixes(stem, ["e"]);
      return twoColumn(
        [nominative, genitive, dative, nominative, ablative, nominative],
        joinNounSuffixes(stem, ["a", genPl, "ibus", "a", "ibus", "a"]),
      );
    }
    const [dative] = joinNounSuffixes(stem, ["i"]);
    const [accusative, ablative] = joinNounSuffixes(stem, kind === "pure" ? ["im", "ī"] : ["em", "e"]);
    return twoColumn(
      [nominative, genitive, dative, accusative, ablative, nominative],
      joinNounSuffixes(stem, ["es", genPl, "ibus", "es", "ibus", "es"]),
    );
  }

  // Neuter fourth declension: cornū, cornūs; the singular is long -ū throughout.
  if (declension === 4 && gender === "N" && nomFold.endsWith("u") && genFold.endsWith("us")) {
    const stem = dropMarkedSuffix(nominative, "u");
    if (!stem) return null;
    const [long, genSg] = joinNounSuffixes(stem, ["ū", "ūs"]);
    return twoColumn(
      [long, genSg, long, long, long, long],
      joinNounSuffixes(stem, ["ua", "uum", "ibus", "ua", "ibus", "ua"]),
    );
  }

  if (declension === 4 && nomFold.endsWith("us")) {
    const stem = dropMarkedSuffix(nominative, "us");
    if (!stem) return null;
    if (gender === "N") {
      const [genSg, datSg, ablSg] = joinNounSuffixes(stem, ["ūs", "ū", "ū"]);
      return twoColumn(
        [nominative, genSg, datSg, nominative, ablSg, nominative],
        joinNounSuffixes(stem, ["ua", "uum", "ibus", "ua", "ibus", "ua"]),
      );
    }
    const [genSg, datSg, accSg, ablSg] = joinNounSuffixes(stem, ["ūs", "uī", "um", "ū"]);
    const [nomPl, genPl, datPl, accPl, ablPl, vocPl] = joinNounSuffixes(stem, [
      "ūs",
      "uum",
      "ibus",
      "ūs",
      "ibus",
      "ūs",
    ]);
    return twoColumn(
      [nominative, genSg, datSg, accSg, ablSg, nominative],
      [nomPl, genPl, datPl, accPl, ablPl, vocPl],
    );
  }

  if (declension === 5 && nomFold.endsWith("es") && genFold.endsWith("ei")) {
    const stem = dropMarkedSuffix(nominative, "es");
    if (!stem) return null;
    const [accSg, ablSg] = joinNounSuffixes(stem, ["em", "e"]);
    const [genPl, datPl, ablPl] = joinNounSuffixes(stem, ["erum", "ebus", "ebus"]);
    return twoColumn(
      [nominative, genitive, genitive, accSg, ablSg, nominative],
      [nominative, genPl, datPl, nominative, ablPl, nominative],
    );
  }

  return null;
}

function buildMarkedAdjectivePattern(input: ParadigmMarkInput): DeclensionPattern | null {
  const resolved = resolveAdjectivePattern(
    input.mainNotes ?? null,
    input.key ?? "",
    input.declension,
    input.orthography,
  );
  if (!resolved) return null;

  const masculine = resolved.masculine;
  const word = foldLatin(masculine);
  if (!/^[a-z]+$/.test(word)) return null;

  if (resolved.pattern === "aum") {
    if (word.endsWith("us")) {
      const stem = dropMarkedSuffix(masculine, "us");
      if (!stem) return null;
      if (PRONOMINAL_ADJECTIVES.has(input.key ?? "")) {
        return adjectivePattern(
          joinStemSuffixes(stem, ["us", "īus", "ī", "um", "ō", "e"]),
          joinStemSuffixes(stem, ["a", "īus", "ī", "am", "ā", "a"]),
          joinStemSuffixes(stem, ["um", "īus", "ī", "um", "ō", "um"]),
          joinStemSuffixes(stem, ["ī", "ōrum", "īs", "ōs", "īs", "ī"]),
          joinStemSuffixes(stem, ["ae", "ārum", "īs", "ās", "īs", "ae"]),
          joinStemSuffixes(stem, ["a", "ōrum", "īs", "a", "īs", "a"]),
        );
      }
      return adjectivePattern(
        joinStemSuffixes(stem, ["us", "ī", "ō", "um", "ō", "e"]),
        joinStemSuffixes(stem, ["a", "ae", "ae", "am", "ā", "a"]),
        joinStemSuffixes(stem, ["um", "ī", "ō", "um", "ō", "um"]),
        joinStemSuffixes(stem, ["ī", "ōrum", "īs", "ōs", "īs", "ī"]),
        joinStemSuffixes(stem, ["ae", "ārum", "īs", "ās", "īs", "ae"]),
        joinStemSuffixes(stem, ["a", "ōrum", "īs", "a", "īs", "a"]),
      );
    }
    if (word.endsWith("er") || word.endsWith("ir")) {
      const stemMarked = dropMarkedSuffix(masculine, "r") + "r";
      return adjectivePattern(
        [masculine, ...joinStemSuffixes(stemMarked, ["ī", "ō", "um", "ō"]), masculine],
        joinStemSuffixes(stemMarked, ["a", "ae", "ae", "am", "ā", "a"]),
        joinStemSuffixes(stemMarked, ["um", "ī", "ō", "um", "ō", "um"]),
        joinStemSuffixes(stemMarked, ["ī", "ōrum", "īs", "ōs", "īs", "ī"]),
        joinStemSuffixes(stemMarked, ["ae", "ārum", "īs", "ās", "īs", "ae"]),
        joinStemSuffixes(stemMarked, ["a", "ōrum", "īs", "a", "īs", "a"]),
      );
    }
  }

  if (resolved.pattern === "three-e" && word.endsWith("is")) {
    const stem = dropMarkedSuffix(masculine, "is");
    if (!stem) return null;
    const oblique = dropMarkedSuffix(masculine, "s");
    const [neuter] = joinStemSuffixes(stem, ["e"]);
    const [accSg] = joinStemSuffixes(oblique, ["em"]);
    const [ablSg] = joinStemSuffixes(oblique, ["i"]);
    const mfSingular = [masculine, masculine, oblique, accSg, ablSg, masculine];
    const nSingular = [neuter, masculine, oblique, neuter, ablSg, neuter];
    const [mNomPl, mAccPl, mNomPl2] = joinStemSuffixes(stem, ["es", "es", "es"]);
    const [genPl, datPl] = joinStemSuffixes(oblique, ["um", "ibus"]);
    const mfPlural = [mNomPl, genPl, datPl, mAccPl, datPl, mNomPl2];
    const [nNomPl, nAccPl, nNomPl2] = joinStemSuffixes(stem, ["ia", "ia", "ia"]);
    const nPlural = [nNomPl, genPl, datPl, nAccPl, datPl, nNomPl2];
    return adjectivePattern(mfSingular, mfSingular, nSingular, mfPlural, mfPlural, nPlural);
  }

  return null;
}

function twoColumn(singular: string[], plural: string[]): DeclensionPattern {
  return { layout: "two-column", singular, plural };
}

function adjectivePattern(
  mSg: string[],
  fSg: string[],
  nSg: string[],
  mPl: string[],
  fPl: string[],
  nPl: string[],
): DeclensionPattern {
  return { layout: "adjective", columns: [mSg, fSg, nSg, mPl, fPl, nPl] };
}

function applyPattern(table: ParadigmTable, pattern: DeclensionPattern): ParadigmTable | null {
  if (pattern.layout === "two-column") {
    if (table.columns.length !== 3 || pattern.singular.length !== table.rows.length) return null;
    return {
      ...table,
      rows: table.rows.map((row, index) => ({
        ...row,
        cells: [
          normalizeDisplay(pattern.singular[index] ?? row.cells[0]),
          normalizeDisplay(pattern.plural[index] ?? row.cells[1]),
        ],
      })),
    };
  }
  if (pattern.layout === "plural-only") {
    if (table.columns.length !== 2 || pattern.plural.length !== table.rows.length) return null;
    return {
      ...table,
      rows: table.rows.map((row, index) => ({
        ...row,
        cells: [normalizeDisplay(pattern.plural[index] ?? row.cells[0])],
      })),
    };
  }
  if (pattern.layout === "adjective") {
    if (table.columns.length !== 7) return null;
    return {
      ...table,
      rows: table.rows.map((row, rowIndex) => ({
        ...row,
        cells: row.cells.map((cell, columnIndex) =>
          normalizeDisplay(pattern.columns[columnIndex]?.[rowIndex] ?? cell),
        ),
      })),
    };
  }
  return null;
}

function markByReferences(table: ParadigmTable, references: string[]): ParadigmTable {
  let refs = [...references];
  const cells = table.rows.flatMap((row) => row.cells);
  const marked = cells.map((cell) => applyReferenceMarks(cell, refs));

  for (let round = 0; round < 6; round += 1) {
    let changed = false;
    for (let index = 0; index < cells.length; index += 1) {
      const next = applyReferenceMarks(cells[index], refs);
      if (next !== marked[index]) {
        marked[index] = next;
        changed = true;
      }
      const folded = foldLatin(cells[index]);
      if (foldLatin(next) === folded && !refs.some((ref) => foldLatin(ref) === folded)) {
        refs.push(next);
      }
    }
    if (!changed) break;
  }

  let cellIndex = 0;
  return {
    ...table,
    rows: table.rows.map((row) => ({
      ...row,
      cells: row.cells.map(() => normalizeDisplay(marked[cellIndex++])),
    })),
  };
}

function applyReferenceMarks(unmarked: string, references: readonly string[]): string {
  const target = foldLatin(unmarked);
  if (!target) return unmarked;

  for (const ref of references) {
    if (foldLatin(ref) === target) return normalizeDisplay(ref);
  }

  const marks: (VowelMark | undefined)[] = new Array(target.length);
  for (const ref of references) {
    const letters = lettersWithMarks(ref);
    const refFold = letters.map((item) => item.char).join("");
    if (target.startsWith(refFold)) {
      copyMarks(letters, 0, marks, refFold.length);
    }
    if (refFold.startsWith(target)) {
      copyMarks(letters, 0, marks, target.length);
    }
    const shared = commonPrefixLength(refFold, target);
    if (shared > 0) copyMarks(letters, 0, marks, shared);
  }

  const rendered = renderMarked(target, marks);
  // Proper nouns (Pulcher, Pulchrōrum) keep the headword's capital on every form.
  const capital = references.some((ref) => /^\p{Lu}/u.test(ref) && foldLatin(ref)[0] === target[0]);
  return capital ? rendered.charAt(0).toUpperCase() + rendered.slice(1) : rendered;
}

type VowelMark = "long" | "short";

type MarkedLetter = { char: string; mark: VowelMark | null };

function lettersWithMarks(word: string): MarkedLetter[] {
  // In NFD a combining mark follows its base letter, so it belongs to the previous vowel.
  const out: MarkedLetter[] = [];
  for (const ch of word.normalize("NFD")) {
    if (ch === MACRON || ch === "\u0306") {
      const last = out.at(-1);
      if (last && /[aeiouy]/.test(last.char)) last.mark = ch === MACRON ? "long" : "short";
      continue;
    }
    if (!/[a-z]/i.test(ch)) continue;
    out.push({ char: ch.toLowerCase(), mark: null });
  }
  return out;
}

function copyMarks(
  letters: MarkedLetter[],
  offset: number,
  target: (VowelMark | undefined)[],
  length: number,
): void {
  for (let index = 0; index < length && index < letters.length; index += 1) {
    const mark = letters[index]?.mark;
    if (mark === "long") target[offset + index] = "long";
    else if (mark === "short") target[offset + index] = "short";
  }
}

function renderMarked(unmarked: string, marks: (VowelMark | undefined)[]): string {
  let out = "";
  for (let index = 0; index < unmarked.length; index += 1) {
    const char = unmarked[index];
    if (marks[index] === "long" && /[aeiouy]/.test(char)) out += char + MACRON;
    else out += char;
  }
  return out.normalize("NFC");
}

function normalizeDisplay(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\u0306/g, "")
    .normalize("NFC");
}

function commonPrefixLength(left: string, right: string): number {
  const limit = Math.min(left.length, right.length);
  let index = 0;
  while (index < limit && left[index] === right[index]) index += 1;
  return index;
}

function joinStemSuffixes(stem: string, suffixes: readonly string[]): string[] {
  return suffixes.map((suffix) => attachSuffix(stem, suffix, true));
}

/**
 * Noun endings never merge a stem-final i with an ending's i: glōri + īs is
 * glōriīs, fīli + īs is fīliīs. (Adjective oblique stems already end in the
 * i of the ending: omni + ium is omnium, ali + īus is alīus.)
 */
function joinNounSuffixes(stem: string, suffixes: readonly string[]): string[] {
  return suffixes.map((suffix) => attachSuffix(stem, suffix, false));
}

function attachSuffix(stem: string, suffix: string, mergeI: boolean): string {
  const stemFold = foldLatin(stem);
  const suffixFold = foldLatin(suffix);
  if (mergeI && stemFold.endsWith("i") && suffixFold.startsWith("i") && suffixFold.length > 1) {
    return stem + suffix.slice(baseLength(suffix, suffixFold.length - 1));
  }
  const last = stemFold.at(-1) ?? "";
  if (last && !/[aeiouy]/.test(last) && suffixFold.startsWith(last)) {
    const indexes = baseStarts(stem);
    const cut = indexes[indexes.length - 1] ?? stem.length;
    return stem.slice(0, cut) + suffix;
  }
  return stem + suffix;
}

function dropMarkedSuffix(value: string, foldedSuffix: string): string | null {
  const folded = foldLatin(value);
  if (!folded.endsWith(foldedSuffix)) return null;
  const keep = folded.length - foldedSuffix.length;
  if (keep < 0) return null;
  const indexes = baseStarts(value);
  if (keep === 0) return "";
  if (keep >= indexes.length) return value;
  return value.slice(0, indexes[keep]);
}

function baseStarts(value: string): number[] {
  const indexes: number[] = [];
  let index = 0;
  for (const char of value) {
    if (!/\p{M}/u.test(char)) indexes.push(index);
    index += char.length;
  }
  return indexes;
}

function baseLength(value: string, foldedLength: number): number {
  const indexes = baseStarts(value);
  if (foldedLength <= 0) return 0;
  if (foldedLength >= indexes.length) return value.length;
  return indexes[foldedLength];
}

export function displayMarkedParadigmTable(
  table: ParadigmTable | null,
  input: ParadigmMarkInput,
  letterform: LatinLetterform,
): ParadigmTable | null {
  if (!table) return null;
  const marked = markParadigmTable(table, input);
  return {
    ...marked,
    rows: marked.rows.map((row) => ({
      ...row,
      cells: row.cells.map((cell) => formatLatin(cell, letterform)),
    })),
  };
}
