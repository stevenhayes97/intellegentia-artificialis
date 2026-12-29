/**
 * Content for the History page, in two sections. Roman history: military and political ranks, era by era, the emperors,
 * and the gods. Christian history: the ecumenical councils, and the popes, whose list is in popes.ts.
 *
 * Each rank gives its Latin title (nominative, with macrons), an English translation, and one sentence on what the
 * holder did. Keep entries short: this is a reference, not a textbook.
 * UI copy rule: no em dashes anywhere (see CLAUDE.md).
 */

import { POPE_ERAS, type PopeEraId } from "./popes.ts";

export type RankEntry = {
  /** Latin title in the nominative, with macrons, e.g. "tribūnus plēbis". */
  latin: string;
  /** English translation of the title. */
  english: string;
  /** One or two sentences on the role. */
  about: string;
};

export type Era<Id extends string = EraId | CouncilEraId | PopeEraId> = {
  id: Id;
  title: string;
  /** Dates, e.g. "509 to 27 BC". */
  dates: string;
  /** One or two sentences on how the era was governed, or on its councils or popes. */
  summary: string;
};

export type EraId = "kingdom" | "republic" | "early-empire" | "late-empire";

export type RankCategory = {
  id: "military" | "political";
  title: string;
  ranks: Readonly<Record<EraId, readonly RankEntry[]>>;
};

export const ERAS: readonly Era<EraId>[] = [
  {
    id: "kingdom",
    title: "Kingdom",
    dates: "753 to 509 BC (traditional dates)",
    summary:
      "Rome under seven kings. Our accounts come from historians writing centuries later, so much of this era is part legend.",
  },
  {
    id: "republic",
    title: "Republic",
    dates: "509 to 27 BC",
    summary:
      "Power shared among magistrates elected for one year at a time, each checked by colleagues and guided by the Senate.",
  },
  {
    id: "early-empire",
    title: "Early Empire",
    dates: "27 BC to AD 284 (the Principate)",
    summary:
      "Augustus kept the old offices of the Republic but held the real power himself as princeps, the first citizen.",
  },
  {
    id: "late-empire",
    title: "Late Empire",
    dates: "AD 284 to 476 in the West (the Dominate)",
    summary:
      "From Diocletian on, the emperor ruled openly as lord, through a large court, and civil and military commands were kept apart.",
  },
];

const MILITARY: RankCategory = {
  id: "military",
  title: "Military ranks",
  ranks: {
    kingdom: [
      {
        latin: "rēx",
        english: "King",
        about: "Supreme commander of the army as well as head of state, judge, and chief priest.",
      },
      {
        latin: "tribūnus celerum",
        english: "Tribune of the Celeres",
        about: "Commanded the Celeres, the king's mounted bodyguard, and ranked next to the king in war.",
      },
      {
        latin: "tribūnus mīlitum",
        english: "Military tribune",
        about:
          "Officers sent, three by each of the three early tribes, to lead the tribes' contingents of foot soldiers.",
      },
      {
        latin: "centuriō",
        english: "Centurion",
        about:
          "Commanded a century (centuria). Tradition credits King Servius Tullius with dividing the army into centuries.",
      },
    ],
    republic: [
      {
        latin: "dictātor",
        english: "Dictator",
        about: "Named in an emergency to hold supreme command over every other magistrate, for at most six months.",
      },
      {
        latin: "magister equitum",
        english: "Master of the Horse",
        about: "The dictator's deputy, chosen by him; at first he led the cavalry while the dictator led the infantry.",
      },
      {
        latin: "cōnsul",
        english: "Consul",
        about: "One of the two chief magistrates elected each year; each normally commanded an army of two legions.",
      },
      {
        latin: "prōcōnsul",
        english: "Proconsul",
        about:
          "A commander whose consular power was extended past his year of office, usually to fight a war or hold a province.",
      },
      {
        latin: "praetor",
        english: "Praetor",
        about: "Magistrate with the power to command, who led smaller armies or the forces of a province.",
      },
      {
        latin: "lēgātus",
        english: "Legate",
        about: "Senior officer appointed to assist a commander; Caesar often put one in charge of each legion.",
      },
      {
        latin: "quaestor",
        english: "Quaestor",
        about: "Kept an army's money and supplies, and could take command when the general was away.",
      },
      {
        latin: "tribūnus mīlitum",
        english: "Military tribune",
        about:
          "One of six senior officers in each legion, often young men starting a public career; many were elected by the people.",
      },
      {
        latin: "praefectus sociōrum",
        english: "Prefect of the allies",
        about: "Roman officer appointed by the consul to command the troops of the Italian allies.",
      },
      {
        latin: "praefectus fabrum",
        english: "Prefect of the engineers",
        about: "A commander's aide in charge of the craftsmen and engineers, and later a trusted member of his staff.",
      },
      {
        latin: "centuriō",
        english: "Centurion",
        about: "Commanded a century; there were sixty in a legion, and they were its most experienced officers.",
      },
      {
        latin: "prīmus pīlus",
        english: "Chief centurion",
        about: "The senior centurion of the legion, who sat in the commander's council of war.",
      },
      {
        latin: "optiō",
        english: "Optio",
        about: "The centurion's deputy, chosen (optare, to choose) by him; he kept order at the rear of the century.",
      },
      {
        latin: "signifer",
        english: "Standard-bearer",
        about: "Carried the standard (signum) that the soldiers of his unit followed in battle.",
      },
      {
        latin: "aquilifer",
        english: "Eagle-bearer",
        about: "Carried the legion's silver eagle, which Marius made the standard of every legion in 104 BC.",
      },
      {
        latin: "decuriō",
        english: "Decurion",
        about: "Cavalry officer; each troop (turma) of thirty horsemen had three, and the senior one led the troop.",
      },
      {
        latin: "imperātor",
        english: "Victorious general",
        about: "Not an office but an honor: soldiers hailed their commander as imperator after a great victory.",
      },
      {
        latin: "mīles gregārius",
        english: "Common soldier",
        about: "A soldier of the ranks (grex, the flock), who served with his own arms in the citizen army.",
      },
    ],
    "early-empire": [
      {
        latin: "imperātor",
        english: "Emperor, commander in chief",
        about: "The emperor held supreme command of every army, and all victories were won under his auspices.",
      },
      {
        latin: "lēgātus legiōnis",
        english: "Legate of the legion",
        about: "Senator, usually a former praetor, appointed by the emperor to command one legion.",
      },
      {
        latin: "tribūnus lāticlāvius",
        english: "Broad-stripe tribune",
        about:
          "A young man of a senatorial family, second in command of the legion, named for the broad purple stripe on his tunic.",
      },
      {
        latin: "praefectus castrōrum",
        english: "Prefect of the camp",
        about: "Third in command, usually a former chief centurion, in charge of the camp, equipment, and training.",
      },
      {
        latin: "tribūnus angusticlāvius",
        english: "Narrow-stripe tribune",
        about:
          "One of five officers of the equestrian order on the legion's staff, named for the narrow stripe on his tunic.",
      },
      {
        latin: "prīmus pīlus",
        english: "Chief centurion",
        about:
          "Senior centurion of the legion, leading the first century of the first cohort; the post could raise him to the equestrian order.",
      },
      {
        latin: "centuriō",
        english: "Centurion",
        about:
          "Commanded a century of about eighty men; a legion had about sixty, ranked in strict order of seniority.",
      },
      {
        latin: "optiō",
        english: "Optio",
        about: "The centurion's second in command, who hoped to be promoted to centurion himself.",
      },
      {
        latin: "signifer",
        english: "Standard-bearer",
        about: "Carried the century's standard and also kept the soldiers' pay and savings.",
      },
      {
        latin: "aquilifer",
        english: "Eagle-bearer",
        about: "Carried the legion's eagle; losing it was the worst disgrace a legion could suffer.",
      },
      {
        latin: "imāginifer",
        english: "Image-bearer",
        about: "Carried a standard with the portrait (imago) of the emperor, a reminder of the soldiers' oath to him.",
      },
      {
        latin: "tesserārius",
        english: "Keeper of the watchword",
        about: "Received the night's password, written on a small tablet (tessera), and passed it on to the guards.",
      },
      {
        latin: "cornicen",
        english: "Horn-blower",
        about: "Sounded signals in camp and battle on the cornu, a large curved horn.",
      },
      {
        latin: "beneficiārius",
        english: "Staff soldier",
        about:
          "A soldier given a post on an officer's staff as a favor (beneficium), often doing police and road duties.",
      },
      {
        latin: "immūnis",
        english: "Exempt soldier",
        about: "A specialist, such as a clerk, surveyor, or medic, excused from heavy labor and sentry duty.",
      },
      {
        latin: "ēvocātus",
        english: "Recalled veteran",
        about: "A veteran invited back into service after his discharge, often for his skill or experience.",
      },
      {
        latin: "mīles gregārius",
        english: "Common soldier",
        about: "A legionary, a Roman citizen who served for twenty years or more as a professional soldier.",
      },
      {
        latin: "praefectus praetōriō",
        english: "Praetorian prefect",
        about: "Commander of the Praetorian Guard, the emperor's guard in Rome, chosen from the equestrian order.",
      },
      {
        latin: "praefectus ālae",
        english: "Prefect of a cavalry wing",
        about: "Equestrian officer commanding an ala, a regiment of auxiliary cavalry recruited from non-citizens.",
      },
      {
        latin: "praefectus cohortis",
        english: "Prefect of a cohort",
        about: "Equestrian officer commanding a cohort of auxiliary infantry.",
      },
      {
        latin: "decuriō",
        english: "Decurion",
        about: "Commanded a turma, a troop of about thirty horsemen, in the auxiliary cavalry or a legion.",
      },
      {
        latin: "praefectus classis",
        english: "Prefect of the fleet",
        about: "Admiral of one of the imperial fleets, such as those based at Misenum and Ravenna.",
      },
    ],
    "late-empire": [
      {
        latin: "magister mīlitum",
        english: "Master of soldiers",
        about:
          "The highest military rank, commanding a field army; by the fifth century these generals often held the real power.",
      },
      {
        latin: "magister peditum",
        english: "Master of the infantry",
        about:
          "One of the two supreme commands Constantine created when he took military command away from the praetorian prefects.",
      },
      {
        latin: "magister equitum",
        english: "Master of the cavalry",
        about: "The second of Constantine's two supreme commands; not the dictator's deputy of the Republic.",
      },
      {
        latin: "comes reī mīlitāris",
        english: "Count for military affairs",
        about: "General commanding a regional field army, such as the Count of the Britains.",
      },
      {
        latin: "dux",
        english: "Duke, leader",
        about: "Commander of the frontier troops in a border province; the word is the source of English duke.",
      },
      {
        latin: "comes domesticōrum",
        english: "Count of the household guard",
        about: "Commander of the domestici, the elite guard of officers attached to the emperor's person.",
      },
      {
        latin: "prōtector domesticus",
        english: "Guard officer",
        about: "Member of the emperor's corps of officer cadets, a school for future commanders.",
      },
      {
        latin: "tribūnus",
        english: "Tribune",
        about: "Commander of a regiment of a few hundred to a thousand men; also called praepositus.",
      },
      {
        latin: "prīmicērius",
        english: "Senior officer",
        about:
          "The highest grade below the tribune; the name means first on the wax tablet (cera) that held the regiment's roll.",
      },
      {
        latin: "ducēnārius",
        english: "Commander of two hundred",
        about: "Officer leading about two hundred men.",
      },
      {
        latin: "centēnārius",
        english: "Commander of a hundred",
        about: "Officer leading about a hundred men, the later title for the old centurion.",
      },
      {
        latin: "circitor",
        english: "Inspector of the watch",
        about: "Made the rounds at night to check that the sentries were awake at their posts.",
      },
      {
        latin: "mīles comitātēnsis",
        english: "Field army soldier",
        about: "Soldier of the mobile armies that marched with the emperor (comitatus) or his generals.",
      },
      {
        latin: "mīles līmitāneus",
        english: "Frontier soldier",
        about: "Soldier stationed along the frontier (limes) to guard the borders, ranked below the field army.",
      },
    ],
  },
};

const POLITICAL: RankCategory = {
  id: "political",
  title: "Political ranks",
  ranks: {
    kingdom: [
      {
        latin: "rēx",
        english: "King",
        about:
          "Chosen for life, not by birth: named by an interrex, voted in by the people, and approved by the Senate.",
      },
      {
        latin: "interrēx",
        english: "Interregent",
        about: "A senator who ruled for five days at a time between the death of one king and the choice of the next.",
      },
      {
        latin: "senātor",
        english: "Senator",
        about: "One of the elders (patres) who advised the king; Romulus is said to have chosen the first hundred.",
      },
      {
        latin: "praefectus urbī",
        english: "Prefect of the city",
        about: "Governed Rome in the king's name while he was away at war.",
      },
    ],
    republic: [
      {
        latin: "cōnsul",
        english: "Consul",
        about: "The two highest magistrates, elected each year; the year was named after them.",
      },
      {
        latin: "praetor",
        english: "Praetor",
        about: "Second in rank to the consuls; ran the law courts and later governed provinces.",
      },
      {
        latin: "aedīlis",
        english: "Aedile",
        about: "Looked after temples, streets, markets, and the grain supply, and put on the public games.",
      },
      {
        latin: "quaestor",
        english: "Quaestor",
        about:
          "The first rung of the ladder of offices (cursus honorum), in charge of the treasury and public accounts.",
      },
      {
        latin: "cēnsor",
        english: "Censor",
        about:
          "Two elected about every five years to count the citizens, assess their property, and revise the roll of the Senate.",
      },
      {
        latin: "tribūnus plēbis",
        english: "Tribune of the plebs",
        about:
          "Ten officers who protected the plebeians; their persons were sacred and they could veto any magistrate.",
      },
      {
        latin: "dictātor",
        english: "Dictator",
        about:
          "A single ruler named by a consul in a crisis, whose orders could not be appealed, for at most six months.",
      },
      {
        latin: "interrēx",
        english: "Interregent",
        about:
          "Still chosen, five days at a time, when both consuls had died or left office before new ones were elected.",
      },
      {
        latin: "prīnceps senātūs",
        english: "Leader of the Senate",
        about: "The senator named first on the roll, who had the honor of speaking first in debate.",
      },
      {
        latin: "senātor",
        english: "Senator",
        about:
          "Member of the Senate, mostly former magistrates, which advised the magistrates and managed money and foreign affairs.",
      },
      {
        latin: "prōpraetor",
        english: "Propraetor",
        about: "A former praetor sent with the powers of a praetor to govern a province.",
      },
      {
        latin: "pontifex maximus",
        english: "Chief priest",
        about: "Head of the state religion, elected by the people for life; Julius Caesar held the post from 63 BC.",
      },
      {
        latin: "decemvir lēgibus scrībundīs",
        english: "Decemvir for writing the laws",
        about: "One of the ten men who replaced the consuls in 451 and 450 BC and wrote the Twelve Tables.",
      },
      {
        latin: "tribūnus mīlitum cōnsulārī potestāte",
        english: "Consular tribune",
        about: "In many years from 444 to 367 BC, three to six of these were elected in place of the two consuls.",
      },
      {
        latin: "triumvir reī pūblicae cōnstituendae",
        english: "Triumvir for restoring the state",
        about: "Antony, Lepidus, and Octavian held this legal office of three men with supreme power from 43 BC.",
      },
    ],
    "early-empire": [
      {
        latin: "prīnceps",
        english: "First citizen",
        about:
          "Augustus's own modest title for his position; historians call the system of rule he founded the Principate.",
      },
      {
        latin: "Augustus",
        english: "Revered one",
        about: "The name the Senate gave Octavian in 27 BC, taken by every emperor after him.",
      },
      {
        latin: "Caesar",
        english: "Caesar",
        about: "The family name of Julius Caesar, which became a title of the emperor and later of his chosen heir.",
      },
      {
        latin: "pater patriae",
        english: "Father of the fatherland",
        about:
          "An honorary title the Senate, the equestrians, and the people gave Augustus in 2 BC, and later many other emperors.",
      },
      {
        latin: "cōnsul",
        english: "Consul",
        about: "Still the highest honor for a senator and still the name of the year, but with little real power.",
      },
      {
        latin: "cōnsul suffectus",
        english: "Replacement consul",
        about: "A consul who took office partway through the year, so that more senators could hold the honor.",
      },
      {
        latin: "praetor",
        english: "Praetor",
        about: "Still ran courts and games; after his year he could command a legion or govern a province.",
      },
      {
        latin: "aedīlis",
        english: "Aedile",
        about: "Still a step on the senatorial career, but the emperor's prefects took over much of the work.",
      },
      {
        latin: "quaestor",
        english: "Quaestor",
        about:
          "Entry office to the Senate; some served as the emperor's own quaestors, reading his letters to the Senate.",
      },
      {
        latin: "tribūnus plēbis",
        english: "Tribune of the plebs",
        about: "Still elected, but the emperor held the power of a tribune (tribunicia potestas) for life.",
      },
      {
        latin: "senātor",
        english: "Senator",
        about: "Member of a Senate of about six hundred, who needed property of a million sesterces.",
      },
      {
        latin: "prōcōnsul",
        english: "Proconsul",
        about: "Senator chosen by lot to govern a peaceful province left to the Senate, such as Africa or Asia.",
      },
      {
        latin: "lēgātus Augustī prō praetōre",
        english: "Imperial governor",
        about: "Senator appointed by the emperor to govern a province with an army, such as Britain or Syria.",
      },
      {
        latin: "prōcūrātor",
        english: "Procurator",
        about: "Equestrian agent of the emperor who managed his money and estates, or governed a small province.",
      },
      {
        latin: "praefectus urbī",
        english: "Prefect of the city",
        about: "Senior senator who kept order in Rome with the urban cohorts and judged cases there.",
      },
      {
        latin: "praefectus Aegyptī",
        english: "Prefect of Egypt",
        about: "Equestrian governor of Egypt; senators could not even visit the province without the emperor's leave.",
      },
      {
        latin: "praefectus annōnae",
        english: "Prefect of the grain supply",
        about: "Made sure that enough grain reached Rome to feed the city.",
      },
      {
        latin: "praefectus vigilum",
        english: "Prefect of the watch",
        about: "Commanded the vigiles, Rome's firefighters and night police.",
      },
    ],
    "late-empire": [
      {
        latin: "Augustus",
        english: "Senior emperor",
        about: "Under Diocletian's Tetrarchy there were two Augusti, one for the East and one for the West.",
      },
      {
        latin: "Caesar",
        english: "Junior emperor",
        about: "Deputy and chosen heir of an Augustus, who ruled part of the empire on his behalf.",
      },
      {
        latin: "dominus",
        english: "Lord",
        about: "The emperor was addressed as dominus noster, our lord, which gave the era its name, the Dominate.",
      },
      {
        latin: "praefectus praetōriō",
        english: "Praetorian prefect",
        about:
          "No longer a soldier: the chief civil official of one of the great prefectures, in charge of taxes and justice.",
      },
      {
        latin: "vicārius",
        english: "Vicar",
        about: "Governed a diocese, a group of provinces, as the deputy (vicarius) of the praetorian prefect.",
      },
      {
        latin: "praeses",
        english: "Governor",
        about: "Governed one of the many small provinces Diocletian created; he had no command over the troops.",
      },
      {
        latin: "magister officiōrum",
        english: "Master of offices",
        about: "Head of the palace departments, the imperial couriers, the arms factories, and the palace guard.",
      },
      {
        latin: "quaestor sacrī palātiī",
        english: "Quaestor of the sacred palace",
        about: "The emperor's chief legal adviser, who drafted his laws.",
      },
      {
        latin: "comes sacrārum largītiōnum",
        english: "Count of the sacred largesses",
        about: "Head of the treasury, the mints, and the gifts of money the emperor paid to soldiers and officials.",
      },
      {
        latin: "comes reī prīvātae",
        english: "Count of the private estate",
        about: "Managed the emperor's own lands and the income they brought in.",
      },
      {
        latin: "praepositus sacrī cubiculī",
        english: "Grand chamberlain",
        about: "Head of the emperor's household, usually a eunuch, and often very influential.",
      },
      {
        latin: "praefectus urbī",
        english: "Prefect of the city",
        about: "Governed the city of Rome and presided over its Senate; from 359 Constantinople had one too.",
      },
      {
        latin: "cōnsul",
        english: "Consul",
        about: "A purely honorary office, often held by the emperor himself, that still gave the year its name.",
      },
      {
        latin: "patricius",
        english: "Patrician",
        about:
          "A personal honor revived by Constantine; with the consulship, the highest dignity a subject could receive.",
      },
      {
        latin: "vir illūstris",
        english: "Illustrious man",
        about:
          "The highest grade of rank, held by the praetorian prefects, the masters of soldiers, and the other great ministers.",
      },
      {
        latin: "vir spectābilis",
        english: "Respectable man",
        about: "The middle grade of rank, held by vicars, dukes, and other senior officials.",
      },
      {
        latin: "vir clārissimus",
        english: "Most distinguished man",
        about: "The basic grade of senatorial rank, held by every senator and by many provincial governors.",
      },
      {
        latin: "dēfēnsor cīvitātis",
        english: "Defender of the city",
        about: "Official created in the 360s to protect ordinary townspeople from the abuses of the powerful.",
      },
    ],
  },
};

export const RANK_CATEGORIES: readonly RankCategory[] = [MILITARY, POLITICAL];

export type Emperor = {
  /** The usual English name, e.g. "Marcus Aurelius". */
  name: string;
  /** Years of rule, e.g. "98 to 117"; after 395, the half of the empire is added: "395 to 423, West". */
  reign: string;
  /** One sentence summing up the reign. */
  about: string;
};

/** The imperial eras, the only ones with emperors. */
export type ImperialEraId = Extract<EraId, "early-empire" | "late-empire">;

/**
 * Emperors in order of accession, era by era. The usual list: co-emperors who ruled in their own right are in it,
 * minor co-rulers and usurpers are left out. After 395 both halves of the empire are listed, up to 476.
 */
export const EMPERORS: Readonly<Record<ImperialEraId, readonly Emperor[]>> = {
  "early-empire": [
    {
      name: "Augustus",
      reign: "27 BC to AD 14",
      about:
        "Ended the civil wars and founded the Principate, ruling for over forty years behind the forms of the Republic.",
    },
    {
      name: "Tiberius",
      reign: "14 to 37",
      about:
        "An able general who grew suspicious and withdrew to Capri, leaving Rome to the prefect Sejanus and to treason trials.",
    },
    {
      name: "Caligula",
      reign: "37 to 41",
      about:
        "Began his reign popular but turned capricious and cruel, and was murdered by officers of his own Praetorian Guard.",
    },
    {
      name: "Claudius",
      reign: "41 to 54",
      about:
        "Made emperor by the Praetorian Guard, he added Britain to the empire and relied on freedmen as his ministers.",
    },
    {
      name: "Nero",
      reign: "54 to 68",
      about:
        "Remembered for the Great Fire of 64 and his punishment of the Christians for it, he took his own life when the army and Senate turned against him.",
    },
    {
      name: "Galba",
      reign: "68 to 69",
      about: "An elderly governor of Spain who rose against Nero and was killed by the Praetorian Guard within months.",
    },
    {
      name: "Otho",
      reign: "69",
      about: "Seized power by having Galba murdered, and took his own life after his army lost to Vitellius.",
    },
    {
      name: "Vitellius",
      reign: "69",
      about: "Proclaimed by the legions on the Rhine, he was killed in Rome when Vespasian's troops took the city.",
    },
    {
      name: "Vespasian",
      reign: "69 to 79",
      about:
        "Founder of the Flavian dynasty, he restored order and the treasury after the civil war and began the Colosseum.",
    },
    {
      name: "Titus",
      reign: "79 to 81",
      about:
        "The general who took Jerusalem in 70; as emperor he faced the eruption of Vesuvius and opened the Colosseum.",
    },
    {
      name: "Domitian",
      reign: "81 to 96",
      about: "An efficient but autocratic ruler whose open contempt for the Senate ended in his assassination.",
    },
    {
      name: "Nerva",
      reign: "96 to 98",
      about:
        "An elderly senator chosen after Domitian's murder, who adopted Trajan and so began the line of adopted emperors.",
    },
    {
      name: "Trajan",
      reign: "98 to 117",
      about:
        "Conquered Dacia and, for a time, Mesopotamia, bringing the empire to its greatest extent; the Senate called him optimus princeps.",
    },
    {
      name: "Hadrian",
      reign: "117 to 138",
      about:
        "Gave up Trajan's eastern conquests, toured nearly every province, and built the wall across northern Britain.",
    },
    {
      name: "Antoninus Pius",
      reign: "138 to 161",
      about:
        "Ruled through a long, peaceful reign without leaving Italy, and pushed the frontier in Britain north to a new wall.",
    },
    {
      name: "Marcus Aurelius",
      reign: "161 to 180",
      about:
        "The philosopher emperor, author of the Meditations, who spent much of his reign at war on the Danube while plague swept the empire.",
    },
    {
      name: "Lucius Verus",
      reign: "161 to 169",
      about:
        "Co-emperor with Marcus Aurelius, the first time Rome had two emperors at once, and nominal leader of the war against Parthia.",
    },
    {
      name: "Commodus",
      reign: "180 to 192",
      about:
        "Son of Marcus Aurelius, he left government to favorites, fought in the arena as a gladiator, and was strangled in a palace plot.",
    },
    {
      name: "Pertinax",
      reign: "193",
      about:
        "A respected general who tried to restore discipline and was killed by the Praetorian Guard after less than three months.",
    },
    {
      name: "Didius Julianus",
      reign: "193",
      about:
        "Bought the throne when the Praetorian Guard sold it to the highest bidder, and was killed about two months later.",
    },
    {
      name: "Septimius Severus",
      reign: "193 to 211",
      about:
        "Won the civil wars that followed, founded the Severan dynasty, favored the army, and died at York on campaign in Britain.",
    },
    {
      name: "Caracalla",
      reign: "198 to 217",
      about:
        "Had his brother Geta murdered, gave Roman citizenship to nearly every free person in the empire, and was killed by his own officers.",
    },
    {
      name: "Geta",
      reign: "209 to 211",
      about:
        "Co-emperor with his father and his brother Caracalla, who had him murdered less than a year after their father's death.",
    },
    {
      name: "Macrinus",
      reign: "217 to 218",
      about:
        "The praetorian prefect behind Caracalla's murder, the first emperor who was not a senator, overthrown within a year.",
    },
    {
      name: "Elagabalus",
      reign: "218 to 222",
      about:
        "A teenage priest of the Syrian sun god Elagabal, whose religious innovations scandalized Rome until the Praetorians killed him.",
    },
    {
      name: "Severus Alexander",
      reign: "222 to 235",
      about:
        "Guided by his mother Julia Mamaea, he was killed by his own troops on the Rhine, which opened fifty years of crisis.",
    },
    {
      name: "Maximinus Thrax",
      reign: "235 to 238",
      about:
        "A soldier risen from the ranks who never came to Rome as emperor, killed by his own men while besieging Aquileia.",
    },
    {
      name: "Gordian I and Gordian II",
      reign: "238",
      about: "Father and son proclaimed in Africa against Maximinus, both dead within a month.",
    },
    {
      name: "Pupienus and Balbinus",
      reign: "238",
      about:
        "Two senators chosen by the Senate to rule jointly, murdered by the Praetorian Guard after about three months.",
    },
    {
      name: "Gordian III",
      reign: "238 to 244",
      about: "Made emperor as a boy of thirteen, he died on campaign against Persia.",
    },
    {
      name: "Philip the Arab",
      reign: "244 to 249",
      about:
        "Made peace with Persia, celebrated Rome's thousandth birthday in 248, and was killed fighting the usurper Decius.",
    },
    {
      name: "Decius",
      reign: "249 to 251",
      about:
        "Ordered every inhabitant of the empire to sacrifice to the gods, and was the first emperor killed in battle against a foreign enemy, the Goths.",
    },
    {
      name: "Trebonianus Gallus",
      reign: "251 to 253",
      about: "Bought peace from the Goths while plague raged, and was killed by his own troops when Aemilian rebelled.",
    },
    {
      name: "Aemilian",
      reign: "253",
      about: "A general on the Danube who marched on Rome and was killed by his own men within three months.",
    },
    {
      name: "Valerian",
      reign: "253 to 260",
      about:
        "Persecuted the Christians and was captured by the Persian king Shapur I, the only emperor to die a prisoner of a foreign enemy.",
    },
    {
      name: "Gallienus",
      reign: "253 to 268",
      about:
        "Co-emperor with his father Valerian and then alone, he watched Gaul and the East break away while he rebuilt the army around mobile cavalry.",
    },
    {
      name: "Claudius II Gothicus",
      reign: "268 to 270",
      about: "Defeated the Goths at Naissus, which earned him the name Gothicus, and died of plague.",
    },
    {
      name: "Quintillus",
      reign: "270",
      about: "Brother of Claudius II, who died within months when the army chose Aurelian instead.",
    },
    {
      name: "Aurelian",
      reign: "270 to 275",
      about:
        "Reunited the empire by defeating Zenobia of Palmyra and the Gallic Empire, walled the city of Rome, and was murdered by his officers.",
    },
    {
      name: "Tacitus",
      reign: "275 to 276",
      about: "An elderly senator chosen after Aurelian's murder, who died after a few months on campaign.",
    },
    {
      name: "Florian",
      reign: "276",
      about:
        "Brother (or half-brother) of Tacitus, killed by his own troops after less than three months when Probus challenged him.",
    },
    {
      name: "Probus",
      reign: "276 to 282",
      about:
        "Drove invaders back across the Rhine and the Danube, put his soldiers to work planting vineyards, and was killed by them.",
    },
    {
      name: "Carus",
      reign: "282 to 283",
      about: "Invaded Persia and took its capital, Ctesiphon, then died in camp, struck by lightning, the story went.",
    },
    {
      name: "Numerian",
      reign: "283 to 284",
      about:
        "Son of Carus, found dead in his closed litter on the march home from Persia, which led the army to choose Diocletian.",
    },
    {
      name: "Carinus",
      reign: "283 to 285",
      about:
        "Elder son of Carus, made emperor the same year as his brother (the exact dates are unknown); he ruled the West and was killed by his own officers in battle against Diocletian.",
    },
  ],
  "late-empire": [
    {
      name: "Diocletian",
      reign: "284 to 305",
      about:
        "Ended the crisis by sharing power in the Tetrarchy and reforming the provinces, army, and taxes, launched the Great Persecution, and retired of his own will.",
    },
    {
      name: "Maximian",
      reign: "286 to 305",
      about:
        "Diocletian's fellow Augustus in the West, who retired with him and later tried, and failed, to take power again.",
    },
    {
      name: "Constantius I",
      reign: "305 to 306",
      about: "Caesar in the West from 293 and then Augustus, father of Constantine, who died at York.",
    },
    {
      name: "Galerius",
      reign: "305 to 311",
      about:
        "Diocletian's successor in the East and the driving force of the Great Persecution, which he ended with an edict of toleration as he lay dying.",
    },
    {
      name: "Severus II",
      reign: "306 to 307",
      about:
        "Made Augustus of the West by Galerius, he was abandoned by his army in Italy and put to death by Maxentius.",
    },
    {
      name: "Constantine I",
      reign: "306 to 337",
      about:
        "The first Christian emperor, who won at the Milvian Bridge in 312, called the Council of Nicaea, and founded Constantinople.",
    },
    {
      name: "Maxentius",
      reign: "306 to 312",
      about: "Son of Maximian, he held Rome and Italy until Constantine defeated him at the Milvian Bridge.",
    },
    {
      name: "Licinius",
      reign: "308 to 324",
      about:
        "Agreed with Constantine in 313 to tolerate Christians, ruled the East, and lost it to Constantine in 324.",
    },
    {
      name: "Maximinus Daia",
      reign: "310 to 313",
      about: "Nephew of Galerius, who renewed the persecution in the East and died soon after his defeat by Licinius.",
    },
    {
      name: "Constantine II",
      reign: "337 to 340",
      about:
        "Eldest son of Constantine, who ruled Gaul, Spain, and Britain, and was killed invading his brother Constans' lands in Italy.",
    },
    {
      name: "Constantius II",
      reign: "337 to 361",
      about:
        "Ruled the East and, from 353, the whole empire, favored the Arian bishops, and died marching against his cousin Julian.",
    },
    {
      name: "Constans",
      reign: "337 to 350",
      about: "Youngest son of Constantine, who ruled the West until the general Magnentius overthrew and killed him.",
    },
    {
      name: "Julian",
      reign: "361 to 363",
      about:
        "Called the Apostate, he tried to restore the worship of the old gods and was killed on campaign in Persia.",
    },
    {
      name: "Jovian",
      reign: "363 to 364",
      about:
        "Chosen by the army in Persia, he gave up eastern lands to bring it home safely and died after eight months.",
    },
    {
      name: "Valentinian I",
      reign: "364 to 375",
      about:
        "A hard soldier who defended the Rhine and the Danube for the West, and died of a stroke while shouting at envoys of the Quadi.",
    },
    {
      name: "Valens",
      reign: "364 to 378",
      about:
        "Valentinian's brother in the East, who let the Goths cross the Danube in 376 and died fighting them at Adrianople.",
    },
    {
      name: "Gratian",
      reign: "367 to 383",
      about:
        "Son of Valentinian, who removed the Altar of Victory from the Senate house and was killed during the revolt of Magnus Maximus.",
    },
    {
      name: "Valentinian II",
      reign: "375 to 392",
      about: "Made emperor at four, he ruled the West under the control of others and was found hanged at Vienne.",
    },
    {
      name: "Theodosius I",
      reign: "379 to 395",
      about:
        "Made Nicene Christianity the religion of the state, banned pagan sacrifice, and was the last emperor to rule the whole empire.",
    },
    {
      name: "Arcadius",
      reign: "395 to 408, East",
      about: "Elder son of Theodosius, a weak ruler dominated by his ministers and his wife Eudoxia.",
    },
    {
      name: "Honorius",
      reign: "395 to 423, West",
      about:
        "Younger son of Theodosius, who ruled from Ravenna while the Visigoths sacked Rome in 410 and Britain was given up.",
    },
    {
      name: "Theodosius II",
      reign: "408 to 450, East",
      about:
        "Reigned for over forty years, in which Constantinople got its great land walls and the laws were collected in the Theodosian Code.",
    },
    {
      name: "Valentinian III",
      reign: "425 to 455, West",
      about:
        "Ruled while his general Aetius held real power and the Vandals took Africa; he murdered Aetius and was murdered by Aetius' men.",
    },
    {
      name: "Marcian",
      reign: "450 to 457, East",
      about: "Refused to keep paying tribute to Attila and called the Council of Chalcedon in 451.",
    },
    {
      name: "Petronius Maximus",
      reign: "455, West",
      about:
        "Seized the throne after Valentinian's murder and was killed by a Roman mob as the Vandals arrived to sack the city.",
    },
    {
      name: "Avitus",
      reign: "455 to 456, West",
      about: "A Gallic noble raised by the Visigoths, deposed by the general Ricimer and made a bishop.",
    },
    {
      name: "Leo I",
      reign: "457 to 474, East",
      about:
        "Sent a vast fleet against the Vandals in 468 that ended in disaster, and broke the power of his general Aspar by having him killed.",
    },
    {
      name: "Majorian",
      reign: "457 to 461, West",
      about:
        "The last vigorous emperor of the West, who lost his fleet to the Vandals and was deposed and put to death by Ricimer.",
    },
    {
      name: "Libius Severus",
      reign: "461 to 465, West",
      about: "A puppet of Ricimer whom the Eastern court never recognized.",
    },
    {
      name: "Anthemius",
      reign: "467 to 472, West",
      about:
        "An Eastern noble sent by Leo I to rule the West, killed when Ricimer took Rome in a civil war between them.",
    },
    {
      name: "Olybrius",
      reign: "472, West",
      about: "Ricimer's last choice of emperor, who died of illness a few months later.",
    },
    {
      name: "Glycerius",
      reign: "473 to 474, West",
      about:
        "A commander of the guard set on the throne by the Burgundian Gundobad, deposed by Julius Nepos and made a bishop.",
    },
    {
      name: "Leo II",
      reign: "474, East",
      about: "Grandson of Leo I, who came to the throne as a child and died within the year.",
    },
    {
      name: "Zeno",
      reign: "474 to 491, East",
      about:
        "An Isaurian general who survived a usurpation and received the Western regalia from Odoacer when the line in the West ended.",
    },
    {
      name: "Julius Nepos",
      reign: "474 to 475, West",
      about:
        "Driven from Italy by his general Orestes, he kept the title in Dalmatia and was still recognized by the East until his murder in 480.",
    },
    {
      name: "Romulus Augustulus",
      reign: "475 to 476, West",
      about:
        "A boy set on the throne by his father Orestes, deposed by Odoacer in 476, the traditional end of the Roman Empire in the West.",
    },
  ],
};

export type God = {
  /** Latin name in the nominative, with macrons, e.g. "Iuppiter". */
  latin: string;
  /** Dictionary entry key of the god, not of a word spelled the same ("Liber3", not "liber4", a book). */
  key: string;
  /** The usual English name, e.g. "Jupiter". */
  english: string;
  /** The Greek god the Romans identified this one with; left out when there was no settled counterpart. */
  greek?: string;
  /** What the god was patron of, with at most one short note after a semicolon. */
  patron: string;
};

export const PANTHEON_SUMMARY =
  "The first twelve are the great gods, honored in pairs at a public banquet for the gods in 217 BC. A Greek name is the god the Romans matched with their own; the match was often loose, since many of these gods had older Italian cults.";

/** The Pantheon topic: the twelve great gods in the order of Livy 22.10, then other gods. */
export const PANTHEON: readonly God[] = [
  {
    latin: "Iuppiter",
    key: "Juppiter",
    english: "Jupiter",
    greek: "Zeus",
    patron: "The sky, thunder, oaths, and the Roman state; king of the gods.",
  },
  {
    latin: "Iūnō",
    key: "Juno",
    english: "Juno",
    greek: "Hera",
    patron: "Marriage, women, and childbirth; queen of the gods.",
  },
  {
    latin: "Neptūnus",
    key: "Neptunus",
    english: "Neptune",
    greek: "Poseidon",
    patron: "The sea and other waters, and horses.",
  },
  {
    latin: "Minerva",
    key: "Minerva",
    english: "Minerva",
    greek: "Athena",
    patron: "Wisdom, crafts, and the arts.",
  },
  {
    latin: "Mārs",
    key: "Mars",
    english: "Mars",
    greek: "Ares",
    patron: "War, and in early Rome the farmer's fields too; father of Romulus.",
  },
  {
    latin: "Venus",
    key: "Venus1",
    english: "Venus",
    greek: "Aphrodite",
    patron: "Love and beauty; mother of Aeneas.",
  },
  {
    latin: "Apollō",
    key: "Apollo",
    english: "Apollo",
    greek: "Apollo",
    patron: "Prophecy, healing, music, poetry, and archery.",
  },
  {
    latin: "Diāna",
    key: "Diana",
    english: "Diana",
    greek: "Artemis",
    patron: "Hunting, wild places, the moon, and childbirth.",
  },
  {
    latin: "Vulcānus",
    key: "Vulcanus",
    english: "Vulcan",
    greek: "Hephaestus",
    patron: "Fire and metalworking.",
  },
  {
    latin: "Vesta",
    key: "Vesta",
    english: "Vesta",
    greek: "Hestia",
    patron: "The hearth, of each home and of Rome itself.",
  },
  {
    latin: "Mercurius",
    key: "Mercurius",
    english: "Mercury",
    greek: "Hermes",
    patron: "Trade, travelers, eloquence, and thieves; messenger of the gods.",
  },
  {
    latin: "Cerēs",
    key: "Ceres",
    english: "Ceres",
    greek: "Demeter",
    patron: "Grain and farming.",
  },
  {
    latin: "Sāturnus",
    key: "Saturnus",
    english: "Saturn",
    greek: "Cronus",
    patron: "Sowing and farming; father of Jupiter.",
  },
  {
    latin: "Ops",
    key: "Ops2",
    english: "Ops",
    greek: "Rhea",
    patron: "Plenty and the harvest; wife of Saturn.",
  },
  {
    latin: "Iānus",
    key: "Janus",
    english: "Janus",
    patron: "Doorways, passages, and beginnings; shown with two faces.",
  },
  {
    latin: "Dīs Pater",
    key: "Dis2",
    english: "Dis, or Pluto",
    greek: "Hades, or Pluto",
    patron: "The underworld and the dead.",
  },
  {
    latin: "Prōserpina",
    key: "Proserpina",
    english: "Proserpina",
    greek: "Persephone",
    patron: "The underworld, as its queen, and the growth of the grain; daughter of Ceres.",
  },
  {
    latin: "Līber",
    key: "Liber3",
    english: "Liber, or Bacchus",
    greek: "Dionysus",
    patron: "Wine and the vine.",
  },
  {
    latin: "Cupīdō",
    key: "cupido",
    english: "Cupid",
    greek: "Eros",
    patron: "Desire and love; son of Venus.",
  },
  {
    latin: "Sōl",
    key: "sol",
    english: "Sol",
    greek: "Helios",
    patron: "The sun.",
  },
  {
    latin: "Lūna",
    key: "luna1",
    english: "Luna",
    greek: "Selene",
    patron: "The moon.",
  },
  {
    latin: "Aurōra",
    key: "aurora",
    english: "Aurora",
    greek: "Eos",
    patron: "The dawn.",
  },
  {
    latin: "Tellūs",
    key: "tellus",
    english: "Tellus",
    greek: "Gaia",
    patron: "The earth.",
  },
  {
    latin: "Quirīnus",
    key: "Quirinus1",
    english: "Quirinus",
    patron: "An early Roman state god whose first role is uncertain; later identified with the deified Romulus.",
  },
  {
    latin: "Bellōna",
    key: "Bellona",
    english: "Bellona",
    greek: "Enyo",
    patron: "War; often called the sister of Mars.",
  },
  {
    latin: "Victōria",
    key: "victoria",
    english: "Victoria",
    greek: "Nike",
    patron: "Victory.",
  },
  {
    latin: "Fortūna",
    key: "fortuna",
    english: "Fortuna",
    greek: "Tyche",
    patron: "Luck and chance, good or bad.",
  },
  {
    latin: "Aesculāpius",
    key: "Aesculapius",
    english: "Aesculapius",
    greek: "Asclepius",
    patron: "Medicine and healing.",
  },
  {
    latin: "Herculēs",
    key: "Hercules",
    english: "Hercules",
    greek: "Heracles",
    patron: "Strength; a hero who became a god.",
  },
  {
    latin: "Iuventās",
    key: "juventas",
    english: "Juventas",
    greek: "Hebe",
    patron: "Youth.",
  },
  {
    latin: "Somnus",
    key: "somnus",
    english: "Somnus",
    greek: "Hypnos",
    patron: "Sleep.",
  },
  {
    latin: "Faunus",
    key: "Faunus",
    english: "Faunus",
    greek: "Pan",
    patron: "Flocks, fields, and woodland; a giver of oracles.",
  },
  {
    latin: "Silvānus",
    key: "Silvanus",
    english: "Silvanus",
    patron: "Woods and the edges of farmland.",
  },
  {
    latin: "Flōra",
    key: "Flora",
    english: "Flora",
    greek: "Chloris",
    patron: "Flowers and blossoming crops.",
  },
  {
    latin: "Pōmōna",
    key: "Pomona",
    english: "Pomona",
    patron: "Fruit and fruit trees.",
  },
  {
    latin: "Vertumnus",
    key: "Vertumnus",
    english: "Vertumnus",
    patron: "The changing seasons.",
  },
  {
    latin: "Palēs",
    key: "Pales",
    english: "Pales",
    patron: "Shepherds and their flocks.",
  },
  {
    latin: "Terminus",
    key: "terminus",
    english: "Terminus",
    patron: "Boundaries and boundary stones.",
  },
  {
    latin: "Portūnus",
    key: "Portunus",
    english: "Portunus",
    greek: "Palaemon",
    patron: "Harbors.",
  },
  {
    latin: "Larēs",
    key: "Lares1",
    english: "Lares",
    patron: "The household, and places such as crossroads; guardian gods.",
  },
  {
    latin: "Penātēs",
    key: "Penates",
    english: "Penates",
    patron: "The household and its stores, and the Roman state; guardian gods.",
  },
];

export type CouncilEraId = "first-millennium" | "middle-ages" | "modern";

export type Council = {
  /** The council's Latin name, with macrons, e.g. "Concilium Tridentīnum". */
  latin: string;
  /** The usual English name. */
  english: string;
  /** Years it sat, e.g. "325" or "680 to 681". */
  dates: string;
  /** One to three sentences on why it met and what it decided. */
  about: string;
};

export const COUNCIL_ERAS: readonly Era<CouncilEraId>[] = [
  {
    id: "first-millennium",
    title: "First millennium",
    dates: "325 to 870",
    summary:
      "Eight councils in the Greek East, backed by the emperors; most of them defined the faith about the Trinity and about Christ.",
  },
  {
    id: "middle-ages",
    title: "Middle Ages",
    dates: "1123 to 1445",
    summary:
      "Nine councils, now in the West and most of them led by a pope, on schisms, reform of the Church, crusades, and reunion with the Greek East.",
  },
  {
    id: "modern",
    title: "Modern era",
    dates: "1512 to 1965",
    summary: "Four councils, from the eve of the Reformation to the twentieth century.",
  },
];

/**
 * The twenty-one ecumenical councils in the Catholic count, in order. Dates follow the Holy See's: vatican.va dates
 * Florence 1439 to 1445, not from the opening at Basel in 1431. "Vaticanum" is written as the Church prints it, with
 * no macrons, since dictionaries disagree on its vowels.
 */
export const COUNCILS: Readonly<Record<CouncilEraId, readonly Council[]>> = {
  "first-millennium": [
    {
      latin: "Concilium Nīcaenum Prīmum",
      english: "First Council of Nicaea",
      dates: "325",
      about:
        "Called by Constantine against the teaching of Arius, it defined that the Son is true God, of one substance with the Father. It gave the Church the Nicene Creed and a common rule for the date of Easter.",
    },
    {
      latin: "Concilium Cōnstantīnopolitānum Prīmum",
      english: "First Council of Constantinople",
      dates: "381",
      about:
        "Called by Theodosius I, it upheld the faith of Nicaea and the divinity of the Holy Spirit. The longer creed said at Mass today is traditionally credited to it.",
    },
    {
      latin: "Concilium Ephesīnum",
      english: "Council of Ephesus",
      dates: "431",
      about:
        "Condemned Nestorius, bishop of Constantinople, and upheld Mary's title Mother of God (in Greek, Theotokos). St. Cyril of Alexandria presided on behalf of Pope Celestine I.",
    },
    {
      latin: "Concilium Chalcēdonēnse",
      english: "Council of Chalcedon",
      dates: "451",
      about:
        "Defined that Christ is one person in two natures, divine and human, in line with a letter of Pope St. Leo the Great and against the teaching of Eutyches.",
    },
    {
      latin: "Concilium Cōnstantīnopolitānum Secundum",
      english: "Second Council of Constantinople",
      dates: "553",
      about:
        "Called by Justinian, it condemned the Three Chapters: writings by three bishops accused of favoring Nestorius. Pope Vigilius refused to attend but later confirmed its decision.",
    },
    {
      latin: "Concilium Cōnstantīnopolitānum Tertium",
      english: "Third Council of Constantinople",
      dates: "680 to 681",
      about: "Taught that Christ has two wills, divine and human, against the Monothelites, who said he had only one.",
    },
    {
      latin: "Concilium Nīcaenum Secundum",
      english: "Second Council of Nicaea",
      dates: "787",
      about:
        "Called under the empress Irene, it restored the veneration of holy images against the iconoclasts (image breakers) and set it apart from the worship owed to God alone.",
    },
    {
      latin: "Concilium Cōnstantīnopolitānum Quārtum",
      english: "Fourth Council of Constantinople",
      dates: "869 to 870",
      about:
        "Condemned Photius, who had been put in the place of Ignatius as patriarch of Constantinople. It was the last general council held in the East.",
    },
  ],
  "middle-ages": [
    {
      latin: "Concilium Laterānēnse Prīmum",
      english: "First Lateran Council",
      dates: "1123",
      about:
        "The first general council held in the West, under Pope Callistus II. It confirmed the Concordat of Worms, which settled the long quarrel between popes and emperors over the investiture of bishops.",
    },
    {
      latin: "Concilium Laterānēnse Secundum",
      english: "Second Lateran Council",
      dates: "1139",
      about:
        "Called by Pope Innocent II to repair the Church after eight years of schism under the antipope Anacletus II.",
    },
    {
      latin: "Concilium Laterānēnse Tertium",
      english: "Third Lateran Council",
      dates: "1179",
      about:
        "Called by Pope Alexander III after a schism of three antipopes in a row, it ruled that a pope must be elected by two thirds of the cardinals.",
    },
    {
      latin: "Concilium Laterānēnse Quārtum",
      english: "Fourth Lateran Council",
      dates: "1215",
      about:
        "The greatest council of the Middle Ages, under Pope Innocent III. It used the term transubstantiation for the change of bread and wine in the Eucharist, and required confession at least once a year and Communion at Easter.",
    },
    {
      latin: "Concilium Lugdūnēnse Prīmum",
      english: "First Council of Lyon",
      dates: "1245",
      about:
        "Pope Innocent IV excommunicated the emperor Frederick II again and declared him deposed. The council also planned a new crusade.",
    },
    {
      latin: "Concilium Lugdūnēnse Secundum",
      english: "Second Council of Lyon",
      dates: "1274",
      about:
        "Called by Pope Gregory X, it brought a short reunion with the Greek Church and made the law of the conclave for electing popes. St. Thomas Aquinas died on his way to it.",
    },
    {
      latin: "Concilium Viennēnse",
      english: "Council of Vienne",
      dates: "1311 to 1312",
      about:
        "Held at Vienne on the Rhône under Pope Clement V, who dissolved the Knights Templar there under heavy pressure from King Philip IV of France.",
    },
    {
      latin: "Concilium Cōnstantiēnse",
      english: "Council of Constance",
      dates: "1414 to 1418",
      about:
        "Ended the Western Schism, when three men claimed to be pope: Gregory XII resigned, the other two were deposed, and Martin V was elected. It also condemned Jan Hus, who was burned at the stake.",
    },
    {
      latin: "Concilium Flōrentīnum",
      english: "Council of Florence",
      dates: "1439 to 1445",
      about:
        "Under Pope Eugene IV, it carried on work begun at Basel and Ferrara, and agreed a short reunion with the Greek Church in 1439.",
    },
  ],
  modern: [
    {
      latin: "Concilium Laterānēnse Quīntum",
      english: "Fifth Lateran Council",
      dates: "1512 to 1517",
      about:
        "Called by Pope Julius II to answer a rival council at Pisa and finished under Leo X, it upheld the immortality of the soul. It closed a few months before Luther's Ninety-five Theses.",
    },
    {
      latin: "Concilium Tridentīnum",
      english: "Council of Trent",
      dates: "1545 to 1563",
      about:
        "The Church's answer to the Protestant Reformation. It defined Catholic teaching on Scripture, justification, and the seven sacraments, and reformed the life and training of the clergy.",
    },
    {
      latin: "Concilium Vaticanum Prīmum",
      english: "First Vatican Council",
      dates: "1869 to 1870",
      about:
        "Called by Pope Pius IX, it defined the infallibility of the pope when he solemnly defines a doctrine of faith or morals. It was suspended after Italian troops took Rome.",
    },
    {
      latin: "Concilium Vaticanum Secundum",
      english: "Second Vatican Council",
      dates: "1962 to 1965",
      about:
        "Opened by Pope John XXIII and closed by Paul VI. Its sixteen documents cover the Church, Scripture, the liturgy, and the modern world, and it allowed wider use of local languages at Mass.",
    },
  ],
};

export type SectionId = "roman" | "christian";

/** The History page's top-level tabs, in order. */
export const SECTIONS: readonly { id: SectionId; title: string; lede: string }[] = [
  {
    id: "roman",
    title: "Roman history",
    lede: "The ranks and offices of Rome, era by era, with their Latin titles, the emperors who ruled it, and the gods it worshiped.",
  },
  {
    id: "christian",
    title: "Christian history",
    lede: "The popes from St. Peter to Leo XIV, and the twenty-one ecumenical councils, which gather bishops from the whole Church.",
  },
];

export type TopicId = RankCategory["id"] | "emperors" | "pantheon" | "councils" | "popes";

/** The topic tabs of every section, in order. */
export const TOPICS: readonly { id: TopicId; section: SectionId; title: string }[] = [
  ...RANK_CATEGORIES.map(({ id, title }) => ({ id, section: "roman" as const, title })),
  { id: "emperors", section: "roman", title: "Emperors" },
  { id: "pantheon", section: "roman", title: "Pantheon" },
  { id: "councils", section: "christian", title: "Ecumenical councils" },
  { id: "popes", section: "christian", title: "Popes" },
];

/** The topic tabs of one section. */
export function topicsFor(section: SectionId): typeof TOPICS {
  return TOPICS.filter((topic) => topic.section === section);
}

/** The eras a topic covers: every Roman era for ranks, the imperial ones for emperors, none for the gods, their own for councils and popes. */
export function erasFor(topic: TopicId): readonly Era[] {
  if (topic === "pantheon") return [];
  if (topic === "councils") return COUNCIL_ERAS;
  if (topic === "popes") return POPE_ERAS;
  return topic === "emperors" ? ERAS.filter((era) => era.id in EMPERORS) : ERAS;
}
