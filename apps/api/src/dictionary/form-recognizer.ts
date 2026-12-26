import { comparesInEnt } from "./adjective-degrees.ts";
import { backgroundBuild } from "./background-build.ts";
import { dictionaryDb } from "./db.ts";
import { foldLatin, lemmaFromKey } from "./latin.ts";
import { classifyPart } from "./paradigm.ts";

/**
 * Recognizes inflected forms of Lewis & Short headwords for the generate check.
 *
 * The word-page tables in paradigm.ts only show what the app can display with
 * confidence (first and second declension, three tenses of regular verbs).
 * Checking generated Latin needs the rest of the grammar: every declension,
 * the perfect system, passive and subjunctive, participles, comparison, and
 * the irregular verbs and pronouns. A stem and its ending are matched
 * separately here, so the test is "this ending on a stem this headword has",
 * not "this exact cell of a table".
 *
 * Dictionary headers are abbreviated ("dīco, xi, ctum, 3"; "mīles, ĭtis"), so a
 * fragment is joined to its headword every plausible way. That admits a few
 * stems no Roman used, and none that a made-up word would hit by design:
 * a false rejection blocks a correct sentence, a false acceptance does not.
 */

const N1 = 1 << 0;
const N2 = 1 << 1;
const N2N = 1 << 2;
const N3 = 1 << 3;
const N4 = 1 << 4;
const N5 = 1 << 5;
const A12 = 1 << 6;
const A3 = 1 << 7;
const V1 = 1 << 8;
const V2 = 1 << 9;
const V3 = 1 << 10;
const V3IO = 1 << 11;
const V4 = 1 << 12;
const VP = 1 << 13;
/** Syncopated perfect: amasti, amarunt, audisse. */
const VPS = 1 << 14;
const VS = 1 << 15;
const ALL = (1 << 16) - 1;
const VERB = V1 | V2 | V3 | V3IO | V4 | VP | VPS | VS;

const ACTIVE = ["m", "s", "t", "mus", "tis", "nt"];
const PASSIVE = ["r", "ris", "re", "tur", "mur", "mini", "ntur"];
const ADJ_12 = ["us", "a", "um", "i", "ae", "o", "am", "os", "as", "is", "orum", "arum", "e"];
const THIRD = ["is", "i", "em", "e", "es", "um", "ium", "ibus", "a", "ia", "im"];
const COMPARISON = [
  "ior",
  "ius",
  ...["is", "i", "em", "e", "es", "a", "um", "ibus"].map((ending) => `ior${ending}`),
  ...ADJ_12.map((ending) => `issim${ending}`),
];

function withEndings(base: string, endings: readonly string[]): string[] {
  return endings.map((ending) => base + ending);
}

/** One tense: the vowel plus every active and passive personal ending. */
function tense(vowel: string): string[] {
  return [...withEndings(vowel, ACTIVE), ...withEndings(vowel, PASSIVE)];
}

function participle(vowel: string): string[] {
  return [`${vowel}ns`, ...withEndings(`${vowel}nt`, THIRD)];
}

function gerundive(vowel: string): string[] {
  return withEndings(`${vowel}nd`, ADJ_12);
}

const ENDINGS: ReadonlyArray<[number, readonly string[]]> = [
  [N1, ["a", "ae", "am", "arum", "is", "as", "abus"]],
  [N2, ["us", "i", "o", "um", "e", "orum", "is", "os"]],
  [N2N, ["um", "i", "o", "orum", "is", "a"]],
  [N3, THIRD],
  [N4, ["us", "ui", "um", "u", "uum", "ibus", "ubus", "ua"]],
  [N5, ["es", "ei", "em", "e", "erum", "ebus"]],
  [A12, [...ADJ_12, ...COMPARISON]],
  [A3, [...THIRD, ...COMPARISON, "iter", "er"]],
  [
    V1,
    [
      ...["o", "as", "at", "amus", "atis", "ant", "or", "aris", "are", "atur", "amur", "amini", "antur"],
      ...tense("aba"),
      ...["abo", "abis", "abit", "abimus", "abitis", "abunt"],
      ...["abor", "aberis", "abere", "abitur", "abimur", "abimini", "abuntur"],
      ...tense("e"),
      ...tense("are"),
      ...["a", "ate", "ato", "atote", "anto", "ator", "antor", "ari"],
      ...participle("a"),
      ...gerundive("a"),
    ],
  ],
  [
    V2,
    [
      ...["eo", "es", "et", "emus", "etis", "ent", "eor", "eris", "ere", "etur", "emur", "emini", "entur"],
      ...tense("eba"),
      ...["ebo", "ebis", "ebit", "ebimus", "ebitis", "ebunt"],
      ...["ebor", "eberis", "ebere", "ebitur", "ebimur", "ebimini", "ebuntur"],
      ...tense("ea"),
      ...tense("ere"),
      ...["e", "ete", "eto", "etote", "ento", "etor", "entor", "eri"],
      ...participle("e"),
      ...gerundive("e"),
    ],
  ],
  [
    V3,
    [
      ...["o", "is", "it", "imus", "itis", "unt", "or", "eris", "ere", "itur", "imur", "imini", "untur"],
      ...tense("eba"),
      ...tense("a"),
      ...tense("e"),
      ...tense("ere"),
      ...["e", "ite", "ito", "itote", "unto", "itor", "untor", "i"],
      ...participle("e"),
      ...gerundive("e"),
      ...gerundive("u"),
    ],
  ],
  [
    V3IO,
    [
      ...["io", "is", "it", "imus", "itis", "iunt", "ior", "eris", "ere", "itur", "imur", "imini", "iuntur"],
      ...tense("ieba"),
      ...tense("ia"),
      ...tense("ie"),
      ...tense("ere"),
      ...["e", "ite", "ito", "itote", "iunto", "itor", "iuntor", "i"],
      ...participle("ie"),
      ...gerundive("ie"),
      ...gerundive("iu"),
    ],
  ],
  [
    V4,
    [
      ...["io", "is", "it", "imus", "itis", "iunt", "ior", "iris", "ire", "itur", "imur", "imini", "iuntur"],
      ...tense("ieba"),
      ...tense("ia"),
      ...tense("ie"),
      ...tense("ire"),
      ...["i", "ite", "ito", "itote", "iunto", "itor", "iuntor", "iri"],
      ...participle("ie"),
      ...gerundive("ie"),
      ...gerundive("iu"),
    ],
  ],
  [
    VP,
    [
      ...["i", "isti", "it", "imus", "istis", "erunt", "ere"],
      ...withEndings("era", ACTIVE),
      ...["ero", "eris", "erit", "erimus", "eritis", "erint"],
      ...withEndings("eri", ACTIVE),
      "isse",
      ...withEndings("isse", ACTIVE),
    ],
  ],
  [
    VPS,
    [
      ...["sti", "stis", "runt", "ro", "sse"],
      ...withEndings("ra", ACTIVE),
      ...withEndings("ri", ACTIVE),
      ...withEndings("sse", ACTIVE),
    ],
  ],
  [VS, [...ADJ_12, ...withEndings("ur", ADJ_12), "u"]],
];

const SUM = [
  ...["sum", "es", "est", "sumus", "estis", "sunt"],
  ...withEndings("era", ACTIVE),
  ...["ero", "eris", "erit", "erimus", "eritis", "erunt"],
  ...withEndings("si", ACTIVE),
  ...withEndings("esse", ACTIVE),
  ...["esse", "este", "esto", "estote", "sunto"],
];

const EO = [
  ...["eo", "is", "it", "imus", "itis", "eunt", "itur"],
  ...tense("iba"),
  ...["ibo", "ibis", "ibit", "ibimus", "ibitis", "ibunt", "ibitur"],
  ...tense("ea"),
  ...tense("ire"),
  ...["ire", "iri", "i", "ite", "ito", "iens"],
  ...withEndings("eunt", THIRD),
  ...withEndings("eund", ADJ_12),
];

/** Forms of fero that the third conjugation does not produce. */
const FERO = [...["fers", "fert", "fertis", "ferris", "fertur", "fer", "ferte", "ferre", "ferri"], ...tense("ferre")];

const FIO = [
  ...["fio", "fis", "fit", "fimus", "fitis", "fiunt", "fieri"],
  ...withEndings("fieba", ACTIVE),
  ...withEndings("fia", ACTIVE),
  ...withEndings("fie", ACTIVE),
  ...withEndings("fiere", ACTIVE),
];

const EO_PREFIXES = [
  "",
  ...["ab", "ad", "ante", "circum", "co", "ex", "in", "inter", "intro", "ob", "per"],
  ...["prae", "praeter", "prod", "red", "sub", "trans", "ven", "qu", "nequ"],
];

/** hic, ille, qui and the rest: too irregular to derive from a dictionary header. */
const CLOSED_CLASS = `
  ego mei mihi mi me nos nostri nostrum nobis mecum nobiscum
  tu tui tibi te vos vestri vestrum vobis tecum vobiscum
  sui sibi se sese secum
  hic haec hoc huius huic hunc hanc hac hi hae horum harum his hos has
  is ea id eius ei eum eam eo ii eae eorum earum eis iis eos eas
  idem eadem eiusdem eidem eundem eandem eodem iidem eaedem eorundem earundem eisdem iisdem eosdem easdem
  qui quae quod quis quid cuius cui quem quam quo qua quorum quarum quibus quos quas quocum quacum quibuscum
  aliquis aliqui aliqua aliquid aliquod alicuius alicui aliquem aliquam aliquo aliquae
  aliquorum aliquarum aliquibus aliquos aliquas
  quidam quaedam quiddam quoddam cuiusdam cuidam quendam quandam quodam quadam
  quorundam quarundam quibusdam quosdam quasdam
  quisque quaeque quidque quodque quicque cuiusque cuique quemque quamque quoque quaque
  quisquam quidquam quicquam cuiusquam cuiquam quemquam quoquam
  quicumque quaecumque quodcumque cuiuscumque cuicumque quemcumque quamcumque quocumque quacumque
  quorumcumque quibuscumque quoscumque quascumque quisquis quidquid quicquid
  quivis quaevis quidvis quodvis quilibet quaelibet quidlibet quodlibet
  uterque utraque utrumque utriusque utrique utroque utramque
  alius alia aliud alterius nemo neminis nemini neminem nemine nihil nil nihili nihilo nihilum
  duo duae duorum duarum duobus duabus duos duas tres tria trium tribus
  ambo ambae amborum ambarum ambobus ambabus ambos ambas milia millia milium milibus
  vis vim vi vires virium viribus bos bovis bovi bovem bove boves boum bobus bubus
  iuppiter iovis iovi iovem iove di dii dis diis deum
  domus domi domui domum domo domos domorum domuum domibus humi ruri loca deabus filiabus
  vasis vasi vase vasa vasorum iecoris iecori iecore iecora
  respublica reipublicae rempublicam republica
  plus pluris plures plura plurium pluribus
  melior melius peior peius maior maius minor minus prior prius
  dic duc fac fer noli nolite ave salve salvete vale valete cedo
  inquam inquis inquit inquimus inquiunt aio ais ait aiunt aiebat aiebant
  volo vis vult volumus vultis volunt velle nolo nolumus nolunt nolle
  malo mavis mavult malumus mavultis malunt malle
  fore
  quodsi ecquis ecquid ecquod ecquem ecquam ecqua ecquae ecquo huiusce hisce hosce hasce
  cuiuslibet cuilibet quemlibet quamlibet quolibet qualibet quisnam quidnam cuinam quemnam quonam
`;

/** Comparison that is not built on the positive: bonus, melior, optimus. */
const COMPARATIVE_STEMS = ["melior", "peior", "maior", "minor", "prior", "plur"];
const SUPERLATIVE_STEMS = [
  ...["optim", "pessim", "maxim", "minim", "plurim", "postrem", "extrem", "suprem"],
  ...["summ", "infim", "ultim", "proxim", "intim", "veterrim"],
];

/** These six double the l in the superlative: facillimus. */
const LIS_SUPERLATIVES = new Set(["facilis", "difficilis", "similis", "dissimilis", "gracilis", "humilis"]);

type Index = {
  forms: Set<string>;
  stems: Map<string, number>;
  endings: Map<string, number>;
  longestEnding: number;
  /** Spelling prefixes the dictionary files under another: coel- under cael-. */
  prefixes: Array<[string, string]>;
};

type EntryRow = {
  entry_key: string;
  part_of_speech: string | null;
  title_orthography: string | null;
  title_genitive: string | null;
  declension: number | null;
  notes: string | null;
  /** Opening of the first sense, where the header runs on when the notes end early. */
  continuation?: string;
};

type FormRow = { entry_key: string; orthography: string; genitive: string | null };

const recognizer = backgroundBuild(buildIndex);

/** Builds the recognizer ahead of time (at server start) so the first generate check does not. */
export function warmFormRecognizer(): Promise<void> {
  return recognizer.warm();
}

/** True when `token` is a dictionary headword or an inflected form of one. */
export function isRecognizedLatinForm(token: string): boolean {
  const word = fold(token);
  if (!word || !/^[a-z]+$/.test(word)) return false;
  // The dictionary has an article on every letter of the alphabet; only these are words.
  if (word.length === 1) return "aeio".includes(word);
  const index = recognizer.get();
  return spellings(index, word).some(
    (spelling) => matches(index, spelling, ALL) || matchesCompoundVerb(index, spelling),
  );
}

function matches(index: Index, word: string, types: number): boolean {
  if (types === ALL && index.forms.has(word)) return true;
  const shortest = Math.max(1, word.length - index.longestEnding);
  for (let cut = word.length - 1; cut >= shortest; cut -= 1) {
    const allowed = index.endings.get(word.slice(cut));
    if (allowed !== undefined && (allowed & types & (index.stems.get(word.slice(0, cut)) ?? 0)) !== 0) {
      return true;
    }
  }
  return false;
}

const PREVERBS = [
  ...["ab", "ad", "ante", "circum", "con", "de", "dis", "ex", "in", "inter", "ob", "per"],
  ...["post", "prae", "praeter", "pro", "re", "sub", "super", "trans"],
];

/**
 * A compound the dictionary has no article for (resisto, superemineo) still
 * inflects like its simple verb: resistit is re- on sistit.
 */
function matchesCompoundVerb(index: Index, word: string): boolean {
  return PREVERBS.some(
    (preverb) =>
      word.startsWith(preverb) && word.length >= preverb.length + 5 && matches(index, word.slice(preverb.length), VERB),
  );
}

const ASSIMILATIONS: ReadonlyArray<[string, string]> = [
  ...["adc:acc", "adf:aff", "adg:agg", "adl:all", "adn:ann", "adp:app", "adr:arr", "ads:ass", "adt:att"],
  ...["conl:coll", "conm:comm", "conp:comp", "conr:corr", "inl:ill", "inm:imm", "inp:imp", "inr:irr"],
  ...["obc:occ", "obf:off", "obp:opp", "subc:succ", "subf:suff", "subg:sugg", "subm:summ", "subp:supp"],
  ...["adsc:asc", "adsp:asp", "adst:ast", "adgn:agn", "adqu:acqu", "subr:surr", "coic:conic"],
  ...["exs:ex", "tempt:tent", "brach:bracch", "neglig:negleg", "obed:oboed"],
].map((pair) => pair.split(":") as [string, string]);

/**
 * A word spelled two ways, where the dictionary keeps one: adfero and affero,
 * umidus and humidus, cotidie and cottidie.
 */
function spellings(index: Index, word: string): string[] {
  const found = [word];
  for (const [from, to] of index.prefixes) {
    if (word.startsWith(from)) found.push(to + word.slice(from.length));
  }
  for (const [open, assimilated] of ASSIMILATIONS) {
    if (word.startsWith(open)) found.push(assimilated + word.slice(open.length));
    else if (word.startsWith(assimilated)) found.push(open + word.slice(assimilated.length));
  }
  if (word.startsWith("h")) found.push(word.slice(1));
  else if (/^[aeiou]/.test(word)) found.push(`h${word}`);
  if (word.startsWith("cotidi")) found.push(`cott${word.slice(3)}`);
  // totiens and toties, quinquiens and quinquies.
  if (word.endsWith("ies")) found.push(`${word.slice(0, -2)}ens`);
  if (word.endsWith("iens")) found.push(`${word.slice(0, -3)}es`);
  // satisfacio is filed under satis.
  if (word.startsWith("satis") && word.length > 8) found.push(word.slice(5));
  return found;
}

function fold(text: string): string {
  return foldLatin(text).replace(/-/g, "");
}

function* buildIndex(): Generator<void, Index, void> {
  const index: Index = { forms: new Set(), stems: new Map(), endings: new Map(), longestEnding: 0, prefixes: [] };
  for (const [type, endings] of ENDINGS) {
    for (const ending of endings) {
      index.endings.set(ending, (index.endings.get(ending) ?? 0) | type);
      index.longestEnding = Math.max(index.longestEnding, ending.length);
    }
  }

  addClosedClass(index);

  const entryRows = dictionaryDb
    .prepare(
      `SELECT entry_key, part_of_speech, title_orthography, title_genitive, declension,
              substr(main_notes, 1, 400) AS notes
       FROM entries`,
    )
    .iterate() as Iterable<EntryRow>;
  const entries: EntryRow[] = [];
  for (const entry of entryRows) {
    entries.push(entry);
    yield;
  }
  const firstSenses = dictionaryDb
    .prepare("SELECT entry_key, substr(sense_text, 1, 200) AS text FROM senses WHERE depth = 0 AND ordinal = 1")
    .iterate() as Iterable<{ entry_key: string; text: string | null }>;
  const continuations = new Map<string, string>();
  for (const sense of firstSenses) {
    continuations.set(sense.entry_key, sense.text ?? "");
    yield;
  }
  const byLemma = new Map<string, EntryRow[]>();
  for (const entry of entries) {
    entry.continuation = continuations.get(entry.entry_key);
    addEntry(index, entry);
    const lemma = lemmaFromKey(entry.entry_key);
    byLemma.set(lemma, [...(byLemma.get(lemma) ?? []), entry]);
    yield;
  }
  for (const entry of entries) {
    if (entry.part_of_speech?.trim()) continue;
    addCrossReferenceSpellings(index, entry.notes ?? "");
    const target = crossReference(entry.notes);
    const spelling = lemmaFromKey(entry.entry_key);
    if (!target || target === spelling || !/^[a-z]+$/.test(spelling)) continue;
    for (const referenced of byLemma.get(target) ?? []) addEntry(index, referenced, spelling);
    yield;
  }

  const alternateTitles = dictionaryDb
    .prepare(
      `SELECT o.entry_key, o.form_text AS orthography, g.form_text AS genitive
       FROM entry_forms o
       LEFT JOIN entry_forms g
         ON g.entry_key = o.entry_key AND g.ordinal = o.ordinal AND g.form_kind = 'genitive'
       WHERE o.form_kind = 'orthography'`,
    )
    .iterate() as Iterable<FormRow>;
  for (const row of alternateTitles) {
    const title = row.orthography.trim();
    // "adf-" on affinitas is a spelling prefix; "-us" and "adc." are abbreviations, not words.
    if (/^[\p{L}\p{M}]+-$/u.test(title)) addPrefix(index, fold(title), lemmaFromKey(row.entry_key));
    else if (!/^-|[-.]$/.test(title)) addSubHeadword(index, title, row.genitive, "unknown");
    yield;
  }

  const senses = dictionaryDb
    .prepare("SELECT sense_text AS text FROM senses WHERE sense_text IS NOT NULL")
    .iterate() as Iterable<{ text: string }>;
  for (const sense of senses) {
    for (const match of sense.text.matchAll(SUB_HEADWORD)) {
      addSubHeadword(index, match[1], match[2], match[3] === "adj" ? "adjective" : "noun");
    }
    for (const match of sense.text.matchAll(SUB_ADVERB)) addSubHeadword(index, match[1], null, "noun");
    yield;
  }

  return index;
}

/**
 * Words defined inside another entry's article, which have no row of their own:
 * "Rōmānus, a, um, adj." under Roma, "Hispānĭa, ae, f." under Hispani.
 */
const SUB_HEADWORD =
  /(?:^|Hence,? |[Ss]ubst\.: |\u2014 ?)([\p{L}\p{M}-]{3,30})(?: \([^)]{0,60}\))?, ((?:[\p{Ll}\p{M}]{1,10})(?:, [\p{Ll}\p{M}]{1,8}){0,2}), (adj|m|f|n|comm|subst|dim)\./gu;
const SUB_ADVERB = /Adv\.: ([\p{L}\p{M}-]{3,30})[,;]/gu;

function addSubHeadword(
  index: Index,
  orthography: string,
  genitive: string | null,
  kind: "noun" | "adjective" | "unknown",
): void {
  const word = fold(orthography);
  if (!/^[a-z]+$/.test(word)) return;
  index.forms.add(word);
  if (genitive !== null || kind === "unknown") addNominal(index, word, genitiveFragments(genitive), null, kind);
}

function addStem(index: Index, stem: string, type: number): void {
  if (!stem || !/^[a-z]+$/.test(stem)) return;
  // One letter is a stem only for a verb or res (do, das; rem): never for another noun or an adjective.
  if (stem.length === 1 && (type & (VERB | N5)) === 0) return;
  index.stems.set(stem, (index.stems.get(stem) ?? 0) | type);
}

function addClosedClass(index: Index): void {
  for (const word of CLOSED_CLASS.split(/\s+/)) {
    if (word) index.forms.add(word);
  }
  for (const form of SUM) index.forms.add(form);
  addStem(index, "fu", VP);
  addStem(index, "futur", A12);
  for (const form of withEndings("fore", ACTIVE)) index.forms.add(form);

  for (const prefix of EO_PREFIXES) addEoCompound(index, prefix);

  for (const form of FERO) index.forms.add(form);
  for (const form of FIO) index.forms.add(form);

  for (const [stem, subjunctive] of [
    ["vol", "vel"],
    ["nol", "nol"],
    ["mal", "mal"],
  ]) {
    addStem(index, stem, V3);
    addStem(index, `${stem}u`, VP);
    for (const form of withEndings(`${subjunctive}i`, ACTIVE)) index.forms.add(form);
    for (const form of withEndings(`${subjunctive}le`, ACTIVE)) index.forms.add(form);
  }

  for (const stem of ["ill", "ist", "ips"]) {
    addStem(index, stem, A12);
    for (const ending of ["e", "ud", "ius"]) index.forms.add(stem + ending);
  }
  for (const stem of COMPARATIVE_STEMS) addStem(index, stem, N3);
  for (const stem of SUPERLATIVE_STEMS) addStem(index, stem, A12);
}

/**
 * `spelling` is set for a cross-reference ("fēnus, v. faenus"): the other
 * spelling takes the inflection of the entry it points to.
 */
function addEntry(index: Index, entry: EntryRow, spelling?: string): void {
  const lemma = lemmaFromKey(entry.entry_key);
  if (!lemma || !/^[a-z]+$/.test(lemma)) return;
  const header = readHeader(entry.notes, lemma, entry.continuation);

  const orthography = fold(entry.title_orthography ?? "");
  const words = spelling
    ? [spelling]
    : [...new Set([lemma, /^[a-z]+$/.test(orthography) ? orthography : lemma, ...header.names])];
  for (const word of words) index.forms.add(word);

  const partOfSpeech = entry.part_of_speech ?? "";
  const wordClass = classifyPart(partOfSpeech);

  const sumPrefix = /^(ab|ad|con|de|in|inter|ob|pos|post|prae|praeter|pro|sub|super)sum$/.exec(lemma);
  if (sumPrefix) {
    addSumCompound(index, sumPrefix[1]);
    return;
  }
  if (wordClass === "verb" || /v\. (?:a|n|dep|freq|inch|impers)/.test(partOfSpeech)) {
    for (const word of words) addVerb(index, word, header.parts);
    return;
  }
  for (const word of words) {
    if (word.endsWith("fio")) addVerb(index, word, header.parts);
    // A verb filed under another label: "sisto, stĭti" is listed as a participle.
    else if (/(?:o|or)$/.test(word) && hasPrincipalParts(word, header.parts)) addVerb(index, word, header.parts);
  }

  const fragments = [
    ...genitiveFragments(entry.title_genitive),
    ...genitiveFragments(header.parts.slice(0, 3).join(", ")),
  ];
  const kind =
    wordClass === "noun"
      ? "noun"
      : wordClass === "adjective" || /^(?:participle|P\. a\.|numeral|pronoun)/.test(partOfSpeech)
        ? "adjective"
        : "unknown";
  for (const word of words) addNominal(index, word, fragments, entry.declension, kind);
}

/**
 * Cross-references that cover a family of words: "coelebs, coelĭbātus, etc., v. cael-."
 * and "autumnālis, -nesco, -nus, v. auctumnalis, etc." Each gives a spelling prefix
 * and the prefix the dictionary uses instead. The listed words are accepted as they stand.
 */
function addCrossReferenceSpellings(index: Index, notes: string): void {
  const match = /^(.{2,160}?),? v\. (?:under )?(?:\d\. )?([\p{L}\p{M}]+)(-)?/u.exec(notes);
  if (!match) return;
  const names = match[1].split(/,|\s+(?:and|or)\s+|\.\s/).map((name) => name.trim());
  const listed = names.map(fold).filter((name) => /^[a-z]{3,}$/.test(name) && name !== "etc");
  const family = match[3] === "-" || /\betc\./.test(notes);
  if (!listed.length || listed.length > 8) return;
  if (listed.length > 1 || family) {
    // Only spellings of the headword: "prōquam, and, separate, prō quam" lists English too.
    for (const name of names) {
      const word = fold(name);
      if (!/^-|-$/.test(name) && /^[a-z]{3,}$/.test(word) && word.startsWith(listed[0].slice(0, 2))) {
        index.forms.add(word);
      }
    }
  }
  if (!family) return;

  const from = listed[0];
  const to = fold(match[2]);
  if (match[3] === "-") {
    addPrefix(index, to, from, true);
    return;
  }
  let shared = 0;
  while (shared < from.length - 4 && shared < to.length - 3 && from.at(-1 - shared) === to.at(-1 - shared)) {
    shared += 1;
  }
  const prefix: [string, string] = [from.slice(0, from.length - shared), to.slice(0, to.length - shared)];
  if (shared >= 2 && prefix[0] !== prefix[1] && prefix[0][0] === prefix[1][0]) index.prefixes.push(prefix);
}

/**
 * Pair `prefix` with the opening of `word` that ends on the same letter:
 * ballist- and balista give balist, asp- and abspello give absp.
 * `reversed` is set when the word is the spelling to rewrite, not the one the dictionary keeps.
 */
function addPrefix(index: Index, prefix: string, word: string, reversed = false): void {
  if (prefix.length < 2 || prefix[0] !== word[0]) return;
  for (const length of [prefix.length, prefix.length - 1, prefix.length + 1, prefix.length + 2]) {
    if (length < 2 || length > word.length || word[length - 1] !== prefix[prefix.length - 1]) continue;
    const opening = word.slice(0, length);
    if (opening === prefix) return;
    const pair: [string, string] = reversed ? [opening, prefix] : [prefix, opening];
    if (!index.prefixes.some(([from, to]) => from === pair[0] && to === pair[1])) index.prefixes.push(pair);
    return;
  }
}

/** "fēnus, v. faenus." and "nabun, v. 1. nabis." name the entry that holds the article. */
function crossReference(notes: string | null): string | null {
  const match = /^[^,;(]+,[^;(]{0,30}?\bv\. (?:\d\. )?([\p{L}\p{M}-]+)/u.exec(notes ?? "");
  return match ? fold(match[1]) : null;
}

/**
 * The headword spellings and the comma-separated parts after them, with
 * parentheses dropped: "dīco, xi, ctum, 3 (praes. DEICO …)" gives ["xi", "ctum", "3"].
 * Entries with a title field omit the headword and open with the comma.
 * Stops at the first part that is not a short word, where the prose begins.
 */
function readHeader(notes: string | null, lemma: string, continuation?: string): { names: string[]; parts: string[] } {
  let text = notes ?? "";
  for (let previous = ""; previous !== text;) {
    previous = text;
    text = text.replace(/\([^()]*\)|\[[^[\]]*\]/g, " ");
  }
  text = text.split(/[([;]/)[0] ?? "";
  const header = parseHeader(text, lemma);
  // "ā-verto (arch. -vorto …)" stops at the parenthesis; the first sense goes on "ti, sum, 3, v. a."
  if (header && header.parts.length === 0 && continuation && /^[\p{Ll}\p{M}]/u.test(continuation)) {
    return parseHeader(`${text.replace(/[\s,.]+$/, "")}, ${continuation.split(/[([;]/)[0] ?? ""}`, lemma) ?? header;
  }
  return header ?? { names: [], parts: [] };
}

const GENITIVE_SHAPE = /(?:is|ae|i|us|ei|orum|arum|ium)$/;

function parseHeader(text: string, lemma: string): { names: string[]; parts: string[] } | null {
  const pieces = text
    .replace(/:/g, ",")
    .split(",")
    .map((piece) => piece.trim());
  const names = (pieces[0] ?? "")
    .split(/\s+(?:or|and)\s+/)
    .map((name) => fold(name).replace(/\s+/g, ""))
    .filter((name) => /^[a-z]+$/.test(name));
  if (pieces[0] !== "" && names[0] !== lemma) return null;

  const parts: string[] = [];
  for (const raw of pieces.slice(1, 7)) {
    const piece = raw.replace(/^(?:and|or)\s+/, "");
    if (!piece) continue;
    if (!/^[\p{L}\p{M}-]+(?: (?:or|and|sum|est) ?[\p{L}\p{M}-]*)*$/u.test(piece)) {
      // "essus 3" and "3 (inf. …)" carry the conjugation; "ōnis.  1. suspicio" ends the header on a genitive.
      const numbered = /^(?:([\p{L}\p{M}-]+) )?([1-4])(?![\p{L}\d])/u.exec(piece);
      const closing = /^([\p{L}\p{M}-]{2,12})\.(?:\s|$)/u.exec(piece);
      if (numbered) {
        if (numbered[1]) parts.push(numbered[1]);
        parts.push(numbered[2]);
      } else if (closing && GENITIVE_SHAPE.test(fold(closing[1]))) {
        parts.push(closing[1]);
      }
      break;
    }
    parts.push(piece);
  }
  return { names, parts };
}

function alternatives(part: string): string[] {
  return part
    .split(/\s+(?:or|and)\s+/)
    .map((piece) => piece.replace(/\s+(?:sum|est)$/, "").trim())
    .filter((piece) => /^[\p{L}\p{M}-]+$/u.test(piece) && piece.length <= 18);
}

function hasPrincipalParts(lemma: string, header: readonly string[]): boolean {
  if (header.some((part) => /^[1-4]$/.test(part))) return true;
  const deponent = lemma.endsWith("or");
  return header
    .flatMap(alternatives)
    .map(fold)
    .some(
      (part) => part.length > 2 && (deponent ? /(?:[ai]tus|sus|[aei]ri)$/.test(part) : /(?:i|[aei]re)$/.test(part)),
    );
}

function addVerb(index: Index, lemma: string, header: readonly string[]): void {
  // memini, odi, coepi have only the perfect system.
  if (lemma.endsWith("i") && lemma.length > 2) {
    addPerfectStem(index, lemma.slice(0, -1));
    for (const part of header.flatMap(alternatives).map(fold)) {
      if (part.endsWith("um")) addStem(index, part.slice(0, -2), VS);
    }
    return;
  }
  // licet, oportet, pluit are listed in the third person.
  const impersonal = /^(.+)(et|it)$/.exec(lemma);
  if (impersonal && !lemma.endsWith("o")) {
    addStem(index, impersonal[1], impersonal[2] === "et" ? V2 : V3);
    if (impersonal[2] === "et") addPerfectStem(index, `${impersonal[1]}u`);
    addFragments(index, lemma, impersonal[1], header, false);
    return;
  }
  const deponent = lemma.endsWith("or");
  if (!deponent && !lemma.endsWith("o")) return;

  const base = lemma.slice(0, deponent ? -2 : -1);
  if (base.endsWith("fer")) {
    for (const form of FERO) index.forms.add(base.slice(0, -3) + form);
    addPerfectStem(index, `${base.slice(0, -3)}tul`);
    addStem(index, `${base.slice(0, -3)}lat`, VS);
  }
  // educ, addic: the short imperatives of duco and dico carry over to their compounds.
  if (/d[iu]c$/.test(base) && !deponent) index.forms.add(base);
  if (base.endsWith("fi") && !deponent) {
    for (const form of FIO) index.forms.add(base.slice(0, -2) + form);
  }

  let conjugation = 0;
  for (const part of header) {
    if (/^[1-4]$/.test(part)) conjugation = Number(part);
  }
  if (!conjugation) conjugation = conjugationFromInfinitive(header, deponent);
  // The second conjugation is always -eo and the fourth always -io; a header
  // that says otherwise (clāresco, clārui, 2) is not trusted.
  if ((conjugation === 2 && !base.endsWith("e")) || (conjugation === 4 && !base.endsWith("i"))) conjugation = 0;
  if (conjugation === 3 && base.endsWith("e")) conjugation = 0;

  // redeo, ii, itum, ire: a compound of eo.
  const parts = header.flatMap(alternatives).map(fold);
  if (base.endsWith("e") && !deponent && (conjugation === 4 || parts.includes("ii") || parts.includes("ire"))) {
    addEoCompound(index, base.slice(0, -1));
    return;
  }

  const short = /[ei]$/.test(base) ? base.slice(0, -1) : base;
  if (conjugation === 1) {
    addStem(index, base, V1);
  } else if (conjugation === 2) {
    addStem(index, base.endsWith("e") ? short : base, V2);
  } else if (conjugation === 3) {
    addStem(index, base.endsWith("i") ? short : base, base.endsWith("i") ? V3IO : V3);
  } else if (conjugation === 4) {
    addStem(index, base.endsWith("i") ? short : base, V4);
  } else if (base.endsWith("e")) {
    addStem(index, short, V2);
    addStem(index, base, V1);
  } else if (base.endsWith("i")) {
    addStem(index, short, V3IO | V4);
    addStem(index, base, V1);
  } else {
    addStem(index, base, V1 | V3);
  }

  const found = addFragments(index, lemma, base, header, deponent);
  const regular = conjugation === 1 || (conjugation === 0 && !/[ei]$/.test(base));
  if (regular) {
    if (!deponent) addPerfectStem(index, `${base}av`);
    addStem(index, `${base}at`, VS);
  } else if (conjugation === 4 || conjugation === 2) {
    if (!found.perfect && !deponent) addPerfectStem(index, conjugation === 4 ? `${short}iv` : `${short}u`);
    if (!found.supine) addStem(index, `${short}it`, VS);
  }
}

function conjugationFromInfinitive(header: readonly string[], deponent: boolean): number {
  for (const raw of header.flatMap(alternatives)) {
    const marked = raw.normalize("NFD").toLowerCase();
    const plain = fold(raw);
    if (deponent) {
      if (plain.endsWith("ari")) return 1;
      if (plain.endsWith("eri")) return 2;
      if (plain.endsWith("iri")) return 4;
      if (plain.endsWith("i") && !plain.endsWith("us")) return 3;
      continue;
    }
    if (plain.endsWith("are")) return 1;
    if (plain.endsWith("ire")) return 4;
    if (/e\u0304re$/.test(marked)) return 2;
    if (/e\u0306re$/.test(marked)) return 3;
  }
  return 0;
}

function addPerfectStem(index: Index, stem: string): void {
  addStem(index, stem, VP);
  if (/[aeio]v$/.test(stem)) addStem(index, stem.slice(0, -1), VPS);
  if (stem.endsWith("iv")) addStem(index, stem.slice(0, -1), VP);
}

/** Perfect and supine stems from the principal parts in the header. */
function addFragments(
  index: Index,
  lemma: string,
  base: string,
  header: readonly string[],
  deponent: boolean,
): { perfect: boolean; supine: boolean } {
  const found = { perfect: false, supine: false };
  for (const part of header.flatMap(alternatives).map(fold)) {
    if (part.length < 2 || /^[1-4]$/.test(part)) continue;
    const participleEnding = /(?:um|us|urus)$/.exec(part);
    if (participleEnding) {
      for (const full of joinVerbFragment(lemma, base, part)) {
        addStem(index, full.slice(0, -participleEnding[0].length), VS);
      }
      found.supine = true;
    } else if (part.endsWith("i") && !deponent) {
      for (const full of joinVerbFragment(lemma, base, part)) addPerfectStem(index, full.slice(0, -1));
      found.perfect = true;
    }
  }
  return found;
}

function addEoCompound(index: Index, prefix: string): void {
  for (const form of EO) index.forms.add(prefix + form);
  addStem(index, `${prefix}i`, VP | VPS);
  addStem(index, `${prefix}iv`, VP);
  addStem(index, `${prefix}it`, VS);
}

function addSumCompound(index: Index, prefix: string): void {
  // possum: pot- before a vowel, pos- before s. prosum: prod- before a vowel.
  const beforeVowel = prefix === "pos" ? "pot" : prefix === "pro" ? "prod" : prefix;
  for (const form of SUM) {
    index.forms.add((/^[aeiou]/.test(form) ? beforeVowel : prefix) + form);
  }
  if (prefix === "pos") {
    addPerfectStem(index, "potu");
    index.forms.add("posse");
    for (const form of withEndings("posse", ACTIVE)) index.forms.add(form);
    return;
  }
  addPerfectStem(index, `${prefix === "ab" ? "a" : prefix}fu`);
  addStem(index, `${prefix === "ab" ? "a" : prefix}futur`, A12);
  index.forms.add(`${prefix === "ab" ? "a" : prefix}fore`);
}

const VOWEL = /[aeiouy]/;

/** Strip up to `count` trailing consonants, counting qu as one. */
function dropConsonants(stem: string, count: number): string {
  let rest = stem;
  for (let dropped = 0; dropped < count; dropped += 1) {
    if (rest.endsWith("qu")) rest = rest.slice(0, -2);
    else if (rest && !VOWEL.test(rest[rest.length - 1])) rest = rest.slice(0, -1);
    else break;
  }
  return rest;
}

/**
 * Every way an abbreviated principal part can sit on its verb.
 * "xi" on dico: dixi. "cessi" on discedo: discessi. "egi" on allego: allegi.
 */
function joinVerbFragment(lemma: string, base: string, fragment: string): string[] {
  const joined = new Set<string>();
  if (fragment[0] === lemma[0] && fragment.length >= 3) joined.add(fragment);

  if (VOWEL.test(fragment[0])) {
    joined.add(base + fragment);
    if (/[ei]$/.test(base)) joined.add(base.slice(0, -1) + fragment);
    joined.add(dropConsonants(base, 1) + fragment);
    for (let at = 1; at < base.length; at += 1) {
      if (VOWEL.test(base[at])) joined.add(base.slice(0, at) + fragment);
    }
    if (VOWEL.test(base[0])) joined.add(fragment);
    return [...joined];
  }

  for (let at = 1; at < lemma.length; at += 1) {
    if (lemma[at] === fragment[0]) joined.add(lemma.slice(0, at) + fragment);
  }
  const stem = /[ei]$/.test(base) ? base.slice(0, -1) : base;
  for (const count of [0, 1, 2]) joined.add(dropConsonants(stem, count) + fragment);
  return [...joined];
}

/**
 * Full genitives for an abbreviated one: "ĭtis" on miles is militis,
 * "tris" on mater is matris, "tis" on mons is montis.
 */
function joinGenitive(nominative: string, fragment: string): string[] {
  const joined = new Set<string>();
  const full =
    fragment.length >= nominative.length - 1 &&
    fragment[0] === nominative[0] &&
    (fragment[1] === nominative[1] || nominative.length <= 3);
  if (full) joined.add(fragment);

  if (VOWEL.test(fragment[0])) {
    // consul, is adds the ending; civis, is and miles, itis replace the last syllable.
    if (fragment === "is" && /[lnr]$/.test(nominative)) joined.add(nominative + fragment);
    // coniunx, iugis and aries, ietis repeat two letters of the nominative.
    const overlap = nominative.lastIndexOf(fragment.slice(0, 2));
    if (overlap > 0 && fragment.length > 2) joined.add(nominative.slice(0, overlap) + fragment);
    for (let at = nominative.length - 1; at >= 0; at -= 1) {
      if (VOWEL.test(nominative[at])) {
        joined.add(nominative.slice(0, at) + fragment);
        break;
      }
    }
    return [...joined];
  }

  // consors, sortis lines up on "sor", not on the final s.
  let best = -1;
  let bestShared = 0;
  for (let at = 1; at < nominative.length; at += 1) {
    let shared = 0;
    while (shared < fragment.length && nominative[at + shared] === fragment[shared]) shared += 1;
    if (shared > 0 && shared >= bestShared) {
      best = at;
      bestShared = shared;
    }
  }
  if (best > 0) joined.add(nominative.slice(0, best) + fragment);
  else if (/[sx]$/.test(nominative)) joined.add(nominative.slice(0, -1) + fragment);
  return [...joined];
}

function genitiveFragments(genitive: string | null): string[] {
  return (genitive ?? "")
    .split(/,|\s+(?:and|or)\s+/)
    .map((fragment) => fold(fragment.trim()))
    .filter((fragment) => /^[a-z]+$/.test(fragment) && fragment.length <= 14);
}

function addNominal(
  index: Index,
  word: string,
  fragments: readonly string[],
  declension: number | null,
  kind: "noun" | "adjective" | "unknown",
): void {
  // niger, gra, grum is filed as a noun: an -um neuter settles it.
  const adjectival = kind !== "noun" || fragments.some((fragment) => fragment.endsWith("um") && fragment.length > 2);
  if (adjectival && addAdjective(index, word, fragments)) return;

  // dētĕrĭor, ius: a comparative listed on its own.
  if (kind !== "noun" && word.endsWith("ior")) {
    addStem(index, word, N3);
    index.forms.add(`${word.slice(0, -2)}us`);
    return;
  }

  let found = false;
  const add = (stem: string, type: number) => {
    addStem(index, stem, type);
    found = true;
  };
  const third = kind === "noun" ? N3 : A3;

  for (const fragment of fragments) {
    if (fragment === "ae" && /(?:a|e|es|as)$/.test(word)) {
      add(word.replace(/(?:es|as|a|e)$/, ""), N1);
    } else if (fragment === "arum" && word.endsWith("ae")) {
      add(word.slice(0, -2), N1);
    } else if (fragment === "orum" && /[ia]$/.test(word)) {
      add(word.slice(0, -1), word.endsWith("i") ? N2 : N2N);
    } else if (fragment === "us" && /us?$/.test(word)) {
      add(word.replace(/us?$/, ""), N4);
    } else if (fragment.endsWith("ei") && word.endsWith("es")) {
      add(word.slice(0, -2), N5);
    } else if (fragment.endsWith("i") && /(?:us|os|um|on|[ei]r)$/.test(word)) {
      addSecondDeclension(index, word, fragment);
      found = true;
    } else if (fragment.endsWith("is")) {
      for (const full of joinGenitive(word, fragment)) add(full.slice(0, -2), third);
    } else if (/^i?um$/.test(fragment) && /(?:es|a)$/.test(word)) {
      // Plural only: moenia, ium; Alpes, ium.
      add(word.replace(/(?:es|ia|a)$/, ""), third);
    }
  }

  // The title fields are sometimes empty or wrong (via is filed as third): fall back on the ending.
  if (!found && declension === 2) addSecondDeclension(index, word, "i");
  if (!found && declension === 4 && /us?$/.test(word)) addStem(index, word.replace(/us?$/, ""), N4);
  if (!found && declension === 5 && word.endsWith("es")) addStem(index, word.slice(0, -2), N5);
  if (kind === "noun" || !found) {
    if (word.endsWith("a")) addStem(index, word.slice(0, -1), N1);
    // durities beside duritia, materies beside materia.
    if (word.endsWith("ies")) addStem(index, word.slice(0, -2), N5);
  }
  if (found) return;
  if (kind !== "noun") addAdjectiveByShape(index, word);
  else if (word.endsWith("us")) addStem(index, word.slice(0, -2), N2);
  else if (word.endsWith("um")) addStem(index, word.slice(0, -2), N2N);
}

function addSecondDeclension(index: Index, word: string, genitive: string): void {
  if (word.endsWith("us") || word.endsWith("os")) {
    addStem(index, word.slice(0, -2), N2);
    // fili, Vergili: vocative and contracted genitive of nouns in -ius.
    if (word.endsWith("ius")) index.forms.add(word.slice(0, -2));
  } else if (word.endsWith("um") || word.endsWith("on")) {
    addStem(index, word.slice(0, -2), N2N);
  } else if (/[ei]r$/.test(word)) {
    // puer, ĕri keeps the e; ager, gri drops it.
    const full = genitive.length > 1 ? joinGenitive(word, genitive) : [];
    for (const form of full.length ? full : [`${word}i`]) addStem(index, form.slice(0, -1), N2);
  }
}

/** bonus, a, um / pulcher, chra, chrum / fortis, e / acer, cris, cre. */
function addAdjective(index: Index, word: string, fragments: readonly string[]): boolean {
  const feminine = fragments.find((fragment) => /(?:a|ae)$/.test(fragment));
  const neuter = fragments.some((fragment) => /(?:um|on)$/.test(fragment) || fragment === "a");
  if (feminine && (neuter || fragments.length === 1) && /(?:us|[eu]r|i|os)$/.test(word)) {
    addFirstSecondAdjective(index, word, feminine);
    return true;
  }
  if (fragments.some((fragment) => fragment.endsWith("e")) && /(?:is|er)$/.test(word)) {
    if (word.endsWith("is")) addThirdAdjective(index, word, word.slice(0, -2));
    for (const fragment of fragments.filter((piece) => piece.endsWith("is"))) {
      for (const full of joinGenitive(word, fragment)) addThirdAdjective(index, word, full.slice(0, -2));
    }
    if (word.endsWith("er")) {
      addThirdAdjective(index, word, word);
      addThirdAdjective(index, word, `${word.slice(0, -2)}r`);
    }
    return true;
  }
  return false;
}

function addFirstSecondAdjective(index: Index, word: string, feminine: string): void {
  if (word.endsWith("us") || word.endsWith("os")) {
    addStem(index, word.slice(0, -2), A12);
    addEntDegrees(index, word);
  } else if (/[eu]r$/.test(word)) {
    // The feminine shows whether the e stays (libera, pulchra); dexter has both.
    for (const form of joinGenitive(word, feminine)) addStem(index, form.replace(/ae?$/, ""), A12);
    addStem(index, word, A12);
    addStem(index, `${word.slice(0, -2)}r`, A12);
    addStem(index, `${word}rim`, A12);
  } else if (word.endsWith("i")) {
    addStem(index, word.slice(0, -1), A12);
  }
}

/** magnificus: magnificentior, magnificentius, magnificentissimus. */
function addEntDegrees(index: Index, word: string): void {
  if (!comparesInEnt(word)) return;
  const stem = `${word.slice(0, -2)}ent`;
  addStem(index, `${stem}ior`, N3);
  for (const ending of ["ior", "ius"]) index.forms.add(stem + ending);
  addStem(index, `${stem}issim`, A12);
}

function addThirdAdjective(index: Index, word: string, stem: string): void {
  addStem(index, stem, A3);
  if (word.endsWith("er")) addStem(index, `${word}rim`, A12);
  if (LIS_SUPERLATIVES.has(word)) addStem(index, `${word.slice(0, -2)}lim`, A12);
}

function addAdjectiveByShape(index: Index, word: string): void {
  if (word.length < 5) return;
  if (word.endsWith("us")) {
    addStem(index, word.slice(0, -2), A12);
    addEntDegrees(index, word);
  } else if (word.endsWith("is")) addThirdAdjective(index, word, word.slice(0, -2));
  else if (word.endsWith("ns")) addStem(index, `${word.slice(0, -1)}t`, A3);
  else if (/[aio]x$/.test(word)) addStem(index, `${word.slice(0, -1)}c`, A3);
}
