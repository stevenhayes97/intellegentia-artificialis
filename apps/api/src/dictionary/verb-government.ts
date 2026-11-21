import { DEFAULT_LATIN_LETTERFORM, formatLatin, type LatinLetterform } from "./latin.ts";

/** Noun cases a verb can govern. */
export type GovernedCase = "nominative" | "genitive" | "dative" | "accusative" | "ablative";

export type GovernmentUsage = "common" | "rare" | "poetic" | "ante-classical" | "post-classical";

export type GovernmentPattern = {
  /** One case, or alternatives the verb accepts in the same role (e.g. genitive or accusative). */
  cases: GovernedCase[];
  /** What the noun in that case does, e.g. "the person obeyed". */
  role: string;
  /** Frequency label from Lewis & Short; null for curated textbook patterns. */
  usage: GovernmentUsage | null;
};

/** A run of an example sentence; `case` is set on the words the verb governs. */
export type GovernmentExampleSegment = { text: string; case: GovernedCase | null };

export type GovernmentExample = {
  /** Plain sentence, without case marks. */
  latin: string;
  english: string;
  segments: GovernmentExampleSegment[];
};

export type VerbGovernment = {
  /** `curated`: textbook constructions; `lewis_short`: constructions L&S names in its sense headings. */
  source: "curated" | "lewis_short";
  patterns: GovernmentPattern[];
  /** Model sentences in textbook order; empty for Lewis & Short fallbacks. */
  examples: GovernmentExample[];
  note: string | null;
};

/**
 * `latin` marks each governed word or phrase with its case: `Victor [dat:captivis] pepercit.`
 * An example sits on the pattern it was written for, but its marks may illustrate every pattern.
 */
type CuratedPattern = [cases: GovernedCase | GovernedCase[], role: string, latin?: string, english?: string];
type CuratedEntry = { patterns: CuratedPattern[]; note?: string };

/** Note for "special" dative verbs whose English equivalent takes a direct object. */
function dativeNote(english: string): string {
  return `English “${english}” takes a direct object, but Latin puts the person or thing in the dative, not the accusative.`;
}

const HELP_ACCUSATIVE_NOTE =
  "Unlike subvenio, succurro, and auxilior, which take the dative, this verb takes an ordinary accusative object.";

/**
 * Textbook case government (Wheelock / Cambridge / Ecce Romani range), keyed by Lewis & Short
 * entry key. Examples use L&S spelling (consonantal j); display converts to the chosen letterform.
 */
const CURATED: Readonly<Record<string, CuratedEntry>> = {
  // Special verbs with the dative
  credo: {
    patterns: [
      ["dative", "the person trusted or believed", "[dat:Tibi] credo.", "I believe you."],
      ["accusative", "the thing believed (often a neuter pronoun)", "[acc:Hoc] credo.", "I believe this."],
    ],
    note: `${dativeNote("believe")} For “believe that…”, use an accusative and infinitive: Credo te verum dicere.`,
  },
  ignosco: {
    patterns: [["dative", "the person or offence pardoned", "Ignosce [dat:mihi].", "Forgive me."]],
    note: dativeNote("forgive"),
  },
  impero: {
    patterns: [
      ["dative", "the person commanded", "Imperator [dat:militibus] imperat.", "The general gives orders to the soldiers."],
      ["accusative", "the thing demanded", "[acc:Obsides] [dat:civitatibus] imperat.", "He demands hostages from the states."],
    ],
    note: "The order itself usually follows as ut / ne with the subjunctive. Compare {jubeo}, which takes an accusative and infinitive.",
  },
  noceo: {
    patterns: [["dative", "the person or thing harmed", "Ignis [dat:silvae] nocet.", "The fire harms the forest."]],
    note: `${dativeNote("harm")} Compare laedo, which takes the accusative.`,
  },
  nubo: {
    patterns: [["dative", "the husband", "Julia [dat:Pompejo] nupsit.", "Julia married Pompey."]],
    note: "Said of a woman (literally “to veil oneself for” the groom). Of a man, Latin says uxorem ducere.",
  },
  parco: {
    patterns: [["dative", "the person or thing spared", "Victor [dat:captivis] pepercit.", "The victor spared the prisoners."]],
    note: dativeNote("spare"),
  },
  pareo: {
    patterns: [["dative", "the person or rule obeyed", "Milites [dat:duci] parent.", "The soldiers obey the leader."]],
    note: dativeNote("obey"),
  },
  persuadeo: {
    patterns: [
      ["dative", "the person persuaded", "[dat:Amico] persuasi ut maneret.", "I persuaded my friend to stay."],
      ["accusative", "the thing urged (a neuter pronoun)", "[acc:Hoc] [dat:tibi] persuadeo.", "I convince you of this."],
    ],
    note: `${dativeNote("persuade")} “Persuade to do” takes ut / ne with the subjunctive; “convince that” takes an accusative and infinitive.`,
  },
  placeo: {
    patterns: [["dative", "the person pleased", "Haec fabula [dat:mihi] placet.", "This story pleases me (I like this story)."]],
    note: "The thing liked is the subject and the person who likes it goes in the dative. Impersonal placet means “it is decided.”",
  },
  servio: {
    patterns: [["dative", "the person or thing served", "Servus [dat:domino] servit.", "The slave serves his master."]],
    note: dativeNote("serve"),
  },
  studeo: {
    patterns: [["dative", "the thing pursued or studied", "Puer [dat:litteris] studet.", "The boy is devoted to literature."]],
    note: "Literally “be eager for,” so the object of zeal is dative. An infinitive or neuter pronoun can also follow.",
  },
  faveo: {
    patterns: [["dative", "the person or cause favoured", "Populus [dat:Caesari] favet.", "The people favour Caesar."]],
    note: dativeNote("favour"),
  },
  indulgeo: {
    patterns: [["dative", "the person indulged", "Pater [dat:filio] indulget.", "The father is indulgent to his son."]],
  },
  invideo1: {
    patterns: [["dative", "the person envied", "Nemo [dat:tibi] invidet.", "No one envies you."]],
    note: dativeNote("envy"),
  },
  irascor: {
    patterns: [["dative", "the person one is angry with", "Noli [dat:mihi] irasci.", "Don’t be angry with me."]],
  },
  minor1: {
    patterns: [
      ["dative", "the person threatened", "[dat:Hostibus] [acc:mortem] minatur.", "He threatens the enemy with death."],
      ["accusative", "the thing threatened"],
    ],
  },
  suadeo: {
    patterns: [
      ["dative", "the person advised", "[dat:Tibi] [acc:pacem] suadeo.", "I advise you to make peace."],
      ["accusative", "the course recommended"],
    ],
    note: "The advice can also follow as ut / ne with the subjunctive.",
  },
  subvenio: {
    patterns: [["dative", "the person helped", "Socii [dat:nobis] subvenerunt.", "Our allies came to our aid."]],
    note: dativeNote("help"),
  },
  succurro: {
    patterns: [["dative", "the person helped", "Medicus [dat:aegro] succurrit.", "The doctor helps the sick man."]],
    note: dativeNote("help"),
  },
  auxilior: {
    patterns: [["dative", "the person helped", "Auxiliare [dat:mihi]!", "Help me!"]],
    note: dativeNote("help"),
  },
  confido: {
    patterns: [
      ["dative", "the person trusted", "[dat:Amicis] confido.", "I trust my friends."],
      ["ablative", "the thing relied on", "[abl:Virtute] militum confidit.", "He relies on the soldiers’ courage."],
    ],
  },
  diffido: {
    patterns: [["dative", "the person or thing distrusted", "[dat:Copiis suis] diffidebat.", "He distrusted his own forces."]],
  },
  obsequor: {
    patterns: [["dative", "the person complied with", "[dat:Patri] obsequitur.", "He complies with his father."]],
  },
  obtempero: {
    patterns: [["dative", "the person or rule obeyed", "[dat:Legibus] obtempero.", "I obey the laws."]],
    note: dativeNote("obey"),
  },
  licet: {
    patterns: [["dative", "the person allowed", "[dat:Tibi] licet abire.", "You may leave."]],
    note: "Impersonal: literally “it is permitted to you,” followed by an infinitive.",
  },
  oboedio: {
    patterns: [["dative", "the person or rule obeyed", "Liberi [dat:parentibus] oboediunt.", "Children obey their parents."]],
    note: dativeNote("obey"),
  },
  obsisto: {
    patterns: [["dative", "the person or thing resisted", "[dat:Hostibus] fortiter obstiterunt.", "They resisted the enemy bravely."]],
    note: dativeNote("resist"),
  },
  occurro: {
    patterns: [["dative", "the person met", "[dat:Amico] in foro occurri.", "I ran into a friend in the forum."]],
    note: "Literally “run toward,” so the person met is dative.",
  },
  appropinquo: {
    patterns: [["dative", "the place or person approached", "Hostes [dat:urbi] appropinquant.", "The enemy are approaching the city."]],
    note: "Ad with the accusative is also found.",
  },

  // Compounds of sum and other compound verbs with the dative
  obsum: {
    patterns: [["dative", "the person or thing harmed", "Ira [dat:tibi] oberit.", "Anger will harm you."]],
  },
  prosum1: {
    patterns: [["dative", "the person or thing benefited", "Exercitatio [dat:corpori] prodest.", "Exercise benefits the body."]],
  },
  adsum: {
    patterns: [["dative", "the person supported", "[dat:Amicis] adsum.", "I stand by my friends."]],
  },
  desum: {
    patterns: [["dative", "the person or thing failed", "Numquam [dat:amicis] deero.", "I will never fail my friends."]],
  },
  praesum: {
    patterns: [["dative", "what one is in charge of", "Caesar [dat:exercitui] praeerat.", "Caesar was in command of the army."]],
  },
  obsto: {
    patterns: [["dative", "the person or thing blocked", "Saxum [dat:viae] obstat.", "A rock blocks the road."]],
  },
  praeficio: {
    patterns: [
      ["accusative", "the person put in charge", "Caesar [acc:Labienum] [dat:castris] praefecit.", "Caesar put Labienus in charge of the camp."],
      ["dative", "what they are put in charge of"],
    ],
  },

  // Accusative of the thing, dative of the recipient
  do1: {
    patterns: [
      ["accusative", "the thing given", "[dat:Puellae] [acc:rosam] do.", "I give the girl a rose."],
      ["dative", "the person it is given to (indirect object)"],
    ],
  },
  mando1: {
    patterns: [
      ["accusative", "the thing entrusted", "[dat:Tibi] [acc:hoc negotium] mando.", "I entrust this task to you."],
      ["dative", "the person it is entrusted to"],
    ],
  },
  trado: {
    patterns: [
      ["accusative", "the thing handed over", "[acc:Epistulam] [dat:nuntio] tradidit.", "He handed the letter to the messenger."],
      ["dative", "the person it is handed to"],
    ],
  },

  // Deponents and others with the ablative
  utor: {
    patterns: [["ablative", "the thing used", "[abl:Gladio] utitur.", "He uses a sword."]],
    note: "English “use” takes a direct object, but utor takes the ablative (literally “benefit oneself by”).",
  },
  fruor: {
    patterns: [["ablative", "the thing enjoyed", "[abl:Otio] fruimur.", "We enjoy leisure."]],
    note: "English “enjoy” takes a direct object, but fruor takes the ablative.",
  },
  fungor: {
    patterns: [["ablative", "the duty performed", "[abl:Officio] functus est.", "He performed his duty."]],
  },
  potior1: {
    patterns: [
      ["ablative", "the thing taken possession of", "Hostes [abl:castris] potiti sunt.", "The enemy took possession of the camp."],
      ["genitive", "especially in rerum potiri", "[gen:Rerum] potitus est.", "He gained supreme power."],
    ],
  },
  vescor: {
    patterns: [["ablative", "the food eaten", "[abl:Lacte et carne] vescuntur.", "They live on milk and meat."]],
  },
  careo: {
    patterns: [["ablative", "the thing lacked (separation)", "Hic vir [abl:amicis] caret.", "This man has no friends."]],
    note: "No preposition: the ablative of separation alone.",
  },
  egeo: {
    patterns: [
      ["ablative", "the thing needed", "[abl:Auxilio] egemus.", "We need help."],
      ["genitive", "the thing needed (also common)", "[gen:Consilii] eget.", "He needs advice."],
    ],
  },
  libero: {
    patterns: [
      ["accusative", "the person or thing freed", "[acc:Patriam] [abl:metu] liberavit.", "He freed his country from fear."],
      ["ablative", "what they are freed from (ab is also used)"],
    ],
  },
  privo: {
    patterns: [
      ["accusative", "the person deprived", "Hostes [acc:nos] [abl:cibo] privaverunt.", "The enemy deprived us of food."],
      ["ablative", "what they are deprived of"],
    ],
  },
  impleo: {
    patterns: [
      ["accusative", "the thing filled", "[acc:Poculum] [abl:vino] implevit.", "He filled the cup with wine."],
      [["ablative", "genitive"], "what it is filled with"],
    ],
  },

  // Verbs of remembering, forgetting, and feeling with the genitive
  memini: {
    patterns: [
      [["genitive", "accusative"], "the person or thing remembered", "[gen:Vivorum] memini.", "I remember the living."],
    ],
    note: "Perfect in form, present in meaning. Persons are usually genitive; things may be accusative.",
  },
  obliviscor: {
    patterns: [
      [["genitive", "accusative"], "the person or thing forgotten", "Noli [gen:mei] oblivisci.", "Don’t forget me."],
    ],
  },
  reminiscor: {
    patterns: [
      [["genitive", "accusative"], "the thing recalled", "[gen:Veteris amicitiae] reminiscor.", "I recall our old friendship."],
    ],
  },
  misereor: {
    patterns: [["genitive", "the person pitied", "Miserere [gen:mei].", "Have pity on me."]],
  },
  miseret: {
    patterns: [
      ["accusative", "the person who feels pity", "[acc:Me] miseret [gen:tui].", "I pity you."],
      ["genitive", "the person pitied"],
    ],
    note: "Impersonal: the person feeling is accusative and the cause of the feeling is genitive.",
  },
  paeniteo: {
    patterns: [
      ["accusative", "the person who regrets (impersonal paenitet)", "[acc:Me] paenitet [gen:stultitiae meae].", "I regret my foolishness."],
      ["genitive", "what is regretted"],
    ],
    note: "Usually impersonal paenitet: the person feeling is accusative and the cause is genitive.",
  },
  pudet: {
    patterns: [
      ["accusative", "the person ashamed", "[acc:Me] pudet [gen:ignaviae].", "I am ashamed of my cowardice."],
      ["genitive", "what causes the shame"],
    ],
    note: "Impersonal: the person feeling is accusative and the cause is genitive.",
  },
  taedet: {
    patterns: [
      ["accusative", "the person weary", "[acc:Nos] taedet [gen:laboris].", "We are weary of the work."],
      ["genitive", "what causes the weariness"],
    ],
    note: "Impersonal: the person feeling is accusative and the cause is genitive.",
  },

  // Judicial verbs: accusative of the person, genitive of the charge
  accuso: {
    patterns: [
      ["accusative", "the person accused", "[acc:Eum] [gen:proditionis] accusant.", "They accuse him of treason."],
      ["genitive", "the charge"],
    ],
  },
  damno: {
    patterns: [
      ["accusative", "the person condemned", "Judices [acc:eum] [gen:furti] damnaverunt.", "The judges convicted him of theft."],
      ["genitive", "the charge"],
      ["ablative", "the penalty (e.g. capite, to death)"],
    ],
  },
  condemno: {
    patterns: [
      ["accusative", "the person condemned", "Judices [acc:eum] [gen:furti] condemnaverunt.", "The judges convicted him of theft."],
      ["genitive", "the charge"],
    ],
  },

  // Double accusatives
  doceo: {
    patterns: [
      ["accusative", "the person taught", "Magister [acc:pueros] [acc:litteras] docet.", "The teacher teaches the boys their letters."],
      ["accusative", "the thing taught"],
    ],
    note: "Takes two accusatives: one for the person and one for the subject taught.",
  },
  rogo: {
    patterns: [
      ["accusative", "the person asked", "[acc:Te] [acc:sententiam] rogo.", "I ask you your opinion."],
      ["accusative", "the thing asked for"],
    ],
    note: "Can take two accusatives. “Ask someone to do” is rogo ut with the subjunctive.",
  },
  celo: {
    patterns: [
      ["accusative", "the person kept in the dark", "[acc:Hoc] [acc:te] celavi.", "I kept this from you."],
      ["accusative", "the thing concealed"],
    ],
  },
  posco: {
    patterns: [
      ["accusative", "the thing demanded", "[acc:Pacem] a Romanis poscunt.", "They demand peace from the Romans."],
    ],
    note: "The person asked is usually a / ab with the ablative; a second accusative is also found.",
  },
  oro: {
    patterns: [["accusative", "the person begged", "[acc:Te] oro ut venias.", "I beg you to come."]],
    note: "The request usually follows as ut / ne with the subjunctive.",
  },

  // Common accusative verbs that learners expect to take the dative
  jubeo: {
    patterns: [["accusative", "the person ordered", "Dux [acc:milites] pugnare jubet.", "The leader orders the soldiers to fight."]],
    note: "Takes an accusative and infinitive. Compare impero, which takes the dative and ut / ne.",
  },
  juvo: {
    patterns: [["accusative", "the person helped", "Amici [acc:me] juvant.", "My friends help me."]],
    note: HELP_ACCUSATIVE_NOTE,
  },
  adjuvo: {
    patterns: [["accusative", "the person helped", "[acc:Fortes] fortuna adjuvat.", "Fortune helps the brave."]],
    note: HELP_ACCUSATIVE_NOTE,
  },
  video: {
    patterns: [
      ["accusative", "the person or thing seen", "[acc:Puellam] video.", "I see the girl."],
      ["dative", "with passive videor: the person to whom it seems", "[dat:Mihi] videtur.", "It seems to me (I think)."],
    ],
    note: "Active video takes an ordinary accusative. Passive videor (“seem”) takes a dative of the person.",
  },
  metuo: {
    patterns: [
      ["accusative", "the person or thing feared", "[acc:Hostes] metuimus.", "We fear the enemy."],
      ["dative", "the person one fears for", "[dat:Liberis] metuit.", "She fears for her children."],
    ],
    note: "“Fear that…” is ne with the subjunctive; “fear that… not” is ut or ne non.",
  },
  laedo: {
    patterns: [["accusative", "the person or thing hurt", "Verba tua [acc:me] laeserunt.", "Your words hurt me."]],
    note: "Compare noceo, which takes the dative.",
  },

  // Linking verb
  sum1: {
    patterns: [
      ["nominative", "a predicate noun or adjective (same case as the subject)", "Marcus est [nom:agricola].", "Marcus is a farmer."],
      ["dative", "the possessor (dative of possession)", "[dat:Mihi] est liber.", "I have a book."],
    ],
    note: "Sum is a linking verb and takes no direct object.",
  },
};

/** Notes are English; only `{Latin}` spans follow the letterform (so “subjunctive” keeps its j). */
function formatMarkedLatin(note: string, letterform: LatinLetterform): string {
  return note.replace(/\{([^}]*)\}/g, (_, latin: string) => formatLatin(latin, letterform));
}

const MARK_CASES: Readonly<Record<string, GovernedCase>> = {
  nom: "nominative",
  gen: "genitive",
  dat: "dative",
  acc: "accusative",
  abl: "ablative",
};

const CASE_MARK = /\[(nom|gen|dat|acc|abl):([^\]]+)\]/g;

/** Split `Victor [dat:captivis] pepercit.` into plain and case-marked runs. */
export function parseMarkedExample(marked: string, letterform: LatinLetterform): GovernmentExampleSegment[] {
  const segments: GovernmentExampleSegment[] = [];
  let last = 0;
  for (const match of marked.matchAll(CASE_MARK)) {
    const index = match.index ?? 0;
    if (index > last) segments.push({ text: formatLatin(marked.slice(last, index), letterform), case: null });
    segments.push({ text: formatLatin(match[2] ?? "", letterform), case: MARK_CASES[match[1] ?? ""] ?? null });
    last = index + match[0].length;
  }
  if (last < marked.length) segments.push({ text: formatLatin(marked.slice(last), letterform), case: null });
  return segments;
}

export function curatedGovernmentKeys(): string[] {
  return Object.keys(CURATED);
}

export function curatedVerbGovernment(
  entryKey: string,
  letterform: LatinLetterform = DEFAULT_LATIN_LETTERFORM,
): VerbGovernment | null {
  const entry = CURATED[entryKey];
  if (!entry) return null;
  return {
    source: "curated",
    patterns: entry.patterns.map(([cases, role]) => ({
      cases: Array.isArray(cases) ? cases : [cases],
      role,
      usage: null,
    })),
    examples: entry.patterns.flatMap(([, , latin, english]) => {
      if (!latin || !english) return [];
      const segments = parseMarkedExample(latin, letterform);
      return [{ latin: segments.map((segment) => segment.text).join(""), english, segments }];
    }),
    note: entry.note ? formatMarkedLatin(entry.note, letterform) : null,
  };
}

const CASE_ABBREVIATIONS: Readonly<Record<string, GovernedCase>> = {
  gen: "genitive",
  dat: "dative",
  acc: "accusative",
  abl: "ablative",
};

/**
 * A Lewis & Short sense heading that names a construction: `With dat.: …`, `Absol. or with dat.`,
 * `Constr. with abl.`, `c. gen.`. Captures the case and the text up to the first colon.
 */
const CONSTRUCTION_HEADING =
  /^\s*(?:constr\.\s*)?(?:absol\.,?\s*(?:or|and)\s*)?(?:with|c\.)\s+(gen|dat|acc|abl)\b\.?([^:]{0,80})/i;

/**
 * `acc. and inf.`, `abl. gerund`: a clause or verbal noun, not a plain noun object.
 * `abl. alone`: place-from or origin without a preposition, not an object.
 */
const NOT_A_NOUN_OBJECT = /^\s*(?:(?:and|or|with|et)\s+(?:inf|gerund|sup|obj|a\s+clause|ut|ne|quod|rel)|alone\b)/i;

/** An author citation with a book or line number: `Cic. Fam. 14, 7`, `id. Bacch. 3`, `Sil. 3`. */
const CITATION = /\b(?:id|[A-Z][a-z]{1,8})\.(?:\s*[A-Z][A-Za-z]{0,8}\.)*\s*\d/g;

/** A construction attested only once is a curiosity (lugeo + gen., Sil.), not how the verb is used. */
const MIN_CITATIONS = 2;

function citationCount(text: string): number {
  return text.match(CITATION)?.length ?? 0;
}

/** `With dat., to be anxious about or for a person`: the sense this construction carries. */
function senseFromQualifier(rest: string): string {
  const sense = /^\s*(?:\([^)]*\))?\s*,\s*(to\s[^:;(]+)/i.exec(rest)?.[1]?.trim() ?? "";
  if (!sense) return "";
  if (sense.length <= 60) return `in the sense “${sense}”`;
  const cut = sense.slice(0, 60).replace(/\s+\S*$/, "");
  return `in the sense “${cut}…”`;
}

function usageFromQualifier(rest: string): GovernmentUsage | null {
  const parenthetical = /^\s*\(([^)]*)/.exec(rest)?.[1]?.toLowerCase() ?? "";
  if (!parenthetical) return null;
  if (/\brare/.test(parenthetical)) return "rare";
  // Before the period labels: "(so most freq. in prose and poetry)" is a frequency, not "poetic".
  if (/freq|usual|common/.test(parenthetical)) return "common";
  if (/post-?class|post-?aug|\blate\b|eccl/.test(parenthetical)) return "post-classical";
  if (/ante-?class|anteclass/.test(parenthetical)) return "ante-classical";
  if (/poet/.test(parenthetical)) return "poetic";
  if (/\bclass\./.test(parenthetical)) return "common";
  return null;
}

function roleFromQualifier(rest: string): string {
  const of = /^\s*(?:\([^)]*\)\s*)?of\s+(?:the\s+)?(pers(?:on)?|thing|place)s?\b/i.exec(rest);
  if (!of) return "";
  const noun = of[1]?.toLowerCase().startsWith("pers") ? "person" : of[1]?.toLowerCase();
  return `of the ${noun}`;
}

const USAGE_RANK: Readonly<Record<GovernmentUsage | "none", number>> = {
  common: 0,
  none: 1,
  "ante-classical": 2,
  "post-classical": 3,
  poetic: 4,
  rare: 5,
};

/**
 * Cases Lewis & Short names for this verb's constructions, most frequent first.
 * Returns null when no sense heading names a case.
 */
export function lewisShortVerbGovernment(senseTexts: Array<string | null>): VerbGovernment | null {
  type Found = { case: GovernedCase; usage: GovernmentUsage | null; roles: Set<string>; order: number };
  const found = new Map<GovernedCase, Found>();
  let order = 0;
  for (const text of senseTexts) {
    const match = CONSTRUCTION_HEADING.exec(text ?? "");
    if (!match) continue;
    const governed = CASE_ABBREVIATIONS[match[1]?.toLowerCase() ?? ""];
    const rest = match[2] ?? "";
    if (!governed || NOT_A_NOUN_OBJECT.test(rest)) continue;
    if (citationCount(text ?? "") < MIN_CITATIONS) continue;
    const usage = usageFromQualifier(rest);
    const role = [roleFromQualifier(rest), senseFromQualifier(rest)].filter(Boolean).join(", ");
    const previous = found.get(governed);
    if (!previous) {
      found.set(governed, { case: governed, usage, roles: new Set(role ? [role] : []), order: order++ });
      continue;
    }
    if (USAGE_RANK[usage ?? "none"] < USAGE_RANK[previous.usage ?? "none"]) previous.usage = usage;
    if (role) previous.roles.add(role);
  }
  if (found.size === 0) return null;

  const patterns = [...found.values()]
    .sort((a, b) => USAGE_RANK[a.usage ?? "none"] - USAGE_RANK[b.usage ?? "none"] || a.order - b.order)
    .map((item) => ({
      cases: [item.case],
      role: [...item.roles].join("; "),
      usage: item.usage,
    }));
  return {
    source: "lewis_short" as const,
    patterns,
    examples: [],
    note: "From the constructions Lewis & Short lists for this verb; see the entry below for examples.",
  };
}
