export type DictionaryEntry = {
  lemma: string;
  principal: string;
  part: "noun" | "verb" | "adjective" | "adverb" | "preposition" | "conjunction" | "pronoun";
  gloss: string;
};

const ENTRIES: readonly DictionaryEntry[] = [
  { lemma: "a", principal: "a, ab", part: "preposition", gloss: "from, away from, by" },
  { lemma: "ad", principal: "ad", part: "preposition", gloss: "to, toward" },
  { lemma: "ago", principal: "ago, agere, egi, actum", part: "verb", gloss: "do, drive, conduct" },
  { lemma: "agricola", principal: "agricola, agricolae", part: "noun", gloss: "farmer" },
  { lemma: "ambulo", principal: "ambulo, ambulare, ambulavi, ambulatum", part: "verb", gloss: "walk" },
  { lemma: "amica", principal: "amica, amicae", part: "noun", gloss: "friend" },
  { lemma: "amicus", principal: "amicus, amici", part: "noun", gloss: "friend" },
  { lemma: "amo", principal: "amo, amare, amavi, amatum", part: "verb", gloss: "love" },
  { lemma: "amor", principal: "amor, amoris", part: "noun", gloss: "love" },
  { lemma: "antiquus", principal: "antiquus, antiqua, antiquum", part: "adjective", gloss: "ancient, old" },
  { lemma: "aqua", principal: "aqua, aquae", part: "noun", gloss: "water" },
  { lemma: "atque", principal: "atque, ac", part: "conjunction", gloss: "and" },
  { lemma: "audio", principal: "audio, audire, audivi, auditum", part: "verb", gloss: "hear" },
  { lemma: "aut", principal: "aut", part: "conjunction", gloss: "or" },
  { lemma: "bellum", principal: "bellum, belli", part: "noun", gloss: "war" },
  { lemma: "bene", principal: "bene", part: "adverb", gloss: "well" },
  { lemma: "bonus", principal: "bonus, bona, bonum", part: "adjective", gloss: "good" },
  { lemma: "cano", principal: "cano, canere, cecini, cantum", part: "verb", gloss: "sing" },
  { lemma: "canto", principal: "canto, cantare, cantavi, cantatum", part: "verb", gloss: "sing" },
  { lemma: "capio", principal: "capio, capere, cepi, captum", part: "verb", gloss: "take, capture" },
  { lemma: "carpo", principal: "carpo, carpere, carpsi, carptum", part: "verb", gloss: "pick, pluck, gather, enjoy" },
  { lemma: "civitas", principal: "civitas, civitatis", part: "noun", gloss: "state, citizenship" },
  { lemma: "corpus", principal: "corpus, corporis", part: "noun", gloss: "body" },
  { lemma: "cum", principal: "cum", part: "preposition", gloss: "with" },
  { lemma: "de", principal: "de", part: "preposition", gloss: "down from, about" },
  { lemma: "dea", principal: "dea, deae", part: "noun", gloss: "goddess" },
  { lemma: "deus", principal: "deus, dei", part: "noun", gloss: "god" },
  { lemma: "dico", principal: "dico, dicere, dixi, dictum", part: "verb", gloss: "say, speak" },
  { lemma: "discipulus", principal: "discipulus, discipuli", part: "noun", gloss: "student" },
  { lemma: "do", principal: "do, dare, dedi, datum", part: "verb", gloss: "give" },
  { lemma: "dominus", principal: "dominus, domini", part: "noun", gloss: "master, lord" },
  { lemma: "donum", principal: "donum, doni", part: "noun", gloss: "gift" },
  { lemma: "duco", principal: "duco, ducere, duxi, ductum", part: "verb", gloss: "lead" },
  { lemma: "ego", principal: "ego", part: "pronoun", gloss: "I" },
  { lemma: "et", principal: "et", part: "conjunction", gloss: "and" },
  { lemma: "ex", principal: "ex, e", part: "preposition", gloss: "out of, from" },
  { lemma: "facio", principal: "facio, facere, feci, factum", part: "verb", gloss: "make, do" },
  { lemma: "femina", principal: "femina, feminae", part: "noun", gloss: "woman" },
  { lemma: "filia", principal: "filia, filiae", part: "noun", gloss: "daughter" },
  { lemma: "filius", principal: "filius, filii", part: "noun", gloss: "son" },
  { lemma: "fortuna", principal: "fortuna, fortunae", part: "noun", gloss: "fortune" },
  { lemma: "habeo", principal: "habeo, habere, habui, habitum", part: "verb", gloss: "have, hold" },
  { lemma: "habito", principal: "habito, habitare, habitavi, habitatum", part: "verb", gloss: "live, dwell" },
  { lemma: "homo", principal: "homo, hominis", part: "noun", gloss: "person, human" },
  { lemma: "iam", principal: "iam", part: "adverb", gloss: "now, already" },
  { lemma: "in", principal: "in", part: "preposition", gloss: "in, on, into" },
  { lemma: "insula", principal: "insula, insulae", part: "noun", gloss: "island" },
  { lemma: "iuvo", principal: "iuvo, iuvare, iuvi, iutum", part: "verb", gloss: "help" },
  { lemma: "laboro", principal: "laboro, laborare, laboravi, laboratum", part: "verb", gloss: "work" },
  { lemma: "laudo", principal: "laudo, laudare, laudavi, laudatum", part: "verb", gloss: "praise" },
  { lemma: "lego", principal: "lego, legere, legi, lectum", part: "verb", gloss: "read, choose" },
  { lemma: "lex", principal: "lex, legis", part: "noun", gloss: "law" },
  { lemma: "liber", principal: "liber, libri", part: "noun", gloss: "book" },
  { lemma: "lux", principal: "lux, lucis", part: "noun", gloss: "light" },
  { lemma: "magister", principal: "magister, magistri", part: "noun", gloss: "teacher, master" },
  { lemma: "magnus", principal: "magnus, magna, magnum", part: "adjective", gloss: "large, great" },
  { lemma: "male", principal: "male", part: "adverb", gloss: "badly" },
  { lemma: "maneo", principal: "maneo, manere, mansi, mansum", part: "verb", gloss: "remain, stay" },
  { lemma: "mitto", principal: "mitto, mittere, misi, missum", part: "verb", gloss: "send" },
  { lemma: "moneo", principal: "moneo, monere, monui, monitum", part: "verb", gloss: "warn, advise" },
  { lemma: "mos", principal: "mos, moris", part: "noun", gloss: "custom, habit" },
  { lemma: "multus", principal: "multus, multa, multum", part: "adjective", gloss: "much, many" },
  { lemma: "narro", principal: "narro, narrare, narravi, narratum", part: "verb", gloss: "tell" },
  { lemma: "nauta", principal: "nauta, nautae", part: "noun", gloss: "sailor" },
  { lemma: "neque", principal: "neque, nec", part: "conjunction", gloss: "and not, nor" },
  { lemma: "nomen", principal: "nomen, nominis", part: "noun", gloss: "name" },
  { lemma: "non", principal: "non", part: "adverb", gloss: "not" },
  { lemma: "nos", principal: "nos", part: "pronoun", gloss: "we, us" },
  { lemma: "novus", principal: "novus, nova, novum", part: "adjective", gloss: "new" },
  { lemma: "nunc", principal: "nunc", part: "adverb", gloss: "now" },
  { lemma: "oculus", principal: "oculus, oculi", part: "noun", gloss: "eye" },
  { lemma: "opus", principal: "opus, operis", part: "noun", gloss: "work" },
  { lemma: "parvus", principal: "parvus, parva, parvum", part: "adjective", gloss: "small" },
  { lemma: "patria", principal: "patria, patriae", part: "noun", gloss: "homeland" },
  { lemma: "pax", principal: "pax, pacis", part: "noun", gloss: "peace" },
  { lemma: "pecunia", principal: "pecunia, pecuniae", part: "noun", gloss: "money" },
  { lemma: "per", principal: "per", part: "preposition", gloss: "through" },
  { lemma: "periculum", principal: "periculum, periculi", part: "noun", gloss: "danger" },
  { lemma: "poeta", principal: "poeta, poetae", part: "noun", gloss: "poet" },
  { lemma: "porto", principal: "porto, portare, portavi, portatum", part: "verb", gloss: "carry" },
  { lemma: "pro", principal: "pro", part: "preposition", gloss: "in front of, for" },
  { lemma: "puella", principal: "puella, puellae", part: "noun", gloss: "girl" },
  { lemma: "puer", principal: "puer, pueri", part: "noun", gloss: "boy" },
  { lemma: "pulcher", principal: "pulcher, pulchra, pulchrum", part: "adjective", gloss: "beautiful" },
  { lemma: "quod", principal: "quod", part: "conjunction", gloss: "because, that" },
  { lemma: "rex", principal: "rex, regis", part: "noun", gloss: "king" },
  { lemma: "romanus", principal: "romanus, romana, romanum", part: "adjective", gloss: "Roman" },
  { lemma: "saepe", principal: "saepe", part: "adverb", gloss: "often" },
  { lemma: "scribo", principal: "scribo, scribere, scripsi, scriptum", part: "verb", gloss: "write" },
  { lemma: "sed", principal: "sed", part: "conjunction", gloss: "but" },
  { lemma: "semper", principal: "semper", part: "adverb", gloss: "always" },
  { lemma: "sententia", principal: "sententia, sententiae", part: "noun", gloss: "opinion, sentence" },
  { lemma: "servus", principal: "servus, servi", part: "noun", gloss: "enslaved person, slave" },
  { lemma: "si", principal: "si", part: "conjunction", gloss: "if" },
  { lemma: "silva", principal: "silva, silvae", part: "noun", gloss: "forest" },
  { lemma: "sine", principal: "sine", part: "preposition", gloss: "without" },
  { lemma: "sum", principal: "sum, esse, fui, futurum", part: "verb", gloss: "be" },
  { lemma: "tamen", principal: "tamen", part: "adverb", gloss: "however, nevertheless" },
  { lemma: "tempus", principal: "tempus, temporis", part: "noun", gloss: "time" },
  { lemma: "terra", principal: "terra, terrae", part: "noun", gloss: "land, earth" },
  { lemma: "terreo", principal: "terreo, terrere, terrui, territum", part: "verb", gloss: "frighten" },
  { lemma: "timeo", principal: "timeo, timere, timui", part: "verb", gloss: "fear" },
  { lemma: "trans", principal: "trans", part: "preposition", gloss: "across" },
  { lemma: "tu", principal: "tu", part: "pronoun", gloss: "you" },
  { lemma: "ubi", principal: "ubi", part: "conjunction", gloss: "where, when" },
  { lemma: "urbs", principal: "urbs, urbis", part: "noun", gloss: "city" },
  { lemma: "venio", principal: "venio, venire, veni, ventum", part: "verb", gloss: "come" },
  { lemma: "verbum", principal: "verbum, verbi", part: "noun", gloss: "word" },
  { lemma: "via", principal: "via, viae", part: "noun", gloss: "road, way" },
  { lemma: "video", principal: "video, videre, vidi, visum", part: "verb", gloss: "see" },
  { lemma: "virtus", principal: "virtus, virtutis", part: "noun", gloss: "courage, virtue" },
  { lemma: "vita", principal: "vita, vitae", part: "noun", gloss: "life" },
  { lemma: "voco", principal: "voco, vocare, vocavi, vocatum", part: "verb", gloss: "call" },
  { lemma: "vos", principal: "vos", part: "pronoun", gloss: "you" },
];

const FOLD: Record<string, string> = {
  ā: "a",
  ē: "e",
  ī: "i",
  ō: "o",
  ū: "u",
  ȳ: "y",
};

function fold(value: string): string {
  return value
    .toLowerCase()
    .replace(/[āēīōūȳ]/g, (mark) => FOLD[mark] ?? mark)
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

function words(value: string): string[] {
  return fold(value).split(/[^a-z]+/).filter((word) => word.length > 0);
}

function rank(entry: DictionaryEntry, query: string): number {
  const lemma = fold(entry.lemma);
  if (lemma === query) return 100;
  if (lemma.startsWith(query)) return 70;

  const principal = words(entry.principal);
  if (principal.some((word) => word === query)) return 60;
  if (principal.some((word) => word.startsWith(query))) return 45;

  const gloss = words(entry.gloss);
  if (gloss.some((word) => word === query)) return 55;
  if (gloss.some((word) => word.startsWith(query))) return 35;
  return 0;
}

export function findEntry(lemma: string): DictionaryEntry | undefined {
  const key = fold(lemma).trim();
  return ENTRIES.find((entry) => fold(entry.lemma) === key);
}

export function lookup(raw: string): DictionaryEntry[] {
  const query = fold(raw).trim();
  if (query.length < 2) return [];

  return ENTRIES
    .map((entry) => ({ entry, score: rank(entry, query) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.entry.lemma.localeCompare(b.entry.lemma))
    .slice(0, 8)
    .map((item) => item.entry);
}
