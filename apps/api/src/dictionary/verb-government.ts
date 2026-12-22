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

/** An intransitive verb: no case pattern, only a note on what follows it instead. */
function intransitive(note?: string): CuratedEntry {
  return { patterns: [], note: note ? `Takes no direct object. ${note}` : "Takes no direct object." };
}

const MOTION_TO = "Where to: ad or in with the accusative";
const TOWN_TO = "for towns and small islands, the accusative alone, without a preposition";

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
      [
        "dative",
        "the person commanded",
        "Imperator [dat:militibus] imperat.",
        "The general gives orders to the soldiers.",
      ],
      [
        "accusative",
        "the thing demanded",
        "[acc:Obsides] [dat:civitatibus] imperat.",
        "He demands hostages from the states.",
      ],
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
    patterns: [
      ["dative", "the person or thing spared", "Victor [dat:captivis] pepercit.", "The victor spared the prisoners."],
    ],
    note: dativeNote("spare"),
  },
  pareo: {
    patterns: [["dative", "the person or rule obeyed", "Milites [dat:duci] parent.", "The soldiers obey the leader."]],
    note: dativeNote("obey"),
  },
  persuadeo: {
    patterns: [
      ["dative", "the person persuaded", "[dat:Amico] persuasi ut maneret.", "I persuaded my friend to stay."],
      [
        "accusative",
        "the thing urged (a neuter pronoun)",
        "[acc:Hoc] [dat:tibi] persuadeo.",
        "I convince you of this.",
      ],
    ],
    note: `${dativeNote("persuade")} “Persuade to do” takes ut / ne with the subjunctive; “convince that” takes an accusative and infinitive.`,
  },
  placeo: {
    patterns: [
      ["dative", "the person pleased", "Haec fabula [dat:mihi] placet.", "This story pleases me (I like this story)."],
    ],
    note: "The thing liked is the subject and the person who likes it goes in the dative. Impersonal placet means “it seems good” or “it is decided.”",
  },
  servio: {
    patterns: [["dative", "the person or thing served", "Servus [dat:domino] servit.", "The slave serves his master."]],
    note: dativeNote("serve"),
  },
  studeo: {
    patterns: [
      ["dative", "the thing pursued or studied", "Puer [dat:litteris] studet.", "The boy is devoted to literature."],
    ],
    note: "Literally “be eager for,” so the object of zeal is dative. An infinitive or neuter pronoun can also follow.",
  },
  faveo: {
    patterns: [["dative", "the person or cause favored", "Populus [dat:Caesari] favet.", "The people favor Caesar."]],
    note: dativeNote("favor"),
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
    patterns: [
      ["dative", "the person or thing distrusted", "[dat:Copiis suis] diffidebat.", "He distrusted his own forces."],
    ],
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
    patterns: [
      ["dative", "the person or rule obeyed", "Liberi [dat:parentibus] oboediunt.", "Children obey their parents."],
    ],
    note: dativeNote("obey"),
  },
  obsisto: {
    patterns: [
      [
        "dative",
        "the person or thing resisted",
        "[dat:Hostibus] fortiter obstiterunt.",
        "They resisted the enemy bravely.",
      ],
    ],
    note: dativeNote("resist"),
  },
  occurro: {
    patterns: [["dative", "the person met", "[dat:Amico] in foro occurri.", "I ran into a friend in the forum."]],
    note: "Literally “run toward,” so the person met is dative.",
  },
  appropinquo: {
    patterns: [
      [
        "dative",
        "the place or person approached",
        "Hostes [dat:urbi] appropinquant.",
        "The enemy are approaching the city.",
      ],
    ],
    note: "Ad with the accusative is also found.",
  },

  // Compounds of sum and other compound verbs with the dative
  obsum: {
    patterns: [["dative", "the person or thing harmed", "Ira [dat:tibi] oberit.", "Anger will harm you."]],
  },
  prosum1: {
    patterns: [
      ["dative", "the person or thing benefited", "Exercitatio [dat:corpori] prodest.", "Exercise benefits the body."],
    ],
  },
  adsum: {
    patterns: [["dative", "the person supported", "[dat:Amicis] adsum.", "I stand by my friends."]],
  },
  desum: {
    patterns: [
      ["dative", "the person or thing failed", "Numquam [dat:amicis] deero.", "I will never fail my friends."],
    ],
  },
  praesum: {
    patterns: [
      ["dative", "what one is in charge of", "Caesar [dat:exercitui] praeerat.", "Caesar was in command of the army."],
    ],
  },
  obsto: {
    patterns: [["dative", "the person or thing blocked", "Saxum [dat:viae] obstat.", "A rock blocks the road."]],
  },
  praeficio: {
    patterns: [
      [
        "accusative",
        "the person put in charge",
        "Caesar [acc:Labienum] [dat:castris] praefecit.",
        "Caesar put Labienus in charge of the camp.",
      ],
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
      [
        "accusative",
        "the thing handed over",
        "[acc:Epistulam] [dat:nuntio] tradidit.",
        "He handed the letter to the messenger.",
      ],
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
      [
        "ablative",
        "the thing taken possession of",
        "Hostes [abl:castris] potiti sunt.",
        "The enemy took possession of the camp.",
      ],
      ["genitive", "especially in rerum potiri", "[gen:Rerum] potitus est.", "He gained supreme power."],
    ],
  },
  vescor: {
    patterns: [["ablative", "the food eaten", "[abl:Lacte et carne] vescuntur.", "They live on milk and meat."]],
  },
  careo: {
    patterns: [
      ["ablative", "the thing lacked (separation)", "Hic vir [abl:amicis] caret.", "This man has no friends."],
    ],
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
      [
        "accusative",
        "the person or thing freed",
        "[acc:Patriam] [abl:metu] liberavit.",
        "He freed his country from fear.",
      ],
      ["ablative", "what they are freed from (ab is also used)"],
    ],
  },
  privo: {
    patterns: [
      [
        "accusative",
        "the person deprived",
        "Hostes [acc:nos] [abl:cibo] privaverunt.",
        "The enemy deprived us of food.",
      ],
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
      [
        ["genitive", "accusative"],
        "the thing recalled",
        "[gen:Veteris amicitiae] reminiscor.",
        "I recall our old friendship.",
      ],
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
      [
        "accusative",
        "the person who regrets (impersonal paenitet)",
        "[acc:Me] paenitet [gen:stultitiae meae].",
        "I regret my foolishness.",
      ],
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
      [
        "accusative",
        "the person condemned",
        "Judices [acc:eum] [gen:furti] damnaverunt.",
        "The judges convicted him of theft.",
      ],
      ["genitive", "the charge"],
      ["ablative", "the penalty (e.g. capite, to death)"],
    ],
  },
  condemno: {
    patterns: [
      [
        "accusative",
        "the person condemned",
        "Judices [acc:eum] [gen:furti] condemnaverunt.",
        "The judges convicted him of theft.",
      ],
      ["genitive", "the charge"],
    ],
  },

  // Double accusatives
  doceo: {
    patterns: [
      [
        "accusative",
        "the person taught",
        "Magister [acc:pueros] [acc:litteras] docet.",
        "The teacher teaches the boys their letters.",
      ],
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
    patterns: [
      [
        "accusative",
        "the person ordered",
        "Dux [acc:milites] pugnare jubet.",
        "The leader orders the soldiers to fight.",
      ],
    ],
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
      [
        "dative",
        "with passive videor: the person to whom it seems",
        "[dat:Mihi] videtur.",
        "It seems to me (I think).",
      ],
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
      [
        "nominative",
        "a predicate noun or adjective (same case as the subject)",
        "Marcus est [nom:agricola].",
        "Marcus is a farmer.",
      ],
      ["dative", "the possessor (dative of possession)", "[dat:Mihi] est liber.", "I have a book."],
    ],
    note: "Sum is a linking verb and takes no direct object.",
  },

  // Vocabulary-ladder verbs with an ordinary accusative object (some add a dative or ablative)
  habeo: {
    patterns: [["accusative", "the thing had or held", "Marcus [acc:canem] habet.", "Marcus has a dog."]],
    note: "Latin can also show possession with {sum} and the dative: Mihi est canis, “I have a dog.”",
  },
  amo: {
    patterns: [
      ["accusative", "the person or thing loved", "Mater [acc:filiam] amat.", "The mother loves her daughter."],
    ],
  },
  voco: {
    patterns: [
      ["accusative", "the person called", "Pater [acc:filium] vocat.", "The father calls his son."],
      [
        "accusative",
        "a second accusative: what someone is called",
        "Romani [acc:Romulum] [acc:patrem] vocabant.",
        "The Romans called Romulus father.",
      ],
    ],
    note: "Called to a place: ad or in with the accusative, as in Te ad cenam voco, “I invite you to dinner.”",
  },
  saluto: {
    patterns: [["accusative", "the person greeted", "Puella [acc:avum] salutat.", "The girl greets her grandfather."]],
  },
  facio: {
    patterns: [
      ["accusative", "the thing made or done", "Faber [acc:mensam] facit.", "The craftsman makes a table."],
      [
        "accusative",
        "a second accusative: what someone is made",
        "Populus [acc:Ciceronem] [acc:consulem] fecit.",
        "The people made Cicero consul.",
      ],
    ],
    note: "In the passive ({fio}) both nouns are nominative: Cicero consul factus est, “Cicero was made consul.”",
  },
  porto: {
    patterns: [["accusative", "the thing carried", "Servus [acc:aquam] portat.", "The slave carries water."]],
    note: `${MOTION_TO}: Aquam in villam portat.`,
  },
  specto: {
    patterns: [["accusative", "the thing watched", "[acc:Ludos] spectamus.", "We watch the games."]],
  },
  paro1: {
    patterns: [["accusative", "the thing prepared", "Mater [acc:cenam] parat.", "Mother is preparing dinner."]],
    note: "With an infinitive it means “get ready to”: Parant discedere, “They are getting ready to leave.”",
  },
  carpo: {
    patterns: [["accusative", "the thing picked", "Puella [acc:flores] carpit.", "The girl picks flowers."]],
  },
  pono: {
    patterns: [["accusative", "the thing put", "[acc:Librum] in mensa pono.", "I put the book on the table."]],
    note: "The place where something is put is in with the ablative (in mensa), not the accusative: Latin thinks of the spot where the thing rests, not the movement toward it.",
  },
  teneo: {
    patterns: [["accusative", "the thing held", "Puer [acc:pilam] tenet.", "The boy is holding a ball."]],
  },
  terreo: {
    patterns: [
      ["accusative", "the person frightened", "Leo [acc:pastorem] terret.", "The lion frightens the shepherd."],
    ],
  },
  timeo: {
    patterns: [
      ["accusative", "the person or thing feared", "[acc:Lupum] timeo.", "I am afraid of the wolf."],
      ["dative", "the person one fears for", "Mater [dat:filio] timet.", "The mother fears for her son."],
    ],
    note: "“Fear that…” is ne with the subjunctive; “fear that… not” is ut or ne non.",
  },
  bibo1: {
    patterns: [["accusative", "the drink", "[acc:Aquam] bibimus.", "We drink water."]],
  },
  edo1: {
    patterns: [["accusative", "the food eaten", "Pueri [acc:panem] edunt.", "The boys eat bread."]],
    note: "Some forms have short alternatives that look like sum: est for edit, “he eats.”",
  },
  custodio: {
    patterns: [
      ["accusative", "the person or thing guarded", "Canis [acc:villam] custodit.", "The dog guards the farmhouse."],
    ],
  },
  lego2: {
    patterns: [["accusative", "the thing read", "[acc:Epistulam] lego.", "I am reading a letter."]],
  },
  scribo: {
    patterns: [
      ["accusative", "the thing written", "[acc:Epistulam] [dat:tibi] scribo.", "I am writing you a letter."],
      ["dative", "the person written to (for letters, ad with the accusative is more usual)"],
    ],
  },
  disco: {
    patterns: [["accusative", "the thing learned", "Pueri [acc:litteras] discunt.", "The boys learn their letters."]],
    note: "The teacher is ab with the ablative: a magistro discere, “to learn from the teacher.” With an infinitive: “learn how to.”",
  },
  audio: {
    patterns: [["accusative", "the person or thing heard", "[acc:Vocem] tuam audio.", "I hear your voice."]],
    note: "The person you hear something from is ab, ex, or de with the ablative. “Hear that…” takes the accusative and infinitive.",
  },
  respondeo: {
    patterns: [["dative", "the person answered", "[dat:Magistro] respondeo.", "I answer the teacher."]],
    note: `${dativeNote("answer")} A question or letter answered can be ad with the accusative.`,
  },
  dico2: {
    patterns: [
      ["accusative", "the thing said", "[acc:Verum] [dat:tibi] dico.", "I am telling you the truth."],
      ["dative", "the person told"],
    ],
    note: "“Say that…” takes the accusative and infinitive: Dicit se aegrum esse, “He says that he is ill.”",
  },
  canto: {
    patterns: [["accusative", "the song sung", "Poeta [acc:carmen] cantat.", "The poet sings a song."]],
  },
  narro: {
    patterns: [
      [
        "accusative",
        "the story told",
        "Avia [acc:fabulam] [dat:liberis] narrat.",
        "Grandmother tells the children a story.",
      ],
      ["dative", "the person told"],
    ],
  },
  scio: {
    patterns: [["accusative", "the thing known", "[acc:Hoc] scio.", "I know this."]],
    note: "Most often followed by the accusative and infinitive: Scio te adesse, “I know that you are here.” To know a person, Latin uses novi (from {nosco}), not scio.",
  },
  nescio: {
    patterns: [["accusative", "the thing not known", "[acc:Nomen] ejus nescio.", "I do not know his name."]],
    note: "Nescio quis means “someone or other.”",
  },
  emo: {
    patterns: [
      ["accusative", "the thing bought", "[acc:Panem] [abl:asse] emi.", "I bought bread for an as."],
      ["ablative", "the price (ablative of price)"],
    ],
    note: "The seller is ab with the ablative. A relative price is genitive: Quanti emisti? “How much did you pay?”",
  },
  vendo: {
    patterns: [
      [
        "accusative",
        "the thing sold",
        "[acc:Equum] [dat:amico] [abl:magno] vendidit.",
        "He sold the horse to his friend at a high price.",
      ],
      ["dative", "the buyer"],
      ["ablative", "the price (ablative of price)"],
    ],
  },
  quaero: {
    patterns: [["accusative", "the thing looked for", "[acc:Canem] meum quaero.", "I am looking for my dog."]],
    note: "The person asked is ex, ab, or de with the ablative: Quaero ex te, “I ask you.”",
  },
  numero1: {
    patterns: [["accusative", "the things counted", "Pastor [acc:oves] numerat.", "The shepherd counts the sheep."]],
  },
  invenio: {
    patterns: [["accusative", "the thing found", "[acc:Anulum] in via inveni.", "I found a ring in the street."]],
  },
  accipio: {
    patterns: [
      ["accusative", "the thing received", "[acc:Epistulam] a patre accepi.", "I received a letter from my father."],
    ],
    note: "The giver is ab with the ablative.",
  },
  volo1: {
    patterns: [["accusative", "the thing wanted", "[acc:Pacem] volumus.", "We want peace."]],
    note: "Most often followed by an infinitive: Volo discere, “I want to learn.”",
  },
  rideo: {
    patterns: [["accusative", "the person or thing laughed at", "Omnes [acc:me] rident.", "Everyone laughs at me."]],
    note: "Often used without an object: Puella ridet, “The girl laughs.”",
  },
  duco: {
    patterns: [
      [
        "accusative",
        "the person or thing led",
        "Pastor [acc:oves] ad flumen ducit.",
        "The shepherd leads the sheep to the river.",
      ],
    ],
    note: "Uxorem ducere, “to marry” (said of a man), literally “to lead home a wife.” Compare {nubo}, said of a woman.",
  },
  peto: {
    patterns: [
      [
        "accusative",
        "the thing sought, or the place or person headed for or attacked",
        "[acc:Pacem] a Romanis petunt.",
        "They seek peace from the Romans.",
      ],
    ],
    note: "The person asked is ab with the ablative. With a town it means “head for”: Romam petit, “He makes for Rome.”",
  },
  fero: {
    patterns: [
      [
        "accusative",
        "the thing carried or brought",
        "Servus [acc:cibum] [dat:domino] fert.",
        "The slave brings his master food.",
      ],
      ["dative", "the person it is brought to"],
    ],
  },
  moveo: {
    patterns: [["accusative", "the thing moved", "Ventus [acc:folia] movet.", "The wind moves the leaves."]],
  },
  mitto: {
    patterns: [
      [
        "accusative",
        "the person or thing sent",
        "Rex [acc:nuntium] ad urbem mittit.",
        "The king sends a messenger to the city.",
      ],
    ],
    note: `${MOTION_TO}.`,
  },
  relinquo: {
    patterns: [["accusative", "the person or thing left", "[acc:Patriam] reliquit.", "He left his homeland."]],
  },
  servo: {
    patterns: [
      [
        "accusative",
        "the person or thing saved or kept",
        "Miles [acc:amicum] servavit.",
        "The soldier saved his friend.",
      ],
    ],
    note: "What someone is saved from is ex or ab with the ablative.",
  },
  mergo: {
    patterns: [["accusative", "the thing sunk or dipped", "Tempestas [acc:navem] mersit.", "The storm sank the ship."]],
  },
  jacto: {
    patterns: [
      [
        "accusative",
        "the thing thrown",
        "Pueri [acc:lapides] in aquam jactant.",
        "The boys throw stones into the water.",
      ],
    ],
    note: "{Se jactare}, “to boast,” is literally “to toss oneself about.”",
  },
  capto: {
    patterns: [
      [
        "accusative",
        "the thing one tries to catch",
        "Feles [acc:murem] captat.",
        "The cat is trying to catch the mouse.",
      ],
    ],
  },
  doleo: {
    patterns: [
      ["accusative", "what one grieves over", "[acc:Mortem] amici doleo.", "I grieve over my friend’s death."],
    ],
    note: "The cause can also be ablative, or quod or the accusative and infinitive. Of pain, the part that hurts is the subject: Caput dolet, “My head aches.”",
  },
  curo: {
    patterns: [
      [
        "accusative",
        "the person or thing cared for",
        "Medicus [acc:aegrum] curat.",
        "The doctor takes care of the sick man.",
      ],
    ],
    note: "With a gerundive it means “have something done”: Pontem faciendum curavit, “He had a bridge built.”",
  },
  sano: {
    patterns: [
      ["accusative", "the person or thing healed", "Medicus [acc:puerum] sanavit.", "The doctor healed the boy."],
    ],
  },
  lavo: {
    patterns: [
      ["accusative", "the person or thing washed", "Mater [acc:infantem] lavat.", "The mother washes the baby."],
    ],
    note: "Passive lavor (and lavo alone) can mean “bathe.”",
  },
  ludo: {
    patterns: [["ablative", "the game played", "Pueri [abl:pila] ludunt.", "The boys are playing ball."]],
    note: "The game is ablative, literally “play with a ball.” English “play” takes a direct object here, but Latin does not.",
  },
  invito: {
    patterns: [["accusative", "the person invited", "[acc:Amicos] ad cenam invito.", "I invite my friends to dinner."]],
    note: "What they are invited to: ad or in with the accusative.",
  },
  celebro: {
    patterns: [
      ["accusative", "the occasion celebrated", "[acc:Diem natalem] celebramus.", "We celebrate the birthday."],
    ],
  },
  gaudeo: {
    patterns: [
      ["ablative", "the cause of joy (ablative of cause)", "[abl:Victoria] gaudent.", "They rejoice in the victory."],
    ],
    note: "Also with quod or the accusative and infinitive: Gaudeo te venisse, “I am glad you have come.” Semi-deponent: perfect gavisus sum.",
  },
  colo1: {
    patterns: [
      [
        "accusative",
        "the land tilled or the god worshipped",
        "Agricola [acc:agros] colit.",
        "The farmer tills the fields.",
      ],
    ],
    note: "Also “worship” or “honor”: deos colere, “to worship the gods.”",
  },
  sacrifico: {
    patterns: [
      [
        "dative",
        "the god sacrificed to",
        "Romani [dat:Jovi] [acc:taurum] sacrificant.",
        "The Romans sacrifice a bull to Jupiter.",
      ],
      [["accusative", "ablative"], "the victim offered"],
    ],
  },
  adoro: {
    patterns: [
      ["accusative", "the god worshipped or the person begged", "[acc:Deos] adorant.", "They worship the gods."],
    ],
  },
  placo: {
    patterns: [
      [
        "accusative",
        "the person or god appeased",
        "[acc:Deos] sacrificiis placant.",
        "They appease the gods with sacrifices.",
      ],
    ],
  },
  capio1: {
    patterns: [["accusative", "the thing taken", "Milites [acc:urbem] ceperunt.", "The soldiers took the city."]],
  },
  fugio: {
    patterns: [["accusative", "the person or thing fled from", "[acc:Periculum] fugit.", "He flees from danger."]],
    note: "Unlike English “flee from,” fugio can take a direct object. Without one, where from is ab, ex, or de with the ablative.",
  },
  vulnero: {
    patterns: [
      ["accusative", "the person wounded", "Sagitta [acc:militem] vulneravit.", "An arrow wounded the soldier."],
    ],
  },
  vinco: {
    patterns: [["accusative", "the enemy defeated", "Caesar [acc:Gallos] vicit.", "Caesar defeated the Gauls."]],
  },
  oppugno1: {
    patterns: [
      ["accusative", "the place attacked", "Hostes [acc:castra] oppugnant.", "The enemy are attacking the camp."],
    ],
  },
  defendo: {
    patterns: [
      [
        "accusative",
        "the person or place defended",
        "Milites [acc:urbem] ab hostibus defendunt.",
        "The soldiers defend the city from the enemy.",
      ],
    ],
    note: "What it is defended against: ab with the ablative, or contra with the accusative.",
  },
  interficio: {
    patterns: [
      [
        "accusative",
        "the person killed",
        "Latrones [acc:mercatorem] interfecerunt.",
        "The robbers killed the merchant.",
      ],
    ],
  },
  munio1: {
    patterns: [
      ["accusative", "the place fortified", "Milites [acc:castra] muniunt.", "The soldiers fortify the camp."],
    ],
  },
  occupo: {
    patterns: [["accusative", "the place seized", "Hostes [acc:collem] occupaverunt.", "The enemy seized the hill."]],
  },
  constituo: {
    patterns: [["accusative", "the thing set up or fixed", "[acc:Diem] constituimus.", "We fixed a day."]],
    note: "With an infinitive it means “decide to”: Constituit discedere, “He decided to leave.”",
  },
  cognosco: {
    patterns: [
      ["accusative", "the thing or person learned about", "[acc:Veritatem] cognovit.", "He learned the truth."],
    ],
    note: "The perfect cognovi means “I know” (literally “I have learned”).",
  },
  aedifico: {
    patterns: [["accusative", "the thing built", "[acc:Domum novam] aedificant.", "They are building a new house."]],
  },
  fabrico: {
    patterns: [["accusative", "the thing made", "Faber [acc:gladium] fabricat.", "The smith makes a sword."]],
  },
  pingo: {
    patterns: [["accusative", "the thing painted", "Pictor [acc:murum] pingit.", "The painter paints the wall."]],
  },
  exstinguo: {
    patterns: [
      ["accusative", "the fire or light put out", "Servi [acc:ignem] exstinguunt.", "The slaves put out the fire."],
    ],
  },
  consumo: {
    patterns: [
      ["accusative", "the thing used up", "Ignis [acc:villam] consumpsit.", "The fire destroyed the farmhouse."],
    ],
  },
  plaudo: {
    patterns: [["dative", "the person applauded", "Populus [dat:histrioni] plaudit.", "The people applaud the actor."]],
    note: dativeNote("applaud"),
  },
  eligo: {
    patterns: [
      ["accusative", "the person or thing chosen", "Milites [acc:ducem] eligunt.", "The soldiers choose a leader."],
    ],
  },
  judico: {
    patterns: [
      [
        "accusative",
        "the person or matter judged",
        "Senatus [acc:Antonium] [acc:hostem] judicavit.",
        "The Senate declared Antony a public enemy.",
      ],
      ["accusative", "a second accusative: what someone is declared to be"],
    ],
    note: "“Judge that…” takes the accusative and infinitive.",
  },
  absolvo: {
    patterns: [
      [
        "accusative",
        "the person acquitted",
        "Judices [acc:eum] [gen:proditionis] absolverunt.",
        "The judges acquitted him of treason.",
      ],
      ["genitive", "the charge"],
    ],
    note: "The opposite of {damno} and {condemno}, with the same cases.",
  },
  sero1: {
    patterns: [["accusative", "the seed sown", "Agricola [acc:frumentum] serit.", "The farmer sows grain."]],
  },
  meto2: {
    patterns: [["accusative", "the crop reaped", "Agricolae [acc:frumentum] metunt.", "The farmers reap the grain."]],
  },
  colligo1: {
    patterns: [["accusative", "the things gathered", "Pueri [acc:ligna] colligunt.", "The boys gather firewood."]],
  },
  premo: {
    patterns: [
      [
        "accusative",
        "the person or thing pressed",
        "Hostes [acc:nostros] premebant.",
        "The enemy were pressing our men hard.",
      ],
    ],
  },
  effugio: {
    patterns: [["accusative", "the person or thing escaped", "[acc:Mortem] effugit.", "He escaped death."]],
  },
  decipio: {
    patterns: [["accusative", "the person deceived", "Vulpes [acc:corvum] decepit.", "The fox tricked the crow."]],
  },
  condo: {
    patterns: [
      [
        "accusative",
        "the city founded or the thing stored away",
        "Romulus [acc:Romam] condidit.",
        "Romulus founded Rome.",
      ],
    ],
  },
  deleo: {
    patterns: [
      ["accusative", "the thing destroyed", "Romani [acc:Carthaginem] deleverunt.", "The Romans destroyed Carthage."],
    ],
  },
  subigo: {
    patterns: [
      ["accusative", "the people conquered", "Romani [acc:gentes] subegerunt.", "The Romans conquered the peoples."],
    ],
  },
  expello: {
    patterns: [
      [
        "accusative",
        "the person driven out",
        "[acc:Regem] [abl:patria] expulerunt.",
        "They drove the king from his homeland.",
      ],
      ["ablative", "the place driven from (ex or ab is also used)"],
    ],
  },
  polliceor: {
    patterns: [
      [
        "accusative",
        "the thing promised",
        "[acc:Auxilium] [dat:sociis] pollicetur.",
        "He promises help to the allies.",
      ],
      ["dative", "the person promised"],
    ],
    note: "A promise to do something is usually the accusative and future infinitive: Pollicetur se venturum esse, “He promises that he will come.”",
  },
  cogito: {
    patterns: [
      ["accusative", "the thing thought about or planned", "[acc:Fugam] cogitat.", "He is thinking of flight."],
    ],
    note: "“Think about” is often de with the ablative: De patria cogito.",
  },
  intellego: {
    patterns: [["accusative", "the thing understood", "[acc:Verba] tua intellego.", "I understand your words."]],
    note: "“Understand that…” takes the accusative and infinitive.",
  },
  puto: {
    patterns: [
      ["accusative", "the person or thing judged", "[acc:Te] [acc:sapientem] puto.", "I consider you wise."],
      ["accusative", "a second accusative: what they are judged to be"],
    ],
    note: "“Think that…” takes the accusative and infinitive: Puto te errare, “I think you are wrong.”",
  },
  arbitror: {
    patterns: [
      [
        "accusative",
        "the person or thing judged",
        "[acc:Eum] [acc:virum bonum] arbitror.",
        "I consider him a good man.",
      ],
      ["accusative", "a second accusative: what they are judged to be"],
    ],
    note: "“Think that…” takes the accusative and infinitive.",
  },
  existimo: {
    patterns: [
      [
        "accusative",
        "the person or thing judged",
        "[acc:Eum] [acc:hominem honestum] existimo.",
        "I consider him an honorable man.",
      ],
      ["accusative", "a second accusative: what they are judged to be"],
    ],
    note: "“Think that…” takes the accusative and infinitive.",
  },
  manumitto: {
    patterns: [["accusative", "the slave freed", "Dominus [acc:servum] manumisit.", "The master freed the slave."]],
  },
  lugeo: {
    patterns: [
      [
        "accusative",
        "the person or thing mourned",
        "[acc:Mortem] patris lugebat.",
        "He was mourning his father’s death.",
      ],
    ],
  },
  debeo: {
    patterns: [
      ["accusative", "the thing owed", "[acc:Pecuniam] [dat:tibi] debeo.", "I owe you money."],
      ["dative", "the person owed"],
    ],
    note: "With an infinitive it means “ought”: Debes laborare, “You ought to work.”",
  },
  ulciscor: {
    patterns: [
      [
        "accusative",
        "the wrong avenged, or the person punished",
        "[acc:Mortem] patris ulciscitur.",
        "He avenges his father’s death.",
      ],
    ],
    note: "The accusative can be the person or wrong avenged (ulcisci patrem, “avenge one’s father”) or the person punished (ulcisci hostes, “take vengeance on the enemy”); context decides.",
  },
  solvo: {
    patterns: [
      ["accusative", "the thing loosened, untied, or paid", "Nauta [acc:funem] solvit.", "The sailor unties the rope."],
      ["dative", "the person paid", "[acc:Pecuniam] [dat:creditori] solvit.", "He paid the money to his creditor."],
    ],
    note: "Navem solvere, or solvere alone, means “set sail.” What someone is freed from is ablative: cura solvere, “to free from care.”",
  },
  onero: {
    patterns: [
      [
        "accusative",
        "the person or thing loaded",
        "Mercator [acc:asinum] [abl:saccis] onerat.",
        "The merchant loads the donkey with sacks.",
      ],
      ["ablative", "what it is loaded with"],
    ],
  },
  exonero: {
    patterns: [
      ["accusative", "the thing unloaded or relieved", "Nautae [acc:navem] exonerant.", "The sailors unload the ship."],
    ],
  },
  mutuor: {
    patterns: [
      ["accusative", "the thing borrowed", "[acc:Pecuniam] ab amico mutuatus est.", "He borrowed money from a friend."],
    ],
    note: "The lender is ab with the ablative.",
  },
  occido1: {
    patterns: [
      ["accusative", "the person killed", "Latro [acc:viatorem] occidit.", "The robber killed the traveller."],
    ],
  },
  tremo: {
    patterns: [
      ["accusative", "what one trembles at", "[acc:Iram] regis tremunt.", "They tremble at the king’s anger."],
    ],
    note: "Often used without an object: Tremit, “He trembles.”",
  },
  effundo: {
    patterns: [
      ["accusative", "the thing poured out", "[acc:Vinum] in terram effudit.", "He poured the wine out on the ground."],
    ],
  },
  obruo: {
    patterns: [
      ["accusative", "the person or thing buried or overwhelmed", "Nix [acc:viam] obruit.", "Snow buried the road."],
    ],
  },
  fleo: {
    patterns: [
      ["accusative", "the person or thing wept for", "[acc:Amicum mortuum] flet.", "She weeps for her dead friend."],
    ],
    note: "Often used without an object: Infans flet, “The baby is crying.”",
  },
  gemo: {
    patterns: [["accusative", "what one laments", "[acc:Casum] amici gemit.", "He laments his friend’s misfortune."]],
    note: "Often used without an object: “groan.”",
  },
  cupio: {
    patterns: [["accusative", "the thing desired", "[acc:Gloriam] cupit.", "He desires glory."]],
    note: "Most often followed by an infinitive: Cupio discere, “I want to learn.”",
  },
  odi: {
    patterns: [["accusative", "the person or thing hated", "[acc:Bellum] odi.", "I hate war."]],
    note: "Perfect in form, present in meaning: odi, “I hate.” Compare {memini}.",
  },

  // Vocabulary-ladder verbs that take an ablative in one common sense
  laboro: {
    patterns: [
      [
        "ablative",
        "in the sense “suffer from”: the illness or trouble",
        "[abl:Morbo] laborat.",
        "He is suffering from an illness.",
      ],
    ],
    note: "Usually takes no direct object: Laboro, “I work.” In the sense “suffer from,” ex with the ablative is also used.",
  },
  valeo: {
    patterns: [
      ["ablative", "what one is strong in", "Galli [abl:equitatu] valent.", "The Gauls are strong in cavalry."],
    ],
    note: "Otherwise takes no direct object. Vale, “goodbye,” is literally “be well.”",
  },

  // Vocabulary-ladder verbs with no direct object
  ambulo: {
    patterns: [],
    note: `Usually takes no direct object. ${MOTION_TO} (Ad forum ambulo); where: in with the ablative (In horto ambulat).`,
  },
  sedeo: intransitive("Where: in with the ablative (In sella sedet, “He sits on a chair”)."),
  dormio: intransitive(),
  habito: intransitive(
    "Where: in with the ablative (In urbe habito), or the locative for towns (Romae habito, “I live in Rome”).",
  ),
  sto: intransitive("Where: in with the ablative (In ponte stat, “He stands on the bridge”)."),
  curro: intransitive(`${MOTION_TO} (Ad portam currit, “He runs to the gate”).`),
  jaceo: intransitive("Where: in with the ablative ({In lecto jacet}, “He lies in bed”)."),
  clamo: intransitive("What is shouted can follow as a quotation or as the accusative and infinitive."),
  navigo: {
    patterns: [],
    note: `Usually takes no direct object, but can take the sea sailed over in the accusative (aequor navigare). ${MOTION_TO}; ${TOWN_TO} (Athenas navigat, “He sails to Athens”).`,
  },
  nato: intransitive(),
  luceo: intransitive(),
  fluo: intransitive(),
  eo1: intransitive(
    `${MOTION_TO} (In forum eo); ${TOWN_TO} (Romam eo, “I go to Rome”). Where from: ab, ex, or de with the ablative.`,
  ),
  venio: intransitive(`${MOTION_TO} (Ad villam venit); ${TOWN_TO} (Romam venit, “He comes to Rome”).`),
  redeo: intransitive(`${MOTION_TO}; home is domum, with no preposition (Domum redeo, “I go back home”).`),
  discedo: intransitive(
    "Where from: ab, ex, or de with the ablative (Ex urbe discessit); for towns, the ablative alone (Roma discessit, “He left Rome”).",
  ),
  maneo: intransitive("Where: in with the ablative, or domi, “at home” (Domi maneo, “I stay at home”)."),
  cado: intransitive(),
  surgo: intransitive(),
  salto: {
    patterns: [],
    note: "Usually takes no direct object, but can take the role or story danced in the accusative (Cyclopa saltare, “to dance the Cyclops”).",
  },
  ceno: intransitive(
    "At someone’s house: apud with the accusative (Apud amicum cenat, “He dines at his friend’s house”).",
  ),
  ardeo: {
    patterns: [],
    note: "Usually takes no direct object. The cause of the feeling is ablative: Amore ardet, “He is burning with love.” Poets can put the person loved in the accusative: Corydon ardebat Alexin, “Corydon burned for Alexis.”",
  },
  pugno: intransitive(
    "The enemy is cum with the ablative (Cum Gallis pugnant, “They fight with the Gauls”), or contra or adversus with the accusative.",
  ),
  cresco: intransitive(),
  regno: intransitive(
    "Where: in with the ablative. To rule a people, use {rego} with the accusative or impero with the dative.",
  ),
  disputo: intransitive(
    "The topic is usually de with the ablative (De philosophia disputant, “They debate about philosophy”).",
  ),
  orior: intransitive("Sol oritur, “the sun rises.” Origin: ab or ex with the ablative."),
  suspiro: {
    patterns: [],
    note: "Usually takes no direct object. Poets can put the person or thing sighed for in the accusative.",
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
    note: "Read automatically from the constructions Lewis & Short names for this verb. Each one may belong to only one meaning of the verb, so check the entry below for its examples and sense.",
  };
}
