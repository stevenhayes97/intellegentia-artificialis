/**
 * Content for the History page: Roman military and political ranks, era by era.
 *
 * Each rank gives its Latin title (nominative, with macrons), an English translation, and one sentence on what the
 * holder did. Keep entries short: this is a reference, not a textbook.
 * UI copy rule: no em dashes anywhere (see CLAUDE.md).
 */

export type RankEntry = {
  /** Latin title in the nominative, with macrons, e.g. "tribūnus plēbis". */
  latin: string;
  /** English translation of the title. */
  english: string;
  /** One or two sentences on the role. */
  about: string;
};

export type Era = {
  id: EraId;
  title: string;
  /** Dates, e.g. "509 to 27 BC". */
  dates: string;
  /** One sentence on how the era was governed. */
  summary: string;
};

export type EraId = "kingdom" | "republic" | "early-empire" | "late-empire";

export type RankCategory = {
  id: "military" | "political";
  title: string;
  ranks: Readonly<Record<EraId, readonly RankEntry[]>>;
};

export const ERAS: readonly Era[] = [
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
        about: "Officers sent, three by each of the three early tribes, to lead the tribes' contingents of foot soldiers.",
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
        about: "A commander whose consular power was extended past his year of office, usually to fight a war or hold a province.",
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
        about: "One of six senior officers in each legion, often young men starting a public career; many were elected by the people.",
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
        about: "A young man of a senatorial family, second in command of the legion, named for the broad purple stripe on his tunic.",
      },
      {
        latin: "praefectus castrōrum",
        english: "Prefect of the camp",
        about: "Third in command, usually a former chief centurion, in charge of the camp, equipment, and training.",
      },
      {
        latin: "tribūnus angusticlāvius",
        english: "Narrow-stripe tribune",
        about: "One of five officers of the equestrian order on the legion's staff, named for the narrow stripe on his tunic.",
      },
      {
        latin: "prīmus pīlus",
        english: "Chief centurion",
        about: "Senior centurion of the legion, leading the first century of the first cohort; the post could raise him to the equestrian order.",
      },
      {
        latin: "centuriō",
        english: "Centurion",
        about: "Commanded a century of about eighty men; a legion had about sixty, ranked in strict order of seniority.",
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
        about: "A soldier given a post on an officer's staff as a favor (beneficium), often doing police and road duties.",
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
        about: "The highest military rank, commanding a field army; by the fifth century these generals often held the real power.",
      },
      {
        latin: "magister peditum",
        english: "Master of the infantry",
        about: "One of the two supreme commands Constantine created when he took military command away from the praetorian prefects.",
      },
      {
        latin: "magister equitum",
        english: "Master of the cavalry",
        about: "The second of Constantine's two supreme commands; not the dictator's deputy of the Republic.",
      },
      {
        latin: "comes reī mīlitāris",
        english: "Count for military affairs",
        about: "General commanding a regional field army, such as the Count of the Saxon Shore in Britain.",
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
        about: "The highest grade below the tribune; the name means first on the wax tablet (cera) that held the regiment's roll.",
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
        about: "Chosen for life, not by birth: named by an interrex, voted in by the people, and approved by the Senate.",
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
      {
        latin: "duumvirī perduelliōnis",
        english: "Two men for treason",
        about: "A pair of judges named to try a case of treason, as in Livy's story of Horatius.",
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
        about: "The first rung of the ladder of offices (cursus honorum), in charge of the treasury and public accounts.",
      },
      {
        latin: "cēnsor",
        english: "Censor",
        about: "Two elected about every five years to count the citizens, assess their property, and revise the roll of the Senate.",
      },
      {
        latin: "tribūnus plēbis",
        english: "Tribune of the plebs",
        about: "Ten officers who protected the plebeians; their persons were sacred and they could veto any magistrate.",
      },
      {
        latin: "dictātor",
        english: "Dictator",
        about: "A single ruler named by a consul in a crisis, whose orders could not be appealed, for at most six months.",
      },
      {
        latin: "interrēx",
        english: "Interregent",
        about: "Still chosen, five days at a time, when both consuls had died or left office before new ones were elected.",
      },
      {
        latin: "prīnceps senātūs",
        english: "Leader of the Senate",
        about: "The senator named first on the roll, who had the honor of speaking first in debate.",
      },
      {
        latin: "senātor",
        english: "Senator",
        about: "Member of the Senate, mostly former magistrates, which advised the magistrates and managed money and foreign affairs.",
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
        about: "Augustus's own modest title for his position; historians call the system of rule he founded the Principate.",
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
        about: "An honorary title the Senate gave Augustus in 2 BC, and later many other emperors.",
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
        about: "Entry office to the Senate; some served as the emperor's own quaestors, reading his letters to the Senate.",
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
        about: "No longer a soldier: the chief civil official of one of the great prefectures, in charge of taxes and justice.",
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
        about: "A personal honor revived by Constantine, the highest dignity a subject could receive.",
      },
      {
        latin: "vir illūstris",
        english: "Illustrious man",
        about: "The highest grade of rank, held by the praetorian prefects, the masters of soldiers, and the other great ministers.",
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
