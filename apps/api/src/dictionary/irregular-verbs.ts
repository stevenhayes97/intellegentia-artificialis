import { lemmaFromKey } from "./latin.ts";
import { imperativeTable, type ImperativeTable, type ParadigmTable } from "./paradigm.ts";

/**
 * Conjugation tables for the irregular verbs, which no stem-and-ending rule can build:
 * sum and its compounds (absum, adsum, possum, prosum, …), eo and its compounds,
 * fero and its compounds, volo, nolo, malo, and fio with the -fio verbs that serve
 * as passives of -facio / -ficio verbs (calefio, confio).
 *
 * Every form is written out with its vowel marks, so these tables skip the
 * reference-based macron marking that the generated regular tables go through.
 */
export type IrregularVerb = {
  /** Principal parts as printed above the table, e.g. "ferō, ferre, tulī, lātum". */
  principal: string;
  table: ParadigmTable;
};

type Forms = readonly string[];

type Block = { group: string; tenses: readonly string[]; columns: ReadonlyArray<Forms | null> };

const PERSONS = ["I", "you (sg.)", "he, she, it", "we", "you (pl.)", "they"];
const INDICATIVE = ["Present", "Imperfect", "Future", "Perfect", "Pluperfect", "Future perfect"];
const SUBJUNCTIVE = ["Present", "Imperfect", "Perfect", "Pluperfect"];

/** Imperfect-indicative endings after the tense stem (volēb-, nōlēb-, mālēb-). */
const ACTIVE_A = ["am", "ās", "at", "āmus", "ātis", "ant"] as const;

const FACTUS = ["us", "us", "us", "ī", "ī", "ī"] as const;

/** Perfect-system endings after the perfect stem (tul-, fu-, volu-). */
const PERFECT = ["ī", "istī", "it", "imus", "istis", "ērunt"] as const;
const PLUPERFECT = ["eram", "erās", "erat", "erāmus", "erātis", "erant"] as const;
const FUTURE_PERFECT = ["erō", "eris", "erit", "erimus", "eritis", "erint"] as const;
const PERFECT_SUBJUNCTIVE = ["erim", "erīs", "erit", "erīmus", "erītis", "erint"] as const;
const PLUPERFECT_SUBJUNCTIVE = ["issem", "issēs", "isset", "issēmus", "issētis", "issent"] as const;

const SUM_PRESENT = ["sum", "es", "est", "sumus", "estis", "sunt"] as const;
const SUM_IMPERFECT = ["eram", "erās", "erat", "erāmus", "erātis", "erant"] as const;
const SUM_FUTURE = ["erō", "eris", "erit", "erimus", "eritis", "erunt"] as const;
const SUM_SUBJUNCTIVE = ["sim", "sīs", "sit", "sīmus", "sītis", "sint"] as const;
const SUM_IMPERFECT_SUBJUNCTIVE = ["essem", "essēs", "esset", "essēmus", "essētis", "essent"] as const;

const append = (stem: string, suffixes: Forms): string[] => suffixes.map((suffix) => stem + suffix);

/** "lātus sum, lātus es, …" built on a perfect participle stem ("lāt"). */
const periphrastic = (participle: string, auxiliary: Forms): string[] =>
  auxiliary.map((form, index) => `${participle}${FACTUS[index]} ${form}`);

function build(
  blocks: Block[],
  forms: Array<{ label: string; value: string }>,
  note?: string,
  imperative?: ImperativeTable,
): ParadigmTable {
  const columns = ["Person"];
  const groups: Array<{ label: string; span: number }> = [];
  const filled: Forms[] = [];
  for (const block of blocks) {
    let span = 0;
    block.columns.forEach((cells, index) => {
      if (!cells) return;
      columns.push(block.tenses[index] ?? "");
      filled.push(cells);
      span += 1;
    });
    if (span > 0) groups.push({ label: block.group, span });
  }
  return {
    kind: "conjugation",
    columns,
    groups,
    rows: PERSONS.map((label, index) => ({ label, cells: filled.map((cells) => cells[index] ?? "") })),
    ...(imperative ? { imperative } : {}),
    forms,
    ...(note ? { note } : {}),
  };
}

function active(indicative: Array<Forms | null>, subjunctive: Array<Forms | null>): Block[] {
  return [
    { group: "Indicative active", tenses: INDICATIVE, columns: indicative },
    { group: "Subjunctive active", tenses: SUBJUNCTIVE, columns: subjunctive },
  ];
}

/** The perfect system on one stem; `contracted` supplies the forms that lose their v/i (iisti → isti). */
function perfectSystem(stem: string) {
  return {
    perfect: append(stem, PERFECT),
    pluperfect: append(stem, PLUPERFECT),
    futurePerfect: append(stem, FUTURE_PERFECT),
    perfectSubjunctive: append(stem, PERFECT_SUBJUNCTIVE),
    pluperfectSubjunctive: append(stem, PLUPERFECT_SUBJUNCTIVE),
  };
}

// ---------------------------------------------------------------------------
// sum, possum and the compounds of sum

type SumSpec = {
  /** Before the forms that start with s (sum, sim). */
  beforeS: string;
  /** Before the forms that start with e (es, eram, essem, esse): prōd-, pot-. */
  beforeE: string;
  /** Perfect stem: fu-, āfu-, potu-. */
  perfect: string;
  principal: string;
  imperative: boolean;
  /** Present participle, nominative and genitive, when the verb has one (absēns, absentis). */
  presentParticiple?: string;
  futureParticiple: boolean;
  /** possum: pot- + esse- loses a letter (posse, possem) instead of giving potesse. */
  assimilatesEss?: boolean;
  note?: string;
};

function sumTable(spec: SumSpec): ParadigmTable {
  const s = (form: string) => spec.beforeS + form;
  const e = (form: string) => spec.beforeE + form;
  const present = SUM_PRESENT.map((form) => (form.startsWith("s") ? s(form) : e(form)));
  const ess = (form: string) => (spec.assimilatesEss ? s(form.slice(2)) : e(form));
  const subjunctive = SUM_SUBJUNCTIVE.map(s);
  const perfectSystemForms = perfectSystem(spec.perfect);

  const forms: Array<{ label: string; value: string }> = [];
  forms.push({ label: "Present infinitive", value: ess("esse") });
  forms.push({ label: "Perfect infinitive", value: `${spec.perfect}isse` });
  if (spec.futureParticiple) {
    forms.push({
      label: "Future infinitive",
      value: spec.beforeS === "" ? "futūrus esse, fore" : `${spec.perfect}tūrus esse`,
    });
  }
  if (spec.presentParticiple) forms.push({ label: "Present participle", value: spec.presentParticiple });
  if (spec.futureParticiple) {
    forms.push({
      label: "Future participle",
      value: spec.beforeS === "" ? "futūrus, -a, -um" : `${spec.perfect}tūrus, -a, -um`,
    });
  }

  return build(
    active(
      [
        present,
        SUM_IMPERFECT.map(e),
        SUM_FUTURE.map(e),
        perfectSystemForms.perfect,
        perfectSystemForms.pluperfect,
        perfectSystemForms.futurePerfect,
      ],
      [
        subjunctive,
        SUM_IMPERFECT_SUBJUNCTIVE.map(ess),
        perfectSystemForms.perfectSubjunctive,
        perfectSystemForms.pluperfectSubjunctive,
      ],
    ),
    forms,
    spec.note,
    spec.imperative ? imperativeTable(e("es"), e("este")) : undefined,
  );
}

const SUM_SPEC: SumSpec = {
  beforeS: "",
  beforeE: "",
  perfect: "fu",
  principal: "sum, esse, fuī, futūrus",
  imperative: true,
  futureParticiple: true,
};

/** Compounds written prefix + sum; every form is the simple verb with the prefix in front. */
const SUM_COMPOUNDS: Readonly<
  Record<string, { prefix: string; beforeE?: string; perfect: string; participle?: [string, string] }>
> = {
  absum: { prefix: "ab", perfect: "āfu", participle: ["absēns", "absentis"] },
  adsum: { prefix: "ad", perfect: "adfu" },
  desum: { prefix: "dē", perfect: "dēfu" },
  insum: { prefix: "in", perfect: "infu" },
  intersum: { prefix: "inter", perfect: "interfu" },
  obsum: { prefix: "ob", perfect: "obfu" },
  praesum: { prefix: "prae", perfect: "praefu", participle: ["praesēns", "praesentis"] },
  prosum1: { prefix: "prō", beforeE: "prōd", perfect: "prōfu" },
  subsum: { prefix: "sub", perfect: "subfu" },
  supersum: { prefix: "super", perfect: "superfu" },
};

function sumCompound(key: string): IrregularVerb | null {
  const compound = SUM_COMPOUNDS[key];
  if (!compound) return null;
  const beforeE = compound.beforeE ?? compound.prefix;
  const lemma = compound.prefix + "sum";
  const principal = `${lemma}, ${beforeE}esse, ${compound.perfect}ī, ${compound.perfect}tūrus`;
  return {
    principal,
    table: sumTable({
      beforeS: compound.prefix,
      beforeE,
      perfect: compound.perfect,
      principal,
      imperative: true,
      presentParticiple: compound.participle?.join(", "),
      futureParticiple: true,
    }),
  };
}

function possum(): IrregularVerb {
  const principal = "possum, posse, potuī";
  return {
    principal,
    table: sumTable({
      beforeS: "pos",
      beforeE: "pot",
      perfect: "potu",
      principal,
      imperative: false,
      presentParticiple: "potēns, potentis",
      futureParticiple: false,
      assimilatesEss: true,
      note: "Possum is potis + sum: pot- before a vowel, pos- before s (possum, possunt, posse, possem).",
    }),
  };
}

function sum(): IrregularVerb {
  return { principal: SUM_SPEC.principal, table: sumTable(SUM_SPEC) };
}

// ---------------------------------------------------------------------------
// eo and its compounds

const EO_NOTE =
  "Eo is intransitive, so its passive is impersonal: itur, “one goes”. Compounds that take a direct object (adeo, transeo, praetereo) also have a full passive.";

/** queo and nequeo ("be able") conjugate like eo but lack the imperative, gerund and supine. */
const EO_DEFECTIVE = new Set(["qu", "nequ"]);

function eoTable(prefix: string): ParadigmTable {
  const p = (form: string) => prefix + form;
  const stem = (suffixes: Forms) => suffixes.map(p);
  const defective = EO_DEFECTIVE.has(prefix);
  return build(
    active(
      [
        stem(["eō", "īs", "it", "īmus", "ītis", "eunt"]),
        stem(["ībam", "ībās", "ībat", "ībāmus", "ībātis", "ībant"]),
        stem(["ībō", "ībis", "ībit", "ībimus", "ībitis", "ībunt"]),
        // iī, īstī: the perfect contracts everywhere an s follows the i.
        stem(["iī", "īstī", "iit", "iimus", "īstis", "iērunt"]),
        stem(["ieram", "ierās", "ierat", "ierāmus", "ierātis", "ierant"]),
        stem(["ierō", "ieris", "ierit", "ierimus", "ieritis", "ierint"]),
      ],
      [
        stem(["eam", "eās", "eat", "eāmus", "eātis", "eant"]),
        stem(["īrem", "īrēs", "īret", "īrēmus", "īrētis", "īrent"]),
        stem(["ierim", "ierīs", "ierit", "ierīmus", "ierītis", "ierint"]),
        stem(["īssem", "īssēs", "īsset", "īssēmus", "īssētis", "īssent"]),
      ],
    ),
    defective
      ? [
          { label: "Present infinitive", value: p("īre") },
          { label: "Perfect infinitive", value: p("īsse") },
          { label: "Present participle", value: `${p("iēns")}, ${p("euntis")}` },
        ]
      : [
          { label: "Present infinitive", value: p("īre") },
          { label: "Perfect infinitive", value: p("īsse") },
          { label: "Future infinitive", value: `${p("itūrus")} esse` },
          { label: "Present participle", value: `${p("iēns")}, ${p("euntis")}` },
          { label: "Future participle", value: `${p("itūrus")}, -a, -um` },
          { label: "Gerund", value: p("eundī") },
          { label: "Supine", value: p("itum") },
        ],
    defective
      ? "Queo and nequeo conjugate like eo but are defective: no imperative, no gerund, no supine, and the passive is rare (quītur, “it can be done”). They are used with an infinitive (nōn queō dīcere, “I cannot say”)."
      : EO_NOTE,
    defective ? undefined : imperativeTable(p("ī"), p("īte")),
  );
}

/** Entry keys of eo and the compounds that conjugate like it, with the prefix before -eo. */
const EO_PREFIXES: Readonly<Record<string, string>> = {
  eo1: "",
  abeo: "ab",
  adeo1: "ad",
  anteeo: "ante",
  circueo: "circu",
  circumeo: "circum",
  coeo: "co",
  contraeo: "contra",
  deeo: "dē",
  depereo: "deper",
  dispereo: "disper",
  exeo: "ex",
  ineo: "in",
  intereo: "inter",
  introeo: "intro",
  obeo: "ob",
  pereo: "per",
  perexeo: "perex",
  pertranseo: "pertrans",
  posteo: "post",
  praeeo: "prae",
  praetereo: "praeter",
  prodeo: "prōd",
  queo: "qu",
  nequeo: "nequ",
  retroeo: "retro",
  reveneo: "reven",
  subintroeo: "subintro",
  superexeo: "superex",
  supertranseo: "supertrans",
  transabeo: "transab",
  vaeneo: "vaen",
  compereo: "comper",
  redeo: "red",
  subeo: "sub",
  transeo: "trans",
  veneo: "ven",
};

function eoVerb(key: string): IrregularVerb | null {
  const prefix = EO_PREFIXES[key];
  if (prefix === undefined) return null;
  return {
    principal: `${prefix}eō, ${prefix}īre, ${prefix}iī, ${prefix}itum`,
    table: eoTable(prefix),
  };
}

// ---------------------------------------------------------------------------
// fero and its compounds

/**
 * Prefix before fer-, perfect stem, and the stem of the supine (-lāt-) of each compound;
 * the prefix assimilates (ad-fero → affero) and the perfect is built on tul-/-tul-.
 */
const FERO_COMPOUNDS: Readonly<Record<string, { prefix: string; perfect: string; supine: string }>> = {
  fero: { prefix: "", perfect: "tul", supine: "lāt" },
  affero: { prefix: "af", perfect: "attul", supine: "allāt" },
  antefero: { prefix: "ante", perfect: "antetul", supine: "antelāt" },
  aufero: { prefix: "au", perfect: "abstul", supine: "ablāt" },
  circumfero: { prefix: "circum", perfect: "circumtul", supine: "circumlāt" },
  confero: { prefix: "con", perfect: "contul", supine: "collāt" },
  defero: { prefix: "dē", perfect: "dētul", supine: "dēlāt" },
  differo: { prefix: "dif", perfect: "distul", supine: "dīlāt" },
  effero1: { prefix: "ef", perfect: "extul", supine: "ēlāt" },
  infero: { prefix: "in", perfect: "intul", supine: "illāt" },
  introfero: { prefix: "intro", perfect: "introtul", supine: "introlāt" },
  offero: { prefix: "of", perfect: "obtul", supine: "oblāt" },
  perfero: { prefix: "per", perfect: "pertul", supine: "perlāt" },
  praefero: { prefix: "prae", perfect: "praetul", supine: "praelāt" },
  profero: { prefix: "prō", perfect: "prōtul", supine: "prōlāt" },
  refero: { prefix: "re", perfect: "rettul", supine: "relāt" },
  suffero: { prefix: "suf", perfect: "sustul", supine: "sublāt" },
  transfero: { prefix: "trans", perfect: "transtul", supine: "trānslāt" },
};

function feroVerb(key: string): IrregularVerb | null {
  const compound = FERO_COMPOUNDS[key];
  if (!compound) return null;
  const { prefix, perfect, supine } = compound;
  const f = (suffixes: Forms) => suffixes.map((suffix) => prefix + suffix);
  const perfectForms = perfectSystem(perfect);
  const supineStem = supine;

  const table = build(
    [
      {
        group: "Indicative active",
        tenses: INDICATIVE,
        columns: [
          f(["ferō", "fers", "fert", "ferimus", "fertis", "ferunt"]),
          f(["ferēbam", "ferēbās", "ferēbat", "ferēbāmus", "ferēbātis", "ferēbant"]),
          f(["feram", "ferēs", "feret", "ferēmus", "ferētis", "ferent"]),
          perfectForms.perfect,
          perfectForms.pluperfect,
          perfectForms.futurePerfect,
        ],
      },
      {
        group: "Indicative passive",
        tenses: INDICATIVE,
        columns: [
          f(["feror", "ferris", "fertur", "ferimur", "feriminī", "feruntur"]),
          f(["ferēbar", "ferēbāris", "ferēbātur", "ferēbāmur", "ferēbāminī", "ferēbantur"]),
          f(["ferar", "ferēris", "ferētur", "ferēmur", "ferēminī", "ferentur"]),
          periphrastic(supineStem, SUM_PRESENT),
          periphrastic(supineStem, SUM_IMPERFECT),
          periphrastic(supineStem, SUM_FUTURE),
        ],
      },
      {
        group: "Subjunctive active",
        tenses: SUBJUNCTIVE,
        columns: [
          f(["feram", "ferās", "ferat", "ferāmus", "ferātis", "ferant"]),
          f(["ferrem", "ferrēs", "ferret", "ferrēmus", "ferrētis", "ferrent"]),
          perfectForms.perfectSubjunctive,
          perfectForms.pluperfectSubjunctive,
        ],
      },
      {
        group: "Subjunctive passive",
        tenses: SUBJUNCTIVE,
        columns: [
          f(["ferar", "ferāris", "ferātur", "ferāmur", "ferāminī", "ferantur"]),
          f(["ferrer", "ferrēris", "ferrētur", "ferrēmur", "ferrēminī", "ferrentur"]),
          periphrastic(supineStem, SUM_SUBJUNCTIVE),
          periphrastic(supineStem, SUM_IMPERFECT_SUBJUNCTIVE),
        ],
      },
    ],
    [
      { label: "Present infinitive", value: `${prefix}ferre` },
      { label: "Present passive infinitive", value: `${prefix}ferrī` },
      { label: "Perfect infinitive", value: `${perfect}isse` },
      { label: "Perfect passive infinitive", value: `${supineStem}us esse` },
      { label: "Future infinitive", value: `${supineStem}ūrus esse` },
      { label: "Present participle", value: `${prefix}ferēns, ${prefix}ferentis` },
      { label: "Perfect passive participle", value: `${supineStem}us, -a, -um` },
      { label: "Future participle", value: `${supineStem}ūrus, -a, -um` },
      { label: "Gerund", value: `${prefix}ferendī` },
      { label: "Gerundive", value: `${prefix}ferendus, -a, -um` },
    ],
    undefined,
    imperativeTable(`${prefix}fer`, `${prefix}ferte`),
  );
  return {
    principal: `${prefix}ferō, ${prefix}ferre, ${perfect}ī, ${supineStem}um`,
    table,
  };
}

// ---------------------------------------------------------------------------
// volo, nolo, malo

type ModalSpec = {
  principal: string;
  present: Forms;
  imperfect: Forms;
  future: Forms;
  perfectStem: string;
  subjunctive: Forms;
  imperfectSubjunctive: Forms;
  forms: Array<{ label: string; value: string }>;
  /** Present imperative singular and plural; volo and malo have none. */
  imperative?: readonly [string, string];
  note: string;
};

function modalVerb(spec: ModalSpec): IrregularVerb {
  const perfectForms = perfectSystem(spec.perfectStem);
  return {
    principal: spec.principal,
    table: build(
      active(
        [
          spec.present,
          spec.imperfect,
          spec.future,
          perfectForms.perfect,
          perfectForms.pluperfect,
          perfectForms.futurePerfect,
        ],
        [
          spec.subjunctive,
          spec.imperfectSubjunctive,
          perfectForms.perfectSubjunctive,
          perfectForms.pluperfectSubjunctive,
        ],
      ),
      spec.forms,
      spec.note,
      spec.imperative ? imperativeTable(...spec.imperative) : undefined,
    ),
  };
}

function volo(): IrregularVerb {
  return modalVerb({
    principal: "volō, velle, voluī",
    present: ["volō", "vīs", "vult", "volumus", "vultis", "volunt"],
    imperfect: append("volēb", ACTIVE_A),
    future: ["volam", "volēs", "volet", "volēmus", "volētis", "volent"],
    perfectStem: "volu",
    subjunctive: ["velim", "velīs", "velit", "velīmus", "velītis", "velint"],
    imperfectSubjunctive: ["vellem", "vellēs", "vellet", "vellēmus", "vellētis", "vellent"],
    forms: [
      { label: "Present infinitive", value: "velle" },
      { label: "Perfect infinitive", value: "voluisse" },
      { label: "Present participle", value: "volēns, volentis" },
    ],
    note: "Volo has no imperative and no passive. Its present is irregular (vīs, vult, vultis); velim and vellem take the place of the regular subjunctive.",
  });
}

function nolo(): IrregularVerb {
  return modalVerb({
    principal: "nōlō, nolle, nōluī",
    present: ["nōlō", "nōn vīs", "nōn vult", "nōlumus", "nōn vultis", "nōlunt"],
    imperfect: append("nōlēb", ACTIVE_A),
    future: ["nōlam", "nōlēs", "nōlet", "nōlēmus", "nōlētis", "nōlent"],
    perfectStem: "nōlu",
    subjunctive: ["nōlim", "nōlīs", "nōlit", "nōlīmus", "nōlītis", "nōlint"],
    imperfectSubjunctive: ["nollem", "nollēs", "nollet", "nollēmus", "nollētis", "nollent"],
    forms: [
      { label: "Present infinitive", value: "nolle" },
      { label: "Perfect infinitive", value: "nōluisse" },
      { label: "Present participle", value: "nōlēns, nōlentis" },
    ],
    imperative: ["nōlī", "nōlīte"],
    note: "Nolo is ne + volo. The imperative nōlī + infinitive forbids (nōlī timēre, “do not be afraid”); nōn vīs, nōn vult, nōn vultis are written as two words.",
  });
}

function malo(): IrregularVerb {
  return modalVerb({
    principal: "mālō, malle, māluī",
    present: ["mālō", "māvīs", "māvult", "mālumus", "māvultis", "mālunt"],
    imperfect: append("mālēb", ACTIVE_A),
    future: ["mālam", "mālēs", "mālet", "mālēmus", "mālētis", "mālent"],
    perfectStem: "mālu",
    subjunctive: ["mālim", "mālīs", "mālit", "mālīmus", "mālītis", "mālint"],
    imperfectSubjunctive: ["mallem", "mallēs", "mallet", "mallēmus", "mallētis", "mallent"],
    forms: [
      { label: "Present infinitive", value: "malle" },
      { label: "Perfect infinitive", value: "māluisse" },
    ],
    note: "Malo is magis + volo, “prefer”. It has no imperative, no passive, and no present participle.",
  });
}

// ---------------------------------------------------------------------------
// fio and the verbs in -fio

const FIO_NOTE =
  "Fio is the passive of facio (and of the -ficio and -facio compounds). Its present system is active in form; the perfect system is factus + sum.";

function fioTable(participle: string, base: string): ParadigmTable {
  const forms = (suffixes: Forms) => suffixes.map((suffix) => base + suffix);
  return build(
    active(
      [
        forms(["fīō", "fīs", "fit", "fīmus", "fītis", "fīunt"]),
        forms(["fīēbam", "fīēbās", "fīēbat", "fīēbāmus", "fīēbātis", "fīēbant"]),
        forms(["fīam", "fīēs", "fīet", "fīēmus", "fīētis", "fīent"]),
        periphrastic(participle, SUM_PRESENT),
        periphrastic(participle, SUM_IMPERFECT),
        periphrastic(participle, SUM_FUTURE),
      ],
      [
        forms(["fīam", "fīās", "fīat", "fīāmus", "fīātis", "fīant"]),
        forms(["fierem", "fierēs", "fieret", "fierēmus", "fierētis", "fierent"]),
        periphrastic(participle, SUM_SUBJUNCTIVE),
        periphrastic(participle, SUM_IMPERFECT_SUBJUNCTIVE),
      ],
    ),
    [
      { label: "Present infinitive", value: `${base}fierī` },
      { label: "Perfect infinitive", value: `${participle}us esse` },
      { label: "Future infinitive", value: `${participle}um īrī` },
      { label: "Perfect passive participle", value: `${participle}us, -a, -um` },
    ],
    FIO_NOTE,
    imperativeTable(`${base}fī`, `${base}fīte`),
  );
}

/** -fio verbs whose perfect participle is -fectus (the passives of -ficio verbs). */
const FIO_FECTUS = new Set(["confio", "defio", "effio", "interfio"]);

function fioVerb(lemma: string): IrregularVerb | null {
  if (lemma === "fio") {
    return { principal: "fīō, fierī, factus sum", table: fioTable("fact", "") };
  }
  if (!lemma.endsWith("fio")) return null;
  const base = lemma.slice(0, -3);
  if (FIO_FECTUS.has(lemma)) {
    // confio, confectus: the participle of conficio, with the stem vowel of -ficio.
    return {
      principal: `${base}fīō, ${base}fierī, ${base}fectus sum`,
      table: fioTable(`${base}fect`, base),
    };
  }
  if (!lemma.endsWith("efio")) return null;
  const stem = lemma.slice(0, -3);
  return {
    principal: `${stem}fīō, ${stem}fierī, ${stem}factus sum`,
    table: fioTable(`${stem}fact`, stem),
  };
}

// ---------------------------------------------------------------------------

/**
 * Irregular verbs are named by entry key: `eo1` is the verb "go", `eo2` an adverb;
 * `volo1` is "wish", `volo2` the regular first-conjugation "fly"; `sum2` is not a verb.
 * Verbs in -fio need the dictionary's own verb label, since several -fio entries are
 * bare cross-references ("v. calefacio") with no label at all.
 */
export function irregularVerb(key: string, options: { isVerb?: boolean } = {}): IrregularVerb | null {
  const lemma = lemmaFromKey(key);
  switch (key) {
    case "sum1":
      return sum();
    case "possum":
      return possum();
    case "volo1":
      return volo();
    case "nolo":
      return nolo();
    case "malo":
      return malo();
    case "fio":
      return fioVerb(lemma);
    default:
      break;
  }
  const compound = sumCompound(key) ?? eoVerb(key) ?? feroVerb(key);
  if (compound) return compound;
  if (options.isVerb && /efio$|^(?:confio|defio|effio|interfio)$/.test(lemma)) return fioVerb(lemma);
  return null;
}

/** Entry keys this module names directly (the -fio verbs are found by their ending instead). */
export const IRREGULAR_VERB_KEYS: readonly string[] = [
  "sum1",
  "possum",
  "volo1",
  "nolo",
  "malo",
  "fio",
  ...Object.keys(SUM_COMPOUNDS),
  ...Object.keys(EO_PREFIXES),
  ...Object.keys(FERO_COMPOUNDS),
];
