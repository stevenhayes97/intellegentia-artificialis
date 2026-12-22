// db-fix: derived
//
// Classical (restored) pronunciation for every dictionary headword.
//
// Creates the `pronunciations` table (one row per entry, except entry_type
// 'spur', the spurious readings) and fills it from the headword's vowel
// quantities as Lewis & Short marks them: a macron is long, a breve short, a
// diaeresis splits a diphthong, a hyphen marks a compound boundary. The
// headword is title_orthography, or else the first word(s) of main_notes (the
// converter left it there for verbs, adverbs, and cross-references), as long
// as it spells the entry key; otherwise the bare entry key, with no
// quantities.
//
// Columns:
//   headword         display form: macrons kept, breves dropped, J shown as I
//   syllables        "co·quī·na" (words separated by a space)
//   syllable_count   total syllables
//   stress_syllable  1-based syllable that takes the accent; NULL for
//                    multi-word entries
//   academic         IPA after W. S. Allen, Vox Latina: [kɔˈkʷiː.na]
//   simplified       English respelling, stressed syllable in capitals:
//                    ko-KWEE-nah
//   stress_certain   1 when the accent follows from marked quantities or
//                    syllable weight; 0 when the penult's vowel length is not
//                    marked and was taken as short
//   source           'title_orthography' | 'main_notes' | 'entry_key' |
//                    'gaffiot' (a reviewed spelling, see below)
//
// Reviewed vowel lengths: 0014-vowel-lengths.tsv holds a marked spelling for the
// entries where Lewis & Short is silent about a vowel (hidden quantity, as in
// nāscor, āctor, victrīx; an unmarked penult, as in Āfrica) or marks it long only
// because verse allows it before a stop + liquid (colūbra: the prose accent is
// COlubra), or misprints it (ūter for ŭter). The lengths were compared with
// Gaffiot's Dictionnaire latin-français and conflicts settled by hand; where both
// lengths are attested, Lewis & Short's stands. Two marks go beyond quantity:
// u̯ before a vowel is a glide (su̯āvis = SWAH-wihs, after Allen), and eu̯ in a
// final -eu̯s is the Greek diphthong (Orpheu̯s, two syllables).
//
// Rules: the accent falls on the penult if it is heavy (long vowel,
// diphthong, or closed by a consonant), otherwise on the antepenult;
// two-syllable words stress the first. A stop or f followed by l/r does not
// close a syllable unless a compound hyphen splits it (ob-ruo). Intervocalic
// consonantal i is double (ma-jor = [maj.jɔr]). Unmarked final vowels follow
// Allen & Greenough §604 (-i, -o, -u, -as, -es, -os long; -a, -e, -is, -us
// short; open monosyllables long); an unmarked vowel before another vowel is
// short (vocalis ante vocalem corripitur). Vowels in closed syllables whose length
// L&S does not mark (hidden quantity) keep their short quality, except before
// ns/nf, which are always long and nasal. Final -m nasalizes the vowel.
//
// Simplified respelling key: ah (a/ā), eh/ay (e/ē), ih/ee (i/ī), o/oh (o/ō),
// u (as in "put")/oo (u/ū), ü (y), eye or ye (ae), oy (oe), ow (au), ew (eu),
// wee (ui), k (c, ch), g (always hard), y (consonant i), w (v), kw (qu).
//
// The table is derived from entries, so this script reconciles it with the
// current headwords: it inserts missing rows, rewrites rows whose computed
// pronunciation changed, and deletes rows for entries that no longer qualify.
// A second run changes nothing. The "db-fix: derived" marker on the first
// line makes run-all.mjs run it once more after every later fix, so a later
// headword repair is picked up in the same pass.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0014-pronunciations.mjs                    # report only
//   node apps/api/db-fixes/0014-pronunciations.mjs --verbose          # also list changes
//   node apps/api/db-fixes/0014-pronunciations.mjs --apply            # write to lewis_short.db
//   node apps/api/db-fixes/0014-pronunciations.mjs --apply --db /tmp/copy.db
//   node apps/api/db-fixes/0014-pronunciations.mjs --word "cŏquīna"   # analyse one spelling

import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const LONG = "̄";
const SHORT = "̆";
const DIAERESIS = "̈";
const TILDE = "̃";
const NON_SYLLABIC = "̯";

// ---------------------------------------------------------------- parsing

/** Letters of one word with their marks: { c, upper, mark: "L"|"S"|null, split, hyphen }. */
function letters(word) {
  const out = [];
  let hyphen = false;
  for (const ch of word.normalize("NFD")) {
    if (ch === "-") {
      hyphen = out.length > 0;
      continue;
    }
    const last = out[out.length - 1];
    if (ch === LONG || ch === SHORT || ch === DIAERESIS || ch === NON_SYLLABIC) {
      if (!last) continue;
      if (ch === LONG) last.mark = "L";
      else if (ch === SHORT) last.mark = "S";
      else if (ch === DIAERESIS) last.split = true;
      else last.glide = true;
      continue;
    }
    if (!/[a-z]/i.test(ch)) continue; // other marks, †, ‡, _, punctuation
    let c = ch.toLowerCase();
    if (c === "w") c = "v";
    out.push({ c, upper: ch !== c && ch === ch.toUpperCase(), mark: null, split: false, hyphen });
    hyphen = false;
  }
  return out;
}

const VOWELS = new Set(["a", "e", "i", "o", "u", "y"]);
const DIPHTHONGS = new Set(["ae", "oe", "au", "eu"]);
const STOPS = new Set(["b", "p", "d", "t", "g", "k", "kh", "ph", "th", "f"]);
const LIQUIDS = new Set(["l", "r"]);
const VELARS = new Set(["k", "g", "kh", "kw", "gw"]);

/**
 * Phonological units of one word. Vowels: { V: base, len, diph, text }.
 * Consonants: { C: phoneme, text }. `text` is the display spelling (J as I);
 * x and z become two consonants (k+s, d+z) with the letter on the second.
 */
function units(word) {
  const ls = letters(word);
  const out = [];
  const plain = (l) => l && l.mark === null && !l.split;
  for (let i = 0; i < ls.length; i++) {
    const l = ls[i];
    const next = ls[i + 1];
    const disp = (s) => (l.upper ? s[0].toUpperCase() + s.slice(1) : s);
    if (l.glide && next && VOWELS.has(next.c)) {
      // su̯āvis: a u sounded as w, in the syllable of the next vowel.
      out.push({ C: "w", text: disp("u"), hyphen: l.hyphen, glide: true });
      continue;
    }
    if (VOWELS.has(l.c)) {
      const prev = out[out.length - 1];
      // Second half of a diphthong: both letters unmarked, no hyphen between.
      if (prev?.V && !prev.diph && prev.plain && plain(l) && !l.hyphen && DIPHTHONGS.has(prev.V + l.c)) {
        const rest = ls.slice(i + 1);
        // -eus / -eum endings are disyllabic (aureus, meus) unless marked otherwise.
        const ending = rest.map((r) => r.c).join("");
        if (l.glide || !(prev.V === "e" && l.c === "u" && (ending === "s" || ending === "m"))) {
          prev.diph = prev.V + l.c;
          prev.text += l.c;
          continue;
        }
      }
      out.push({
        V: l.c,
        len: l.mark,
        plain: plain(l),
        diph: null,
        hyphen: l.hyphen,
        text: disp(l.c + (l.mark === "L" ? LONG : "")),
      });
      continue;
    }
    const push = (C, text, hyphen = l.hyphen) => out.push({ C, text, hyphen });
    switch (l.c) {
      case "q":
        if (next?.c === "u" || next?.c === "v") {
          push("kw", disp("qu"));
          i++;
        } else push("k", disp("q"));
        break;
      case "g":
        // ngu + vowel: lingua, sanguis.
        if (ls[i - 1]?.c === "n" && next?.c === "u" && plain(next) && ls[i + 2] && VOWELS.has(ls[i + 2].c)) {
          push("gw", disp("gu"));
          i++;
        } else push("g", disp("g"));
        break;
      case "c":
      case "k":
      case "p":
      case "t":
      case "r":
        if (next?.c === "h" && !next.hyphen) {
          push(l.c === "r" ? "r" : l.c === "p" ? "ph" : l.c === "t" ? "th" : "kh", disp(l.c + "h"));
          i++;
        } else push(l.c === "c" ? "k" : l.c, disp(l.c));
        break;
      case "x":
        push("k", "");
        push("s", disp("x"), false);
        break;
      case "z":
        push("d", "");
        push("z", disp("z"), false);
        break;
      case "v":
        push("w", disp("v"));
        break;
      case "j":
        push("j", disp("i"));
        break;
      default:
        push(l.c, disp(l.c));
    }
  }
  // cui, huic: ui is a diphthong.
  const bare = out.map((u) => u.V ?? u.C).join("");
  if (bare === "kui" || bare === "huik") {
    const u = out.findIndex((x) => x.V === "u");
    out[u].diph = "ui";
    out[u].text += out[u + 1].text;
    out.splice(u + 1, 1);
  }
  return out;
}

// ---------------------------------------------------------- syllables

function syllabify(word) {
  const us = units(word);
  const nuclei = us.map((u, i) => (u.V ? i : -1)).filter((i) => i >= 0);
  if (!nuclei.length) return null;

  const syls = nuclei.map((n) => ({ onset: [], nucleus: { ...us[n] }, coda: [] }));
  syls[0].onset = us.slice(0, nuclei[0]);
  syls[syls.length - 1].coda = us.slice(nuclei[nuclei.length - 1] + 1);

  for (let s = 1; s < syls.length; s++) {
    const cluster = us.slice(nuclei[s - 1] + 1, nuclei[s]);
    const n = cluster.length;
    let k; // consonants that close the previous syllable
    const inner = cluster.findIndex((u, i) => i > 0 && u.hyphen);
    if (n === 1 && cluster[0].C === "j" && !cluster[0].hyphen) {
      // Intervocalic consonantal i is geminate: ma-jor = [maj.jɔr].
      syls[s - 1].coda = [{ C: "j", text: "" }];
      syls[s - 1].nucleus.geminateJ = true;
      syls[s].onset = cluster;
      continue;
    } else if (inner > 0) k = inner;
    else if (n >= 2 && cluster[n - 1].glide)
      k = n - 2; // con-su̯ētus
    else if (n >= 2 && STOPS.has(cluster[n - 2].C) && LIQUIDS.has(cluster[n - 1].C)) k = n - 2;
    else k = Math.max(0, n - 1);
    syls[s - 1].coda = cluster.slice(0, k);
    syls[s].onset = cluster.slice(k);
  }

  const last = syls.length - 1;
  for (const [i, syl] of syls.entries()) {
    const v = syl.nucleus;
    const closed = syl.coda.some((u) => u.C !== "h");
    let len = v.diph ? "L" : v.len;
    if (v.geminateJ && !v.diph) len = "S"; // L&S's mājor: the vowel is short, the syllable heavy
    let inferred = false;
    // A vowel before ns or nf is always long, whatever L&S marks, and wherever the
    // syllable break falls: īn·sā·nus, mōns·trum, ar·ci·te·nēns. render() spells it
    // as a long nasal vowel in the IPA, so the respelling must agree.
    if (!v.diph && beforeNsNf(syl, syls[i + 1])) {
      if (len !== "L") inferred = true;
      len = "L";
    }
    if (!len) {
      inferred = true;
      if (i === last) len = finalLength(v.V, syl.coda, syls.length === 1);
      // A vowel before another vowel is short, so L&S rarely marks it: propendĕo, Graecĭa.
      else if (!syl.coda.length && !syls[i + 1].onset.length) {
        len = "S";
        inferred = false;
      }
    }
    syl.len = len; // null: unknown, pronounced short
    syl.inferred = inferred;
    syl.heavy = len === "L" || closed || Boolean(v.geminateJ);
  }

  const count = syls.length;
  let stress = 0;
  let certain = true;
  if (count === 2) stress = 0;
  else if (count >= 3) {
    const penult = syls[count - 2];
    stress = penult.heavy ? count - 2 : count - 3;
    if (!penult.len && !penult.heavy) certain = false;
  }
  return { syls, stress, certain };
}

/** The syllable's vowel stands before n + s/f, in its own coda (mons, -ens) or across the break (in·sanus). */
function beforeNsNf(syl, next) {
  if (syl.coda[0]?.C !== "n") return false;
  const following = syl.coda[1] ?? next?.onset[0];
  return ["s", "f"].includes(following?.C);
}

/** Allen & Greenough §604, for final vowels L&S leaves unmarked. */
function finalLength(vowel, coda, monosyllable) {
  const tail = coda.map((u) => u.C).join("");
  if (tail === "") return monosyllable || ["i", "o", "u"].includes(vowel) ? "L" : "S";
  if (tail === "s") return ["a", "e", "o"].includes(vowel) ? "L" : "S";
  return null;
}

// ------------------------------------------------------------- output

const IPA_SHORT = { a: "a", e: "ɛ", i: "ɪ", o: "ɔ", u: "ʊ", y: "ʏ" };
const IPA_LONG = { a: "a", e: "e", i: "i", o: "o", u: "u", y: "y" };
const IPA_DIPH = { ae: "ae̯", oe: "oe̯", au: "au̯", eu: "eu̯", ui: "ui̯" };
const IPA_CONS = { g: "ɡ", gw: "ɡʷ", kw: "kʷ", kh: "kʰ", ph: "pʰ", th: "tʰ", ng: "ŋ" };
const SIMPLE_LONG = { a: "ah", e: "ay", i: "ee", o: "oh", u: "oo", y: "ü" };
const SIMPLE_SHORT = { a: "ah", e: "eh", i: "ih", o: "o", u: "u", y: "ü" };
const SIMPLE_DIPH = { ae: "eye", oe: "oy", au: "ow", eu: "ew", ui: "wee" };
const SIMPLE_CONS = { kh: "k", ph: "p", th: "t", j: "y", ng: "ng" };

/** Phonemes of the word in order, with assimilations applied (n→ŋ, gn→ŋn, b→p). */
function consonantPhones(syls) {
  // Walk in spoken order: onset, nucleus, coda.
  const seq = [];
  for (const syl of syls) {
    for (const u of syl.onset) seq.push(u);
    seq.push(syl.nucleus);
    for (const u of syl.coda) seq.push(u);
  }
  const phone = new Map();
  for (let i = 0; i < seq.length; i++) {
    const u = seq[i];
    if (!u.C) continue;
    const next = seq[i + 1];
    let p = u.C;
    if (p === "n" && next?.C && VELARS.has(next.C)) p = "ng";
    else if (p === "g" && next?.C === "n") p = "ng";
    else if (p === "b" && next?.C && ["s", "t"].includes(next.C)) p = "p";
    phone.set(u, p);
  }
  return phone;
}

function render(word) {
  const result = syllabify(word);
  if (!result) return null;
  const { syls, stress, certain } = result;
  const phone = consonantPhones(syls);
  const last = syls.length - 1;

  const ipa = [];
  const simple = [];
  const display = [];
  for (const [i, syl] of syls.entries()) {
    const v = syl.nucleus;
    const coda = [...syl.coda];
    let nasal = false;
    // Vowel + n before s/f, and word-final vowel + m: long nasal vowel, no consonant.
    if (beforeNsNf(syl, syls[i + 1])) {
      nasal = "ns";
    } else if (i === last && coda.length === 1 && coda[0].C === "m") nasal = "m";

    let vowelIpa;
    if (v.diph) vowelIpa = IPA_DIPH[v.diph];
    else if (nasal === "ns") vowelIpa = IPA_LONG[v.V] + TILDE + "ː";
    else if (nasal === "m") vowelIpa = (syl.len === "L" ? IPA_LONG[v.V] : IPA_SHORT[v.V]) + TILDE + "ː";
    else vowelIpa = syl.len === "L" ? IPA_LONG[v.V] + "ː" : IPA_SHORT[v.V];

    const cons = (list, map, skipNasal) =>
      list
        .filter((u) => !(skipNasal && u === skipNasal))
        .map((u) => {
          const p = phone.get(u);
          return map[p] ?? p;
        })
        .join("");
    const dropped = nasal ? coda[0] : null;
    let a = cons(syl.onset, IPA_CONS) + vowelIpa + cons(coda, IPA_CONS, dropped);
    a = a.normalize("NFC");
    if (syls.length > 1 && i === stress) a = "ˈ" + a;
    ipa.push(a);

    // A vowel before geminate consonantal i sounds like a diphthong: ma-jor = MYE-yor.
    let vowelSimple = v.diph ? SIMPLE_DIPH[v.diph] : (syl.len === "L" ? SIMPLE_LONG : SIMPLE_SHORT)[v.V];
    if (v.geminateJ && !v.diph) vowelSimple = { a: "eye", e: "ay", o: "oy", u: "ooy" }[v.V] ?? vowelSimple + "y";
    // "eye" after a consonant reads better as "ye": KYE-sahr, not KEYE-sahr.
    const onsetSimple = cons(syl.onset, SIMPLE_CONS);
    if (onsetSimple && vowelSimple === "eye") vowelSimple = "ye";
    const codaSimple = cons(v.geminateJ ? coda.filter((u) => u.C !== "j") : coda, SIMPLE_CONS);
    const s = onsetSimple + vowelSimple + codaSimple;
    simple.push(syls.length > 1 && i === stress ? s.toUpperCase() : s);

    display.push(
      [...syl.onset, v, ...syl.coda]
        .map((u) => u.text)
        .join("")
        .normalize("NFC"),
    );
  }

  // Join IPA syllables with dots, but the stress mark replaces the dot.
  const academic = ipa.map((a, i) => (i === 0 || a.startsWith("ˈ") ? a : "." + a)).join("");
  return {
    syllables: display.join("·"),
    count: syls.length,
    stress: stress + 1,
    certain,
    academic,
    simplified: simple.join("-"),
  };
}

/** Pronounce a (possibly multi-word) marked headword. */
export function pronounce(text) {
  const words = text
    .trim()
    .split(/\s+/)
    .filter((w) => letters(w).length);
  const parts = words.map(render);
  if (!parts.length || parts.some((p) => !p)) return null;
  const headword = words
    .map((w) =>
      letters(w)
        .map((l) => {
          let c = l.c === "j" ? "i" : l.c;
          if (l.upper) c = c.toUpperCase();
          return (c + (l.mark === "L" ? LONG : "")).normalize("NFC");
        })
        .join(""),
    )
    .join(" ");
  return {
    headword,
    syllables: parts.map((p) => p.syllables).join(" "),
    syllable_count: parts.reduce((n, p) => n + p.count, 0),
    stress_syllable: parts.length === 1 ? parts[0].stress : null,
    academic: `[${parts.map((p) => p.academic).join(" ")}]`,
    simplified: parts.map((p) => p.simplified).join(" "),
    stress_certain: parts.every((p) => p.certain) ? 1 : 0,
  };
}

// ------------------------------------------------------------ headword

/**
 * Reviewed spellings, entry key -> marked headword, for the entries where Lewis & Short leaves
 * a vowel length unmarked or misprints it (see "Reviewed vowel lengths" at the top).
 */
const QUANTITIES = new Map(
  readFileSync(new URL("./0014-vowel-lengths.tsv", import.meta.url), "utf8")
    .split("\n")
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => line.split("\t")),
);

const fold = (s) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .replace(/j/g, "i")
    .replace(/v/g, "u")
    .replace(/w/g, "u");

function headwordFor(row) {
  const key = row.entry_key.replace(/[0-9]+$/, "");
  const target = fold(key);
  if (!target) return null;
  const reviewed = QUANTITIES.get(row.entry_key);
  if (reviewed && fold(reviewed) === target) return { text: reviewed, source: "gaffiot" };
  // A one-word key whose spelling has a stray space ("trans glūtĭo") is one word.
  const tidy = (text) => (key.includes(" ") ? text : text.replace(/\s+/g, ""));
  const ortho = row.title_orthography?.trim();
  if (ortho && fold(ortho) === target) return { text: tidy(ortho), source: "title_orthography" };
  // Keys that name only the prefix of a divided headword ("per -verto"): the headword is
  // the whole compound, without its division hyphen.
  if (ortho && /-/.test(ortho) && fold(ortho.split("-")[0]) === target) {
    return { text: ortho.replace(/[\s-]+/g, ""), source: "title_orthography" };
  }
  // The shortest prefix of main_notes that spells the key. Glosses often run the
  // headword into the definition ("ĭnermatarmis spoliat"), so it need not end at a space.
  const lead = (row.main_notes ?? "").trim().normalize("NFD");
  let folded = "";
  for (let i = 0; i < lead.length && folded.length <= target.length; i++) {
    folded += fold(lead[i]);
    if (folded !== target) continue;
    let end = i + 1;
    while (end < lead.length && /\p{M}/u.test(lead[end])) end++;
    return { text: tidy(lead.slice(0, end).normalize("NFC")), source: "main_notes" };
  }
  if (/^[A-Za-z ]+$/.test(key)) return { text: key, source: "entry_key" };
  return null;
}

// ---------------------------------------------------------------- main

const args = process.argv.slice(2);
const wordArg = args.indexOf("--word");
if (wordArg !== -1) {
  console.log(JSON.stringify(pronounce(args[wordArg + 1] ?? ""), null, 2));
  process.exit(0);
}

const apply = args.includes("--apply");
const verbose = args.includes("--verbose");
const dbFlag = args.indexOf("--db");
if (dbFlag !== -1 && !args[dbFlag + 1]) {
  console.error("error: --db needs a path");
  process.exit(1);
}
const databaseFile = dbFlag === -1 ? fileURLToPath(new URL("../lewis_short.db", import.meta.url)) : args[dbFlag + 1];
const db = new DatabaseSync(databaseFile, { readOnly: !apply });

const COLUMNS = [
  "headword",
  "syllables",
  "syllable_count",
  "stress_syllable",
  "academic",
  "simplified",
  "stress_certain",
  "source",
];
const SCHEMA = `CREATE TABLE IF NOT EXISTS pronunciations (
            entry_key TEXT NOT NULL PRIMARY KEY REFERENCES entries (entry_key),
            headword TEXT NOT NULL,
            syllables TEXT NOT NULL,
            syllable_count INTEGER NOT NULL CHECK (syllable_count >= 1),
            stress_syllable INTEGER CHECK (stress_syllable BETWEEN 1 AND syllable_count),
            academic TEXT NOT NULL,
            simplified TEXT NOT NULL,
            stress_certain INTEGER NOT NULL CHECK (stress_certain IN (0, 1)),
            source TEXT NOT NULL CHECK (source IN ('title_orthography', 'main_notes', 'entry_key', 'gaffiot'))
        )`;

const hasTable = Boolean(
  db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'pronunciations'").get(),
);
// A table from before the 'gaffiot' source has a narrower CHECK: rebuild it.
const oldSchema =
  hasTable &&
  !String(
    db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'pronunciations'").get().sql,
  ).includes("'gaffiot'");
const existing = new Map();
if (hasTable && !oldSchema)
  for (const row of db.prepare("SELECT * FROM pronunciations").all()) existing.set(row.entry_key, row);

const desired = new Map();
let unpronounceable = 0;
for (const row of db
  .prepare(
    "SELECT entry_key, title_orthography, main_notes FROM entries WHERE entry_type IS NOT 'spur' ORDER BY entry_key",
  )
  .all()) {
  const hw = headwordFor(row);
  if (QUANTITIES.has(row.entry_key) && hw?.source !== "gaffiot") {
    console.error(`error: 0014-vowel-lengths.tsv: "${QUANTITIES.get(row.entry_key)}" does not spell ${row.entry_key}`);
    process.exit(1);
  }
  const p = hw && pronounce(hw.text);
  if (!p) {
    unpronounceable++;
    if (verbose) console.log(`skip  ${row.entry_key}`);
    continue;
  }
  desired.set(row.entry_key, { entry_key: row.entry_key, ...p, source: hw.source });
}

const inserts = [];
const updates = [];
const deletes = [];
for (const [key, row] of desired) {
  const old = existing.get(key);
  if (!old) inserts.push(row);
  else if (COLUMNS.some((c) => old[c] !== row[c])) updates.push(row);
}
for (const key of existing.keys()) if (!desired.has(key)) deletes.push(key);

if (verbose) {
  for (const r of [...inserts, ...updates].slice(0, 200))
    console.log(
      `${r.entry_key}\t${r.syllables}\t${r.academic}\t${r.simplified}${r.stress_certain ? "" : "\t(stress inferred)"}`,
    );
}
const bySource = {};
for (const r of desired.values()) bySource[r.source] = (bySource[r.source] ?? 0) + 1;
console.log(
  `0014: ${desired.size} pronunciation(s) (${Object.entries(bySource)
    .map(([k, v]) => `${k} ${v}`)
    .join(", ")}); ` + `${unpronounceable} entr${unpronounceable === 1 ? "y" : "ies"} without a usable headword.`,
);
console.log(
  `0014: ${!hasTable ? "create table; " : oldSchema ? "rebuild table; " : ""}${inserts.length} insert(s), ${updates.length} update(s), ${deletes.length} delete(s).`,
);

if (apply && (!hasTable || inserts.length || updates.length || deletes.length)) {
  db.exec("BEGIN");
  try {
    if (oldSchema) db.exec("DROP TABLE pronunciations");
    db.exec(SCHEMA);
    const cols = ["entry_key", ...COLUMNS];
    const upsert = db.prepare(
      `INSERT INTO pronunciations (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})
       ON CONFLICT (entry_key) DO UPDATE SET ${COLUMNS.map((c) => `${c} = excluded.${c}`).join(", ")}`,
    );
    for (const r of [...inserts, ...updates]) upsert.run(...cols.map((c) => r[c]));
    const remove = db.prepare("DELETE FROM pronunciations WHERE entry_key = ?");
    for (const key of deletes) remove.run(key);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  console.log(`0014: wrote ${databaseFile}.`);
} else if (!apply) {
  console.log("0014: dry run; pass --apply to write.");
}
db.close();
