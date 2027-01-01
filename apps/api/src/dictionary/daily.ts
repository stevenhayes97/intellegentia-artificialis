import { dictionaryDb } from "./db.ts";
import { DEFAULT_LATIN_LETTERFORM, formatLatin, foldLatin, lemmaFromKey, type LatinLetterform } from "./latin.ts";
import { nounPrincipalHighlight } from "./noun-principal.ts";
import { properNameKind } from "./proper-name.ts";

export type Declension = "I" | "II" | "III" | "IV" | "V";

export type DailyNoun = {
  /** Dictionary entry key, for linking to the full definition page. */
  key: string;
  nominative: string;
  genitive: string;
  genitiveStem: string | null;
  genitiveEnding: string | null;
  declension: Declension;
  definition: string;
};

const ROMAN: readonly Declension[] = ["I", "II", "III", "IV", "V"];
const VOWELS = new Set(["a", "e", "i", "o", "u", "y"]);
const CHICAGO = "America/Chicago";
const DAY_MS = 86_400_000;

// Genitive plurals are not a singular principal part.
const PLURAL_ENDINGS = new Set(["arum", "orum", "um", "ium", "erum", "uum", "ibus", "ebus", "ubus", "abus", "obus"]);

// Endings a dictionary prints after the comma, rather than the whole genitive.
const BARE_ENDINGS = new Set(["ae", "i", "ii", "ei", "e", "a", "us", "is", "es", "os", "um"]);

// Skip crude, explicit, or sexual nouns. Ordinary words stay, including body, love (amor), and girl.
// The dictionary has no content flag, so this is a short list of obvious lemmas. The rule: a noun
// is skipped when its first or second curated gloss is a sex act, the genitals, or the sex trade
// (lumbus, "loin; genitals"), or the Latin reads as explicit in English (penis, vagina). An everyday
// word with only a late euphemistic sense (navis, natura, toga, lupa) stays.
const EXCLUDED_LEMMAS = new Set([
  "adulter",
  "adulterium",
  "cinaedus",
  "compressio",
  "conciliatrix",
  "concubina",
  "concubinatus",
  "concubinus",
  "concubitus",
  "culus",
  "cunnus",
  "draucus",
  "fascinum",
  "fellator",
  "fellatrix",
  "fututrix",
  "hippomanes",
  "impudicitia",
  "inguen",
  "irrumator",
  "ithyphallus",
  "landica",
  "lena",
  "lenocinium",
  "limax",
  "lumbus",
  "lupanar",
  "mentula",
  "meretrix",
  "mistura",
  "moecha",
  "moechus",
  "mutonium",
  "obscenitas",
  "paedico",
  "paelex",
  "pathicus",
  "pelicatus",
  "penis",
  "perductor",
  "phallus",
  "probrum",
  "prostibula",
  "prostibulum",
  "salaputium",
  "scortator",
  "scortillum",
  "scortum",
  "sexus",
  "stuprum",
  "urina",
  "vagina",
  "verpa",
]);

// One numbered entry of a lemma whose other entries are ordinary words: testis2 (testicle)
// goes, testis1 (witness) stays.
const EXCLUDED_KEYS = new Set([
  "coitus2",
  "compressus2",
  "equitatus2",
  "incestus2",
  "leno2",
  "muto2",
  "pubes2",
  "testis2",
]);

type NounRow = {
  entry_key: string;
  title_orthography: string | null;
  title_genitive: string | null;
  declension: number | bigint | null;
  definition: string;
};

const nounRows = dictionaryDb.prepare(`
  SELECT e.entry_key, e.title_orthography, e.title_genitive, e.declension, d.definition
  FROM entries e
  JOIN curated_definitions d ON d.entry_key = e.entry_key AND d.rank = 1
  WHERE e.part_of_speech = 'noun'
  ORDER BY e.entry_key
`);

const chicagoDate = new Intl.DateTimeFormat("en-US", {
  timeZone: CHICAGO,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

type DailyNounEntry = {
  key: string;
  nominative: string;
  genitive: string;
  declension: Declension;
  definition: string;
};

let pool: DailyNounEntry[] | null = null;
let rotation: DailyNounEntry[] | null = null;

export function isExcludedLemma(entryKey: string): boolean {
  return EXCLUDED_KEYS.has(entryKey) || EXCLUDED_LEMMAS.has(lemmaFromKey(entryKey));
}

/**
 * Lewis & Short leaves `declension` empty for many nouns, including almost all
 * fourth- and fifth-declension nouns. A missing value is read from the genitive
 * ending the way a textbook would: -ae, -ī, other consonant or i-stems, -ūs, -ēī.
 */
export function deriveDeclension(genitive: string): Declension | null {
  const folded = foldLatin(genitive.trim());
  if (!/^[a-z]+$/.test(folded)) return null;
  if (folded.endsWith("ei")) return "V";
  if (folded.endsWith("us")) return "IV";
  if (folded.endsWith("ae")) return "I";
  if (folded.endsWith("is") || folded.endsWith("es") || folded.endsWith("os")) return "III";
  if (folded.endsWith("i")) return "II";
  return null;
}

/** Attach a Lewis & Short genitive ending to the nominative. A full genitive is kept as written. */
export function expandGenitive(nominative: string, genitive: string): string | null {
  const nom = nominative.trim().replace(/-/g, "");
  const gen = genitive.trim().replace(/^[–-]/u, "");
  const nomFold = foldLatin(nom);
  const genFold = foldLatin(gen);
  if (!/^[a-z]+$/.test(nomFold) || !/^[a-z]+$/.test(genFold)) return null;
  if (PLURAL_ENDINGS.has(genFold)) return null;

  // A full genitive repeats the start of the nominative (cordis for cor). For a two-letter
  // nominative only the first letter carries over (ōs, ōris; ās, assis).
  const head = nomFold.slice(0, nomFold.length <= 2 ? 1 : 2);
  if (!BARE_ENDINGS.has(genFold) && genFold.startsWith(head) && genFold.length >= nomFold.length) {
    return gen;
  }
  // A name's capitalized genitive is a whole word too (Juppiter, Jovis). The nominative must be a name:
  // the import also capitalizes a long vowel in a bare ending (procreatrix, "Icis").
  if (/^\p{Lu}/u.test(nominative) && /^\p{Lu}\p{M}*\p{Ll}/u.test(gen)) return gen;

  let result: string | null = null;
  if ((genFold === "i" || genFold === "ii") && (nomFold.endsWith("er") || nomFold.endsWith("ir"))) {
    result = nom + gen;
  } else if (genFold === "is" && /[bpm]s$/.test(nomFold)) {
    // plebs, is; urbs, is; hiems, is: the genitive replaces only the final s.
    const stem = dropFinalBases(nom, 1);
    result = stem == null ? null : stem + gen;
  } else if (genFold === "us" && nomFold.endsWith("us")) {
    const stem = dropFinalBases(nom, 2);
    result = stem == null ? null : stem + gen;
  } else if (
    VOWELS.has(genFold[0] ?? "") ||
    nomFold.endsWith("er") ||
    nomFold.endsWith("ir") ||
    nomFold.endsWith("ur")
  ) {
    const cut = lastVowelIndex(nom);
    const stem = cut == null ? null : nom.slice(0, cut);
    const joined = stem == null ? null : joinStem(stem, gen);
    // Only a nominative that ends in a vowel or in -er, -ir, -ur loses its tail to a repeated start
    // (lūmināre, āris; Ŏpĭter, ĭtĕris). sătĭas, ātis and sŏror, ōris keep the whole stem.
    result =
      joined != null && stem != null && /([aeiouy]|[eiu]r)$/.test(nomFold)
        ? dropRepeatedStart(joined, stem, gen)
        : joined;
  } else {
    // A tail that starts with a consonant restarts the nominative where it matches best:
    // compēs, pĕdis → com-pĕdis; consors, sortis → con-sortis; intermūnus, nĕris → intermū-nĕris.
    const restart = restartIndex(nom, genFold);
    const stem = restart ?? dropFinalBases(nom, 1);
    result = stem == null ? null : restart != null ? stem + gen : joinStem(stem, gen);
  }

  if (!result) return null;
  const resultFold = foldLatin(result);
  if (!/^[a-z]+$/.test(resultFold) || resultFold.length < 2) return null;
  if (/(.)\1\1/.test(resultFold)) return null;
  if (!consonantOk(nomFold, resultFold)) return null;
  return result;
}

export function nounPool(letterform: LatinLetterform = DEFAULT_LATIN_LETTERFORM): readonly DailyNoun[] {
  return nounPoolEntries().map((entry) => toDailyNounDisplay(entry, letterform));
}

function nounPoolEntries(): readonly DailyNounEntry[] {
  if (pool) return pool;
  const built: DailyNounEntry[] = [];
  for (const row of nounRows.all() as NounRow[]) {
    // Skip crude, explicit, or sexual nouns, and proper names (Troia, Apollo): the word of
    // the day is a common noun.
    if (isExcludedLemma(row.entry_key) || properNameKind(row.entry_key, "noun")) continue;
    const noun = toDailyNounEntry(row);
    if (noun) built.push(noun);
  }
  pool = built;
  return pool;
}

/**
 * The pool in the order the days walk it: sorted by a hash of the entry key, so consecutive
 * days come from unrelated parts of the dictionary instead of alphabetical neighbours
 * (narratio, nassa, nasturtium...), and no noun repeats until every one has been shown.
 * The order depends only on the keys, so it is the same on every server and in the Rust port.
 */
function dailyRotation(): readonly DailyNounEntry[] {
  if (rotation) return rotation;
  rotation = nounPoolEntries()
    .map((entry) => ({ entry, hash: rotationHash(entry.key) }))
    .sort((a, b) => a.hash - b.hash || (a.entry.key < b.entry.key ? -1 : a.entry.key > b.entry.key ? 1 : 0))
    .map(({ entry }) => entry);
  return rotation;
}

/** FNV-1a over the key's UTF-8 bytes, then the murmur3 finalizer so near-identical keys (nasus1, nasus2) scatter. */
export function rotationHash(key: string): number {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(key)) {
    hash = Math.imul(hash ^ byte, 0x01000193);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  hash ^= hash >>> 16;
  return hash >>> 0;
}

export function wordOfTheDay(instant: Date, letterform: LatinLetterform = DEFAULT_LATIN_LETTERFORM): DailyNoun {
  const nouns = dailyRotation();
  if (nouns.length === 0) {
    throw new Error("The dictionary has no noun for the word of the day.");
  }
  const length = nouns.length;
  const index = ((chicagoDayIndex(instant) % length) + length) % length;
  return toDailyNounDisplay(nouns[index], letterform);
}

function toDailyNounDisplay(entry: DailyNounEntry, letterform: LatinLetterform): DailyNoun {
  const declensionNumber =
    entry.declension === "I"
      ? 1
      : entry.declension === "II"
        ? 2
        : entry.declension === "III"
          ? 3
          : entry.declension === "IV"
            ? 4
            : 5;
  const highlight = nounPrincipalHighlight(entry.nominative, entry.genitive, declensionNumber, null, true);
  return {
    key: entry.key,
    nominative: formatLatin(entry.nominative, letterform),
    genitive: formatLatin(entry.genitive, letterform),
    genitiveStem: highlight ? formatLatin(highlight.genitiveStem, letterform) : null,
    genitiveEnding: highlight ? formatLatin(highlight.genitiveEnding, letterform) : null,
    declension: entry.declension,
    definition: entry.definition,
  };
}

function toDailyNounEntry(row: NounRow): DailyNounEntry | null {
  const nominative = row.title_orthography?.trim().replace(/-/g, "") ?? "";
  const ending = row.title_genitive?.trim() ?? "";
  const definition = row.definition.trim();
  if (!nominative || !ending || !definition) return null;

  const genitive = expandGenitive(nominative, ending);
  const declension = declensionFor(row.declension, ending);
  if (!genitive || !declension) return null;
  return {
    key: row.entry_key,
    nominative,
    genitive,
    declension,
    definition,
  };
}

function declensionFor(stored: number | bigint | null, genitive: string): Declension | null {
  const value = typeof stored === "bigint" ? Number(stored) : stored;
  if (value === 1 || value === 2 || value === 3 || value === 4 || value === 5) {
    return ROMAN[value - 1];
  }
  return deriveDeclension(genitive);
}

export function chicagoDayIndex(instant: Date): number {
  const parts = chicagoDate.formatToParts(instant);
  const year = civilPart(parts, "year");
  const month = civilPart(parts, "month");
  const day = civilPart(parts, "day");
  return Math.floor(Date.UTC(year, month - 1, day) / DAY_MS);
}

function civilPart(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): number {
  const found = parts.find((part) => part.type === type);
  if (!found) throw new Error(`Missing ${type} in the Chicago date`);
  return Number(found.value);
}

function joinStem(stem: string, ending: string): string {
  const stemFold = foldLatin(stem);
  const endingFold = foldLatin(ending);
  // "filius, ii" already includes the stem's i. A single "i" is the ending itself: "sicarius, i" → sicarii.
  if (stemFold.endsWith("i") && endingFold.startsWith("i") && endingFold.length > 1) {
    return stem + dropFirstBase(ending);
  }
  // The ending repeats the stem's final consonants: "ager, gri" → agri, "Pulcher, chri" → Pulchri.
  const overlap = consonantOverlap(stemFold, endingFold);
  if (overlap > 0) {
    const indexes = baseStarts(stem);
    return stem.slice(0, indexes[indexes.length - overlap] ?? 0) + ending;
  }
  return stem + ending;
}

function consonantOverlap(stemFold: string, endingFold: string): number {
  for (let length = Math.min(stemFold.length - 1, endingFold.length); length > 0; length -= 1) {
    const tail = stemFold.slice(-length);
    if (/[aeiouy]/.test(tail)) continue;
    if (endingFold.startsWith(tail)) return length;
  }
  return 0;
}

/**
 * Where a consonant-initial genitive tail starts again inside the nominative: the position
 * whose letters share the longest start with the tail (the latest one on a tie), as the
 * nominative's text before it. Null when no letter after the first matches the tail's.
 */
function restartIndex(nom: string, genFold: string): string | null {
  const indexes = baseStarts(nom);
  const nomFold = foldLatin(nom);
  if (nomFold.length !== indexes.length) return null;
  let best: { at: number; length: number } | null = null;
  for (let at = 1; at < nomFold.length; at += 1) {
    let length = 0;
    while (at + length < nomFold.length && length < genFold.length && nomFold[at + length] === genFold[length]) {
      length += 1;
    }
    if (length > 0 && (!best || length >= best.length)) best = { at, length };
  }
  return best ? nom.slice(0, indexes[best.at]) : null;
}

/**
 * A vowel-initial tail that repeats the end of the stem it was joined to: lūmināre, āris gave
 * lūminār-āris and ĭnūber, ūbĕris gave ĭnūb-ūbĕris. The tail restarts where those letters begin.
 */
function dropRepeatedStart(joined: string, stem: string, ending: string): string {
  const stemFold = foldLatin(stem);
  const endingFold = foldLatin(ending);
  const indexes = baseStarts(stem);
  if (stemFold.length !== indexes.length || !joined.endsWith(ending)) return joined;
  for (let length = Math.min(stemFold.length - 1, endingFold.length - 1); length >= 2; length -= 1) {
    if (stemFold.endsWith(endingFold.slice(0, length))) {
      return stem.slice(0, indexes[indexes.length - length]) + ending;
    }
  }
  return joined;
}

function consonantOk(nominative: string, result: string): boolean {
  const nomC = nominative.replace(/[aeiouy]/g, "");
  const resC = result.replace(/[aeiouy]/g, "");
  if (!nomC) return true;
  if (resC.startsWith(nomC)) return true;
  return nomC.length > 1 && resC.startsWith(nomC.slice(0, -1));
}

function lastVowelIndex(value: string): number | null {
  const indexes = baseStarts(value);
  for (let i = indexes.length - 1; i >= 0; i -= 1) {
    const char = foldLatin(value.slice(indexes[i], indexes[i] + 1));
    if (VOWELS.has(char)) return indexes[i];
  }
  return null;
}

function dropFinalBases(value: string, count: number): string | null {
  const indexes = baseStarts(value);
  if (count < 1 || count > indexes.length) return null;
  return value.slice(0, indexes[indexes.length - count]);
}

function dropFirstBase(value: string): string {
  const indexes = baseStarts(value);
  if (indexes.length < 2) return "";
  return value.slice(indexes[1]);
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
