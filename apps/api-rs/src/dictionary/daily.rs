//! Port of `daily.ts`: genitive expansion, declension from the genitive, and the word of the day.

use std::sync::{LazyLock, OnceLock};

use jiff::Timestamp;
use jiff::civil::date;
use jiff::tz::TimeZone;
use regex::Regex;
use serde::Serialize;

use super::db::with_db;
use super::latin::{Letterform, fold_latin, format_latin, lemma_from_key};
use super::noun_principal::noun_principal_highlight;
use super::paradigm::WordClass;
use super::proper_name::proper_name_kind;
use crate::js;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub enum Declension {
    I,
    II,
    III,
    IV,
    V,
}

impl Declension {
    pub fn number(self) -> i64 {
        match self {
            Declension::I => 1,
            Declension::II => 2,
            Declension::III => 3,
            Declension::IV => 4,
            Declension::V => 5,
        }
    }

    pub fn from_number(value: i64) -> Option<Self> {
        match value {
            1 => Some(Declension::I),
            2 => Some(Declension::II),
            3 => Some(Declension::III),
            4 => Some(Declension::IV),
            5 => Some(Declension::V),
            _ => None,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyNoun {
    /// Dictionary entry key, for linking to the full definition page.
    pub key: String,
    pub nominative: String,
    pub genitive: String,
    pub genitive_stem: Option<String>,
    pub genitive_ending: Option<String>,
    pub declension: Declension,
    pub definition: String,
}

const VOWELS: &[char] = &['a', 'e', 'i', 'o', 'u', 'y'];

/// Genitive plurals are not a singular principal part.
const PLURAL_ENDINGS: &[&str] = &["arum", "orum", "um", "ium", "erum", "uum", "ibus", "ebus", "ubus", "abus", "obus"];

/// Endings a dictionary prints after the comma, rather than the whole genitive.
const BARE_ENDINGS: &[&str] = &["ae", "i", "ii", "ei", "e", "a", "us", "is", "es", "os", "um"];

/// Crude, explicit, or sexual nouns, skipped for the word of the day: a first or second curated
/// gloss that is a sex act, the genitals, or the sex trade, or Latin that reads as explicit in English.
/// Keep in step with `EXCLUDED_LEMMAS` in `daily.ts`.
const EXCLUDED_LEMMAS: &[&str] = &[
    "adulter", "adulterium", "cinaedus", "compressio", "conciliatrix", "concubina", "concubinatus", "concubinus",
    "concubitus", "culus", "cunnus", "draucus", "fascinum", "fellator", "fellatrix", "fututrix", "hippomanes",
    "impudicitia", "inguen", "irrumator", "ithyphallus", "landica", "lena", "lenocinium", "limax", "lumbus",
    "lupanar", "mentula", "meretrix", "mistura", "moecha", "moechus", "mutonium", "obscenitas", "paedico", "paelex",
    "pathicus", "pelicatus", "penis", "perductor", "phallus", "probrum", "prostibula", "prostibulum", "salaputium",
    "scortator", "scortillum", "scortum", "sexus", "stuprum", "urina", "vagina", "verpa",
];

/// One numbered entry of a lemma whose other entries are ordinary words: testis2 (testicle)
/// goes, testis1 (witness) stays.
const EXCLUDED_KEYS: &[&str] = &["coitus2", "compressus2", "equitatus2", "incestus2", "leno2", "muto2", "pubes2", "testis2"];

static LETTERS: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[a-z]+$").unwrap());
static NAME: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\p{Lu}\p{M}*\p{Ll}").unwrap());
static LEADING_DASH: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[–-]").unwrap());
static BPM_S_END: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"[bpm]s$").unwrap());
static VOWEL: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"[aeiouy]").unwrap());
/// A nominative whose tail a repeated genitive start replaces: a final vowel, or -er, -ir, -ur.
static REPEAT_TAIL_END: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"([aeiouy]|[eiu]r)$").unwrap());

pub fn is_excluded_lemma(entry_key: &str) -> bool {
    EXCLUDED_KEYS.contains(&entry_key) || EXCLUDED_LEMMAS.contains(&lemma_from_key(entry_key).as_str())
}

/// A missing declension read from the genitive ending: -ae, -ī, -is/-es/-os, -ūs, -ēī.
pub fn derive_declension(genitive: &str) -> Option<Declension> {
    let folded = fold_latin(js::trim(genitive));
    if !LETTERS.is_match(&folded) {
        return None;
    }
    if folded.ends_with("ei") {
        return Some(Declension::V);
    }
    if folded.ends_with("us") {
        return Some(Declension::IV);
    }
    if folded.ends_with("ae") {
        return Some(Declension::I);
    }
    if folded.ends_with("is") || folded.ends_with("es") || folded.ends_with("os") {
        return Some(Declension::III);
    }
    if folded.ends_with('i') {
        return Some(Declension::II);
    }
    None
}

/// Attach a Lewis & Short genitive ending to the nominative. A full genitive is kept as written.
pub fn expand_genitive(nominative: &str, genitive: &str) -> Option<String> {
    let nom = js::trim(nominative).replace('-', "");
    let genitive_form = LEADING_DASH.replace(js::trim(genitive), "").into_owned();
    let nom_fold = fold_latin(&nom);
    let gen_fold = fold_latin(&genitive_form);
    if !LETTERS.is_match(&nom_fold) || !LETTERS.is_match(&gen_fold) {
        return None;
    }
    if PLURAL_ENDINGS.contains(&gen_fold.as_str()) {
        return None;
    }

    // A full genitive repeats the start of the nominative (cordis for cor). For a two-letter
    // nominative only the first letter carries over (ōs, ōris; ās, assis).
    let nom_len = js::len(&nom_fold);
    let head = js::slice_to(&nom_fold, if nom_len <= 2 { 1 } else { 2 });
    if !BARE_ENDINGS.contains(&gen_fold.as_str()) && gen_fold.starts_with(&head) && js::len(&gen_fold) >= nom_len {
        return Some(genitive_form);
    }
    // A name's capitalized genitive is a whole word too (Juppiter, Jovis). The nominative must be a name:
    // the import also capitalizes a long vowel in a bare ending (procreatrix, "Icis").
    if nominative.chars().next().is_some_and(char::is_uppercase) && NAME.is_match(&genitive_form) {
        return Some(genitive_form);
    }

    let result: Option<String> = if (gen_fold == "i" || gen_fold == "ii")
        && (nom_fold.ends_with("er") || nom_fold.ends_with("ir"))
    {
        Some(format!("{nom}{genitive_form}"))
    } else if gen_fold == "is" && BPM_S_END.is_match(&nom_fold) {
        // plebs, is; urbs, is; hiems, is: the genitive replaces only the final s.
        drop_final_bases(&nom, 1).map(|stem| stem + &genitive_form)
    } else if gen_fold == "us" && nom_fold.ends_with("us") {
        drop_final_bases(&nom, 2).map(|stem| stem + &genitive_form)
    } else if gen_fold.chars().next().is_some_and(|c| VOWELS.contains(&c))
        || nom_fold.ends_with("er")
        || nom_fold.ends_with("ir")
        || nom_fold.ends_with("ur")
    {
        last_vowel_index(&nom).map(|cut| {
            let stem = js::slice_to(&nom, cut as isize);
            let joined = join_stem(&stem, &genitive_form);
            // Only a nominative that ends in a vowel or in -er, -ir, -ur loses its tail to a repeated start
            // (lūmināre, āris; Ŏpĭter, ĭtĕris). sătĭas, ātis and sŏror, ōris keep the whole stem.
            if REPEAT_TAIL_END.is_match(&nom_fold) {
                drop_repeated_start(&joined, &stem, &genitive_form)
            } else {
                joined
            }
        })
    } else {
        // A tail that starts with a consonant restarts the nominative where it matches best:
        // compēs, pĕdis → com-pĕdis; consors, sortis → con-sortis; intermūnus, nĕris → intermū-nĕris.
        match restart_index(&nom, &gen_fold) {
            Some(stem) => Some(stem + &genitive_form),
            None => drop_final_bases(&nom, 1).map(|stem| join_stem(&stem, &genitive_form)),
        }
    };

    let result = result.filter(|r| !r.is_empty())?;
    let result_fold = fold_latin(&result);
    if !LETTERS.is_match(&result_fold) || js::len(&result_fold) < 2 {
        return None;
    }
    if has_triple_letter(&result_fold) {
        return None;
    }
    if !consonant_ok(&nom_fold, &result_fold) {
        return None;
    }
    Some(result)
}

/// `/(.)\1\1/`: the same letter three times running.
fn has_triple_letter(value: &str) -> bool {
    let chars: Vec<char> = value.chars().collect();
    chars.windows(3).any(|w| w[0] == w[1] && w[1] == w[2])
}

#[derive(Clone, Debug)]
struct DailyNounEntry {
    key: String,
    nominative: String,
    genitive: String,
    declension: Declension,
    definition: String,
}

static POOL: OnceLock<Vec<DailyNounEntry>> = OnceLock::new();

pub fn noun_pool(letterform: Letterform) -> Vec<DailyNoun> {
    noun_pool_entries().iter().map(|entry| to_daily_noun_display(entry, letterform)).collect()
}

fn noun_pool_entries() -> &'static [DailyNounEntry] {
    POOL.get_or_init(|| {
        with_db(|db| {
            let mut statement = db
                .prepare(
                    "SELECT e.entry_key, e.title_orthography, e.title_genitive, e.declension, d.definition
                     FROM entries e
                     JOIN curated_definitions d ON d.entry_key = e.entry_key AND d.rank = 1
                     WHERE e.part_of_speech = 'noun'
                     ORDER BY e.entry_key",
                )
                .expect("noun pool query");
            let rows = statement
                .query_map([], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, Option<String>>(1)?,
                        row.get::<_, Option<String>>(2)?,
                        row.get::<_, Option<i64>>(3)?,
                        row.get::<_, String>(4)?,
                    ))
                })
                .expect("noun pool rows");
            rows.filter_map(Result::ok)
                // Skip crude, explicit, or sexual nouns, and proper names (Troia, Apollo): the word of
                // the day is a common noun.
                .filter(|(key, ..)| !is_excluded_lemma(key) && proper_name_kind(key, WordClass::Noun).is_none())
                .filter_map(|(key, orthography, genitive, declension, definition)| {
                    to_daily_noun_entry(key, orthography, genitive, declension, definition)
                })
                .collect()
        })
    })
}

static ROTATION: OnceLock<Vec<DailyNounEntry>> = OnceLock::new();

/// The pool in the order the days walk it: sorted by a hash of the entry key, so consecutive days
/// come from unrelated parts of the dictionary, and no noun repeats until every one has been shown.
fn daily_rotation() -> &'static [DailyNounEntry] {
    ROTATION.get_or_init(|| {
        let mut entries: Vec<(u32, DailyNounEntry)> = noun_pool_entries()
            .iter()
            .map(|entry| (rotation_hash(&entry.key), entry.clone()))
            .collect();
        entries
            .sort_by(|(a_hash, a), (b_hash, b)| a_hash.cmp(b_hash).then_with(|| a.key.cmp(&b.key)));
        entries.into_iter().map(|(_, entry)| entry).collect()
    })
}

/// FNV-1a over the key's UTF-8 bytes, then the murmur3 finalizer so near-identical keys scatter.
pub fn rotation_hash(key: &str) -> u32 {
    let mut hash: u32 = 0x811c_9dc5;
    for byte in key.bytes() {
        hash = (hash ^ u32::from(byte)).wrapping_mul(0x0100_0193);
    }
    hash ^= hash >> 16;
    hash = hash.wrapping_mul(0x85eb_ca6b);
    hash ^= hash >> 13;
    hash = hash.wrapping_mul(0xc2b2_ae35);
    hash ^= hash >> 16;
    hash
}

pub fn word_of_the_day(instant: Timestamp, letterform: Letterform) -> DailyNoun {
    let nouns = daily_rotation();
    assert!(!nouns.is_empty(), "The dictionary has no noun for the word of the day.");
    let length = nouns.len() as i64;
    let index = chicago_day_index(instant).rem_euclid(length) as usize;
    to_daily_noun_display(&nouns[index], letterform)
}

fn to_daily_noun_display(entry: &DailyNounEntry, letterform: Letterform) -> DailyNoun {
    let highlight =
        noun_principal_highlight(&entry.nominative, &entry.genitive, Some(entry.declension.number()), None, true);
    DailyNoun {
        key: entry.key.clone(),
        nominative: format_latin(&entry.nominative, letterform),
        genitive: format_latin(&entry.genitive, letterform),
        genitive_stem: highlight.as_ref().map(|h| format_latin(&h.genitive_stem, letterform)),
        genitive_ending: highlight.as_ref().map(|h| format_latin(&h.genitive_ending, letterform)),
        declension: entry.declension,
        definition: entry.definition.clone(),
    }
}

fn to_daily_noun_entry(
    key: String,
    orthography: Option<String>,
    genitive: Option<String>,
    declension: Option<i64>,
    definition: String,
) -> Option<DailyNounEntry> {
    let nominative = orthography.as_deref().map(|o| js::trim(o).replace('-', "")).unwrap_or_default();
    let ending = genitive.as_deref().map(js::trim).unwrap_or("").to_string();
    let definition = js::trim(&definition).to_string();
    if nominative.is_empty() || ending.is_empty() || definition.is_empty() {
        return None;
    }
    let genitive = expand_genitive(&nominative, &ending)?;
    let declension = declension_for(declension, &ending)?;
    Some(DailyNounEntry { key, nominative, genitive, declension, definition })
}

fn declension_for(stored: Option<i64>, genitive: &str) -> Option<Declension> {
    stored.and_then(Declension::from_number).or_else(|| derive_declension(genitive))
}

static CHICAGO: LazyLock<TimeZone> =
    LazyLock::new(|| TimeZone::get("America/Chicago").expect("bundled time zone data has America/Chicago"));

/// Days since 1970-01-01 of the calendar date in Chicago at this instant.
fn chicago_day_index(instant: Timestamp) -> i64 {
    let local = CHICAGO.to_datetime(instant).date();
    i64::from(date(1970, 1, 1).until(local).expect("date in range").get_days())
}

fn join_stem(stem: &str, ending: &str) -> String {
    let stem_fold = fold_latin(stem);
    let ending_fold = fold_latin(ending);
    // "filius, ii" already includes the stem's i. A single "i" is the ending itself: "sicarius, i" → sicarii.
    if stem_fold.ends_with('i') && ending_fold.starts_with('i') && js::len(&ending_fold) > 1 {
        return format!("{stem}{}", drop_first_base(ending));
    }
    // The ending repeats the stem's final consonants: "ager, gri" → agri, "Pulcher, chri" → Pulchri.
    let overlap = consonant_overlap(&stem_fold, &ending_fold);
    if overlap > 0 {
        let indexes = base_starts(stem);
        let cut = indexes.len().checked_sub(overlap).and_then(|i| indexes.get(i)).copied().unwrap_or(0);
        return format!("{}{ending}", js::slice_to(stem, cut as isize));
    }
    format!("{stem}{ending}")
}

fn consonant_overlap(stem_fold: &str, ending_fold: &str) -> usize {
    let max = (js::len(stem_fold) as isize - 1).min(js::len(ending_fold) as isize);
    let mut length = max;
    while length > 0 {
        let tail = js::slice_from(stem_fold, -length);
        if !VOWEL.is_match(&tail) && ending_fold.starts_with(&tail) {
            return length as usize;
        }
        length -= 1;
    }
    0
}

/// Where a consonant-initial genitive tail restarts the nominative: the latest position (after the
/// first letter) with the longest run of letters in common with the tail. Returns the nominative
/// up to that position.
fn restart_index(nom: &str, gen_fold: &str) -> Option<String> {
    let indexes = base_starts(nom);
    let nom_fold: Vec<char> = fold_latin(nom).chars().collect();
    if nom_fold.len() != indexes.len() {
        return None;
    }
    let tail: Vec<char> = gen_fold.chars().collect();
    let mut best: Option<(usize, usize)> = None;
    for at in 1..nom_fold.len() {
        let mut length = 0;
        while at + length < nom_fold.len() && length < tail.len() && nom_fold[at + length] == tail[length] {
            length += 1;
        }
        if length > 0 && best.is_none_or(|(_, best_length)| length >= best_length) {
            best = Some((at, length));
        }
    }
    best.map(|(at, _)| js::slice_to(nom, indexes[at] as isize))
}

/// A vowel-initial tail that repeats the end of the stem it was joined to: lūmināre, āris gave
/// lūminār-āris and ĭnūber, ūbĕris gave ĭnūb-ūbĕris. The tail restarts where those letters begin.
fn drop_repeated_start(joined: &str, stem: &str, ending: &str) -> String {
    let stem_fold = fold_latin(stem);
    let ending_fold = fold_latin(ending);
    let indexes = base_starts(stem);
    if js::len(&stem_fold) != indexes.len() || !joined.ends_with(ending) {
        return joined.to_string();
    }
    let mut length = (js::len(&stem_fold) as isize - 1).min(js::len(&ending_fold) as isize - 1);
    while length >= 2 {
        if stem_fold.ends_with(&js::slice_to(&ending_fold, length)) {
            let cut = indexes[indexes.len() - length as usize];
            return format!("{}{ending}", js::slice_to(stem, cut as isize));
        }
        length -= 1;
    }
    joined.to_string()
}

fn consonant_ok(nominative: &str, result: &str) -> bool {
    let nom_c = VOWEL.replace_all(nominative, "").into_owned();
    let res_c = VOWEL.replace_all(result, "").into_owned();
    if nom_c.is_empty() {
        return true;
    }
    if res_c.starts_with(&nom_c) {
        return true;
    }
    js::len(&nom_c) > 1 && res_c.starts_with(&js::slice_to(&nom_c, -1))
}

fn last_vowel_index(value: &str) -> Option<usize> {
    let indexes = base_starts(value);
    indexes.iter().rev().copied().find(|&i| {
        let char = fold_latin(&js::slice(value, i as isize, Some(i as isize + 1)));
        char.len() == 1 && VOWELS.contains(&char.chars().next().unwrap())
    })
}

fn drop_final_bases(value: &str, count: usize) -> Option<String> {
    let indexes = base_starts(value);
    if count < 1 || count > indexes.len() {
        return None;
    }
    Some(js::slice_to(value, indexes[indexes.len() - count] as isize))
}

fn drop_first_base(value: &str) -> String {
    let indexes = base_starts(value);
    if indexes.len() < 2 {
        return String::new();
    }
    js::slice_from(value, indexes[1] as isize)
}

/// Char index of every char that is not a combining mark.
pub fn base_starts(value: &str) -> Vec<usize> {
    value.chars().enumerate().filter(|(_, c)| !js::is_mark(*c)).map(|(i, _)| i).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    // Checks that the day turns over at midnight in Chicago, in winter (UTC-6) and in summer (UTC-5), and before 1970.
    // The word of the day must change at the same moment as in the TypeScript service, whatever time zone data the server has.
    #[test]
    fn day_turns_over_at_midnight_in_chicago() {
        let day = |instant: &str| chicago_day_index(instant.parse().unwrap());
        assert_eq!(day("1970-01-01T06:00:00Z"), 0);
        assert_eq!(day("1970-01-01T05:59:59Z"), -1);
        assert_eq!(day("2026-01-15T06:00:00Z") - day("2026-01-15T05:59:59Z"), 1);
        assert_eq!(day("2026-07-15T05:00:00Z") - day("2026-07-15T04:59:59Z"), 1);
        assert_eq!(day("2026-07-15T05:00:00Z"), 20_649);
    }

    // Checks that genitive endings are expanded into full forms (agri, puĕri, urbis, filii, rosae, cordis), that an ending that cannot be attached gives none, and that -ēi means fifth declension.
    // The word of the day card shows the full genitive and declension, and the Rust service must produce the same card.
    #[test]
    fn expands_genitives() {
        assert_eq!(expand_genitive("ager", "gri").as_deref(), Some("agri"));
        assert_eq!(expand_genitive("puer", "ĕri").as_deref(), Some("puĕri"));
        assert_eq!(expand_genitive("urbs", "is").as_deref(), Some("urbis"));
        assert_eq!(expand_genitive("filius", "ii").as_deref(), Some("filii"));
        assert_eq!(expand_genitive("rosa", "ae").as_deref(), Some("rosae"));
        assert_eq!(expand_genitive("cor", "cordis").as_deref(), Some("cordis"));
        assert_eq!(expand_genitive("rosa", "arum"), None);
        assert_eq!(derive_declension("ēi"), Some(Declension::V));
    }

    // Checks that a genitive tail which repeats part of the nominative restarts it there (compēs, pĕdis
    // gives compĕdis, not compēpĕdis), and that consonant-final stems stay whole before a vowel tail.
    // The TypeScript service does the same, and the word pages must agree.
    #[test]
    fn restarts_repeated_genitive_tails() {
        assert_eq!(expand_genitive("compēs", "pĕdis").as_deref(), Some("compĕdis"));
        assert_eq!(expand_genitive("consors", "sortis").as_deref(), Some("consortis"));
        assert_eq!(expand_genitive("index", "dĭcis").as_deref(), Some("indĭcis"));
        assert_eq!(expand_genitive("lūmĭnāre", "āris").as_deref(), Some("lūmĭnāris"));
        assert_eq!(expand_genitive("Ŏpĭter", "ĭtĕris").as_deref(), Some("Ŏpĭtĕris"));
        assert_eq!(expand_genitive("sătĭas", "ātis").as_deref(), Some("sătĭātis"));
        assert_eq!(expand_genitive("sŏror", "ōris").as_deref(), Some("sŏrōris"));
    }

    // Checks the rotation hash against fixed values that the TypeScript test also pins.
    // The word of the day order comes from this hash, and both services must pick the same noun.
    #[test]
    fn rotation_hash_matches_typescript() {
        assert_eq!(rotation_hash(""), 0xab3e_7c0b);
        assert_eq!(rotation_hash("nasus1"), 0x29e2_a785);
        assert_eq!(rotation_hash("nasus2"), 0x1217_54e3);
        assert_eq!(rotation_hash("puella"), 0xdb2f_afcb);
    }
}
