/**
 * Quick-reference content for the Grammar page. Each section (Verbs, Nouns, Adjectives, Adverbs, ...) holds short
 * groups of entries: one sentence on what the form does, and one short example in Latin and English.
 *
 * Keep entries short: this is a cheat sheet, not a textbook.
 * UI copy rule: no em dashes anywhere (see CLAUDE.md).
 */

export type GrammarEntry = {
  /** Name of the form, e.g. "Pluperfect". */
  name: string;
  /** One sentence on what it does. */
  explain: string;
  /** Short example sentence in Latin, with macrons. */
  latin: string;
  /** English translation of the example. */
  english: string;
};

export type GrammarGroup = {
  id: string;
  title: string;
  entries: readonly GrammarEntry[];
};

export type GrammarSection = {
  id: string;
  title: string;
  /** Optional in-app link for fuller tables. */
  see?: { href: string; label: string };
  groups: readonly GrammarGroup[];
};

const VERBS: GrammarSection = {
  id: "verbs",
  title: "Verbs",
  see: { href: "#conjugations", label: "Full conjugation tables" },
  groups: [
    {
      id: "tenses",
      title: "Tenses",
      entries: [
        {
          name: "Present",
          explain: "Something happening now or regularly.",
          latin: "Puella cantat.",
          english: "The girl sings (is singing).",
        },
        {
          name: "Imperfect",
          explain: "An ongoing or repeated action in the past.",
          latin: "Puella cantābat.",
          english: "The girl was singing.",
        },
        {
          name: "Future",
          explain: "Something that will happen.",
          latin: "Puella cantābit.",
          english: "The girl will sing.",
        },
        {
          name: "Perfect",
          explain: "A completed action in the past.",
          latin: "Puella cantāvit.",
          english: "The girl sang (has sung).",
        },
        {
          name: "Pluperfect",
          explain: "An action already finished before another past moment.",
          latin: "Puella iam cantāverat.",
          english: "The girl had already sung.",
        },
        {
          name: "Future perfect",
          explain: "An action that will be finished before a point in the future.",
          latin: "Sī cantāveris, gaudēbō.",
          english: "If you sing (will have sung), I will be glad.",
        },
      ],
    },
    {
      id: "voice",
      title: "Voice",
      entries: [
        {
          name: "Active",
          explain: "The subject does the action.",
          latin: "Canis puerum mordet.",
          english: "The dog bites the boy.",
        },
        {
          name: "Passive",
          explain: "The subject receives the action.",
          latin: "Puer ā cane mordētur.",
          english: "The boy is bitten by the dog.",
        },
        {
          name: "Deponent",
          explain: "Passive endings, but an active meaning.",
          latin: "Mīlitēs ducem sequuntur.",
          english: "The soldiers follow the general.",
        },
      ],
    },
    {
      id: "moods",
      title: "Moods",
      entries: [
        {
          name: "Indicative",
          explain: "States a fact or asks a question.",
          latin: "Via longa est.",
          english: "The road is long.",
        },
        {
          name: "Imperative",
          explain: "Gives a command.",
          latin: "Audīte, discipulī!",
          english: "Listen, students!",
        },
        {
          name: "Subjunctive",
          explain: "Presents a wish, purpose, or possibility rather than a fact.",
          latin: "Gaudeāmus!",
          english: "Let us rejoice!",
        },
      ],
    },
    {
      id: "subjunctive",
      title: "Subjunctive tenses",
      entries: [
        {
          name: "Present",
          explain: "Wishes, let us, and purpose after a present main verb.",
          latin: "Venit ut amīcum videat.",
          english: "He comes to see his friend.",
        },
        {
          name: "Imperfect",
          explain: "Purpose after a past main verb, and unreal present conditions.",
          latin: "Sī dīves essem, vīllam emerem.",
          english: "If I were rich, I would buy a villa.",
        },
        {
          name: "Perfect",
          explain: "An earlier action after a present main verb, often in indirect questions.",
          latin: "Nescio quid fēcerit.",
          english: "I don't know what he did.",
        },
        {
          name: "Pluperfect",
          explain: "An earlier action after a past main verb, and unreal past conditions.",
          latin: "Sī hoc scīvissem, nōn vēnissem.",
          english: "If I had known this, I would not have come.",
        },
      ],
    },
    {
      id: "infinitives",
      title: "Infinitives",
      entries: [
        {
          name: "Present active",
          explain: "To do something.",
          latin: "Errāre hūmānum est.",
          english: "To err is human.",
        },
        {
          name: "Present passive",
          explain: "To be done.",
          latin: "Omnēs amārī volunt.",
          english: "Everyone wants to be loved.",
        },
        {
          name: "Perfect active",
          explain: "To have done; in reported speech, an earlier action.",
          latin: "Dīcit mīlitēs fūgisse.",
          english: "He says that the soldiers fled.",
        },
        {
          name: "Perfect passive",
          explain: "To have been done.",
          latin: "Audīvimus urbem captam esse.",
          english: "We heard that the city had been captured.",
        },
        {
          name: "Future active",
          explain: "To be about to do; in reported speech, a later action.",
          latin: "Dīcit sē ventūrum esse.",
          english: "He says that he will come.",
        },
      ],
    },
    {
      id: "participles",
      title: "Participles",
      entries: [
        {
          name: "Present active",
          explain: "Doing something at the same time (English -ing).",
          latin: "Puellam cantantem audīvī.",
          english: "I heard the girl singing.",
        },
        {
          name: "Perfect passive",
          explain: "Having been done (English -ed).",
          latin: "Urbs capta ardēbat.",
          english: "The captured city was burning.",
        },
        {
          name: "Future active",
          explain: "About to do something.",
          latin: "Moritūrī tē salūtant.",
          english: "Those about to die salute you.",
        },
      ],
    },
    {
      id: "verbal-nouns",
      title: "Gerund, gerundive, supine",
      entries: [
        {
          name: "Gerund",
          explain: "A verb used as a noun (English -ing).",
          latin: "Legendō discimus.",
          english: "We learn by reading.",
        },
        {
          name: "Gerundive",
          explain: "An adjective meaning to be done; with sum it means must.",
          latin: "Carthāgō dēlenda est.",
          english: "Carthage must be destroyed.",
        },
        {
          name: "Supine",
          explain: "Shows purpose after a verb of motion.",
          latin: "Spectātum veniunt.",
          english: "They come to watch.",
        },
      ],
    },
    {
      id: "constructions",
      title: "Constructions",
      entries: [
        {
          name: "Indirect statement",
          explain: "Reported speech: the subject goes into the accusative and the verb becomes an infinitive.",
          latin: "Dīcit hostēs adesse.",
          english: "He says that the enemy is near.",
        },
        {
          name: "Ablative absolute",
          explain: "A noun and participle in the ablative that set the scene.",
          latin: "Urbe captā, Rōmānī discessērunt.",
          english: "With the city captured, the Romans left.",
        },
      ],
    },
  ],
};

const NOUNS: GrammarSection = {
  id: "nouns",
  title: "Nouns",
  see: { href: "#declensions", label: "Full declension tables" },
  groups: [
    {
      id: "cases",
      title: "Cases",
      entries: [
        {
          name: "Nominative",
          explain: "The subject of the verb, or a noun after sum.",
          latin: "Agricola labōrat.",
          english: "The farmer works.",
        },
        {
          name: "Genitive",
          explain: "Shows possession or relation (English of or 's).",
          latin: "Liber puerī novus est.",
          english: "The boy's book is new.",
        },
        {
          name: "Dative",
          explain: "The indirect object (English to or for).",
          latin: "Puellae rosam dō.",
          english: "I give a rose to the girl.",
        },
        {
          name: "Accusative",
          explain: "The direct object, and the object of prepositions like ad and per.",
          latin: "Mīles hastam iacit.",
          english: "The soldier throws the spear.",
        },
        {
          name: "Ablative",
          explain: "Expresses by, with, from, in, or on, often after a preposition.",
          latin: "Cum amīcīs ambulō.",
          english: "I walk with my friends.",
        },
        {
          name: "Vocative",
          explain: "Addresses someone directly.",
          latin: "Quid agis, Mārce?",
          english: "How are you, Marcus?",
        },
        {
          name: "Locative",
          explain: "Place where for towns, cities, small islands, and domus, with no preposition.",
          latin: "Rōmae habitat.",
          english: "He lives in Rome.",
        },
      ],
    },
    {
      id: "declensions",
      title: "Declensions",
      entries: [
        {
          name: "First",
          explain: "Mostly feminine nouns in -a, genitive -ae.",
          latin: "Puellae in viā ambulant.",
          english: "The girls walk in the street.",
        },
        {
          name: "Second",
          explain: "Masculine nouns in -us or -er and neuter nouns in -um, genitive -ī.",
          latin: "Servī in agrō labōrant.",
          english: "The slaves work in the field.",
        },
        {
          name: "Third",
          explain: "Nouns of any gender with varied nominatives, genitive -is.",
          latin: "Rēx mīlitēs laudat.",
          english: "The king praises the soldiers.",
        },
        {
          name: "Fourth",
          explain: "Mostly masculine nouns in -us, genitive -ūs, easily mistaken for the second.",
          latin: "Nāvis in portū est.",
          english: "The ship is in the harbor.",
        },
        {
          name: "Fifth",
          explain: "A few nouns in -ēs, genitive -eī, such as rēs, diēs, and spēs.",
          latin: "Spem nōn āmīsī.",
          english: "I have not lost hope.",
        },
      ],
    },
    {
      id: "gender",
      title: "Gender",
      entries: [
        {
          name: "Masculine",
          explain: "Male beings and most second-declension nouns in -us.",
          latin: "Dominus bonus est.",
          english: "The master is good.",
        },
        {
          name: "Feminine",
          explain: "Female beings, most first-declension nouns, and names of towns and trees.",
          latin: "Rōma antīqua est.",
          english: "Rome is ancient.",
        },
        {
          name: "Neuter",
          explain: "Neither: nominative and accusative are alike, and the plural ends in -a.",
          latin: "Templa alta sunt.",
          english: "The temples are tall.",
        },
      ],
    },
    {
      id: "case-uses",
      title: "Case uses",
      entries: [
        {
          name: "Dative of possession",
          explain: "The dative with sum shows who has something.",
          latin: "Nōmen mihi est Mārcus.",
          english: "My name is Marcus.",
        },
        {
          name: "Dative with verbs",
          explain: "Some verbs, such as pāreō, crēdō, and faveō, take a dative object.",
          latin: "Mīlitēs ducī pārent.",
          english: "The soldiers obey the general.",
        },
        {
          name: "Partitive genitive",
          explain: "The genitive names the whole that a part is taken from.",
          latin: "Pars mīlitum fūgit.",
          english: "Part of the soldiers fled.",
        },
        {
          name: "Ablative of means",
          explain: "The ablative alone names the thing used to do something.",
          latin: "Gladiō pugnat.",
          english: "He fights with a sword.",
        },
        {
          name: "Ablative of agent",
          explain: "Ā or ab with the ablative names the person who does a passive action.",
          latin: "Urbs ā Rōmānīs capta est.",
          english: "The city was captured by the Romans.",
        },
        {
          name: "Ablative of manner",
          explain: "Cum with the ablative shows how something is done.",
          latin: "Magnā cum cūrā labōrat.",
          english: "He works with great care.",
        },
      ],
    },
    {
      id: "place-time",
      title: "Place and time",
      entries: [
        {
          name: "Place where",
          explain: "In with the ablative shows where something is.",
          latin: "In hortō sedet.",
          english: "She sits in the garden.",
        },
        {
          name: "Place to which",
          explain: "Ad or in with the accusative shows motion toward or into.",
          latin: "In forum currit.",
          english: "He runs into the forum.",
        },
        {
          name: "Place from which",
          explain: "Ā, ab, ē, ex, or dē with the ablative shows motion away.",
          latin: "Ex urbe fūgērunt.",
          english: "They fled from the city.",
        },
        {
          name: "Time when",
          explain: "The ablative alone shows when something happens.",
          latin: "Prīmā lūce discessērunt.",
          english: "They left at dawn.",
        },
        {
          name: "Duration of time",
          explain: "The accusative alone shows how long something lasts.",
          latin: "Trēs hōrās dormīvit.",
          english: "He slept for three hours.",
        },
      ],
    },
  ],
};

const ADJECTIVES: GrammarSection = {
  id: "adjectives",
  title: "Adjectives",
  groups: [
    {
      id: "declensions",
      title: "Declensions",
      entries: [
        {
          name: "First and second",
          explain:
            "Masculine and neuter decline like the second declension, feminine like the first: bonus, bona, bonum.",
          latin: "Servus bonus et ancilla bona labōrant.",
          english: "The good slave and the good maid work.",
        },
        {
          name: "In -er",
          explain: "Some masculines end in -er, and many drop the e in other forms: pulcher, pulchra, pulchrum.",
          latin: "Puella pulchra cantat.",
          english: "The beautiful girl sings.",
        },
        {
          name: "Third, two endings",
          explain: "One form for masculine and feminine and another for neuter: fortis, forte.",
          latin: "Fortēs fortūna adiuvat.",
          english: "Fortune helps the brave.",
        },
        {
          name: "Third, one ending",
          explain: "One nominative for every gender, with the stem shown by the genitive: fēlīx, fēlīcis.",
          latin: "Ingēns templum vīdimus.",
          english: "We saw a huge temple.",
        },
      ],
    },
    {
      id: "agreement",
      title: "Agreement",
      entries: [
        {
          name: "With the noun",
          explain: "An adjective matches its noun in gender, number, and case, but not always in ending.",
          latin: "Agricola bonus labōrat.",
          english: "The good farmer works.",
        },
        {
          name: "After sum",
          explain: "An adjective after sum agrees with the subject.",
          latin: "Rosae pulchrae sunt.",
          english: "The roses are beautiful.",
        },
        {
          name: "As a noun",
          explain: "An adjective alone can stand for people or things: bonī, good men; multa, many things.",
          latin: "Multa vīdī.",
          english: "I have seen many things.",
        },
      ],
    },
    {
      id: "comparison",
      title: "Comparison",
      entries: [
        {
          name: "Comparative",
          explain: "Add -ior (neuter -ius) to the stem and decline it in the third declension: altior, altius.",
          latin: "Hic mōns altior est quam ille.",
          english: "This mountain is higher than that one.",
        },
        {
          name: "Superlative",
          explain: "Add -issimus to the stem: altissimus, fortissimus.",
          latin: "Hic mōns altissimus est.",
          english: "This mountain is the highest.",
        },
        {
          name: "In -er and -lis",
          explain: "Adjectives in -er add -rimus, and six in -lis add -limus: pulcherrimus, facillimus.",
          latin: "Rōma urbs pulcherrima est.",
          english: "Rome is a very beautiful city.",
        },
        {
          name: "Irregular",
          explain: "A few common adjectives are irregular: bonus, melior, optimus; malus, peior, pessimus.",
          latin: "Hic liber melior est.",
          english: "This book is better.",
        },
      ],
    },
  ],
};

const ADVERBS: GrammarSection = {
  id: "adverbs",
  title: "Adverbs",
  groups: [
    {
      id: "formation",
      title: "Formation",
      entries: [
        {
          name: "First and second",
          explain: "Adjectives of the first and second declensions add -ē to the stem: laetus, laetē.",
          latin: "Puerī laetē lūdunt.",
          english: "The boys play happily.",
        },
        {
          name: "Third",
          explain: "Third-declension adjectives add -iter to the stem: fortis, fortiter.",
          latin: "Mīlitēs fortiter pugnant.",
          english: "The soldiers fight bravely.",
        },
        {
          name: "Third in -ns",
          explain: "Adjectives in -ns add only -er to the stem: sapiēns, sapienter.",
          latin: "Senex sapienter loquitur.",
          english: "The old man speaks wisely.",
        },
        {
          name: "Irregular",
          explain: "A few common adverbs are irregular: bonus gives bene, and malus gives male.",
          latin: "Bene dīxistī.",
          english: "You spoke well.",
        },
      ],
    },
    {
      id: "comparison",
      title: "Comparison",
      entries: [
        {
          name: "Comparative",
          explain: "Add -ius to the stem in every declension: laetius, fortius.",
          latin: "Hodiē celerius currit.",
          english: "Today he runs faster.",
        },
        {
          name: "Superlative",
          explain: "Change the superlative adjective's -us to -ē: laetissimus, laetissimē; fortissimus, fortissimē.",
          latin: "Fortissimē pugnāvērunt.",
          english: "They fought very bravely.",
        },
      ],
    },
  ],
};

export const GRAMMAR_SECTIONS: readonly GrammarSection[] = [VERBS, NOUNS, ADJECTIVES, ADVERBS];
