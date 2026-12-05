/**
 * Content for the Grammar page. Each section (Verbs, and later Nouns, Adjectives, ...) holds topic groups, and each
 * topic explains one form with an English example, Latin examples, and how the form is built.
 *
 * In `english`, wrap the words that show the form in asterisks: `"When we arrived, he *had left*."`
 * UI copy rule: no em dashes anywhere (see CLAUDE.md).
 */

export type LatinExample = {
  /** Latin sentence or phrase, with macrons. */
  la: string;
  /** English translation. */
  en: string;
};

export type GrammarTopic = {
  id: string;
  name: string;
  /** Traditional Latin or alternative name, shown beside the English one. */
  aka?: string;
  /** What the form does, in a sentence or two. */
  summary: string;
  /** English example; `*starred*` words are highlighted. */
  english: string;
  latin: readonly LatinExample[];
  /** How the form is built. */
  formation?: string;
  /** A sample set of forms, usually from amō. */
  forms?: string;
  note?: string;
  /** In-app link for more detail, e.g. `{ href: "#conjugations", label: "Conjugations" }`. */
  see?: { href: string; label: string };
};

export type GrammarGroup = {
  id: string;
  title: string;
  intro?: string;
  topics: readonly GrammarTopic[];
};

export type GrammarSection = {
  id: string;
  title: string;
  intro: string;
  groups: readonly GrammarGroup[];
};

const VERBS: GrammarSection = {
  id: "verbs",
  title: "Verbs",
  intro:
    "A Latin verb changes its ending to show who acts, when, whether the action is a fact, a command, or an idea, and whether the subject acts or is acted on. English does most of this with helper words such as had, will, was, and be. Examples below use amō, amāre, amāvī, amātum (love) unless noted.",
  groups: [
    {
      id: "basics",
      title: "The basics",
      topics: [
        {
          id: "person-number",
          name: "Person and number",
          summary:
            "The ending tells you the subject: I, you, he/she/it, we, you (plural), or they. Because of this, Latin usually leaves the pronoun out.",
          english: "*She sings*, but *they sing*.",
          latin: [
            { la: "Cantat.", en: "She sings (or he sings)." },
            { la: "Cantant.", en: "They sing." },
          ],
          formation: "Active endings: -ō or -m (I), -s (you), -t (he, she, it), -mus (we), -tis (you all), -nt (they).",
          forms: "amō, amās, amat, amāmus, amātis, amant",
          note: "English marks person only in he/she/it (sings). Latin marks every person.",
        },
        {
          id: "principal-parts",
          name: "Principal parts",
          summary:
            "Dictionaries list four forms of each verb. Together they give every stem you need to build the other forms.",
          english: "English has them too: *sing, sang, sung* and *go, went, gone*.",
          latin: [{ la: "amō, amāre, amāvī, amātum", en: "I love, to love, I loved, loved" }],
          formation:
            "1st: present (I love). 2nd: present infinitive, which gives the present stem (amā-). 3rd: perfect (I loved), which gives the perfect stem (amāv-). 4th: supine or perfect passive participle, which gives the participle stem (amāt-).",
        },
        {
          id: "conjugations",
          name: "Conjugations",
          summary:
            "Verbs fall into four groups, called conjugations, by the vowel of the present stem. The group decides which endings a verb uses in the present, imperfect, and future.",
          english: "English has regular groups too: *walk, walked* versus *sing, sang*.",
          latin: [
            { la: "amāre (I), monēre (II), dūcere (III), capere (III -iō), audīre (IV)", en: "to love, to warn, to lead, to take, to hear" },
          ],
          see: { href: "#conjugations", label: "Conjugation tables" },
        },
      ],
    },
    {
      id: "tenses",
      title: "Tenses",
      intro:
        "The six tenses of the indicative. The first three are built on the present stem, the last three on the perfect stem.",
      topics: [
        {
          id: "present",
          name: "Present",
          aka: "praesēns",
          summary: "An action happening now, or one that happens regularly.",
          english: "The girl *walks* in the garden. (Also: *is walking*, *does walk*.)",
          latin: [{ la: "Puella in hortō ambulat.", en: "The girl walks (is walking) in the garden." }],
          formation: "Present stem + personal endings.",
          forms: "amō, amās, amat, amāmus, amātis, amant",
          note: "One Latin form covers all three English versions: walks, is walking, does walk.",
        },
        {
          id: "imperfect",
          name: "Imperfect",
          aka: "imperfectum",
          summary:
            "An ongoing, repeated, or habitual action in the past. The name means unfinished: the action is shown in progress.",
          english: "The boys *were playing* in the street. We *used to play* there every day.",
          latin: [
            { la: "Puerī in viā lūdēbant.", en: "The boys were playing in the street." },
            { la: "Cotīdiē ibi lūdēbāmus.", en: "We used to play there every day." },
          ],
          formation: "Present stem + -ba- + endings. Third and fourth conjugations use -ēba- (dūcēbam, audiēbam).",
          forms: "amābam, amābās, amābat, amābāmus, amābātis, amābant",
        },
        {
          id: "future",
          name: "Future",
          aka: "futūrum",
          summary: "An action that will happen.",
          english: "Tomorrow we *will walk* to the city.",
          latin: [{ la: "Crās ad urbem ambulābimus.", en: "Tomorrow we will walk to the city." }],
          formation:
            "First and second conjugations: present stem + -bō, -bis, -bit, -bimus, -bitis, -bunt. Third and fourth: -am, -ēs, -et, -ēmus, -ētis, -ent (dūcam, audiam).",
          forms: "amābō, amābis, amābit, amābimus, amābitis, amābunt",
          note: "Watch the third conjugation: dūcet is future (he will lead), while dūcit is present (he leads).",
        },
        {
          id: "perfect",
          name: "Perfect",
          aka: "perfectum",
          summary:
            "A completed action. It covers both the English simple past (I loved) and the present perfect (I have loved).",
          english: "Caesar *conquered* Gaul. I *have finished* the letter.",
          latin: [
            { la: "Caesar Galliam vīcit.", en: "Caesar conquered Gaul." },
            { la: "Epistulam cōnfēcī.", en: "I have finished the letter." },
          ],
          formation: "Perfect stem (3rd principal part without -ī) + -ī, -istī, -it, -imus, -istis, -ērunt.",
          forms: "amāvī, amāvistī, amāvit, amāvimus, amāvistis, amāvērunt",
          note: "The perfect stem is often irregular, so learn the 3rd principal part: vincō, vīcī; capiō, cēpī.",
        },
        {
          id: "pluperfect",
          name: "Pluperfect",
          aka: "plūsquamperfectum",
          summary:
            "An action already finished before another past moment: the past before the past. The name means more than perfect.",
          english: "When we arrived, the messenger *had* already *left*.",
          latin: [{ la: "Ubi advēnimus, nūntius iam discesserat.", en: "When we arrived, the messenger had already left." }],
          formation: "Perfect stem + -eram, -erās, -erat, -erāmus, -erātis, -erant (the imperfect of sum).",
          forms: "amāveram, amāverās, amāverat, amāverāmus, amāverātis, amāverant",
        },
        {
          id: "future-perfect",
          name: "Future perfect",
          aka: "futūrum exāctum",
          summary: "An action that will be finished before some point in the future.",
          english: "By Friday I *will have finished* the book.",
          latin: [{ la: "Sī hoc fēceris, laetus erō.", en: "If you do this (literally: will have done), I will be happy." }],
          formation: "Perfect stem + -erō, -eris, -erit, -erimus, -eritis, -erint (like the future of sum, but -erint).",
          forms: "amāverō, amāveris, amāverit, amāverimus, amāveritis, amāverint",
          note: "Latin is strict about time in if and when clauses. Where English says if you do, Latin often says if you will have done.",
        },
      ],
    },
    {
      id: "voice",
      title: "Voice",
      intro: "Voice tells you whether the subject does the action or receives it.",
      topics: [
        {
          id: "active",
          name: "Active",
          summary: "The subject does the action.",
          english: "The dog *bites* the boy.",
          latin: [{ la: "Canis puerum mordet.", en: "The dog bites the boy." }],
          formation: "The ordinary endings: -ō/-m, -s, -t, -mus, -tis, -nt.",
        },
        {
          id: "passive",
          name: "Passive",
          summary:
            "The subject receives the action. The doer, if named, is in the ablative: ā or ab + ablative for a person, the plain ablative for a thing.",
          english: "The boy *is bitten* by the dog. The city *was captured* by the Romans.",
          latin: [
            { la: "Puer ā cane mordētur.", en: "The boy is bitten by the dog." },
            { la: "Urbs ā Rōmānīs capta est.", en: "The city was captured by the Romans." },
            { la: "Gladiō vulnerātus est.", en: "He was wounded by (with) a sword." },
          ],
          formation:
            "Present, imperfect, and future: passive endings -r, -ris, -tur, -mur, -minī, -ntur (amor, amābar, amābor). Perfect, pluperfect, and future perfect: perfect passive participle + sum, eram, or erō (amātus est, amātus erat, amātus erit).",
          forms: "amor, amāris, amātur, amāmur, amāminī, amantur",
          note: "In amātus est the participle agrees with the subject: amāta est (she was loved), amātī sunt (they were loved).",
        },
        {
          id: "deponent",
          name: "Deponent verbs",
          summary:
            "Verbs with passive endings but active meanings. You can spot them in the dictionary: their principal parts end in -or, -ī, and sum.",
          english: "The soldiers *follow* the general. (English has no matching verb type.)",
          latin: [
            { la: "Mīlitēs ducem sequuntur.", en: "The soldiers follow the general." },
            { la: "Cōnsul populum hortātus est.", en: "The consul encouraged the people." },
          ],
          formation: "Passive endings throughout, translated actively. sequor, sequī, secūtus sum (follow); hortor, hortārī, hortātus sum (encourage).",
          forms: "sequor, sequeris, sequitur, sequimur, sequiminī, sequuntur",
          note: "The perfect participle of a deponent is active: secūtus means having followed, not having been followed.",
        },
      ],
    },
    {
      id: "moods",
      title: "Moods",
      intro: "Mood tells you how the speaker presents the action: as a fact, as a command, or as something wished, possible, or intended.",
      topics: [
        {
          id: "indicative",
          name: "Indicative",
          summary: "States facts and asks plain questions. All six tenses above are indicative.",
          english: "The road *is* long. Where *is* Marcus?",
          latin: [
            { la: "Via longa est.", en: "The road is long." },
            { la: "Ubi est Mārcus?", en: "Where is Marcus?" },
          ],
        },
        {
          id: "imperative",
          name: "Imperative",
          summary: "Gives a command. It has a singular form for one person and a plural for more than one.",
          english: "*Listen*, students! *Don't be* afraid.",
          latin: [
            { la: "Audīte, discipulī!", en: "Listen, students!" },
            { la: "Nōlī timēre.", en: "Don't be afraid (to one person)." },
          ],
          formation:
            "Singular: the present stem (amā, monē, audī; third conjugation rege). Plural: add -te (amāte, monēte, audīte; third conjugation regite). Negative: nōlī or nōlīte + infinitive.",
          forms: "amā, amāte",
          note: "Four common verbs drop the final -e in the singular: dīc (say), dūc (lead), fac (do), fer (carry).",
        },
        {
          id: "subjunctive",
          name: "Subjunctive",
          summary:
            "Presents an action as wished, possible, intended, or unreal rather than as plain fact. It appears in main clauses (wishes, let us ...) and in many kinds of subordinate clause (purpose, result, cum, indirect questions, conditions). It has four tenses, below.",
          english: "If I *were* rich ... *Long live* the king! I insist that he *be* present.",
          latin: [
            { la: "Vīvat rēx!", en: "Long live the king!" },
            { la: "Gaudeāmus igitur.", en: "Let us therefore rejoice." },
          ],
          note: "English keeps only traces of its subjunctive (if I were, God save the queen). Latin uses it constantly.",
        },
      ],
    },
    {
      id: "subjunctive-tenses",
      title: "Subjunctive tenses",
      intro:
        "The subjunctive has no future. In subordinate clauses its tense follows the main verb: present or perfect after a present or future main verb, imperfect or pluperfect after a past one (the sequence of tenses).",
      topics: [
        {
          id: "present-subjunctive",
          name: "Present subjunctive",
          summary: "Wishes, commands to ourselves (let us), and purpose or other clauses after a present or future main verb.",
          english: "*Let us rejoice*! He comes so that he *may see* his friend.",
          latin: [
            { la: "Gaudeāmus!", en: "Let us rejoice!" },
            { la: "Venit ut amīcum videat.", en: "He comes to see his friend (so that he may see)." },
          ],
          formation:
            "First conjugation changes the vowel to -e- (amem). Others add -a- (moneam, dūcam, capiam, audiam).",
          forms: "amem, amēs, amet, amēmus, amētis, ament",
          note: "A memory aid for the vowel: we fear a liar (-ea-, -a-, -ia-, -ia-), with -e- for the first conjugation.",
        },
        {
          id: "imperfect-subjunctive",
          name: "Imperfect subjunctive",
          summary:
            "Purpose and other clauses after a past main verb, and conditions that are unreal in the present (if I were ..., I would ...).",
          english: "If I *were* rich, I *would buy* a villa.",
          latin: [
            { la: "Sī dīves essem, vīllam emerem.", en: "If I were rich, I would buy a villa." },
            { la: "Vēnit ut amīcum vidēret.", en: "He came to see his friend." },
          ],
          formation: "Present active infinitive + -m, -s, -t, -mus, -tis, -nt.",
          forms: "amārem, amārēs, amāret, amārēmus, amārētis, amārent",
        },
        {
          id: "perfect-subjunctive",
          name: "Perfect subjunctive",
          summary:
            "A completed action in a subordinate clause after a present or future main verb, often in indirect questions. Also used for negative commands with nē.",
          english: "I don't know what he *has done* (or *did*).",
          latin: [
            { la: "Nescio quid fēcerit.", en: "I don't know what he did." },
            { la: "Nē timueris.", en: "Don't be afraid." },
          ],
          formation: "Perfect stem + -erim, -erīs, -erit, -erīmus, -erītis, -erint.",
          forms: "amāverim, amāverīs, amāverit, amāverīmus, amāverītis, amāverint",
        },
        {
          id: "pluperfect-subjunctive",
          name: "Pluperfect subjunctive",
          summary:
            "A completed action before a past main verb, and conditions that are unreal in the past (if I had ..., I would have ...). Common in cum clauses.",
          english: "If I *had known* this, I *would* not *have come*.",
          latin: [
            { la: "Sī hoc scīvissem, nōn vēnissem.", en: "If I had known this, I would not have come." },
            { la: "Cum Caesar advēnisset, hostēs fūgērunt.", en: "When Caesar had arrived, the enemy fled." },
          ],
          formation: "Perfect active infinitive + -m, -s, -t, -mus, -tis, -nt.",
          forms: "amāvissem, amāvissēs, amāvisset, amāvissēmus, amāvissētis, amāvissent",
        },
      ],
    },
    {
      id: "infinitives",
      title: "Infinitives",
      intro:
        "The infinitive is the to form of the verb. Latin has active and passive infinitives in the present, perfect, and future. Their tense is relative to the main verb.",
      topics: [
        {
          id: "present-infinitive",
          name: "Present active infinitive",
          summary: "To do something. Used as a noun, and after verbs like possum (can), volō (want), and dēbeō (ought).",
          english: "*To err* is human. I can *sail*.",
          latin: [
            { la: "Errāre hūmānum est.", en: "To err is human." },
            { la: "Nāvigāre possum.", en: "I can sail (I am able to sail)." },
          ],
          formation: "The 2nd principal part.",
          forms: "amāre, monēre, dūcere, capere, audīre",
        },
        {
          id: "present-passive-infinitive",
          name: "Present passive infinitive",
          summary: "To be done.",
          english: "Everyone wants *to be loved*.",
          latin: [{ la: "Omnēs amārī volunt.", en: "Everyone wants to be loved." }],
          formation: "Change final -e of the active to -ī (amārī, monērī, audīrī). Third conjugation replaces -ere with -ī (dūcī, capī).",
          forms: "amārī, monērī, dūcī, capī, audīrī",
        },
        {
          id: "perfect-infinitive",
          name: "Perfect active infinitive",
          summary: "To have done. Mostly used in indirect statement for an action before the main verb.",
          english: "He is said *to have fled*.",
          latin: [{ la: "Dīcit mīlitēs fūgisse.", en: "He says that the soldiers fled." }],
          formation: "Perfect stem + -isse.",
          forms: "amāvisse, monuisse, dūxisse, cēpisse, audīvisse",
        },
        {
          id: "perfect-passive-infinitive",
          name: "Perfect passive infinitive",
          summary: "To have been done.",
          english: "The city seems *to have been captured*.",
          latin: [{ la: "Audīvimus urbem captam esse.", en: "We heard that the city had been captured." }],
          formation: "Perfect passive participle + esse. The participle agrees with its subject (urbem captam).",
          forms: "amātus esse",
        },
        {
          id: "future-infinitive",
          name: "Future active infinitive",
          summary: "To be about to do. Used in indirect statement for an action after the main verb.",
          english: "He says that he *will come*. (Literally: himself *to be about to come*.)",
          latin: [{ la: "Dīcit sē ventūrum esse.", en: "He says that he will come." }],
          formation: "Future active participle + esse. The participle agrees with its subject.",
          forms: "amātūrus esse",
          note: "The future passive infinitive (amātum īrī) exists but is rare.",
        },
      ],
    },
    {
      id: "participles",
      title: "Participles",
      intro:
        "Participles are verbal adjectives: they act like verbs (they have tense and voice and can take objects) but decline like adjectives and agree with a noun.",
      topics: [
        {
          id: "present-participle",
          name: "Present active participle",
          summary: "Doing something at the same time as the main verb. English -ing.",
          english: "Don't wake the *sleeping* dog. I heard the girl *singing*.",
          latin: [
            { la: "Nōlī excitāre canem dormientem.", en: "Don't wake the sleeping dog." },
            { la: "Puellam cantantem audīvī.", en: "I heard the girl singing." },
          ],
          formation:
            "Present stem + -ns, genitive -ntis (amāns, amantis). Third and fourth conjugations use -ēns (dūcēns, audiēns). Declines like a third-declension adjective.",
          forms: "amāns, amantis",
        },
        {
          id: "perfect-passive-participle",
          name: "Perfect passive participle",
          summary: "Having been done, before the main verb. English -ed or -en.",
          english: "The *captured* city was burning.",
          latin: [{ la: "Urbs capta ardēbat.", en: "The captured city was burning." }],
          formation: "The 4th principal part with adjective endings -us, -a, -um, like bonus.",
          forms: "amātus, amāta, amātum",
          note: "It is also the building block of the perfect passive tenses (amātus est).",
        },
        {
          id: "future-participle",
          name: "Future active participle",
          summary: "About to do, going to do, or intending to do.",
          english: "We who *are about to die* salute you.",
          latin: [
            { la: "Moritūrī tē salūtant.", en: "Those about to die salute you." },
            { la: "Rōmam itūrus erat.", en: "He was going to go to Rome." },
          ],
          formation: "Participle stem (from the 4th principal part) + -ūrus, -ūra, -ūrum.",
          forms: "amātūrus, amātūra, amātūrum",
        },
      ],
    },
    {
      id: "verbal-nouns",
      title: "Gerund, gerundive, and supine",
      topics: [
        {
          id: "gerund",
          name: "Gerund",
          summary:
            "A verbal noun: the -ing form used as a noun (the art of loving). It has no nominative; Latin uses the infinitive for that.",
          english: "We learn by *reading*. He is eager for *learning*.",
          latin: [
            { la: "Legendō discimus.", en: "We learn by reading." },
            { la: "Cupidus discendī est.", en: "He is eager to learn (eager for learning)." },
          ],
          formation: "Present stem + -ndī, -ndō, -ndum, -ndō (genitive, dative, accusative, ablative). Third and fourth conjugations use -end- (dūcendī, capiendī, audiendī).",
          forms: "amandī, amandō, amandum, amandō",
        },
        {
          id: "gerundive",
          name: "Gerundive",
          summary:
            "A verbal adjective meaning to be done or needing to be done. With sum it expresses obligation (the passive periphrastic); the person who must act is in the dative. With ad it expresses purpose.",
          english: "Carthage *must be destroyed*. I *have to do* this.",
          latin: [
            { la: "Carthāgō dēlenda est.", en: "Carthage must be destroyed." },
            { la: "Hoc mihi faciendum est.", en: "I have to do this (this must be done by me)." },
            { la: "Nāvēs ad urbem capiendam parāvit.", en: "He prepared ships to capture the city." },
          ],
          formation: "Same stem as the gerund, with adjective endings -us, -a, -um.",
          forms: "amandus, amanda, amandum",
        },
        {
          id: "supine",
          name: "Supine",
          summary:
            "A rare verbal noun with two uses: the -um form after verbs of motion to show purpose, and the -ū form with some adjectives.",
          english: "They come *to watch*. Wonderful *to say*!",
          latin: [
            { la: "Spectātum veniunt.", en: "They come to watch." },
            { la: "Mīrābile dictū!", en: "Wonderful to say!" },
          ],
          formation: "The 4th principal part (amātum), or its stem + -ū (amātū).",
          forms: "amātum, amātū",
        },
      ],
    },
    {
      id: "constructions",
      title: "Common constructions",
      intro: "Two everyday constructions built from the forms above.",
      topics: [
        {
          id: "indirect-statement",
          name: "Indirect statement",
          aka: "accusative and infinitive",
          summary:
            "Reported speech or thought. Latin has no word for that here: the subject of the report goes into the accusative and its verb becomes an infinitive.",
          english: "The messenger says *that the enemy is near*.",
          latin: [
            { la: "Nūntius dīcit hostēs adesse.", en: "The messenger says that the enemy is near." },
            { la: "Nūntius dīxit hostēs adesse.", en: "The messenger said that the enemy was near." },
          ],
          note: "Present infinitive: same time as the main verb. Perfect: earlier. Future: later.",
        },
        {
          id: "ablative-absolute",
          name: "Ablative absolute",
          summary:
            "A noun and a participle in the ablative, set apart from the rest of the sentence, giving the time, cause, or circumstances. Translate with when, after, since, or although.",
          english: "*The work done*, we went home.",
          latin: [
            { la: "Urbe captā, Rōmānī discessērunt.", en: "When the city had been captured, the Romans left." },
            { la: "Caesare duce, vīcimus.", en: "With Caesar as leader, we won." },
          ],
          note: "Because sum has no present participle, two nouns or a noun and an adjective can stand alone (Caesare duce).",
        },
      ],
    },
  ],
};

export const GRAMMAR_SECTIONS: readonly GrammarSection[] = [VERBS];

export type HighlightPart = { text: string; strong: boolean };

/** Splits `"I *had left*."` into plain and highlighted parts. */
export function highlightParts(text: string): HighlightPart[] {
  return text
    .split("*")
    .map((part, index) => ({ text: part, strong: index % 2 === 1 }))
    .filter((part) => part.text.length > 0);
}
