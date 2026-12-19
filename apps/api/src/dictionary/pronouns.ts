import { foldLatin } from "./latin.ts";
import type { ParadigmTable } from "./paradigm.ts";

/**
 * Declension tables for pronouns, pronominal adjectives and the declinable numerals.
 *
 * The dictionary's part-of-speech labels cannot be trusted here (ego is filed as an
 * adjective, ille as an adverb, tres as an adjective), and no header gives the forms, so
 * each paradigm is written out and named by entry key. Every form carries its vowel
 * marks, so these tables are shipped without macron marking.
 */
export type PronounParadigm = {
  partOfSpeech: "pronoun" | "numeral";
  table: ParadigmTable;
};

const CASES = ["Nominative", "Genitive", "Dative", "Accusative", "Ablative", "Vocative"];
const NONE = "-";

type Six = readonly string[];

function rows(columns: readonly Six[]): ParadigmTable["rows"] {
  return CASES.map((label, index) => ({ label, cells: columns.map((column) => column[index] ?? NONE) }));
}

function table(columns: string[], cells: readonly Six[], note?: string): ParadigmTable {
  return { kind: "declension", columns, rows: rows(cells), ...(note ? { note } : {}) };
}

const GENDER_COLUMNS = ["Case", "M. sg.", "F. sg.", "N. sg.", "M. pl.", "F. pl.", "N. pl."];

/** Three genders, singular and plural. Each argument lists Nominative … Vocative. */
function threeGenders(mSg: Six, fSg: Six, nSg: Six, mPl: Six, fPl: Six, nPl: Six, note?: string): ParadigmTable {
  return table(GENDER_COLUMNS, [mSg, fSg, nSg, mPl, fPl, nPl], note);
}

// ---------------------------------------------------------------------------
// Personal and reflexive pronouns

const PERSONAL_NOTE =
  "The genitive of the personal pronouns is not possessive: meī, tuī, nostrī, vestrī are objective (memor tuī, “mindful of you”); nostrum and vestrum are partitive (ūnus nostrum). The possessive adjectives are meus, tuus, noster, vester.";

function egoNos(): ParadigmTable {
  return table(
    ["Case", "Singular", "Plural"],
    [
      ["ego", "meī", "mihi", "mē", "mē", NONE],
      ["nōs", "nostrī, nostrum", "nōbīs", "nōs", "nōbīs", NONE],
    ],
    PERSONAL_NOTE,
  );
}

function tuVos(): ParadigmTable {
  return table(
    ["Case", "Singular", "Plural"],
    [
      ["tū", "tuī", "tibi", "tē", "tē", "tū"],
      ["vōs", "vestrī, vestrum", "vōbīs", "vōs", "vōbīs", "vōs"],
    ],
    PERSONAL_NOTE,
  );
}

function sui(): ParadigmTable {
  return table(
    ["Case", "Singular and plural"],
    [[NONE, "suī", "sibi", "sē, sēsē", "sē, sēsē", NONE]],
    "The reflexive pronoun refers back to the subject and has no nominative; it is the same in the singular and plural and in every gender (sē amat, “he loves himself”; sē amant, “they love themselves”).",
  );
}

// ---------------------------------------------------------------------------
// Demonstratives: is, idem, hic, ille, iste, ipse

function is(): ParadigmTable {
  return threeGenders(
    ["is", "eius", "eī", "eum", "eō", NONE],
    ["ea", "eius", "eī", "eam", "eā", NONE],
    ["id", "eius", "eī", "id", "eō", NONE],
    ["eī, iī", "eōrum", "eīs, iīs", "eōs", "eīs, iīs", NONE],
    ["eae", "eārum", "eīs, iīs", "eās", "eīs, iīs", NONE],
    ["ea", "eōrum", "eīs, iīs", "ea", "eīs, iīs", NONE],
    "Is is the weak demonstrative and the third-person pronoun (“he, she, it; that”). Pronouns have no vocative.",
  );
}

function idem(): ParadigmTable {
  return threeGenders(
    ["īdem", "eiusdem", "eīdem", "eundem", "eōdem", NONE],
    ["eadem", "eiusdem", "eīdem", "eandem", "eādem", NONE],
    ["idem", "eiusdem", "eīdem", "idem", "eōdem", NONE],
    ["eīdem, īdem", "eōrundem", "eīsdem, īsdem", "eōsdem", "eīsdem, īsdem", NONE],
    ["eaedem", "eārundem", "eīsdem, īsdem", "eāsdem", "eīsdem, īsdem", NONE],
    ["eadem", "eōrundem", "eīsdem, īsdem", "eadem", "eīsdem, īsdem", NONE],
    "Idem is is + the suffix -dem; m before d becomes n (eundem, eōrundem). Pronouns have no vocative.",
  );
}

function hic(): ParadigmTable {
  return threeGenders(
    ["hic", "huius", "huic", "hunc", "hōc", NONE],
    ["haec", "huius", "huic", "hanc", "hāc", NONE],
    ["hoc", "huius", "huic", "hoc", "hōc", NONE],
    ["hī", "hōrum", "hīs", "hōs", "hīs", NONE],
    ["hae", "hārum", "hīs", "hās", "hīs", NONE],
    ["haec", "hōrum", "hīs", "haec", "hīs", NONE],
    "Hic points to what is near the speaker (“this”). Pronouns have no vocative.",
  );
}

/** ille, iste: -ius in the genitive and -ī in the dative of every gender. */
function illeLike(stem: string, neuterNominative: string, note: string): ParadigmTable {
  const o = (suffixes: readonly string[]) => suffixes.map((suffix) => (suffix === NONE ? NONE : stem + suffix));
  return threeGenders(
    o(["e", "īus", "ī", "um", "ō", NONE]),
    o(["a", "īus", "ī", "am", "ā", NONE]),
    [neuterNominative, `${stem}īus`, `${stem}ī`, neuterNominative, `${stem}ō`, NONE],
    o(["ī", "ōrum", "īs", "ōs", "īs", NONE]),
    o(["ae", "ārum", "īs", "ās", "īs", NONE]),
    o(["a", "ōrum", "īs", "a", "īs", NONE]),
    note,
  );
}

function ipse(): ParadigmTable {
  return illeLike(
    "ips",
    "ipsum",
    "Ipse intensifies a noun or pronoun (“himself, itself”). It declines like ille except that the neuter nominative and accusative is ipsum. Pronouns have no vocative.",
  );
}

function ille(): ParadigmTable {
  return illeLike(
    "ill",
    "illud",
    "Ille points to what is distant (“that”). The genitive in -īus and the dative in -ī are the same in every gender. Pronouns have no vocative.",
  );
}

function iste(): ParadigmTable {
  return illeLike(
    "ist",
    "istud",
    "Iste points to what is near the person addressed, often with contempt (“that of yours”). Pronouns have no vocative.",
  );
}

// ---------------------------------------------------------------------------
// Relative, interrogative and indefinite pronouns built on qui

const RELATIVE: Readonly<{ mSg: Six; fSg: Six; nSg: Six; mPl: Six; fPl: Six; nPl: Six }> = {
  mSg: ["quī", "cuius", "cui", "quem", "quō", NONE],
  fSg: ["quae", "cuius", "cui", "quam", "quā", NONE],
  nSg: ["quod", "cuius", "cui", "quod", "quō", NONE],
  mPl: ["quī", "quōrum", "quibus", "quōs", "quibus", NONE],
  fPl: ["quae", "quārum", "quibus", "quās", "quibus", NONE],
  nPl: ["quae", "quōrum", "quibus", "quae", "quibus", NONE],
};

type CompoundOptions = {
  /** Put in front of every form (ali-). */
  prefix?: string;
  /** Put after every form (-que, -libet). */
  suffix?: string;
  /** Replace the nominative of the masculine singular (quis- for quisque). */
  masculineNominative?: string;
  /** Replace the nominative and accusative of the neuter singular. */
  neuterNominative?: string;
  /** Replace the nominative of the feminine singular (aliqua). */
  feminineNominative?: string;
  /** Replace the nominative of the neuter plural (aliqua). */
  neuterPluralNominative?: string;
};

function relativeCompound(options: CompoundOptions, note?: string): ParadigmTable {
  const { prefix = "", suffix = "" } = options;
  const join = (column: Six): string[] => column.map((form) => (form === NONE ? NONE : prefix + form + suffix));
  const mSg = join(RELATIVE.mSg);
  const fSg = join(RELATIVE.fSg);
  const nSg = join(RELATIVE.nSg);
  const nPl = join(RELATIVE.nPl);
  if (options.masculineNominative) mSg[0] = options.masculineNominative;
  if (options.feminineNominative) fSg[0] = options.feminineNominative;
  if (options.neuterNominative) {
    nSg[0] = options.neuterNominative;
    nSg[3] = options.neuterNominative;
  }
  if (options.neuterPluralNominative) {
    nPl[0] = options.neuterPluralNominative;
    nPl[3] = options.neuterPluralNominative;
  }
  return threeGenders(mSg, fSg, nSg, join(RELATIVE.mPl), join(RELATIVE.fPl), nPl, note);
}

function qui(): ParadigmTable {
  return relativeCompound(
    {},
    "The relative pronoun agrees with its antecedent in gender and number and takes its case from its own clause. Pronouns have no vocative.",
  );
}

function quis(): ParadigmTable {
  return relativeCompound(
    {
      masculineNominative: "quis",
      feminineNominative: "quis, quae",
      neuterNominative: "quid",
    },
    "The interrogative pronoun (“who? what?”): quis for a man or a woman, quid for a thing; in the plural it is the same as the relative. As an adjective (“which?”) it is quī, quae, quod.",
  );
}

function aliquis(): ParadigmTable {
  return relativeCompound(
    {
      prefix: "ali",
      masculineNominative: "aliquis",
      feminineNominative: "aliqua",
      neuterNominative: "aliquid",
      neuterPluralNominative: "aliqua",
    },
    "The indefinite pronoun (“someone, something”): ali- + the forms of quis, with qua for the feminine and neuter plural. As an adjective (“some”) the nominative is aliquī, aliqua, aliquod.",
  );
}

function aliqui(): ParadigmTable {
  return relativeCompound(
    {
      prefix: "ali",
      masculineNominative: "aliquī",
      feminineNominative: "aliqua",
      neuterNominative: "aliquod",
      neuterPluralNominative: "aliqua",
    },
    "The adjective “some”: ali- + the forms of quī, with aliqua in the feminine singular and neuter plural.",
  );
}

function quisque(): ParadigmTable {
  return relativeCompound(
    { suffix: "que", masculineNominative: "quisque", neuterNominative: "quodque, quidque" },
    "Quisque, “each, every”: the relative forms + -que. The neuter nominative and accusative is quodque as an adjective and quidque as a pronoun.",
  );
}

function suffixedQui(suffix: string, masculineNominative: string, neuter: string, note: string): ParadigmTable {
  return relativeCompound({ suffix, masculineNominative, neuterNominative: neuter }, note);
}

function quidam(): ParadigmTable {
  return threeGenders(
    ["quīdam", "cuiusdam", "cuidam", "quendam", "quōdam", NONE],
    ["quaedam", "cuiusdam", "cuidam", "quandam", "quādam", NONE],
    ["quoddam, quiddam", "cuiusdam", "cuidam", "quoddam, quiddam", "quōdam", NONE],
    ["quīdam", "quōrundam", "quibusdam", "quōsdam", "quibusdam", NONE],
    ["quaedam", "quārundam", "quibusdam", "quāsdam", "quibusdam", NONE],
    ["quaedam", "quōrundam", "quibusdam", "quaedam", "quibusdam", NONE],
    "Quidam, “a certain”: the relative forms + -dam, with m before d becoming n (quendam, quōrundam). The neuter is quoddam as an adjective and quiddam as a pronoun.",
  );
}

function nemo(): ParadigmTable {
  return table(
    ["Case", "Singular"],
    [["nēmō", "nullīus", "nēminī", "nēminem", "nullō", NONE]],
    "Nemo has no plural. Its genitive and ablative are borrowed from nullus (nullīus, nullō; also nēminis, nēmine in early Latin and later).",
  );
}

// ---------------------------------------------------------------------------
// Pronominal adjectives: alius, uter, uterque

/** -īus in the genitive and -ī in the dative of every gender: alius, uter. */
function pronominalAdjective(masculine: Six, feminine: Six, neuter: Six, stem: string, note: string): ParadigmTable {
  const plural = (suffixes: readonly string[]) => suffixes.map((suffix) => (suffix === NONE ? NONE : stem + suffix));
  return threeGenders(
    masculine,
    feminine,
    neuter,
    plural(["ī", "ōrum", "īs", "ōs", "īs", NONE]),
    plural(["ae", "ārum", "īs", "ās", "īs", NONE]),
    plural(["a", "ōrum", "īs", "a", "īs", NONE]),
    note,
  );
}

function alius(): ParadigmTable {
  return pronominalAdjective(
    ["alius", "alīus", "aliī", "alium", "aliō", NONE],
    ["alia", "alīus", "aliī", "aliam", "aliā", NONE],
    ["aliud", "alīus", "aliī", "aliud", "aliō", NONE],
    "ali",
    "Alius, “another, other”: the neuter nominative and accusative is aliud, and the genitive is alīus (alterīus is used instead for “of the other”). Pronouns have no vocative.",
  );
}

function uter(): ParadigmTable {
  return pronominalAdjective(
    ["uter", "utrīus", "utrī", "utrum", "utrō", NONE],
    ["utra", "utrīus", "utrī", "utram", "utrā", NONE],
    ["utrum", "utrīus", "utrī", "utrum", "utrō", NONE],
    "utr",
    "Uter, “which of two?”, takes -īus in the genitive and -ī in the dative of every gender, like ūnus and alter.",
  );
}

function uterque(): ParadigmTable {
  return pronominalAdjective(
    ["uterque", "utrīusque", "utrīque", "utrumque", "utrōque", NONE],
    ["utraque", "utrīusque", "utrīque", "utramque", "utrāque", NONE],
    ["utrumque", "utrīusque", "utrīque", "utrumque", "utrōque", NONE],
    "utr",
    "Uterque, “each of two, both”: uter + -que, with -īusque in the genitive. In the plural (utrīque, “both sides”) it is used of two groups.",
  );
}

// ---------------------------------------------------------------------------
// Numerals

const NUMERAL_NOTE =
  "Only the numbers ūnus, duo, trēs and the hundreds (ducentī … nōngentī) are declined; quattuor to centum do not change.";

function duo(): ParadigmTable {
  return table(
    ["Case", "Masculine", "Feminine", "Neuter"],
    [
      ["duo", "duōrum", "duōbus", "duōs, duo", "duōbus", "duo"],
      ["duae", "duārum", "duābus", "duās", "duābus", "duae"],
      ["duo", "duōrum", "duōbus", "duo", "duōbus", "duo"],
    ],
    `Duo has only a plural. ${NUMERAL_NOTE}`,
  );
}

function tres(): ParadigmTable {
  return table(
    ["Case", "Masc. and fem.", "Neuter"],
    [
      ["trēs", "trium", "tribus", "trēs", "tribus", "trēs"],
      ["tria", "trium", "tribus", "tria", "tribus", "tria"],
    ],
    `Trēs has one form for the masculine and the feminine and one for the neuter. ${NUMERAL_NOTE}`,
  );
}

function ambo(): ParadigmTable {
  return table(
    ["Case", "Masculine", "Feminine", "Neuter"],
    [
      ["ambō", "ambōrum", "ambōbus", "ambōs, ambō", "ambōbus", "ambō"],
      ["ambae", "ambārum", "ambābus", "ambās", "ambābus", "ambae"],
      ["ambō", "ambōrum", "ambōbus", "ambō", "ambōbus", "ambō"],
    ],
    "Ambō, “both”, declines like duo.",
  );
}

function mille(): ParadigmTable {
  return table(
    ["Case", "Singular", "Plural"],
    [
      ["mille", "mille", "mille", "mille", "mille", "mille"],
      ["mīlia", "mīlium", "mīlibus", "mīlia", "mīlibus", "mīlia"],
    ],
    "In the singular mille is an indeclinable adjective (mille hominēs, “a thousand men”). In the plural mīlia is a neuter noun followed by a genitive (duo mīlia hominum, “two thousand men”).",
  );
}

/**
 * Plural-only adjectives in -ī, -ae, -a: the distributive numerals (bīnī, ae, a) and the
 * like (singulī, ae, a), declined like bonus. The headword gives the stem with its marks.
 */
function pluralOnlyAdjective(
  headword: string,
  key: string,
  genitive: string | null,
  hasHeaderEnding: boolean,
): ParadigmTable | null {
  const lemma = foldLatin(key).replace(/[0-9]+$/, "");
  const word = headword.replace(/-/g, "").trim();
  if (foldLatin(word) !== lemma || !lemma.endsWith("i") || lemma.length < 4) return null;
  if (!hasHeaderEnding && foldLatin(genitive ?? "").replace(/\s+/g, "") !== "ae,a") return null;
  const stem = word
    .normalize("NFD")
    .replace(/\u0306/g, "")
    .normalize("NFC")
    .slice(0, -1);
  const forms = (suffixes: readonly string[]) => suffixes.map((suffix) => stem + suffix);
  return table(
    ["Case", "M. pl.", "F. pl.", "N. pl."],
    [
      forms(["ī", "ōrum", "īs", "ōs", "īs", "ī"]),
      forms(["ae", "ārum", "īs", "ās", "īs", "ae"]),
      forms(["a", "ōrum", "īs", "a", "īs", "a"]),
    ],
    /(?:genti|centi)$/.test(lemma)
      ? "The hundreds (ducentī … nōngentī) are plural adjectives declined like bonus: ducentī mīlitēs, “two hundred soldiers”."
      : /ni$/.test(lemma)
        ? "Used only in the plural, to say “so many each” (bīnī, “two each, two at a time”); with nouns that are plural in form they also count (bīna castra, “two camps”)."
        : "Used only in the plural and declined like bonus.",
  );
}

// ---------------------------------------------------------------------------

const BY_KEY: Readonly<Record<string, { partOfSpeech: PronounParadigm["partOfSpeech"]; build: () => ParadigmTable }>> =
  {
    ego: { partOfSpeech: "pronoun", build: egoNos },
    nos: { partOfSpeech: "pronoun", build: egoNos },
    tu: { partOfSpeech: "pronoun", build: tuVos },
    vos: { partOfSpeech: "pronoun", build: tuVos },
    sui: { partOfSpeech: "pronoun", build: sui },
    se1: { partOfSpeech: "pronoun", build: sui },
    is: { partOfSpeech: "pronoun", build: is },
    idem: { partOfSpeech: "pronoun", build: idem },
    hic1: { partOfSpeech: "pronoun", build: hic },
    ille: { partOfSpeech: "pronoun", build: ille },
    iste: { partOfSpeech: "pronoun", build: iste },
    ipse: { partOfSpeech: "pronoun", build: ipse },
    qui1: { partOfSpeech: "pronoun", build: qui },
    quis1: { partOfSpeech: "pronoun", build: quis },
    aliquis: { partOfSpeech: "pronoun", build: aliquis },
    aliqui: { partOfSpeech: "pronoun", build: aliqui },
    quidam: { partOfSpeech: "pronoun", build: quidam },
    quisque: { partOfSpeech: "pronoun", build: quisque },
    quilibet: {
      partOfSpeech: "pronoun",
      build: () =>
        suffixedQui(
          "libet",
          "quilibet",
          "quodlibet, quidlibet",
          "Quilibet, “any you please”: the relative forms + -libet. The neuter is quodlibet as an adjective and quidlibet as a pronoun.",
        ),
    },
    quivis: {
      partOfSpeech: "pronoun",
      build: () =>
        suffixedQui(
          "vīs",
          "quīvīs",
          "quodvīs, quidvīs",
          "Quivis, “any you wish”: the relative forms + -vīs. The neuter is quodvīs as an adjective and quidvīs as a pronoun.",
        ),
    },
    quicumque: {
      partOfSpeech: "pronoun",
      build: () =>
        suffixedQui(
          "cumque",
          "quīcumque",
          "quodcumque",
          "Quicumque, “whoever”: the relative forms + -cumque (also written -cunque).",
        ),
    },
    quinam: {
      partOfSpeech: "pronoun",
      build: () =>
        suffixedQui(
          "nam",
          "quīnam",
          "quodnam",
          "Quinam, “which, pray?”: the relative forms + -nam, an emphatic interrogative adjective.",
        ),
    },
    quisnam: {
      partOfSpeech: "pronoun",
      build: () =>
        suffixedQui(
          "nam",
          "quisnam",
          "quidnam",
          "Quisnam, “who, pray?”: the relative forms + -nam, an emphatic interrogative pronoun.",
        ),
    },
    quispiam: {
      partOfSpeech: "pronoun",
      build: () =>
        suffixedQui(
          "piam",
          "quispiam",
          "quodpiam, quidpiam",
          "Quispiam, “someone”: the relative forms + -piam. The neuter is quodpiam as an adjective and quidpiam as a pronoun.",
        ),
    },
    nemo: { partOfSpeech: "pronoun", build: nemo },
    alius2: { partOfSpeech: "pronoun", build: alius },
    uter3: { partOfSpeech: "pronoun", build: uter },
    uterque: { partOfSpeech: "pronoun", build: uterque },
    duo: { partOfSpeech: "numeral", build: duo },
    tres: { partOfSpeech: "numeral", build: tres },
    ambo: { partOfSpeech: "numeral", build: ambo },
    mille: { partOfSpeech: "numeral", build: mille },
  };

/**
 * Paradigm of a pronoun, pronominal adjective or declinable numeral, or null for any
 * other entry. Plural-only numerals (bīnī, ae, a) are read from their headword.
 */
export function pronounParadigm(entry: {
  key: string;
  orthography?: string | null;
  genitive?: string | null;
  mainNotes?: string | null;
}): PronounParadigm | null {
  const known = BY_KEY[entry.key];
  if (known) return { partOfSpeech: known.partOfSpeech, table: known.build() };

  // "bīni, ae, a (in sing. only …)" with no title fields, or a headword with genitive "ae, a".
  const header = /^\s*([^\s,(]+)\s*,\s*ae\s*,\s*a(?=[\s,.;(]|$)/u.exec(entry.mainNotes ?? "");
  const headword = entry.orthography?.trim() || header?.[1] || "";
  if (!headword) return null;
  const built = pluralOnlyAdjective(headword, entry.key, entry.genitive ?? null, Boolean(header));
  return built ? { partOfSpeech: "numeral", table: built } : null;
}

/** Entry keys of the pronouns and numerals written out above. */
export const PRONOUN_KEYS: readonly string[] = Object.keys(BY_KEY);
