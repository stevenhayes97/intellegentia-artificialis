// db-fix: derived
//
// Mark the entries that are not words with a meaning of their own, so word pages
// and search results can say so instead of showing them like ordinary headwords.
//
// Creates the `entry_references` table, one row per marked entry:
//
//   entry_key    the marked entry
//   relation     'spurious'       not a genuine Latin word: entry_type 'spur' (Lewis
//                                 & Short's own mark for false readings, corrupt words
//                                 and forms grammarians assumed), plus entries with no
//                                 senses whose header calls them a false reading
//                                 ("acclamito, āre, a false read. in Plaut. ... for
//                                 occlamitat"). No target: the UI does not link it.
//                'see'            the whole entry is a pointer: "abjicio, v. abicio."
//                'same_as'        the whole entry is an equation: "aeviternus, =
//                                 aeternus, q. v."
//                'see_end'        the only senses are "Fin." / "Adv." stubs: the
//                                 meaning is printed at the end of the target's
//                                 article ("acerbe, v. acerbus" + "Fin.").
//                                 An "Init." or "Med." stub is the tail of the
//                                 pointer itself ("glădĭum, ii, n., v. gladius
//                                 init.", split into notes "v. gladius" and a
//                                 sense "Init."): that entry is a 'see', with the
//                                 stub as its detail ("init.").
//   target       the target as printed, accents kept ("2. ācer" -> "ācer"); NULL for
//                spurious entries
//   target_key   the target's entry key when exactly one entry matches it (or the
//                homograph number picks one); NULL when it is ambiguous or missing,
//                and the UI then links to a search for `target` instead
//   detail       the section the pointer names, when it names one ("II. E.",
//                "P. a.", "fin.", or "init." / "med." from a stub sense); for a spurious entry with no senses, Lewis &
//                Short's own line about it (word pages show no main_notes, so this
//                is the only place a student sees "a false read. ... for
//                occlamitat"); else NULL
//
// An entry is a pointer only when nothing in it is a meaning: no senses (or only
// stub senses), and its header is the headword, its endings and labels, then the
// reference, then at most a citation. A header with English in it is left alone.
//
// A participle printed only as such ("abductus, a, um, Part., from abduco.") is a
// pointer too: Lewis & Short give its meaning under the verb, which becomes the
// target of a 'see'.
//
// The table is derived from entries and senses, so this script reconciles it with
// them: it inserts, rewrites and deletes rows until they match, and a second run
// changes nothing. The "db-fix: derived" marker makes run-all.mjs run it once more
// after every later fix (so a fix that fills in a "Fin." stub's meaning removes its
// row in the same pass).
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0052-entry-references.mjs                  # report only
//   node apps/api/db-fixes/0052-entry-references.mjs --verbose        # also list samples
//   node apps/api/db-fixes/0052-entry-references.mjs --apply          # write to lewis_short.db
//   node apps/api/db-fixes/0052-entry-references.mjs --apply --db /tmp/copy.db

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const verbose = args.includes("--verbose");
const dbArg = args.indexOf("--db");
if (dbArg !== -1 && !args[dbArg + 1]) {
  console.error("error: --db needs a path");
  process.exit(1);
}
const databaseFile =
  dbArg >= 0 ? resolve(args[dbArg + 1]) : fileURLToPath(new URL("../lewis_short.db", import.meta.url));
if (!existsSync(databaseFile)) {
  console.error(`database not found: ${databaseFile}`);
  process.exit(1);
}
const db = new DatabaseSync(databaseFile, { readOnly: !apply });

// ---------------------------------------------------------------------------
// Text helpers

/** Letters only, no accents, no case, i/j and u/v merged: how a printed target is matched to keys. */
export function fold(text) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[‡†*_\-\s'’]/g, "")
    .replace(/j/g, "i")
    .replace(/v/g, "u");
}

const FALSE_READING = /false\s+read/i;
const ADV_SECTION = String.raw`adv\.(?:\s*[A-Z]\.)?`;
const STUB_SENSE = /^\s*(?:Fin\.|Adv\.|Advv\.|Init\.|Med\.|P\.? a\. fin\b|Ad fin\.|Fin$)/;
// "abjecte, v. abicio" + "P. a. fin.": the end of the participle's paragraph, which is the target's own.
const PARTICIPLE_STUB = /^\s*P\.? a\. fin\b/;
// A stub that only says where in the target's article to look: the start or the middle, sometimes
// with a second place ("Init. and I. 2.", "Init., under magnus.").
const LOCATOR_SENSE = /^\s*(?:Init|Med)\..*$/;
const WORD = String.raw`[\p{L}\p{M}][\p{L}\p{M}\-]*`;
// "v. 2. ācer", "v. accipio, II. E.", "v. abstineo, P. a.", "= aeternus, q. v."
// Sections go down to "I. B. 1. b." and "A. 3. β.".
const SUBSECTION = String.raw`(?:\s*\d+\.?)?(?:\s*[a-zα-ω]\.)?`;
const SECTION = String.raw`(?:${ADV_SECTION}|P\.\s*a\.|[IVX]+\.(?:\s*[A-Z]\.)?${SUBSECTION}|[A-Z]\.${SUBSECTION}|fin\.?|init\.?|sub fin\.?)`;
const REFERENCE = new RegExp(
  String.raw`(?:^|[\s,;(])(v\.|=)\s*(?:(\d)\.\s*)?(${WORD})\.?(?:\s*\([^()]{1,30}\))?((?:\s*,?\s*${SECTION})*)(?:\s*,?\s*q\.\s*v\.)?\s*[.,;]?\s*(.*)$`,
  "u",
);
// The verb a participle entry names: "Part., from abduco.", "Part. and P. a., of 2. deligo, q. v.".
// The import dropped "P. a.", so a header can also end in "a, um,  of praefor, q. v.".
const PARTICIPLE = new RegExp(
  String.raw`(?:\bPart\.?|\bP\. ?a\.|,)[^\p{L}\p{M}\d]*(?:(?:and|or)[\s,]*)?(?:P\. ?a\.)?[\s,]*(?:of|from|fr\.)\s+(?:(\d)[.,]\s*)?(${WORD})\.?((?:\s*,?\s*${SECTION})*)(?:\s*,?\s*q\.\s*v\.)?\s*[.,;]?\s*$`,
  "u",
);
// What may stand after the target: a citation ("Plaut. Capt. 2, 3", "Vulg. 2 Macc. 6, 12", "Eccl.").
const CITATION =
  /^(?:(?:acc\. to|ap\.|in|id\.)\s+)?[A-Z][a-z]{1,10}\.?(?:\s+[A-Za-z]{1,10}\.?)*(?:[\s\d,.;§()]|Müll\.|ib\.|fin\.|init\.|al\.|Rib\.|P\.|Jan\.|[A-Z][a-z]{0,8}\.)*$/u;
// What may stand before the reference: the headword with its endings, variants and labels.
// Any word of plain English (three or more ASCII letters that is not a Latin label) disqualifies.
const LABELS = new Set([
  "adv",
  "adj",
  "comp",
  "sup",
  "subst",
  "dep",
  "inch",
  "act",
  "pass",
  "neutr",
  "plur",
  "sing",
  "indecl",
  "and",
  "or",
  "also",
  "id",
  "eccl",
  "lat",
  "gen",
  "abl",
  "acc",
  "dat",
  "nom",
  "voc",
  "fem",
  "masc",
  "praep",
  "prep",
  "conj",
  "interj",
  "num",
  "card",
  "ord",
  "distr",
  "dim",
  "freq",
  "desid",
  "part",
  "perf",
  "fut",
  "inf",
  "imp",
  "pres",
  "sup",
  "rel",
  "pron",
  "demonstr",
  "interrog",
  "poss",
  "late",
  "post",
  "class",
  "ante",
  "old",
  "form",
  "forms",
  "written",
  "orth",
  "erron",
  "contr",
  "init",
  "from",
  "antis",
  "entis",
  "euntis",
]);

function headerOnly(text, key) {
  const lemma = fold(key.replace(/\d+$/, ""));
  // Short parentheses hold spelling variants and prefixes: "astrictus (ads-)", "accumulate (adc.)".
  text = text.replace(/\([^()]{1,12}\)/g, " ");
  for (const raw of text.match(/[\p{L}\p{M}]+/gu) ?? []) {
    // A word printed with a macron, breve or Greek letters is Latin or Greek, never English.
    if (!/^[A-Za-z]+$/.test(raw) || raw.length < 3) continue;
    const word = raw.toLowerCase();
    if (LABELS.has(word)) continue;
    // Plain ASCII words must be the headword, a variant spelling of it, or part of it.
    const folded = fold(raw);
    if (lemma.includes(folded) || folded.includes(lemma) || folded.slice(0, 4) === lemma.slice(0, 4)) continue;
    return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Load

const entries = db.prepare("SELECT entry_key, entry_type, title_orthography, main_notes FROM entries").all();
const senses = new Map();
for (const row of db.prepare("SELECT entry_key, sense_text FROM senses ORDER BY entry_key, sort_key").all()) {
  if (!senses.has(row.entry_key)) senses.set(row.entry_key, []);
  senses.get(row.entry_key).push(row.sense_text ?? "");
}

const keysByLemma = new Map();
const keySet = new Set();
for (const { entry_key: key } of entries) {
  keySet.add(key);
  const lemma = fold(key.replace(/\d+$/, ""));
  if (!keysByLemma.has(lemma)) keysByLemma.set(lemma, []);
  keysByLemma.get(lemma).push(key);
}

function resolveTarget(word, number, selfKey) {
  const lemma = fold(word);
  const keys = (keysByLemma.get(lemma) ?? []).filter((k) => k !== selfKey);
  if (number) {
    const numbered = keys.find((k) => k.endsWith(number) && fold(k.replace(/\d+$/, "")) === lemma);
    if (numbered) return numbered;
  }
  return keys.length === 1 ? keys[0] : null;
}

// Participles whose verb is spelled like another entry, or listed under another spelling:
// the principal parts decide ("excīsus, from excīdo" is excido2, caedo; not excido1, cado).
const PARTICIPLE_VERBS = {
  accisus: "accido1",
  allatus: "affero",
  appetens: "appeto1",
  appetitus1: "appeto1",
  aspersus1: "aspergo1",
  bibitus: "bibo1",
  captus1: "capio1",
  certatus1: "certo2",
  clausus1: "claudo1",
  compulsus1: "compello1",
  conspectus1: "conspicio1",
  conspiciendus: "conspicio1",
  demessus: "demeto1",
  desertus: "desero2",
  excisus: "excido2",
  fusus1: "fundo1",
  gestus1: "gero1",
  incubitus1: "incubo1",
  liquens2: "liquor1",
  mandatus1: "mando1",
  moenitus: "munio1",
  molitus1: "molo1",
  moratus1: "moror1",
  netus1: "neo1",
  nisus1: "nitor1",
  numeratus: "numero1",
  occasus1: "occido2",
  olens: "oleo1",
  peresus: "peredo1",
  politus: "polio1",
  praeseptus: "praesaepio",
  recisus: "recido2",
  recultus: "recolo1",
  reversus: "reverto",
  suppactus: "suppingo1",
  usucaptus: "usucapio1",
};

/** The verb of an entry printed only as a participle, or null. */
function participleOf(entry, notes) {
  const match = PARTICIPLE.exec(notes);
  if (!match || !headerOnly(notes.slice(0, match.index), entry.entry_key)) return null;
  const [, number, word, sections] = match;
  if (fold(word).length < 2) return null;
  const verb = PARTICIPLE_VERBS[entry.entry_key];
  return {
    relation: "see",
    target: word,
    target_key: verb && keySet.has(verb) ? verb : resolveTarget(word, number, entry.entry_key),
    detail:
      sections
        .replace(/^[\s,]+/, "")
        .replace(/\s+/g, " ")
        .trim() || null,
  };
}

/** The pointer an entry consists of, or null when the entry has a meaning of its own. */
function pointer(entry, entrySenses) {
  const notes = (entry.main_notes ?? "").replace(/\s+/g, " ").trim();
  if (!notes || notes.length > 200) return null;
  const participle = entrySenses.length ? null : participleOf(entry, notes);
  if (participle) return participle;
  // The scan lost the full stop of some pointers and put a comma for another: "v angustus",
  // "v. 1, crassus". Only a stub is sure to be a pointer, so only there is it read as one.
  const match = REFERENCE.exec(
    entrySenses.length
      ? notes.replace(/(^|[\s,;])v\.? (?:(\d)[.,] ?)?(?=[\p{L}\d])/gu, (_, b, n) => `${b}v. ${n ? `${n}. ` : ""}`)
      : notes,
  );
  if (!match) return null;
  const [whole, mark, number, word, sections, rest] = match;
  const before = notes.slice(0, match.index + (whole.length - whole.trimStart().length));
  if (!headerOnly(before, entry.entry_key)) return null;
  const tail = rest.trim();
  if (tail && !CITATION.test(tail)) return null;
  if (fold(word) === fold(entry.entry_key.replace(/\d+$/, "")) && !number) return null;
  if (fold(word).length < 2) return null;
  const section = sections
    .replace(/^[\s,]+/, "")
    .replace(/\s+/g, " ")
    .trim();
  // A lone "Init." / "Med." sense is the pointer's own place, cut off into a sense ("v. gladius
  // init."). The meaning is in the target's article like any "v." pointer, so the entry is a 'see'
  // (or 'same_as') and the stub, lowercased as printed, joins the section as its detail:
  // "v. hic, III. 2" + "Init." -> "III. 2 init.".
  if (entrySenses.length === 1 && LOCATOR_SENSE.test(entrySenses[0])) {
    const place = entrySenses[0].trim().replace(/^\w/, (letter) => letter.toLowerCase());
    return {
      relation: mark === "=" ? "same_as" : "see",
      target: word,
      target_key: resolveTarget(word, number, entry.entry_key),
      detail: section ? `${section} ${place}` : place,
    };
  }
  if (entrySenses.length === 1 && PARTICIPLE_STUB.test(entrySenses[0])) {
    return {
      relation: "see",
      target: word,
      target_key: resolveTarget(word, number, entry.entry_key),
      detail: "P. a. fin.",
    };
  }
  const stub = entrySenses.length > 0;
  return {
    relation: stub ? "see_end" : mark === "=" ? "same_as" : "see",
    target: word,
    target_key: resolveTarget(word, number, entry.entry_key),
    detail: section || null,
  };
}

// Pointers the patterns above cannot read: the target is "the foll. art.", or words stand around it
// ("ălid for aliud, v. 2. alius init."). [relation, target, target_key, detail], read one by one.
// The entry may hold its printed line as its only sense (db-fix 0073); the page shows it under the note.
const POINTERS = {
  "'st": ["see", "sum", "sum1", "init."],
  Forojuliensis: ["see_end", "forum", "forum", null],
  Graecanice: ["see_end", "Graeci", "Graeci", "II. C."],
  Querquetularia: ["see_end", "Querquetulanus", "querquetulanus", null],
  Sardonia: ["see_end", "Sardi", "Sardi", "B."],
  abax: ["see", "abacus", "abacus", "init."],
  actuose: ["see_end", "actuosus", "actuosus", null],
  acutule: ["see_end", "acutulus", "acutulus", null],
  alid: ["see", "alius", "alius2", "init."],
  alis1: ["see", "alius", "alius2", "init."],
  ar: ["see", "ad", "ad", "init."],
  arcte: ["see_end", "artus", "artus1", null],
  auxim: ["see", "augeo", "augeo", "init."],
  axim: ["see", "ago", "ago", "init."],
  capso: ["see", "capio", "capio1", "init."],
  circumactus1: ["see_end", "circumago", "circumago", null],
  circumscriptus: ["see_end", "circumscribo", "circumscribo", null],
  comte: ["see", "como", "como1", "P. a. fin."],
  contanter: ["see_end", "cunctor", "cunctor", "P. a."],
  conternans: ["see_end", "conterno", "conterno", null],
  contuor: ["see", "contueor", "contueor", "init."],
  ancipes: ["see", "anceps", "anceps", null],
  factum: ["see_end", "facio", "facio", null],
  cretus2: ["see_end", "cresco", "cresco", "I. A."],
  damnose: ["see_end", "damnosus", "damnosus", null],
  dane: ["see", "do", "do1", "init."],
  definitive: ["see_end", "definitivus", "definitivus", null],
  delicate: ["see_end", "delicatus", "delicatus", null],
  depopulo: ["see_end", "depopulor", "depopulor", null],
  dissentior: ["see_end", "dissentio", "dissentio", null],
  elephanticus: ["see_end", "elephantiasis", "elephantiasis", null],
  em1: ["see", "is", "is", "init."],
  escit: ["see", "sum", "sum1", "init."],
  escunt: ["see", "sum", "sum1", "init."],
  estur: ["see", "edo", "edo1", "init."],
  gibbosus: ["see_end", "gibberosus", "gibberosus", "I."],
  gignentia: ["see_end", "gigno", "gigno", null],
  habitus1: ["see_end", "habeo", "habeo", null],
  hau2: ["see", "haud", "haud", "init."],
  heroion: ["see_end", "herous", "herous2", null],
  hicne: ["see_end", "hic", "hic1", "B."],
  im: ["see", "is", "is", "init."],
  impertior: ["see", "impertio", "impertio", "init."],
  incondite: ["see_end", "inconditus", "inconditus", null],
  indistincte: ["see_end", "indistinctus", "indistinctus", null],
  indugredior: ["see", "ingredior", "ingredior", "init."],
  indupedio: ["see", "impedio", "impedio", "init."],
  induperans: ["see", "impero", "impero", "init."],
  indupero: ["see", "impero", "impero", "init."],
  injexit: ["see", "inicio", "inicio", "init."],
  interfusus: ["see_end", "interfundo", "interfundo", null],
  intermissus1: ["see_end", "intermitto", "intermitto", null],
  intortus: ["see_end", "intorqueo", "intorqueo", null],
  leber: ["see", "liber", "liber1", "init."],
  mactus2: ["see_end", "macto", "macto", null],
  manducor: ["see", "manduco", "manduco1", "init."],
  me: ["see", "ego", "ego", "init."],
  mehe: ["see", "ego", "ego", "init."],
  memorandus: ["see_end", "memoro", "memoro", null],
  merco: ["see_end", "mercor", "mercor", null],
  meritus: ["see_end", "mereo", "mereo", null],
  mis: ["see", "meus", "meus", "init."],
  nectus: ["see", "neco", "neco", "init."],
  ortus1: ["see_end", "orior", "orior", null],
  pacta: ["see_end", "pacisco", "pacisco", null],
  palma2: ["see", "parma", "parma1", "init."],
  pensim: ["see_end", "pensiculo", "pensiculo", null],
  perdeo: ["see", "pereo", "pereo", "init."],
  perduis: ["see", "perdo", "perdo", "init."],
  praesentia2: ["see_end", "praesum", "praesum", null],
  preco: ["see_end", "precor", "precor", null],
  purime: ["see_end", "purus", "purus", null],
  queis: ["see", "qui", "qui1", "init."],
  quisquilium: ["see_end", "quisquiliae", "quisquiliae", null],
  quoi: ["see", "qui", "qui1", "init."],
  raster: ["see", "rastrum", "rastrum", "init."],
  repositus: ["see_end", "repono", "repono", null],
  sam: ["see", "suus", "suus", "init."],
  sas: ["see", "suus", "suus", "init."],
  "satin'": ["see", "satis", "satis", "init."],
  satraps: ["see", "satrapes", "satrapes", "init."],
  "scin'": ["see", "scio", "scio", "init."],
  secum: ["see_end", "cum", "cum1", "II."],
  sed2: ["see", "sine", "sine", "init."],
  sedum1: ["see", "sed", "sed1", "init."],
  siem: ["see", "sum", "sum1", "init."],
  siris1: ["see", "sino", "sino", "init."],
  stratus2: ["see_end", "sterno", "sterno", null],
  subitum: ["see_end", "subeo", "subeo", null],
  sublatus: ["see_end", "tollo", "tollo", null],
  sultis: ["see", "volo", "volo1", "init."],
  sum3: ["see_end", "sub", "sub", null],
  tributus3: ["see_end", "tribuo", "tribuo", null],
  ultimo1: ["see_end", "ulter", "ulter", "II. B. 1."],
  ultimum: ["see_end", "ulter", "ulter", "II. B. 1."],
  "vin'": ["see", "volo", "volo1", "init."],
  // "V. the foll. art.": the neighbor in the printed book, which a web page has no way to show.
  Abdolonymus: ["see", "Abdalonymus", "Abdalonymus", null],
  abomino: ["see", "abominor", "abominor", null],
  abortum: ["see", "abortus", "abortus", null],
  Accalia: ["see", "Acca", "Acca", null],
  acoenonetus: ["see", "acoenonoetus", "acoenonoetus", null],
  active: ["see", "activus", "activus", "fin."],
  actuarium: ["see", "actuarius", "actuarius1", null],
  adjacentia: ["see", "adjaceo", "adjaceo", null],
  albaris: ["see", "albarius", "albarius", null],
  alienigenus: ["see", "alienigena", "alienigena", null],
  alioversus: ["see", "aliorsum", "aliorsum", null],
  ambifariam: ["see", "ambifarius", "ambifarius", "fin."],
  amicities: ["see", "amicitia", "amicitia", null],
  calamitose: ["see", "calamitosus", "calamitosus", "fin."],
  calcus: ["see", "calculus", "calculus", "fin."],
  contraversum: ["see", "contraversus", "contraversus", null],
  demolio: ["see", "demolior", "demolior", "fin."],
  deponens: ["see", "depono", "depono", "fin."],
  desidiose: ["see", "desidiosus", "desidiosus", "fin."],
  discolorius: ["see", "discolor", "discolor", "init."],
  diutine: ["see", "diutinus", "diutinus", "fin."],
  dodralis: ["see", "dodra", "dodra", null],
  domestice: ["see", "domesticus", "domesticus", "fin."],
  edulium: ["see", "edulis", "edulis", "fin."],
  egomet: ["see", "ego", "ego", null],
  ejaculo: ["see", "ejaculor", "ejaculor", "init."],
  enixe: ["see", "enitor", "enitor", "fin."],
  ergastularis: ["see", "ergastularius", "ergastularius", null],
  ethnice: ["see", "ethnicus", "ethnicus", "fin."],
  facteon: ["see", "facio", "facio", "fin."],
  falisca: ["see", "Falisci", "Falisci", "fin."],
  faxim: ["see", "facio", "facio", "init."],
  fio: ["see", "facio", "facio", "init."],
  frustro: ["see", "frustror", "frustror", null],
  frutetum: ["see", "frutectum", "frutectum", "init."],
  Frutinal: ["see", "Frutis", "Frutis", null],
  fulgetra: ["see", "fulgetrum", "fulgetrum", null],
  furialiter: ["see", "furialis", "furialis", "fin."],
  Germalensis: ["see", "Germalus", "Germalus", null],
  gibbus2: ["see", "gibbus", "gibbus1", "II. A."],
  Gortyn: ["see", "Gortyna", "Gortyna", null],
  Gygaeus: ["see", "Gyges", "Gyges", null],
  haeretice: ["see", "haereticus", "haereticus", "I. fin."],
  hereditarie: ["see", "hereditarius", "hereditarius", null],
  hirquitallus: ["see", "hirquitallio", "hirquitallio", null],
  Homeronides: ["see", "Homerus", "Homerus", "II. E."],
  hydreum: ["see", "hydreuma", "hydreuma", null],
  Idaeus1: ["see", "Ida", "Ida", "I. B. and II. B."],
  illinio: ["see", "illino", "illino", null],
  Imbrasides: ["see", "Imbrasus", "Imbrasus", null],
  Imbrius: ["see", "Imbros", "Imbros", null],
  imbulbito: ["see", "imbubino", "imbubino", null],
  immeditate: ["see", "immeditatus", "immeditatus", null],
  imperative: ["see", "imperativus", "imperativus", null],
  impraepedite: ["see", "impraepeditus", "impraepeditus", null],
  inauspicato: ["see", "inauspicatus", "inauspicatus", null],
  inferius1: ["see", "infra", "infra", null],
  infervefio: ["see", "infervefacio", "infervefacio", null],
  insidio: ["see", "insidior", "insidior", null],
  involuntarie: ["see", "involuntarius", "involuntarius", null],
  Iphicratensis: ["see", "Iphicrates", "Iphicrates", null],
  Ipra: ["see", "Iprasturgi", "Iprasturgi", null],
  issulus: ["see", "issus", "issus1", null],
  Lacturnus: ["see", "Lacturcia", "Lacturcia", null],
  laseratum: ["see", "laseratus", "laseratus", null],
  librile: ["see", "librilis", "librilis", null],
  lucto: ["see", "luctor", "luctor", "init."],
  pannunculus: ["see", "pannuncularia", "pannuncularia", null],
  Perseus2: ["see", "Perseus", "Perseus1", "I. B. 1."],
  plusculum: ["see", "plusculus", "plusculus", null],
  septuageniquini: ["see", "septuageni", "septuageni", null],
  sodalicium: ["see", "sodalicius", "sodalicius", "II."],
  supera: ["see", "supra", "supra", "init."],
  superscendo: ["see", "superscando", "superscando", null],
  suprasedeo: ["see", "supra", "supra", "III."],
  tithymalis: ["see", "tithymalus", "tithymalus", null],
  tribrevis: ["see", "tribrachys", "tribrachys", null],
  adipatum: ["see", "adipatus", "adipatus", null],
  adventoria: ["see", "adventorius", "adventorius", "II."],
  adversaria: ["see", "adversarius", "adversarius", "I."],
  destinatus: ["see", "destino", "destino", "P. a."],
  ecqui2: ["see", "ecquis", "ecquis", "II. B."],
  Ephesius: ["see", "Ephesus", "Ephesus", null],
  geometrice: ["see", "geometricus", "geometricus", "II. B."],
  hermubasilion: ["see", "hermubotane", "hermubotane", null],
  interdius: ["see", "interdiu", "interdiu", null],
  intergannitus: ["see", "intergarritus", "intergarritus", null],
  intermenstruum: ["see", "intermenstruus", "intermenstruus", null],
  internecine: ["see", "internecinus", "internecinus", null],
  Menenianus: ["see", "Menenius", "Menenius", "II. B."],
};

// ---------------------------------------------------------------------------
// Classify

const desired = new Map();
const rejected = [];
for (const entry of entries) {
  const entrySenses = senses.get(entry.entry_key) ?? [];
  const notes = entry.main_notes ?? "";
  // Real words often mention a false reading of another passage in passing ("insalutaris ...
  // (also a false read. for salutare)"), so the header test applies only when there are no senses.
  if (entry.entry_type === "spur" || (!entrySenses.length && FALSE_READING.test(notes.slice(0, 160)))) {
    const line = entrySenses.length ? "" : notes.replace(/\s+/g, " ").trim();
    desired.set(entry.entry_key, { relation: "spurious", target: null, target_key: null, detail: line || null });
    continue;
  }
  const known = POINTERS[entry.entry_key];
  if (known && entrySenses.length === 1 && keySet.has(known[2])) {
    const [relation, target, target_key, detail] = known;
    desired.set(entry.entry_key, { relation, target, target_key, detail });
    continue;
  }
  if (!entrySenses.every((text) => STUB_SENSE.test(text) && text.trim().length < 25)) continue;
  const found = pointer(entry, entrySenses);
  if (found) desired.set(entry.entry_key, found);
  else if (entrySenses.length || /\b(?:v\.|=)\s/.test(notes)) rejected.push(entry);
}

// ---------------------------------------------------------------------------
// Reconcile

const COLUMNS = ["relation", "target", "target_key", "detail"];
const SCHEMA = `CREATE TABLE IF NOT EXISTS entry_references (
  entry_key TEXT NOT NULL PRIMARY KEY REFERENCES entries (entry_key),
  relation TEXT NOT NULL CHECK (relation IN ('spurious', 'see', 'same_as', 'see_end')),
  target TEXT,
  target_key TEXT REFERENCES entries (entry_key),
  detail TEXT,
  CHECK ((relation = 'spurious') = (target IS NULL))
)`;
const hasTable = Boolean(
  db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'entry_references'").get(),
);
const existing = new Map();
if (hasTable) for (const row of db.prepare("SELECT * FROM entry_references").all()) existing.set(row.entry_key, row);

const upserts = [];
for (const [key, row] of desired) {
  const old = existing.get(key);
  if (!old || COLUMNS.some((c) => old[c] !== row[c])) upserts.push({ entry_key: key, ...row });
}
const deletes = [...existing.keys()].filter((key) => !desired.has(key));

const byRelation = {};
let linked = 0;
for (const row of desired.values()) {
  byRelation[row.relation] = (byRelation[row.relation] ?? 0) + 1;
  if (row.target_key) linked++;
}
console.log(
  `0052: ${desired.size} marked entries (${Object.entries(byRelation)
    .map(([k, v]) => `${k} ${v}`)
    .join(", ")}); ${linked} with a single target entry; ${rejected.length} pointer-like entries left unmarked.`,
);
console.log(`0052: ${hasTable ? "" : "create table; "}${upserts.length} upsert(s), ${deletes.length} delete(s).`);

if (verbose) {
  const show = (label, rows) => {
    console.log(`-- ${label}`);
    for (const r of rows) console.log(`   ${r}`);
  };
  const shuffled = [...desired].sort(() => Math.random() - 0.5);
  const byKey = new Map(entries.map((e) => [e.entry_key, e]));
  for (const relation of ["see", "same_as", "see_end", "spurious"]) {
    show(
      relation,
      shuffled
        .filter(([, r]) => r.relation === relation)
        .slice(0, 25)
        .map(
          ([k, r]) =>
            `${k} -> ${r.target ?? ""} [${r.target_key ?? "-"}] ${r.detail ?? ""} | ${(byKey.get(k).main_notes ?? "").slice(0, 90)}`,
        ),
    );
  }
  show(
    "left unmarked",
    rejected
      .sort(() => Math.random() - 0.5)
      .slice(0, 40)
      .map(
        (e) =>
          `${e.entry_key} | ${(e.main_notes ?? "").slice(0, 110)} | ${(senses.get(e.entry_key) ?? []).join(" / ").slice(0, 30)}`,
      ),
  );
}

if (apply && (!hasTable || upserts.length || deletes.length)) {
  db.exec("BEGIN");
  try {
    db.exec(SCHEMA);
    const cols = ["entry_key", ...COLUMNS];
    const upsert = db.prepare(
      `INSERT INTO entry_references (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})
       ON CONFLICT (entry_key) DO UPDATE SET ${COLUMNS.map((c) => `${c} = excluded.${c}`).join(", ")}`,
    );
    for (const row of upserts) upsert.run(...cols.map((c) => row[c]));
    const remove = db.prepare("DELETE FROM entry_references WHERE entry_key = ?");
    for (const key of deletes) remove.run(key);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  console.log(`0052: wrote ${databaseFile}.`);
} else if (!apply) {
  console.log("0052: dry run; pass --apply to write.");
}
db.close();
