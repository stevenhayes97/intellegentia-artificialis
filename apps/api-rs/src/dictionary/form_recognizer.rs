//! Port of `form-recognizer.ts`: recognizes inflected forms of Lewis & Short headwords for the
//! generate check.
//!
//! The word-page tables in paradigm.rs only show what the app can display with
//! confidence (first and second declension, three tenses of regular verbs).
//! Checking generated Latin needs the rest of the grammar: every declension,
//! the perfect system, passive and subjunctive, participles, comparison, and
//! the irregular verbs and pronouns. A stem and its ending are matched
//! separately here, so the test is "this ending on a stem this headword has",
//! not "this exact cell of a table".
//!
//! Dictionary headers are abbreviated ("dīco, xi, ctum, 3"; "mīles, ĭtis"), so a
//! fragment is joined to its headword every plausible way. That admits a few
//! stems no Roman used, and none that a made-up word would hit by design:
//! a false rejection blocks a correct sentence, a false acceptance does not.
//!
//! Most words here have passed `is_az` (ASCII a-z), so they are sliced by byte. Header fragments
//! and cross-reference targets can hold other letters (Greek, ß); those are handled by char.

use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

use regex::Regex;
use unicode_normalization::UnicodeNormalization;

use super::adjective_degrees::compares_in_ent;
use super::db::with_db;
use super::latin::{fold_latin, lemma_from_key};
use super::paradigm::{WordClass, classify_part};
use crate::{js, regex_js};

const N1: u32 = 1 << 0;
const N2: u32 = 1 << 1;
const N2N: u32 = 1 << 2;
const N3: u32 = 1 << 3;
const N4: u32 = 1 << 4;
const N5: u32 = 1 << 5;
const A12: u32 = 1 << 6;
const A3: u32 = 1 << 7;
const V1: u32 = 1 << 8;
const V2: u32 = 1 << 9;
const V3: u32 = 1 << 10;
const V3IO: u32 = 1 << 11;
const V4: u32 = 1 << 12;
const VP: u32 = 1 << 13;
/// Syncopated perfect: amasti, amarunt, audisse.
const VPS: u32 = 1 << 14;
const VS: u32 = 1 << 15;
const ALL: u32 = (1 << 16) - 1;
const VERB: u32 = V1 | V2 | V3 | V3IO | V4 | VP | VPS | VS;

const ACTIVE: &[&str] = &["m", "s", "t", "mus", "tis", "nt"];
const PASSIVE: &[&str] = &["r", "ris", "re", "tur", "mur", "mini", "ntur"];
const ADJ_12: &[&str] = &["us", "a", "um", "i", "ae", "o", "am", "os", "as", "is", "orum", "arum", "e"];
const THIRD: &[&str] = &["is", "i", "em", "e", "es", "um", "ium", "ibus", "a", "ia", "im"];

fn strings(list: &[&str]) -> Vec<String> {
    list.iter().map(|s| s.to_string()).collect()
}

fn comparison() -> Vec<String> {
    let mut out = strings(&["ior", "ius"]);
    out.extend(with_endings("ior", &["is", "i", "em", "e", "es", "a", "um", "ibus"]));
    out.extend(with_endings("issim", ADJ_12));
    out
}

fn with_endings(base: &str, endings: &[&str]) -> Vec<String> {
    endings.iter().map(|ending| format!("{base}{ending}")).collect()
}

/// One tense: the vowel plus every active and passive personal ending.
fn tense(vowel: &str) -> Vec<String> {
    let mut out = with_endings(vowel, ACTIVE);
    out.extend(with_endings(vowel, PASSIVE));
    out
}

fn participle(vowel: &str) -> Vec<String> {
    let mut out = vec![format!("{vowel}ns")];
    out.extend(with_endings(&format!("{vowel}nt"), THIRD));
    out
}

fn gerundive(vowel: &str) -> Vec<String> {
    with_endings(&format!("{vowel}nd"), ADJ_12)
}

fn concat(parts: Vec<Vec<String>>) -> Vec<String> {
    parts.into_iter().flatten().collect()
}

fn endings_table() -> Vec<(u32, Vec<String>)> {
    vec![
        (N1, strings(&["a", "ae", "am", "arum", "is", "as", "abus"])),
        (N2, strings(&["us", "i", "o", "um", "e", "orum", "is", "os"])),
        (N2N, strings(&["um", "i", "o", "orum", "is", "a"])),
        (N3, strings(THIRD)),
        (N4, strings(&["us", "ui", "um", "u", "uum", "ibus", "ubus", "ua"])),
        (N5, strings(&["es", "ei", "em", "e", "erum", "ebus"])),
        (A12, concat(vec![strings(ADJ_12), comparison()])),
        (A3, concat(vec![strings(THIRD), comparison(), strings(&["iter", "er"])])),
        (
            V1,
            concat(vec![
                strings(&[
                    "o", "as", "at", "amus", "atis", "ant", "or", "aris", "are", "atur", "amur", "amini", "antur",
                ]),
                tense("aba"),
                strings(&["abo", "abis", "abit", "abimus", "abitis", "abunt"]),
                strings(&["abor", "aberis", "abere", "abitur", "abimur", "abimini", "abuntur"]),
                tense("e"),
                tense("are"),
                strings(&["a", "ate", "ato", "atote", "anto", "ator", "antor", "ari"]),
                participle("a"),
                gerundive("a"),
            ]),
        ),
        (
            V2,
            concat(vec![
                strings(&[
                    "eo", "es", "et", "emus", "etis", "ent", "eor", "eris", "ere", "etur", "emur", "emini", "entur",
                ]),
                tense("eba"),
                strings(&["ebo", "ebis", "ebit", "ebimus", "ebitis", "ebunt"]),
                strings(&["ebor", "eberis", "ebere", "ebitur", "ebimur", "ebimini", "ebuntur"]),
                tense("ea"),
                tense("ere"),
                strings(&["e", "ete", "eto", "etote", "ento", "etor", "entor", "eri"]),
                participle("e"),
                gerundive("e"),
            ]),
        ),
        (
            V3,
            concat(vec![
                strings(&[
                    "o", "is", "it", "imus", "itis", "unt", "or", "eris", "ere", "itur", "imur", "imini", "untur",
                ]),
                tense("eba"),
                tense("a"),
                tense("e"),
                tense("ere"),
                strings(&["e", "ite", "ito", "itote", "unto", "itor", "untor", "i"]),
                participle("e"),
                gerundive("e"),
                gerundive("u"),
            ]),
        ),
        (
            V3IO,
            concat(vec![
                strings(&[
                    "io", "is", "it", "imus", "itis", "iunt", "ior", "eris", "ere", "itur", "imur", "imini", "iuntur",
                ]),
                tense("ieba"),
                tense("ia"),
                tense("ie"),
                tense("ere"),
                strings(&["e", "ite", "ito", "itote", "iunto", "itor", "iuntor", "i"]),
                participle("ie"),
                gerundive("ie"),
                gerundive("iu"),
            ]),
        ),
        (
            V4,
            concat(vec![
                strings(&[
                    "io", "is", "it", "imus", "itis", "iunt", "ior", "iris", "ire", "itur", "imur", "imini", "iuntur",
                ]),
                tense("ieba"),
                tense("ia"),
                tense("ie"),
                tense("ire"),
                strings(&["i", "ite", "ito", "itote", "iunto", "itor", "iuntor", "iri"]),
                participle("ie"),
                gerundive("ie"),
                gerundive("iu"),
            ]),
        ),
        (
            VP,
            concat(vec![
                strings(&["i", "isti", "it", "imus", "istis", "erunt", "ere"]),
                with_endings("era", ACTIVE),
                strings(&["ero", "eris", "erit", "erimus", "eritis", "erint"]),
                with_endings("eri", ACTIVE),
                strings(&["isse"]),
                with_endings("isse", ACTIVE),
            ]),
        ),
        (
            VPS,
            concat(vec![
                strings(&["sti", "stis", "runt", "ro", "sse"]),
                with_endings("ra", ACTIVE),
                with_endings("ri", ACTIVE),
                with_endings("sse", ACTIVE),
            ]),
        ),
        (VS, concat(vec![strings(ADJ_12), with_endings("ur", ADJ_12), strings(&["u"])])),
    ]
}

static SUM: LazyLock<Vec<String>> = LazyLock::new(|| {
    concat(vec![
        strings(&["sum", "es", "est", "sumus", "estis", "sunt"]),
        with_endings("era", ACTIVE),
        strings(&["ero", "eris", "erit", "erimus", "eritis", "erunt"]),
        with_endings("si", ACTIVE),
        with_endings("esse", ACTIVE),
        strings(&["esse", "este", "esto", "estote", "sunto"]),
    ])
});

static EO: LazyLock<Vec<String>> = LazyLock::new(|| {
    concat(vec![
        strings(&["eo", "is", "it", "imus", "itis", "eunt", "itur"]),
        tense("iba"),
        strings(&["ibo", "ibis", "ibit", "ibimus", "ibitis", "ibunt", "ibitur"]),
        tense("ea"),
        tense("ire"),
        strings(&["ire", "iri", "i", "ite", "ito", "iens"]),
        with_endings("eunt", THIRD),
        with_endings("eund", ADJ_12),
    ])
});

/// Forms of fero that the third conjugation does not produce.
static FERO: LazyLock<Vec<String>> = LazyLock::new(|| {
    concat(vec![
        strings(&["fers", "fert", "fertis", "ferris", "fertur", "fer", "ferte", "ferre", "ferri"]),
        tense("ferre"),
    ])
});

static FIO: LazyLock<Vec<String>> = LazyLock::new(|| {
    concat(vec![
        strings(&["fio", "fis", "fit", "fimus", "fitis", "fiunt", "fieri"]),
        with_endings("fieba", ACTIVE),
        with_endings("fia", ACTIVE),
        with_endings("fie", ACTIVE),
        with_endings("fiere", ACTIVE),
    ])
});

const EO_PREFIXES: &[&str] = &[
    "", "ab", "ad", "ante", "circum", "co", "ex", "in", "inter", "intro", "ob", "per", "prae", "praeter", "prod",
    "red", "sub", "trans", "ven", "qu", "nequ",
];

/// hic, ille, qui and the rest: too irregular to derive from a dictionary header.
const CLOSED_CLASS: &str = "
  ego mei mihi mi me nos nostri nostrum nobis mecum nobiscum
  tu tui tibi te vos vestri vestrum vobis tecum vobiscum
  sui sibi se sese secum
  hic haec hoc huius huic hunc hanc hac hi hae horum harum his hos has
  is ea id eius ei eum eam eo ii eae eorum earum eis iis eos eas
  idem eadem eiusdem eidem eundem eandem eodem iidem eaedem eorundem earundem eisdem iisdem eosdem easdem
  qui quae quod quis quid cuius cui quem quam quo qua quorum quarum quibus quos quas quocum quacum quibuscum
  aliquis aliqui aliqua aliquid aliquod alicuius alicui aliquem aliquam aliquo aliquae
  aliquorum aliquarum aliquibus aliquos aliquas
  quidam quaedam quiddam quoddam cuiusdam cuidam quendam quandam quodam quadam
  quorundam quarundam quibusdam quosdam quasdam
  quisque quaeque quidque quodque quicque cuiusque cuique quemque quamque quoque quaque
  quisquam quidquam quicquam cuiusquam cuiquam quemquam quoquam
  quicumque quaecumque quodcumque cuiuscumque cuicumque quemcumque quamcumque quocumque quacumque
  quorumcumque quibuscumque quoscumque quascumque quisquis quidquid quicquid
  quivis quaevis quidvis quodvis quilibet quaelibet quidlibet quodlibet
  uterque utraque utrumque utriusque utrique utroque utramque
  alius alia aliud alterius nemo neminis nemini neminem nemine nihil nil nihili nihilo nihilum
  duo duae duorum duarum duobus duabus duos duas tres tria trium tribus
  ambo ambae amborum ambarum ambobus ambabus ambos ambas milia millia milium milibus
  vis vim vi vires virium viribus bos bovis bovi bovem bove boves boum bobus bubus
  iuppiter iovis iovi iovem iove di dii dis diis deum
  domus domi domui domum domo domos domorum domuum domibus humi ruri loca deabus filiabus
  vasis vasi vase vasa vasorum iecoris iecori iecore iecora
  respublica reipublicae rempublicam republica
  plus pluris plures plura plurium pluribus
  melior melius peior peius maior maius minor minus prior prius
  dic duc fac fer noli nolite ave salve salvete vale valete cedo
  inquam inquis inquit inquimus inquiunt aio ais ait aiunt aiebat aiebant
  volo vis vult volumus vultis volunt velle nolo nolumus nolunt nolle
  malo mavis mavult malumus mavultis malunt malle
  fore
  quodsi ecquis ecquid ecquod ecquem ecquam ecqua ecquae ecquo huiusce hisce hosce hasce
  cuiuslibet cuilibet quemlibet quamlibet quolibet qualibet quisnam quidnam cuinam quemnam quonam
";

/// Comparison that is not built on the positive: bonus, melior, optimus.
const COMPARATIVE_STEMS: &[&str] = &["melior", "peior", "maior", "minor", "prior", "plur"];
const SUPERLATIVE_STEMS: &[&str] = &[
    "optim", "pessim", "maxim", "minim", "plurim", "postrem", "extrem", "suprem", "summ", "infim", "ultim", "proxim",
    "intim", "veterrim",
];

/// These six double the l in the superlative: facillimus.
const LIS_SUPERLATIVES: &[&str] = &["facilis", "difficilis", "similis", "dissimilis", "gracilis", "humilis"];

#[derive(Default)]
struct Index {
    forms: HashSet<String>,
    stems: HashMap<String, u32>,
    endings: HashMap<String, u32>,
    longest_ending: usize,
    /// Spelling prefixes the dictionary files under another: coel- under cael-.
    prefixes: Vec<(String, String)>,
}

struct EntryRow {
    entry_key: String,
    part_of_speech: Option<String>,
    title_orthography: Option<String>,
    title_genitive: Option<String>,
    declension: Option<i64>,
    notes: Option<String>,
    /// Opening of the first sense, where the header runs on when the notes end early.
    continuation: Option<String>,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Kind {
    Noun,
    Adjective,
    Unknown,
}

static INDEX: LazyLock<Index> = LazyLock::new(build_index);

/// True when `token` is a dictionary headword or an inflected form of one.
pub fn is_recognized_latin_form(token: &str) -> bool {
    let word = fold(token);
    if word.is_empty() || !is_az(&word) {
        return false;
    }
    // The dictionary has an article on every letter of the alphabet; only these are words.
    if word.len() == 1 {
        return "aeio".contains(&word);
    }
    let index = &*INDEX;
    spellings(index, &word)
        .iter()
        .any(|spelling| matches(index, spelling, ALL) || matches_compound_verb(index, spelling))
}

/// `/^[a-z]+$/`.
fn is_az(s: &str) -> bool {
    !s.is_empty() && s.bytes().all(|b| b.is_ascii_lowercase())
}

/// JavaScript `length` (UTF-16 code units).
fn ulen(s: &str) -> usize {
    s.encode_utf16().count()
}

/// `s.slice(0, -n)` for a string whose last `n` chars are ASCII.
fn drop_end(s: &str, n: usize) -> &str {
    &s[..s.len().saturating_sub(n)]
}

fn matches(index: &Index, word: &str, types: u32) -> bool {
    if types == ALL && index.forms.contains(word) {
        return true;
    }
    let shortest = word.len().saturating_sub(index.longest_ending).max(1);
    let mut cut = word.len().saturating_sub(1);
    while cut >= shortest {
        if let Some(&allowed) = index.endings.get(&word[cut..]) {
            let stem = index.stems.get(&word[..cut]).copied().unwrap_or(0);
            if allowed & types & stem != 0 {
                return true;
            }
        }
        cut -= 1;
    }
    false
}

const PREVERBS: &[&str] = &[
    "ab", "ad", "ante", "circum", "con", "de", "dis", "ex", "in", "inter", "ob", "per", "post", "prae", "praeter",
    "pro", "re", "sub", "super", "trans",
];

/// A compound the dictionary has no article for (resisto, superemineo) still
/// inflects like its simple verb: resistit is re- on sistit.
fn matches_compound_verb(index: &Index, word: &str) -> bool {
    PREVERBS.iter().any(|preverb| {
        word.starts_with(preverb) && word.len() >= preverb.len() + 5 && matches(index, &word[preverb.len()..], VERB)
    })
}

const ASSIMILATIONS: &[&str] = &[
    "adc:acc",
    "adf:aff",
    "adg:agg",
    "adl:all",
    "adn:ann",
    "adp:app",
    "adr:arr",
    "ads:ass",
    "adt:att",
    "conl:coll",
    "conm:comm",
    "conp:comp",
    "conr:corr",
    "inl:ill",
    "inm:imm",
    "inp:imp",
    "inr:irr",
    "obc:occ",
    "obf:off",
    "obp:opp",
    "subc:succ",
    "subf:suff",
    "subg:sugg",
    "subm:summ",
    "subp:supp",
    "adsc:asc",
    "adsp:asp",
    "adst:ast",
    "adgn:agn",
    "adqu:acqu",
    "subr:surr",
    "coic:conic",
    "exs:ex",
    "tempt:tent",
    "brach:bracch",
    "neglig:negleg",
    "obed:oboed",
];

/// A word spelled two ways, where the dictionary keeps one: adfero and affero,
/// umidus and humidus, cotidie and cottidie.
fn spellings(index: &Index, word: &str) -> Vec<String> {
    let mut found = vec![word.to_string()];
    for (from, to) in &index.prefixes {
        if let Some(rest) = word.strip_prefix(from.as_str()) {
            found.push(format!("{to}{rest}"));
        }
    }
    for pair in ASSIMILATIONS {
        let (open, assimilated) = pair.split_once(':').unwrap();
        if let Some(rest) = word.strip_prefix(open) {
            found.push(format!("{assimilated}{rest}"));
        } else if let Some(rest) = word.strip_prefix(assimilated) {
            found.push(format!("{open}{rest}"));
        }
    }
    if let Some(rest) = word.strip_prefix('h') {
        found.push(rest.to_string());
    } else if word.starts_with(['a', 'e', 'i', 'o', 'u']) {
        found.push(format!("h{word}"));
    }
    if word.starts_with("cotidi") {
        found.push(format!("cott{}", &word[3..]));
    }
    // totiens and toties, quinquiens and quinquies.
    if word.ends_with("ies") {
        found.push(format!("{}ens", drop_end(word, 2)));
    }
    if word.ends_with("iens") {
        found.push(format!("{}es", drop_end(word, 3)));
    }
    // satisfacio is filed under satis.
    if word.starts_with("satis") && word.len() > 8 {
        found.push(word[5..].to_string());
    }
    found
}

fn fold(text: &str) -> String {
    fold_latin(text).replace('-', "")
}

fn build_index() -> Index {
    let mut index = Index::default();
    for (kind, endings) in endings_table() {
        for ending in endings {
            index.longest_ending = index.longest_ending.max(ending.len());
            *index.endings.entry(ending).or_insert(0) |= kind;
        }
    }

    add_closed_class(&mut index);

    with_db(|conn| {
        let mut continuations: HashMap<String, String> = HashMap::new();
        let mut statement = conn
            .prepare("SELECT entry_key, substr(sense_text, 1, 200) AS text FROM senses WHERE depth = 0 AND ordinal = 1")
            .unwrap();
        let rows =
            statement.query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, Option<String>>(1)?))).unwrap();
        for row in rows {
            let (key, text) = row.unwrap();
            // `new Map(...)` keeps the last sense for a key.
            continuations.insert(key, text.unwrap_or_default());
        }

        let mut statement = conn
            .prepare(
                "SELECT entry_key, part_of_speech, title_orthography, title_genitive, declension,
                        substr(main_notes, 1, 400) AS notes
                 FROM entries",
            )
            .unwrap();
        let entries: Vec<EntryRow> = statement
            .query_map([], |row| {
                let entry_key: String = row.get(0)?;
                Ok(EntryRow {
                    continuation: continuations.get(&entry_key).cloned(),
                    entry_key,
                    part_of_speech: row.get(1)?,
                    title_orthography: row.get(2)?,
                    title_genitive: row.get(3)?,
                    declension: row.get(4)?,
                    notes: row.get(5)?,
                })
            })
            .unwrap()
            .map(Result::unwrap)
            .collect();

        let mut by_lemma: HashMap<String, Vec<usize>> = HashMap::new();
        for (position, entry) in entries.iter().enumerate() {
            add_entry(&mut index, entry, None);
            by_lemma.entry(lemma_from_key(&entry.entry_key)).or_default().push(position);
        }
        for entry in &entries {
            if entry.part_of_speech.as_deref().is_some_and(|label| !js::trim(label).is_empty()) {
                continue;
            }
            add_cross_reference_spellings(&mut index, entry.notes.as_deref().unwrap_or(""));
            // An empty target is falsy in JavaScript.
            let Some(target) = cross_reference(entry.notes.as_deref()).filter(|target| !target.is_empty()) else {
                continue;
            };
            let spelling = lemma_from_key(&entry.entry_key);
            if target == spelling || !is_az(&spelling) {
                continue;
            }
            for &referenced in by_lemma.get(&target).map(Vec::as_slice).unwrap_or(&[]) {
                add_entry(&mut index, &entries[referenced], Some(&spelling));
            }
        }

        let mut statement = conn
            .prepare(
                "SELECT o.entry_key, o.form_text AS orthography, g.form_text AS genitive
                 FROM entry_forms o
                 LEFT JOIN entry_forms g
                   ON g.entry_key = o.entry_key AND g.ordinal = o.ordinal AND g.form_kind = 'genitive'
                 WHERE o.form_kind = 'orthography'",
            )
            .unwrap();
        let rows = statement
            .query_map([], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, Option<String>>(1)?, row.get::<_, Option<String>>(2)?))
            })
            .unwrap();
        for row in rows {
            let (entry_key, orthography, genitive) = row.unwrap();
            let title = js::trim(orthography.as_deref().unwrap_or(""));
            // "adf-" on affinitas is a spelling prefix; "-us" and "adc." are abbreviations, not words.
            if PREFIX_TITLE.is_match(title) {
                add_prefix(&mut index, &fold(title), &lemma_from_key(&entry_key), false);
            } else if !(title.starts_with('-') || title.ends_with(['-', '.'])) {
                add_sub_headword(&mut index, title, genitive.as_deref(), Kind::Unknown);
            }
        }

        let mut statement = conn.prepare("SELECT sense_text AS text FROM senses WHERE sense_text IS NOT NULL").unwrap();
        let rows = statement.query_map([], |row| row.get::<_, String>(0)).unwrap();
        for row in rows {
            let text = row.unwrap();
            for captures in SUB_HEADWORD.captures_iter(&text) {
                let kind = if &captures[3] == "adj" { Kind::Adjective } else { Kind::Noun };
                add_sub_headword(&mut index, &captures[1], Some(&captures[2]), kind);
            }
            for captures in SUB_ADVERB.captures_iter(&text) {
                add_sub_headword(&mut index, &captures[1], None, Kind::Noun);
            }
        }
    });

    index
}

static PREFIX_TITLE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[\p{L}\p{M}]+-$").unwrap());

/// Words defined inside another entry's article, which have no row of their own:
/// "Rōmānus, a, um, adj." under Roma, "Hispānĭa, ae, f." under Hispani.
static SUB_HEADWORD: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r"(?:^|Hence,? |[Ss]ubst\.: |\x{2014} ?)([\p{L}\p{M}-]{3,30})(?: \([^)]{0,60}\))?, ((?:[\p{Ll}\p{M}]{1,10})(?:, [\p{Ll}\p{M}]{1,8}){0,2}), (adj|m|f|n|comm|subst|dim)\.",
    )
    .unwrap()
});
static SUB_ADVERB: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"Adv\.: ([\p{L}\p{M}-]{3,30})[,;]").unwrap());

fn add_sub_headword(index: &mut Index, orthography: &str, genitive: Option<&str>, kind: Kind) {
    let word = fold(orthography);
    if !is_az(&word) {
        return;
    }
    index.forms.insert(word.clone());
    if genitive.is_some() || kind == Kind::Unknown {
        add_nominal(index, &word, &genitive_fragments(genitive), None, kind);
    }
}

fn add_stem(index: &mut Index, stem: &str, kind: u32) {
    if !is_az(stem) {
        return;
    }
    // One letter is a stem only for a verb or res (do, das; rem): never for another noun or an adjective.
    if stem.len() == 1 && kind & (VERB | N5) == 0 {
        return;
    }
    *index.stems.entry(stem.to_string()).or_insert(0) |= kind;
}

fn add_forms(index: &mut Index, forms: impl IntoIterator<Item = String>) {
    index.forms.extend(forms);
}

fn add_closed_class(index: &mut Index) {
    add_forms(index, CLOSED_CLASS.split_ascii_whitespace().map(String::from));
    add_forms(index, SUM.iter().cloned());
    add_stem(index, "fu", VP);
    add_stem(index, "futur", A12);
    add_forms(index, with_endings("fore", ACTIVE));

    for prefix in EO_PREFIXES {
        add_eo_compound(index, prefix);
    }

    add_forms(index, FERO.iter().cloned());
    add_forms(index, FIO.iter().cloned());

    for (stem, subjunctive) in [("vol", "vel"), ("nol", "nol"), ("mal", "mal")] {
        add_stem(index, stem, V3);
        add_stem(index, &format!("{stem}u"), VP);
        add_forms(index, with_endings(&format!("{subjunctive}i"), ACTIVE));
        add_forms(index, with_endings(&format!("{subjunctive}le"), ACTIVE));
    }

    for stem in ["ill", "ist", "ips"] {
        add_stem(index, stem, A12);
        for ending in ["e", "ud", "ius"] {
            index.forms.insert(format!("{stem}{ending}"));
        }
    }
    for stem in COMPARATIVE_STEMS {
        add_stem(index, stem, N3);
    }
    for stem in SUPERLATIVE_STEMS {
        add_stem(index, stem, A12);
    }
}

static SUM_PREFIX: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^(ab|ad|con|de|in|inter|ob|pos|post|prae|praeter|pro|sub|super)sum$").unwrap());
static VERB_LABEL: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"v\. (?:a|n|dep|freq|inch|impers)").unwrap());
static ADJECTIVE_LABEL: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^(?:participle|P\. a\.|numeral|pronoun)").unwrap());

/// `spelling` is set for a cross-reference ("fēnus, v. faenus"): the other
/// spelling takes the inflection of the entry it points to.
fn add_entry(index: &mut Index, entry: &EntryRow, spelling: Option<&str>) {
    let lemma = lemma_from_key(&entry.entry_key);
    if !is_az(&lemma) {
        return;
    }
    let header = read_header(entry.notes.as_deref(), &lemma, entry.continuation.as_deref());

    let orthography = fold(entry.title_orthography.as_deref().unwrap_or(""));
    let words: Vec<String> = match spelling {
        Some(spelling) => vec![spelling.to_string()],
        None => {
            let mut words: Vec<String> = Vec::new();
            let candidates = [lemma.clone(), if is_az(&orthography) { orthography } else { lemma.clone() }];
            for word in candidates.into_iter().chain(header.names.iter().cloned()) {
                if !words.contains(&word) {
                    words.push(word);
                }
            }
            words
        }
    };
    for word in &words {
        index.forms.insert(word.clone());
    }

    let part_of_speech = entry.part_of_speech.as_deref().unwrap_or("");
    let word_class = classify_part(Some(part_of_speech));

    if let Some(captures) = SUM_PREFIX.captures(&lemma) {
        add_sum_compound(index, &captures[1]);
        return;
    }
    if word_class == WordClass::Verb || VERB_LABEL.is_match(part_of_speech) {
        for word in &words {
            add_verb(index, word, &header.parts);
        }
        return;
    }
    for word in &words {
        if word.ends_with("fio") {
            add_verb(index, word, &header.parts);
        } else if (word.ends_with('o') || word.ends_with("or")) && has_principal_parts(word, &header.parts) {
            // A verb filed under another label: "sisto, stĭti" is listed as a participle.
            add_verb(index, word, &header.parts);
        }
    }

    let mut fragments = genitive_fragments(entry.title_genitive.as_deref());
    let first_parts: Vec<&str> = header.parts.iter().take(3).map(String::as_str).collect();
    fragments.extend(genitive_fragments(Some(&first_parts.join(", "))));
    let kind = if word_class == WordClass::Noun {
        Kind::Noun
    } else if word_class == WordClass::Adjective || ADJECTIVE_LABEL.is_match(part_of_speech) {
        Kind::Adjective
    } else {
        Kind::Unknown
    };
    for word in &words {
        add_nominal(index, word, &fragments, entry.declension, kind);
    }
}

/// JavaScript `\s`: Rust's also matches U+0085 and misses U+FEFF.
const S: &str = r"[\t\n\x0B\x0C\r \xA0\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]";

/// JavaScript `.` (no line terminators).
const ANY: &str = r"[^\n\r\x{2028}\x{2029}]";

static CROSS_REFERENCE_FAMILY: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(&format!(r"^({ANY}{{2,160}}?),? v\. (?:under )?(?:[0-9]\. )?([\p{{L}}\p{{M}}]+)(-)?")).unwrap()
});
static NAME_SEPARATOR: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(&format!(r"(?:,|{S}+(?:and|or){S}+|\.{S})")).unwrap());

/// `/\betc\./` with JavaScript's ASCII word boundary.
fn has_etc(notes: &str) -> bool {
    notes
        .match_indices("etc.")
        .any(|(at, _)| notes[..at].chars().next_back().is_none_or(|c| !(c.is_ascii_alphanumeric() || c == '_')))
}

/// Cross-references that cover a family of words: "coelebs, coelĭbātus, etc., v. cael-."
/// and "autumnālis, -nesco, -nus, v. auctumnalis, etc." Each gives a spelling prefix
/// and the prefix the dictionary uses instead. The listed words are accepted as they stand.
fn add_cross_reference_spellings(index: &mut Index, notes: &str) {
    let Some(found) = CROSS_REFERENCE_FAMILY.captures(notes) else { return };
    let names: Vec<&str> = NAME_SEPARATOR.split(&found[1]).map(js::trim).collect();
    let listed: Vec<String> =
        names.iter().map(|name| fold(name)).filter(|name| is_az(name) && name.len() >= 3 && name != "etc").collect();
    let hyphen = found.get(3).is_some();
    let family = hyphen || has_etc(notes);
    if listed.is_empty() || listed.len() > 8 {
        return;
    }
    if listed.len() > 1 || family {
        // Only spellings of the headword: "prōquam, and, separate, prō quam" lists English too.
        let opening: String = listed[0].chars().take(2).collect();
        for name in &names {
            let word = fold(name);
            if !(name.starts_with('-') || name.ends_with('-'))
                && is_az(&word)
                && word.len() >= 3
                && word.starts_with(&opening)
            {
                index.forms.insert(word);
            }
        }
    }
    if !family {
        return;
    }

    let from = &listed[0];
    let to = fold(&found[2]);
    if hyphen {
        add_prefix(index, &to, from, true);
        return;
    }
    let from_chars: Vec<char> = from.chars().collect();
    let to_chars: Vec<char> = to.chars().collect();
    let mut shared = 0usize;
    while (shared as isize) < from_chars.len() as isize - 4
        && (shared as isize) < to_chars.len() as isize - 3
        && from_chars[from_chars.len() - 1 - shared] == to_chars[to_chars.len() - 1 - shared]
    {
        shared += 1;
    }
    let pair: (String, String) = (
        from_chars[..from_chars.len() - shared].iter().collect(),
        to_chars[..to_chars.len().saturating_sub(shared)].iter().collect(),
    );
    if shared >= 2 && pair.0 != pair.1 && pair.0.chars().next() == pair.1.chars().next() {
        index.prefixes.push(pair);
    }
}

/// Pair `prefix` with the opening of `word` that ends on the same letter:
/// ballist- and balista give balist, asp- and abspello give absp.
/// `reversed` is set when the word is the spelling to rewrite, not the one the dictionary keeps.
fn add_prefix(index: &mut Index, prefix: &str, word: &str, reversed: bool) {
    let prefix_chars: Vec<char> = prefix.chars().collect();
    let word_chars: Vec<char> = word.chars().collect();
    if prefix_chars.len() < 2 || word_chars.first() != prefix_chars.first() {
        return;
    }
    let last = prefix_chars[prefix_chars.len() - 1];
    let n = prefix_chars.len() as isize;
    for length in [n, n - 1, n + 1, n + 2] {
        if length < 2 || length as usize > word_chars.len() || word_chars[length as usize - 1] != last {
            continue;
        }
        let opening: String = word_chars[..length as usize].iter().collect();
        if opening == prefix {
            return;
        }
        let pair = if reversed { (opening, prefix.to_string()) } else { (prefix.to_string(), opening) };
        if !index.prefixes.contains(&pair) {
            index.prefixes.push(pair);
        }
        return;
    }
}

/// `\b` in `\bv\.` is JavaScript's ASCII word boundary.
static CROSS_REFERENCE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^[^,;(]+,[^;(]{0,30}?(?-u:\b)v\. (?:[0-9]\. )?([\p{L}\p{M}-]+)").unwrap());

/// "fēnus, v. faenus." and "nabun, v. 1. nabis." name the entry that holds the article.
fn cross_reference(notes: Option<&str>) -> Option<String> {
    CROSS_REFERENCE.captures(notes.unwrap_or("")).map(|found| fold(&found[1]))
}

struct Header {
    names: Vec<String>,
    parts: Vec<String>,
}

static BRACKETED: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\([^()]*\)|\[[^\[\]]*\]").unwrap());
static OPENING_BRACKET: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"[(\[;]").unwrap());
static LOWER_START: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[\p{Ll}\p{M}]").unwrap());
static TRAILING_PUNCTUATION: LazyLock<Regex> = LazyLock::new(|| Regex::new(&format!(r"(?:{S}|[,.])+$")).unwrap());

fn before_bracket(text: &str) -> &str {
    OPENING_BRACKET.split(text).next().unwrap_or("")
}

/// The headword spellings and the comma-separated parts after them, with
/// parentheses dropped: "dīco, xi, ctum, 3 (praes. DEICO …)" gives ["xi", "ctum", "3"].
/// Entries with a title field omit the headword and open with the comma.
/// Stops at the first part that is not a short word, where the prose begins.
fn read_header(notes: Option<&str>, lemma: &str, continuation: Option<&str>) -> Header {
    let mut text = notes.unwrap_or("").to_string();
    loop {
        let next = BRACKETED.replace_all(&text, " ").into_owned();
        if next == text {
            break;
        }
        text = next;
    }
    let text = before_bracket(&text).to_string();
    let header = parse_header(&text, lemma);
    // "ā-verto (arch. -vorto …)" stops at the parenthesis; the first sense goes on "ti, sum, 3, v. a."
    if let (Some(found), Some(continuation)) = (&header, continuation) {
        if found.parts.is_empty() && !continuation.is_empty() && LOWER_START.is_match(continuation) {
            let joined = format!("{}, {}", TRAILING_PUNCTUATION.replace(&text, ""), before_bracket(continuation));
            if let Some(longer) = parse_header(&joined, lemma) {
                return longer;
            }
        }
    }
    header.unwrap_or(Header { names: Vec::new(), parts: Vec::new() })
}

static GENITIVE_SHAPE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?:is|ae|i|us|ei|orum|arum|ium)$").unwrap());
static OR_AND: LazyLock<Regex> = LazyLock::new(|| Regex::new(&format!(r"{S}+(?:or|and){S}+")).unwrap());
static WHITESPACE: LazyLock<Regex> = LazyLock::new(|| Regex::new(&format!(r"{S}+")).unwrap());
static LEADING_CONJUNCTION: LazyLock<Regex> = LazyLock::new(|| Regex::new(&format!(r"^(?:and|or){S}+")).unwrap());
static SHORT_PART: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^[\p{L}\p{M}-]+(?: (?:or|and|sum|est) ?[\p{L}\p{M}-]*)*$").unwrap());
static NUMBERED_PART: LazyLock<fancy_regex::Regex> =
    LazyLock::new(|| regex_js::compile(r"^(?:([\p{L}\p{M}-]+) )?([1-4])(?![\p{L}0-9])"));
static CLOSING_PART: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(&format!(r"^([\p{{L}}\p{{M}}-]{{2,12}})\.(?:{S}|$)")).unwrap());

fn parse_header(text: &str, lemma: &str) -> Option<Header> {
    let replaced = text.replace(':', ",");
    let pieces: Vec<&str> = replaced.split(',').map(js::trim).collect();
    let names: Vec<String> = OR_AND
        .split(pieces[0])
        .map(|name| WHITESPACE.replace_all(&fold(name), "").into_owned())
        .filter(|name| is_az(name))
        .collect();
    if !pieces[0].is_empty() && names.first().map(String::as_str) != Some(lemma) {
        return None;
    }

    let mut parts: Vec<String> = Vec::new();
    for raw in pieces.iter().skip(1).take(6) {
        let piece = LEADING_CONJUNCTION.replace(raw, "");
        if piece.is_empty() {
            continue;
        }
        if !SHORT_PART.is_match(&piece) {
            // "essus 3" and "3 (inf. …)" carry the conjugation; "ōnis.  1. suspicio" ends the header on a genitive.
            if let Some(numbered) = regex_js::exec(&NUMBERED_PART, &piece) {
                if !numbered.group(1).is_empty() {
                    parts.push(numbered.group(1).to_string());
                }
                parts.push(numbered.group(2).to_string());
            } else if let Some(closing) = CLOSING_PART.captures(&piece) {
                if GENITIVE_SHAPE.is_match(&fold(&closing[1])) {
                    parts.push(closing[1].to_string());
                }
            }
            break;
        }
        parts.push(piece.into_owned());
    }
    Some(Header { names, parts })
}

static SUM_OR_EST_END: LazyLock<Regex> = LazyLock::new(|| Regex::new(&format!(r"{S}+(?:sum|est)$")).unwrap());
static WORD_PIECE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[\p{L}\p{M}-]+$").unwrap());

fn alternatives(part: &str) -> Vec<String> {
    OR_AND
        .split(part)
        .map(|piece| js::trim(&SUM_OR_EST_END.replace(piece, "")).to_string())
        .filter(|piece| WORD_PIECE.is_match(piece) && ulen(piece) <= 18)
        .collect()
}

fn folded_alternatives(header: &[String]) -> Vec<String> {
    header.iter().flat_map(|part| alternatives(part)).map(|part| fold(&part)).collect()
}

/// `/^[1-4]$/`.
fn is_conjugation_number(part: &str) -> bool {
    matches!(part, "1" | "2" | "3" | "4")
}

static DEPONENT_PART: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?:[ai]tus|sus|[aei]ri)$").unwrap());
static ACTIVE_PART: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?:i|[aei]re)$").unwrap());

fn has_principal_parts(lemma: &str, header: &[String]) -> bool {
    if header.iter().any(|part| is_conjugation_number(part)) {
        return true;
    }
    let deponent = lemma.ends_with("or");
    folded_alternatives(header)
        .iter()
        .any(|part| ulen(part) > 2 && if deponent { DEPONENT_PART.is_match(part) } else { ACTIVE_PART.is_match(part) })
}

fn add_verb(index: &mut Index, lemma: &str, header: &[String]) {
    // memini, odi, coepi have only the perfect system.
    if lemma.ends_with('i') && lemma.len() > 2 {
        add_perfect_stem(index, drop_end(lemma, 1));
        for part in folded_alternatives(header) {
            if part.ends_with("um") {
                add_stem(index, drop_end(&part, 2), VS);
            }
        }
        return;
    }
    // licet, oportet, pluit are listed in the third person.
    if lemma.len() > 2 && (lemma.ends_with("et") || lemma.ends_with("it")) && !lemma.ends_with('o') {
        let stem = drop_end(lemma, 2);
        let second = lemma.ends_with("et");
        add_stem(index, stem, if second { V2 } else { V3 });
        if second {
            add_perfect_stem(index, &format!("{stem}u"));
        }
        add_fragments(index, lemma, stem, header, false);
        return;
    }
    let deponent = lemma.ends_with("or");
    if !deponent && !lemma.ends_with('o') {
        return;
    }

    let base = drop_end(lemma, if deponent { 2 } else { 1 });
    if let Some(head) = base.strip_suffix("fer") {
        add_forms(index, FERO.iter().map(|form| format!("{head}{form}")));
        add_perfect_stem(index, &format!("{head}tul"));
        add_stem(index, &format!("{head}lat"), VS);
    }
    // educ, addic: the short imperatives of duco and dico carry over to their compounds.
    if (base.ends_with("dic") || base.ends_with("duc")) && !deponent {
        index.forms.insert(base.to_string());
    }
    if let Some(head) = base.strip_suffix("fi") {
        if !deponent {
            add_forms(index, FIO.iter().map(|form| format!("{head}{form}")));
        }
    }

    let mut conjugation = 0;
    for part in header {
        if is_conjugation_number(part) {
            conjugation = part.parse::<u8>().unwrap();
        }
    }
    if conjugation == 0 {
        conjugation = conjugation_from_infinitive(header, deponent);
    }
    // The second conjugation is always -eo and the fourth always -io; a header
    // that says otherwise (clāresco, clārui, 2) is not trusted.
    if (conjugation == 2 && !base.ends_with('e')) || (conjugation == 4 && !base.ends_with('i')) {
        conjugation = 0;
    }
    if conjugation == 3 && base.ends_with('e') {
        conjugation = 0;
    }

    // redeo, ii, itum, ire: a compound of eo.
    let parts = folded_alternatives(header);
    if base.ends_with('e') && !deponent && (conjugation == 4 || parts.iter().any(|part| part == "ii" || part == "ire"))
    {
        add_eo_compound(index, drop_end(base, 1));
        return;
    }

    let ends_ei = base.ends_with(['e', 'i']);
    let short = if ends_ei { drop_end(base, 1) } else { base };
    match conjugation {
        1 => add_stem(index, base, V1),
        2 => add_stem(index, if base.ends_with('e') { short } else { base }, V2),
        3 => {
            let io = base.ends_with('i');
            add_stem(index, if io { short } else { base }, if io { V3IO } else { V3 });
        }
        4 => add_stem(index, if base.ends_with('i') { short } else { base }, V4),
        _ => {
            if base.ends_with('e') {
                add_stem(index, short, V2);
                add_stem(index, base, V1);
            } else if base.ends_with('i') {
                add_stem(index, short, V3IO | V4);
                add_stem(index, base, V1);
            } else {
                add_stem(index, base, V1 | V3);
            }
        }
    }

    let found = add_fragments(index, lemma, base, header, deponent);
    let regular = conjugation == 1 || (conjugation == 0 && !ends_ei);
    if regular {
        if !deponent {
            add_perfect_stem(index, &format!("{base}av"));
        }
        add_stem(index, &format!("{base}at"), VS);
    } else if conjugation == 4 || conjugation == 2 {
        if !found.perfect && !deponent {
            add_perfect_stem(index, &if conjugation == 4 { format!("{short}iv") } else { format!("{short}u") });
        }
        if !found.supine {
            add_stem(index, &format!("{short}it"), VS);
        }
    }
}

fn conjugation_from_infinitive(header: &[String], deponent: bool) -> u8 {
    for raw in header.iter().flat_map(|part| alternatives(part)) {
        let marked: String = raw.nfd().collect::<String>().to_lowercase();
        let plain = fold(&raw);
        if deponent {
            if plain.ends_with("ari") {
                return 1;
            }
            if plain.ends_with("eri") {
                return 2;
            }
            if plain.ends_with("iri") {
                return 4;
            }
            if plain.ends_with('i') && !plain.ends_with("us") {
                return 3;
            }
            continue;
        }
        if plain.ends_with("are") {
            return 1;
        }
        if plain.ends_with("ire") {
            return 4;
        }
        if marked.ends_with("e\u{0304}re") {
            return 2;
        }
        if marked.ends_with("e\u{0306}re") {
            return 3;
        }
    }
    0
}

fn add_perfect_stem(index: &mut Index, stem: &str) {
    add_stem(index, stem, VP);
    if stem.ends_with("av") || stem.ends_with("ev") || stem.ends_with("iv") || stem.ends_with("ov") {
        add_stem(index, drop_end(stem, 1), VPS);
    }
    if stem.ends_with("iv") {
        add_stem(index, drop_end(stem, 1), VP);
    }
}

struct Found {
    perfect: bool,
    supine: bool,
}

/// Perfect and supine stems from the principal parts in the header.
fn add_fragments(index: &mut Index, lemma: &str, base: &str, header: &[String], deponent: bool) -> Found {
    let mut found = Found { perfect: false, supine: false };
    for part in folded_alternatives(header) {
        if ulen(&part) < 2 || is_conjugation_number(&part) {
            continue;
        }
        // `/(?:um|us|urus)$/`: the leftmost match, so -urus before -us.
        let participle_ending = if part.ends_with("urus") {
            Some(4)
        } else if part.ends_with("um") || part.ends_with("us") {
            Some(2)
        } else {
            None
        };
        if let Some(length) = participle_ending {
            for full in join_verb_fragment(lemma, base, &part) {
                add_stem(index, drop_end(&full, length), VS);
            }
            found.supine = true;
        } else if part.ends_with('i') && !deponent {
            for full in join_verb_fragment(lemma, base, &part) {
                add_perfect_stem(index, drop_end(&full, 1));
            }
            found.perfect = true;
        }
    }
    found
}

fn add_eo_compound(index: &mut Index, prefix: &str) {
    add_forms(index, EO.iter().map(|form| format!("{prefix}{form}")));
    add_stem(index, &format!("{prefix}i"), VP | VPS);
    add_stem(index, &format!("{prefix}iv"), VP);
    add_stem(index, &format!("{prefix}it"), VS);
}

fn add_sum_compound(index: &mut Index, prefix: &str) {
    // possum: pot- before a vowel, pos- before s. prosum: prod- before a vowel.
    let before_vowel = match prefix {
        "pos" => "pot",
        "pro" => "prod",
        _ => prefix,
    };
    for form in SUM.iter() {
        let opening = if form.starts_with(['a', 'e', 'i', 'o', 'u']) { before_vowel } else { prefix };
        index.forms.insert(format!("{opening}{form}"));
    }
    if prefix == "pos" {
        add_perfect_stem(index, "potu");
        index.forms.insert("posse".to_string());
        add_forms(index, with_endings("posse", ACTIVE));
        return;
    }
    let stem = if prefix == "ab" { "a" } else { prefix };
    add_perfect_stem(index, &format!("{stem}fu"));
    add_stem(index, &format!("{stem}futur"), A12);
    index.forms.insert(format!("{stem}fore"));
}

/// `/[aeiouy]/.test(c)`. JavaScript tests `undefined` as the string "undefined", which has vowels.
fn is_vowel(c: Option<char>) -> bool {
    c.is_none_or(|c| matches!(c, 'a' | 'e' | 'i' | 'o' | 'u' | 'y'))
}

/// Strip up to `count` trailing consonants, counting qu as one.
fn drop_consonants(stem: &str, count: usize) -> &str {
    let mut rest = stem;
    for _ in 0..count {
        if rest.ends_with("qu") {
            rest = drop_end(rest, 2);
        } else if !rest.is_empty() && !is_vowel(rest.chars().next_back()) {
            rest = drop_end(rest, 1);
        } else {
            break;
        }
    }
    rest
}

fn push_unique(list: &mut Vec<String>, value: String) {
    if !list.contains(&value) {
        list.push(value);
    }
}

/// Every way an abbreviated principal part can sit on its verb.
/// "xi" on dico: dixi. "cessi" on discedo: discessi. "egi" on allego: allegi.
/// `lemma` and `base` are ASCII; `fragment` may not be.
fn join_verb_fragment(lemma: &str, base: &str, fragment: &str) -> Vec<String> {
    let mut joined: Vec<String> = Vec::new();
    let first = fragment.chars().next();
    if first == lemma.chars().next() && ulen(fragment) >= 3 {
        push_unique(&mut joined, fragment.to_string());
    }

    if is_vowel(first) {
        push_unique(&mut joined, format!("{base}{fragment}"));
        if base.ends_with(['e', 'i']) {
            push_unique(&mut joined, format!("{}{fragment}", drop_end(base, 1)));
        }
        push_unique(&mut joined, format!("{}{fragment}", drop_consonants(base, 1)));
        for at in 1..base.len() {
            if is_vowel(Some(base.as_bytes()[at] as char)) {
                push_unique(&mut joined, format!("{}{fragment}", &base[..at]));
            }
        }
        if is_vowel(base.chars().next()) {
            push_unique(&mut joined, fragment.to_string());
        }
        return joined;
    }

    for at in 1..lemma.len() {
        if Some(lemma.as_bytes()[at] as char) == first {
            push_unique(&mut joined, format!("{}{fragment}", &lemma[..at]));
        }
    }
    let stem = if base.ends_with(['e', 'i']) { drop_end(base, 1) } else { base };
    for count in [0, 1, 2] {
        push_unique(&mut joined, format!("{}{fragment}", drop_consonants(stem, count)));
    }
    joined
}

/// Full genitives for an abbreviated one: "ĭtis" on miles is militis,
/// "tris" on mater is matris, "tis" on mons is montis. Both strings are ASCII.
fn join_genitive(nominative: &str, fragment: &str) -> Vec<String> {
    let mut joined: Vec<String> = Vec::new();
    let nom = nominative.as_bytes();
    let frag = fragment.as_bytes();
    let full =
        frag.len() + 1 >= nom.len() && frag.first() == nom.first() && (frag.get(1) == nom.get(1) || nom.len() <= 3);
    if full {
        push_unique(&mut joined, fragment.to_string());
    }

    if is_vowel(frag.first().map(|&b| b as char)) {
        // consul, is adds the ending; civis, is and miles, itis replace the last syllable.
        if fragment == "is" && nominative.ends_with(['l', 'n', 'r']) {
            push_unique(&mut joined, format!("{nominative}{fragment}"));
        }
        // coniunx, iugis and aries, ietis repeat two letters of the nominative.
        let opening = &fragment[..fragment.len().min(2)];
        if let Some(overlap) = nominative.rfind(opening) {
            if overlap > 0 && frag.len() > 2 {
                push_unique(&mut joined, format!("{}{fragment}", &nominative[..overlap]));
            }
        }
        for at in (0..nom.len()).rev() {
            if is_vowel(Some(nom[at] as char)) {
                push_unique(&mut joined, format!("{}{fragment}", &nominative[..at]));
                break;
            }
        }
        return joined;
    }

    // consors, sortis lines up on "sor", not on the final s.
    let mut best = 0usize;
    let mut best_shared = 0usize;
    for at in 1..nom.len() {
        let mut shared = 0;
        while shared < frag.len() && nom.get(at + shared) == Some(&frag[shared]) {
            shared += 1;
        }
        if shared > 0 && shared >= best_shared {
            best = at;
            best_shared = shared;
        }
    }
    if best > 0 {
        push_unique(&mut joined, format!("{}{fragment}", &nominative[..best]));
    } else if nominative.ends_with(['s', 'x']) {
        push_unique(&mut joined, format!("{}{fragment}", drop_end(nominative, 1)));
    }
    joined
}

static FRAGMENT_SEPARATOR: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(&format!(r"(?:,|{S}+(?:and|or){S}+)")).unwrap());

fn genitive_fragments(genitive: Option<&str>) -> Vec<String> {
    FRAGMENT_SEPARATOR
        .split(genitive.unwrap_or(""))
        .map(|fragment| fold(js::trim(fragment)))
        .filter(|fragment| is_az(fragment) && fragment.len() <= 14)
        .collect()
}

/// `word.replace(re, "")` for an anchored-at-end alternation: the leftmost (longest) suffix wins.
fn strip_suffix_of<'a>(word: &'a str, suffixes: &[&str]) -> &'a str {
    let mut best: Option<usize> = None;
    for suffix in suffixes {
        if word.ends_with(suffix) {
            let start = word.len() - suffix.len();
            best = Some(best.map_or(start, |current: usize| current.min(start)));
        }
    }
    best.map_or(word, |start| &word[..start])
}

fn add_nominal(index: &mut Index, word: &str, fragments: &[String], declension: Option<i64>, kind: Kind) {
    // niger, gra, grum is filed as a noun: an -um neuter settles it.
    let adjectival =
        kind != Kind::Noun || fragments.iter().any(|fragment| fragment.ends_with("um") && fragment.len() > 2);
    if adjectival && add_adjective(index, word, fragments) {
        return;
    }

    // dētĕrĭor, ius: a comparative listed on its own.
    if kind != Kind::Noun && word.ends_with("ior") {
        add_stem(index, word, N3);
        index.forms.insert(format!("{}us", drop_end(word, 2)));
        return;
    }

    let mut found = false;
    let third = if kind == Kind::Noun { N3 } else { A3 };

    for fragment in fragments {
        if fragment == "ae" && ends_with_any(word, &["a", "e", "es", "as"]) {
            add_stem(index, strip_suffix_of(word, &["es", "as", "a", "e"]), N1);
            found = true;
        } else if fragment == "arum" && word.ends_with("ae") {
            add_stem(index, drop_end(word, 2), N1);
            found = true;
        } else if fragment == "orum" && word.ends_with(['i', 'a']) {
            add_stem(index, drop_end(word, 1), if word.ends_with('i') { N2 } else { N2N });
            found = true;
        } else if fragment == "us" && (word.ends_with('u') || word.ends_with("us")) {
            add_stem(index, strip_suffix_of(word, &["us", "u"]), N4);
            found = true;
        } else if fragment.ends_with("ei") && word.ends_with("es") {
            add_stem(index, drop_end(word, 2), N5);
            found = true;
        } else if fragment.ends_with('i') && ends_with_any(word, &["us", "os", "um", "on", "er", "ir"]) {
            add_second_declension(index, word, fragment);
            found = true;
        } else if fragment.ends_with("is") {
            for full in join_genitive(word, fragment) {
                add_stem(index, drop_end(&full, 2), third);
                found = true;
            }
        } else if (fragment == "um" || fragment == "ium") && (word.ends_with("es") || word.ends_with('a')) {
            // Plural only: moenia, ium; Alpes, ium.
            add_stem(index, strip_suffix_of(word, &["es", "ia", "a"]), third);
            found = true;
        }
    }

    // The title fields are sometimes empty or wrong (via is filed as third): fall back on the ending.
    if !found && declension == Some(2) {
        add_second_declension(index, word, "i");
    }
    if !found && declension == Some(4) && (word.ends_with('u') || word.ends_with("us")) {
        add_stem(index, strip_suffix_of(word, &["us", "u"]), N4);
    }
    if !found && declension == Some(5) && word.ends_with("es") {
        add_stem(index, drop_end(word, 2), N5);
    }
    if kind == Kind::Noun || !found {
        if word.ends_with('a') {
            add_stem(index, drop_end(word, 1), N1);
        }
        // durities beside duritia, materies beside materia.
        if word.ends_with("ies") {
            add_stem(index, drop_end(word, 2), N5);
        }
    }
    if found {
        return;
    }
    if kind != Kind::Noun {
        add_adjective_by_shape(index, word);
    } else if word.ends_with("us") {
        add_stem(index, drop_end(word, 2), N2);
    } else if word.ends_with("um") {
        add_stem(index, drop_end(word, 2), N2N);
    }
}

fn ends_with_any(word: &str, suffixes: &[&str]) -> bool {
    suffixes.iter().any(|suffix| word.ends_with(suffix))
}

fn add_second_declension(index: &mut Index, word: &str, genitive: &str) {
    if word.ends_with("us") || word.ends_with("os") {
        add_stem(index, drop_end(word, 2), N2);
        // fili, Vergili: vocative and contracted genitive of nouns in -ius.
        if word.ends_with("ius") {
            index.forms.insert(drop_end(word, 2).to_string());
        }
    } else if word.ends_with("um") || word.ends_with("on") {
        add_stem(index, drop_end(word, 2), N2N);
    } else if word.ends_with("er") || word.ends_with("ir") {
        // puer, ĕri keeps the e; ager, gri drops it.
        let full = if genitive.len() > 1 { join_genitive(word, genitive) } else { Vec::new() };
        let forms = if full.is_empty() { vec![format!("{word}i")] } else { full };
        for form in forms {
            add_stem(index, drop_end(&form, 1), N2);
        }
    }
}

/// bonus, a, um / pulcher, chra, chrum / fortis, e / acer, cris, cre.
fn add_adjective(index: &mut Index, word: &str, fragments: &[String]) -> bool {
    let feminine = fragments.iter().find(|fragment| fragment.ends_with('a') || fragment.ends_with("ae"));
    let neuter =
        fragments.iter().any(|fragment| fragment.ends_with("um") || fragment.ends_with("on") || fragment == "a");
    if let Some(feminine) = feminine {
        if (neuter || fragments.len() == 1) && ends_with_any(word, &["us", "er", "ur", "i", "os"]) {
            add_first_second_adjective(index, word, feminine);
            return true;
        }
    }
    if fragments.iter().any(|fragment| fragment.ends_with('e')) && (word.ends_with("is") || word.ends_with("er")) {
        if word.ends_with("is") {
            add_third_adjective(index, word, drop_end(word, 2));
        }
        for fragment in fragments.iter().filter(|piece| piece.ends_with("is")) {
            for full in join_genitive(word, fragment) {
                add_third_adjective(index, word, drop_end(&full, 2));
            }
        }
        if word.ends_with("er") {
            add_third_adjective(index, word, word);
            add_third_adjective(index, word, &format!("{}r", drop_end(word, 2)));
        }
        return true;
    }
    false
}

fn add_first_second_adjective(index: &mut Index, word: &str, feminine: &str) {
    if word.ends_with("us") || word.ends_with("os") {
        add_stem(index, drop_end(word, 2), A12);
        add_ent_degrees(index, word);
    } else if word.ends_with("er") || word.ends_with("ur") {
        // The feminine shows whether the e stays (libera, pulchra); dexter has both.
        for form in join_genitive(word, feminine) {
            add_stem(index, strip_suffix_of(&form, &["ae", "a"]), A12);
        }
        add_stem(index, word, A12);
        add_stem(index, &format!("{}r", drop_end(word, 2)), A12);
        add_stem(index, &format!("{word}rim"), A12);
    } else if word.ends_with('i') {
        add_stem(index, drop_end(word, 1), A12);
    }
}

/// magnificus: magnificentior, magnificentius, magnificentissimus.
fn add_ent_degrees(index: &mut Index, word: &str) {
    if !compares_in_ent(word) {
        return;
    }
    let stem = format!("{}ent", drop_end(word, 2));
    add_stem(index, &format!("{stem}ior"), N3);
    for ending in ["ior", "ius"] {
        index.forms.insert(format!("{stem}{ending}"));
    }
    add_stem(index, &format!("{stem}issim"), A12);
}

fn add_third_adjective(index: &mut Index, word: &str, stem: &str) {
    add_stem(index, stem, A3);
    if word.ends_with("er") {
        add_stem(index, &format!("{word}rim"), A12);
    }
    if LIS_SUPERLATIVES.contains(&word) {
        add_stem(index, &format!("{}lim", drop_end(word, 2)), A12);
    }
}

fn add_adjective_by_shape(index: &mut Index, word: &str) {
    if word.len() < 5 {
        return;
    }
    if word.ends_with("us") {
        add_stem(index, drop_end(word, 2), A12);
        add_ent_degrees(index, word);
    } else if word.ends_with("is") {
        add_third_adjective(index, word, drop_end(word, 2));
    } else if word.ends_with("ns") {
        add_stem(index, &format!("{}t", drop_end(word, 1)), A3);
    } else if ends_with_any(word, &["ax", "ix", "ox"]) {
        add_stem(index, &format!("{}c", drop_end(word, 1)), A3);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rejected(words: &str) -> Vec<&str> {
        words.split_whitespace().filter(|word| !is_recognized_latin_form(word)).collect()
    }

    fn accepted(words: &str) -> Vec<&str> {
        words.split_whitespace().filter(|word| is_recognized_latin_form(word)).collect()
    }

    const NONE: Vec<&str> = Vec::new();

    // Checks that forms of the irregular verbs (sum, possum, volo, nolo, malo, eo, fero, fio, inquam, aio) are recognized.
    // This is the same check as the TypeScript form recognizer, and the two ports must accept the same words.
    #[test]
    fn accepts_the_irregular_verbs() {
        assert_eq!(
            rejected(
                "est sunt erat fuit esse fuerunt potest possunt poterat potuit posse adest aberant
                 vult volunt noluit malle it ibant iit redit exeunt fert tulit latus fit facta inquit ait"
            ),
            NONE
        );
    }

    // Checks that pronouns, numerals and other closed-class words are recognized.
    // These words appear in nearly every sentence, and rejecting them would fail correct Latin.
    #[test]
    fn accepts_pronouns_and_other_closed_class_words() {
        assert_eq!(
            rejected(
                "mihi tibi sibi nobis eius eorum quem quibus haec illud ipsi huic cuius aliquid nemo nihil duo tria"
            ),
            NONE
        );
    }

    // Checks that inflected nouns from all five declensions are recognized.
    // Every case and declension must pass, as in the TypeScript version.
    #[test]
    fn accepts_every_declension() {
        assert_eq!(
            rejected(
                "puellam agricolarum servos pueri agrum bella urbem milites regis nomina corpora matris
                 itinere civium maria manus manibus exercitum cornua rem diebus spei"
            ),
            NONE
        );
    }

    // Checks that adjective forms, including regular and irregular comparatives and superlatives, are recognized.
    // Comparison forms are derived rather than listed, and the port must derive them the same way.
    #[test]
    fn accepts_adjectives_and_their_comparison() {
        assert_eq!(
            rejected(
                "bonam pulchram pulchri miseros fortem omnia acris ingentes felicibus
                 fortior fortissimus pulcherrima facillimus altius melius optimus maximam plurimi
                 beneficentior beneficentissimi honorificentius maledicentiorem mirificentissima veterrimus felicior acerrimi sapientissimis"
            ),
            NONE
        );
    }

    // Checks that perfect, passive, subjunctive, participle, gerund, gerundive, infinitive and syncopated forms are recognized.
    // These forms are built from principal parts, which is the most complex part of the port.
    #[test]
    fn accepts_the_perfect_system_passive_subjunctive_and_verbal_nouns() {
        assert_eq!(
            rejected(
                "dixit amavit monuerunt audiverat cepit fecit vidit venit misit dedit cucurrit scripsisset
                 laudatur amaretur ducuntur capti missus auditi laudare moneri regi scribens amantis
                 faciendum videndi venturus amavisse amasse audierunt"
            ),
            NONE
        );
    }

    // Checks that deponent verb forms are recognized.
    // Deponents use passive endings, and a regular active pattern would miss them.
    #[test]
    fn accepts_deponent_verbs() {
        assert_eq!(
            rejected("loquitur locutus sequuntur secuti hortatur mortuus natus profecti ingressi patitur"),
            NONE
        );
    }

    // Checks that principal parts written after a parenthesis in the headword, at the start of the first sense, are read.
    // The source data layout varies, and missing these parts would reject correct perfect forms.
    #[test]
    fn reads_principal_parts_that_continue_in_the_first_sense() {
        // "ā-verto (arch. -vorto …)" ends at the parenthesis; "ti, sum, 3" opens the first sense.
        assert_eq!(rejected("avertit tradidit tradiderunt obsidibus ancipiti coniugem suspicionem reliquias"), NONE);
    }

    // Checks that words defined inside another article (Romanus, Hispania, Graecus) are recognized.
    // Some common words have no headword of their own.
    #[test]
    fn accepts_words_defined_inside_another_article() {
        assert_eq!(rejected("Romanus Romanorum Hispaniam Graecis"), NONE);
    }

    // Checks that alternative spellings filed under another form (adfert, inperium, coelum and others) are recognized.
    // Valid spelling variants must not count as made-up words.
    #[test]
    fn accepts_spellings_the_dictionary_files_under_another() {
        assert_eq!(rejected("adfert inperium conlocat autumno coelum volnera quotiens"), NONE);
    }

    // Checks that a compound verb is recognized when its simple verb is in the dictionary.
    // Many compounds have no full entry but inflect like their base verb.
    #[test]
    fn accepts_a_compound_whose_simple_verb_is_in_the_dictionary() {
        assert_eq!(rejected("resistit resistere detulit satisfecit"), NONE);
    }

    // Checks that macrons and capital letters do not stop recognition.
    // Text can carry macrons and sentence-initial capitals.
    #[test]
    fn ignores_macrons_and_capitals() {
        assert_eq!(rejected("Rōma puellās AMĀVIT"), NONE);
    }

    // Checks that made-up words, wrong endings and modern coinages are rejected.
    // Catching invented Latin is the purpose of the recognizer.
    #[test]
    fn rejects_made_up_words_and_wrong_endings() {
        assert_eq!(
            accepted(
                "puellax forums puellibus amabint militos regos rexes scribavit facivit videvit
                 servibus flumenem tangavit garagium computatrum televisio"
            ),
            NONE
        );
    }

    // Checks that English words that are not also Latin are rejected.
    // English mixed into Latin text must be caught.
    #[test]
    fn rejects_english_words_that_are_not_also_latin() {
        assert_eq!(accepted("the and girl walks farmer water house beautiful quickly s of"), NONE);
    }

    // Checks that the etc. detection uses JavaScript-style word boundaries (so ē counts as a non-word character) and that a missing character is treated as a vowel, as in the TypeScript code.
    // Rust and JavaScript treat word characters and out-of-range indexes differently, and the port must copy the JavaScript behavior to give the same results.
    #[test]
    fn javascript_word_boundary_and_undefined_vowel() {
        assert!(has_etc("coelebs, etc., v. cael-."));
        assert!(!has_etc("xetc."));
        assert!(has_etc("ēetc."));
        assert!(is_vowel(None));
    }
}
