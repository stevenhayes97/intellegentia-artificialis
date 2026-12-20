import { expandGenitive } from "./daily.ts";
import { ablativeInI, pluraleTantum, thirdDeclensionStem, vocativeInI } from "./noun-stems.ts";
import { foldLatin, formatLatin, type LatinLetterform } from "./latin.ts";
import type { ParadigmTable, WordClass } from "./paradigm.ts";
import {
  PRONOMINAL_ADJECTIVES,
  keepsE,
  parseAdjectiveHeader,
  parseVerbHeader,
  resolveAdjectivePattern,
} from "./paradigm.ts";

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
  if (table.kind === "conjugation") return markConjugation(table, input);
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
function fixFirstDeclensionConfusableSingles(table: ParadigmTable, input: ParadigmMarkInput): ParadigmTable {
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

/**
 * Mark a conjugation from the principal parts, each reference only on the forms it describes.
 * The lemma's marks carry the present system; the perfect piece (āvi, ēvi) the perfect system;
 * the participle (ātus, ūsus) the "participle + sum" forms. Handing every mark to every form
 * leaked the participle's long ā into present forms (nāscor from nātus, gāudeo from gāvīsus).
 */
function markConjugation(table: ParadigmTable, input: ParadigmMarkInput): ParadigmTable {
  const header = input.mainNotes && input.key ? parseVerbHeader(input.mainNotes, input.key) : null;
  if (!header) return table;

  const pieces = header.clause
    .split(",")
    .map((piece) => piece.trim())
    .filter(Boolean);
  const lemma = pieces.slice(0, 1);
  const perfect: string[] = [];
  const participle: string[] = [];
  for (const piece of pieces.slice(1)) {
    for (const alternative of piece.split(/\s+(?:or|and)\s+/)) {
      const letters = foldLatin(alternative).replace(/[^a-z]/g, "");
      if (/(?:um|us|urus)$/.test(letters)) participle.push(alternative);
      else if (/i$/.test(letters) && !/(?:re|ri)$/.test(letters)) perfect.push(alternative);
    }
  }
  if (lemma.length === 0) return table;

  const columns = Array.from({ length: table.columns.length - 1 }, (_, column) => {
    const cells = table.rows.map((row) => row.cells[column] ?? "");
    const tense = table.columns[column + 1] ?? "";
    const kind = cells.some((cell) => cell.includes(" "))
      ? "participle"
      : /^(?:Perfect|Pluperfect|Future perfect)$/.test(tense)
        ? "perfect"
        : "present";
    return { cells, kind };
  });
  // Anchor each part on its own first-person form (amavi, amatus sum), the form it spells out.
  const sampleFor = (kind: string) =>
    columns
      .find((column) => column.kind === kind)
      ?.cells.find(Boolean)
      ?.split(" ")[0] ?? "";
  const referencesFor = (kind: string, parts: string[]) =>
    // An anchored part already carries the lemma's marks on the stem it shares (dīxi from dīco),
    // so the lemma itself is only a fallback: its ē must not reach accessi from accēdo.
    parts.length > 0 ? parts.map((piece) => anchorPrincipalPart(piece, sampleFor(kind), lemma)) : lemma;
  const references = {
    present: lemma,
    perfect: referencesFor("perfect", perfect),
    participle: referencesFor("participle", participle),
  };
  const marked = columns.map(({ cells, kind }) => markCellList(cells, references[kind]));
  return {
    ...table,
    rows: table.rows.map((row, index) => ({
      ...row,
      cells: row.cells.map((_, column) => marked[column]?.[index] ?? ""),
    })),
    ...(table.imperative
      ? {
          imperative: {
            ...table.imperative,
            rows: table.imperative.rows.map((row) => ({
              ...row,
              cells: row.cells.map((cell) => markKeepingOwn(cell, lemma)),
            })),
          },
        }
      : {}),
  };
}

/**
 * Lewis & Short often writes only the changed end of a principal part (ămo, āvi, ātum).
 * Marks are copied from the start of a reference, so a bare āvi would put its ā on the
 * first letter of amavi. Rebuild the whole part from a form in the table: am + āvi is amāvi.
 */
function anchorPrincipalPart(piece: string, sample: string, lemma: readonly string[]): string {
  const fragment = foldLatin(piece).replace(/[^a-z]/g, "");
  const target = foldLatin(sample);
  for (let length = fragment.length; length >= 2; length -= 1) {
    const at = target.lastIndexOf(fragment.slice(0, length));
    if (at > 0) {
      const stem = applyReferenceMarks(sample, lemma);
      return stem.slice(0, baseStarts(stem)[at]) + piece.replace(/^-/, "");
    }
    if (at === 0) return piece;
  }
  return piece;
}

/**
 * Mark the stem from the references and keep the long vowels the generator already wrote
 * in the ending: the lemma gives dīc- (dīco) and the generator -ā (amā), -ēte (monēte).
 * A breve in a reference never shortens a vowel the generator marked long (audĭo, audī).
 */
function markKeepingOwn(cell: string, references: readonly string[]): string {
  const own = lettersWithMarks(cell);
  const referenced = applyReferenceMarks(cell, references);
  const fromReferences = lettersWithMarks(referenced);
  const target = own.map((letter) => letter.char).join("");
  if (!target || fromReferences.map((letter) => letter.char).join("") !== target) return normalizeDisplay(cell);
  const marks = own.map((letter, index): VowelMark | undefined =>
    letter.mark === "long" || fromReferences[index]?.mark === "long" ? "long" : undefined,
  );
  const rendered = renderMarked(target, marks);
  // A proper-noun verb (Christianizo) keeps the capital the references gave the grid.
  return /^\p{Lu}/u.test(referenced) ? rendered.charAt(0).toUpperCase() + rendered.slice(1) : rendered;
}

function collectReferences(input: ParadigmMarkInput): string[] {
  const refs: string[] = [];
  const nominative = input.orthography?.trim().replace(/-/g, "") ?? "";
  if (nominative) refs.push(nominative);
  if (nominative && firstGenitive(input.genitive)) {
    const genitive = expandGenitive(nominative, firstGenitive(input.genitive));
    if (genitive) refs.push(genitive);
  }
  if (input.className === "adjective" && input.mainNotes && input.key) {
    const header = parseAdjectiveHeader(input.mainNotes, input.key);
    if (header?.masculine) refs.push(header.masculine);
  }
  if (input.className === "verb" && input.mainNotes && input.key) {
    const header = parseVerbHeader(input.mainNotes, input.key);
    if (header?.clause) {
      for (const piece of header.clause.split(",")) {
        const trimmed = piece.trim();
        if (trimmed) refs.push(trimmed);
      }
    }
  }
  return refs;
}

type DeclensionPattern =
  | { layout: "two-column"; singular: string[]; plural: string[] }
  | { layout: "plural-only"; plural: string[] }
  | { layout: "adjective"; columns: string[][] };

/** The first of Lewis & Short's alternate genitives ("ūs and i" on pinus, "ŏris or ĭnis" on femur). */
function firstGenitive(genitive: string | null | undefined): string {
  return (genitive?.trim() ?? "").split(/,?\s+(?:and|or)\s+/)[0]?.trim() ?? "";
}

function buildMarkedDeclensionPattern(input: ParadigmMarkInput): DeclensionPattern | null {
  if (input.className === "adjective") {
    return buildMarkedAdjectivePattern(input);
  }
  if (input.className !== "noun") return null;

  let nominative = input.orthography?.trim().replace(/-/g, "") ?? "";
  const ending = firstGenitive(input.genitive);
  if (!nominative || !ending) return null;

  const plural = pluraleTantum(nominative, ending);
  if (plural) {
    const stem = dropMarkedSuffix(nominative, plural.strip);
    if (!stem) return null;
    return { layout: "plural-only", plural: joinWithoutMerge(stem, plural.endings) };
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
      joinWithoutMerge(stem, ["a", "ae", "ae", "am", "ā", "a"]),
      joinWithoutMerge(stem, ["ae", "ārum", "īs", "ās", "īs", "ae"]),
    );
  }

  // Feminine -us nouns (humus; towns, islands and trees such as Corinthus, Cyprus) decline like dominus.
  if (declension === 2 && gender !== "N" && nomFold.endsWith("us") && genFold.endsWith("i")) {
    const stem = dropMarkedSuffix(nominative, "us");
    if (!stem) return null;
    const singular = joinWithoutMerge(stem, ["us", "ī", "ō", "um", "ō", "e"]);
    // fīlius, fīlī; Vergilius, Vergilī: the stem's i becomes long ī.
    const iStem = vocativeInI(nominative) ? dropMarkedSuffix(nominative, "ius") : null;
    if (iStem) singular[5] = `${iStem}ī`;
    return twoColumn(singular, joinWithoutMerge(stem, ["ī", "ōrum", "īs", "ōs", "īs", "ī"]));
  }

  if (declension === 2 && gender === "N" && nomFold.endsWith("um") && genFold.endsWith("i")) {
    const stem = dropMarkedSuffix(nominative, "um");
    if (!stem) return null;
    return twoColumn(
      joinWithoutMerge(stem, ["um", "ī", "ō", "um", "ō", "um"]),
      joinWithoutMerge(stem, ["a", "ōrum", "īs", "a", "īs", "a"]),
    );
  }

  if (
    declension === 2 &&
    gender === "M" &&
    (nomFold.endsWith("er") || nomFold.endsWith("ir")) &&
    genFold.endsWith("i")
  ) {
    const stem = dropMarkedSuffix(genitive, "i");
    if (!stem) return null;
    const [genSg, datSg, accSg, ablSg] = joinWithoutMerge(stem, ["ī", "ō", "um", "ō"]);
    return twoColumn(
      [nominative, genSg, datSg, accSg, ablSg, nominative],
      joinWithoutMerge(stem, ["ī", "ōrum", "īs", "ōs", "īs", "ī"]),
    );
  }

  if (declension === 3 && genFold.endsWith("is") && genFold.length > 2) {
    const stem = dropMarkedSuffix(genitive, "is");
    if (!stem) return null;
    // Nominatives in -ō (legiō, homō, Carthāgō) are long; Lewis & Short leaves the final o unmarked.
    if (gender !== "N" && nomFold.endsWith("o") && /(?:in|on)is$/.test(genFold)) {
      const base = dropMarkedSuffix(nominative, "o");
      if (base !== null && !/[\u0304\u0306]$/.test(nominative.normalize("NFD"))) nominative = `${base}ō`;
    }
    const kind = thirdDeclensionStem(nominative, genitive, input.gender);
    const genPl = kind === "consonant" ? "um" : "ium";
    if (gender === "N" && kind === "pure") {
      const [dative, ablative] = joinWithoutMerge(stem, ["ī", "ī"]);
      return twoColumn(
        [nominative, genitive, dative, nominative, ablative, nominative],
        joinWithoutMerge(stem, ["ia", genPl, "ibus", "ia", "ibus", "ia"]),
      );
    }
    if (gender === "N") {
      const [dative] = joinWithoutMerge(stem, ["ī"]);
      const [ablative] = joinWithoutMerge(stem, ["e"]);
      return twoColumn(
        [nominative, genitive, dative, nominative, ablative, nominative],
        joinWithoutMerge(stem, ["a", genPl, "ibus", "a", "ibus", "a"]),
      );
    }
    const [dative] = joinWithoutMerge(stem, ["ī"]);
    const [accusative, ablative] = joinWithoutMerge(
      stem,
      kind === "pure" ? ["im", "ī"] : ["em", ablativeInI(nominative) ? "ī" : "e"],
    );
    return twoColumn(
      [nominative, genitive, dative, accusative, ablative, nominative],
      joinWithoutMerge(stem, ["ēs", genPl, "ibus", "ēs", "ibus", "ēs"]),
    );
  }

  // Neuter fourth declension: cornū, cornūs; the singular is long -ū throughout.
  if (declension === 4 && gender === "N" && nomFold.endsWith("u") && genFold.endsWith("us")) {
    const stem = dropMarkedSuffix(nominative, "u");
    if (!stem) return null;
    const [long, genSg] = joinWithoutMerge(stem, ["ū", "ūs"]);
    return twoColumn(
      [long, genSg, long, long, long, long],
      joinWithoutMerge(stem, ["ua", "uum", "ibus", "ua", "ibus", "ua"]),
    );
  }

  if (declension === 4 && nomFold.endsWith("us")) {
    const stem = dropMarkedSuffix(nominative, "us");
    if (!stem) return null;
    if (gender === "N") {
      const [genSg, datSg, ablSg] = joinWithoutMerge(stem, ["ūs", "ū", "ū"]);
      return twoColumn(
        [nominative, genSg, datSg, nominative, ablSg, nominative],
        joinWithoutMerge(stem, ["ua", "uum", "ibus", "ua", "ibus", "ua"]),
      );
    }
    const [genSg, datSg, accSg, ablSg] = joinWithoutMerge(stem, ["ūs", "uī", "um", "ū"]);
    const [nomPl, genPl, datPl, accPl, ablPl, vocPl] = joinWithoutMerge(stem, [
      "ūs",
      "uum",
      "ibus",
      "ūs",
      "ibus",
      "ūs",
    ]);
    return twoColumn([nominative, genSg, datSg, accSg, ablSg, nominative], [nomPl, genPl, datPl, accPl, ablPl, vocPl]);
  }

  if (declension === 5 && nomFold.endsWith("es") && genFold.endsWith("ei")) {
    const stem = dropMarkedSuffix(nominative, "es");
    if (!stem) return null;
    // diēī after a vowel, reī / fideī after a consonant.
    const vowelStem = /[aeiouy]$/.test(foldLatin(stem));
    const [nomSg, genSg, accSg, ablSg] = joinWithoutMerge(stem, ["ēs", vowelStem ? "ēī" : "eī", "em", "ē"]);
    const [genPl, datPl, ablPl] = joinWithoutMerge(stem, ["ērum", "ēbus", "ēbus"]);
    return twoColumn([nomSg, genSg, genSg, accSg, ablSg, nomSg], [nomSg, genPl, datPl, nomSg, ablPl, nomSg]);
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
  // acer, acris, acre has the -er shape of a second-declension adjective but declines in the third.
  if (resolved.pattern === "aum" && input.declension === 3) return null;

  // Compound-division hyphens (at-tractus, prae-dĭtus) are not part of the forms.
  const masculine = resolved.masculine.replace(/-/g, "");
  const word = foldLatin(masculine);
  if (!/^[a-z]+$/.test(word)) return null;

  if (resolved.pattern === "aum") {
    if (word.endsWith("us")) {
      const stem = dropMarkedSuffix(masculine, "us");
      if (!stem) return null;
      // A stem-final i stays before -ī endings (medi + īs is mediīs, not medīs);
      // only the pronominal genitive -īus absorbs it (ali + īus is alīus).
      const join = (suffixes: readonly string[]): string[] =>
        suffixes.map((suffix) => attachSuffix(stem, suffix, suffix === "īus"));
      if (PRONOMINAL_ADJECTIVES.has(input.key ?? "")) {
        return adjectivePattern(
          join(["us", "īus", "ī", "um", "ō", "e"]),
          join(["a", "īus", "ī", "am", "ā", "a"]),
          join(["um", "īus", "ī", "um", "ō", "um"]),
          join(["ī", "ōrum", "īs", "ōs", "īs", "ī"]),
          join(["ae", "ārum", "īs", "ās", "īs", "ae"]),
          join(["a", "ōrum", "īs", "a", "īs", "a"]),
        );
      }
      return adjectivePattern(
        join(["us", "ī", "ō", "um", "ō", "e"]),
        join(["a", "ae", "ae", "am", "ā", "a"]),
        join(["um", "ī", "ō", "um", "ō", "um"]),
        join(["ī", "ōrum", "īs", "ōs", "īs", "ī"]),
        join(["ae", "ārum", "īs", "ās", "īs", "ae"]),
        join(["a", "ōrum", "īs", "a", "īs", "a"]),
      );
    }
    // satur, sătŭra, sătŭrum keeps its u like miser keeps its e.
    if (word.endsWith("er") || word.endsWith("ir") || word.endsWith("ur")) {
      const keepE = !word.endsWith("er") || (resolved.keepsE ?? keepsE(word));
      const stemMarked = keepE ? masculine : (dropMarkedSuffix(masculine, "er") ?? "") + "r";
      if (PRONOMINAL_ADJECTIVES.has(input.key ?? "")) {
        return adjectivePattern(
          [masculine, ...joinStemSuffixes(stemMarked, ["īus", "ī", "um", "ō"]), masculine],
          joinStemSuffixes(stemMarked, ["a", "īus", "ī", "am", "ā", "a"]),
          joinStemSuffixes(stemMarked, ["um", "īus", "ī", "um", "ō", "um"]),
          joinStemSuffixes(stemMarked, ["ī", "ōrum", "īs", "ōs", "īs", "ī"]),
          joinStemSuffixes(stemMarked, ["ae", "ārum", "īs", "ās", "īs", "ae"]),
          joinStemSuffixes(stemMarked, ["a", "ōrum", "īs", "a", "īs", "a"]),
        );
      }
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
    // i-stem: omnis, omne; abl. sg. omnī; pl. omnēs, omnia, omnium, omnibus.
    const [neuter, dative, accSg, ablSg] = joinWithoutMerge(stem, ["e", "i", "em", "ī"]);
    const mfSingular = [masculine, masculine, dative, accSg, ablSg, masculine];
    const nSingular = [neuter, masculine, dative, neuter, ablSg, neuter];
    const [mfNomPl, nNomPl, genPl, datPl] = joinWithoutMerge(stem, ["es", "ia", "ium", "ibus"]);
    const mfPlural = [mfNomPl, genPl, datPl, mfNomPl, datPl, mfNomPl];
    const nPlural = [nNomPl, genPl, datPl, nNomPl, datPl, nNomPl];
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
        cells: row.cells.map((cell, columnIndex) => normalizeDisplay(pattern.columns[columnIndex]?.[rowIndex] ?? cell)),
      })),
    };
  }
  return null;
}

function markByReferences(table: ParadigmTable, references: string[]): ParadigmTable {
  const marked = markCellList(
    table.rows.flatMap((row) => row.cells),
    references,
  );
  let cellIndex = 0;
  return {
    ...table,
    rows: table.rows.map((row) => ({
      ...row,
      cells: row.cells.map(() => marked[cellIndex++]),
    })),
  };
}

/** Mark each cell from the references, and let forms that came out marked mark the ones that share their stem. */
function markCellList(cells: string[], references: string[]): string[] {
  const refs = [...references];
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

  return marked.map(normalizeDisplay);
}

/** Mark vowel length on one form using Lewis & Short reference spellings (paradigm tests, conjugation). */
export function markLatinFromReferences(unmarked: string, references: readonly string[]): string {
  return applyReferenceMarks(unmarked, references);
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

function copyMarks(letters: MarkedLetter[], offset: number, target: (VowelMark | undefined)[], length: number): void {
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
 * Join without merging a stem-final i into an ending that starts with i:
 * glōri + īs is glōriīs, fīli + īs is fīliīs, medi + īs is mediīs.
 */
function joinWithoutMerge(stem: string, suffixes: readonly string[]): string[] {
  return suffixes.map((suffix) => attachSuffix(stem, suffix, false));
}

function attachSuffix(stem: string, suffix: string, mergeI: boolean): string {
  const stemFold = foldLatin(stem);
  const suffixFold = foldLatin(suffix);
  // Merging drops the stem's final i and keeps the whole ending: ali + īus is alīus.
  if (mergeI && stemFold.endsWith("i") && suffixFold.startsWith("i") && suffixFold.length > 1) {
    const indexes = baseStarts(stem);
    return stem.slice(0, indexes[indexes.length - 1] ?? stem.length) + suffix;
  }
  const last = stemFold.at(-1) ?? "";
  if (last && !/[aeiouy]/.test(last) && suffixFold.startsWith(last)) {
    const indexes = baseStarts(stem);
    const cut = indexes[indexes.length - 1] ?? stem.length;
    return stem.slice(0, cut) + suffix;
  }
  return stem + suffix;
}

export function dropMarkedSuffix(value: string, foldedSuffix: string): string | null {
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

export function displayMarkedParadigmTable(
  table: ParadigmTable | null,
  input: ParadigmMarkInput,
  letterform: LatinLetterform,
): ParadigmTable | null {
  if (!table) return null;
  return formatParadigmTable(markParadigmTable(table, input), letterform);
}

/** Render a table's Latin cells in the requested I/J letterform. */
export function formatParadigmTable(marked: ParadigmTable, letterform: LatinLetterform): ParadigmTable {
  return {
    ...marked,
    rows: marked.rows.map((row) => ({
      ...row,
      cells: row.cells.map((cell) => formatLatin(cell, letterform)),
    })),
    ...(marked.imperative
      ? {
          imperative: {
            ...marked.imperative,
            rows: marked.imperative.rows.map((row) => ({
              ...row,
              cells: row.cells.map((cell) => formatLatin(cell, letterform)),
            })),
          },
        }
      : {}),
    ...(marked.forms
      ? { forms: marked.forms.map((form) => ({ ...form, value: formatLatin(form.value, letterform) })) }
      : {}),
  };
}
