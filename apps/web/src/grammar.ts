/**
 * Quick-reference content for the Grammar page. Each section (Verbs, and later Nouns, Adjectives, ...) holds short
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

export const GRAMMAR_SECTIONS: readonly GrammarSection[] = [VERBS];
