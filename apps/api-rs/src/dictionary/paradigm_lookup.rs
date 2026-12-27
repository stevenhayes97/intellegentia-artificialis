//! Port of `paradigm-lookup.ts`: `/api/paradigm` finds the headword and its table, and builds
//! textbook noun tables from entry metadata where the regular builders give none.

use std::sync::LazyLock;

use regex::Regex;
use serde::Serialize;

use super::daily::{derive_declension, expand_genitive};
use super::db::with_db;
use super::key_index;
use super::latin::{Letterform, fold_latin, ij_key_variants, lemma_from_key, normalize_search};
use super::noun_stems::{ThirdDeclensionStem, ablative_in_i, plurale_tantum, third_declension_stem, vocative_in_i};
use super::paradigm::{CASES, ParadigmTable, WordClass, classify_part, decline, row};
use super::word::{EntryRow, WordTable, load_word_table};
use crate::js;

#[derive(Serialize)]
pub struct ParadigmHit {
    pub ok: bool,
    pub word: ParadigmWord,
    pub table: Option<ParadigmTable>,
}

#[derive(Serialize)]
pub struct ParadigmWord {
    pub key: String,
    pub headword: String,
    pub principal: Option<String>,
    pub class: WordClass,
    pub gloss: Option<String>,
    pub declension: Option<i64>,
    pub conjugation: Option<i64>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Prefer {
    Noun,
    Verb,
}

struct Candidate {
    row: EntryRow,
    gloss: Option<String>,
    /// Characters of Lewis & Short's article.
    article_length: i64,
}

impl Candidate {
    fn has_gloss(&self) -> bool {
        self.gloss.as_deref().is_some_and(|g| !js::trim(g).is_empty())
    }
}

const CANDIDATE_COLUMNS: &str = "SELECT e.entry_key, e.part_of_speech, e.title_orthography, e.title_genitive, e.declension,
        e.gender, e.main_notes,
        (SELECT definition FROM curated_definitions d
         WHERE d.entry_key = e.entry_key AND d.rank = 1) AS gloss,
        coalesce(length(e.raw_json), 0) AS article_length
 FROM entries e";

fn candidate_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<Candidate> {
    Ok(Candidate {
        row: EntryRow {
            entry_key: row.get(0)?,
            part_of_speech: row.get(1)?,
            title_orthography: row.get(2)?,
            title_genitive: row.get(3)?,
            declension: row.get(4)?,
            gender: row.get(5)?,
            main_notes: row.get(6)?,
        },
        gloss: row.get(7)?,
        article_length: row.get(8)?,
    })
}

/// Entries whose key is `variant` or `variant` plus a homograph number, case-insensitively
/// (ASCII), in table order. The key index answers without scanning the table; a variant holding
/// a GLOB metacharacter goes to SQLite, which reads it as a pattern.
fn candidates(variant: &str) -> Vec<Candidate> {
    // Outside `with_db`: the index reads the connection itself the first time it is used.
    let rowids = key_index::candidate_rowids(variant);
    with_db(|db| match rowids {
        Some(rowids) => {
            let mut statement = db
                .prepare_cached(&format!("{CANDIDATE_COLUMNS} WHERE e.rowid = ?1"))
                .expect("paradigm candidate by rowid");
            rowids
                .iter()
                .filter_map(|rowid| statement.query_row([rowid], candidate_from_row).ok())
                .collect()
        }
        None => {
            let mut statement = db
                .prepare_cached(&format!(
                    "{CANDIDATE_COLUMNS}
                 WHERE lower(e.entry_key) = lower(?1)
                    OR lower(e.entry_key) GLOB lower(?1) || '[0-9]*'"
                ))
                .expect("paradigm candidates query");
            statement
                .query_map([variant], candidate_from_row)
                .and_then(|rows| rows.collect())
                .unwrap_or_default()
        }
    })
}

/// Exact Latin headword from the Lewis & Short file, with a paradigm table when one can be built.
pub fn lookup_paradigm(raw: &str, prefer: Prefer, letterform: Letterform) -> Option<ParadigmHit> {
    let query = normalize_search(raw);
    if query.is_empty() {
        return None;
    }

    let mut seen: Vec<String> = Vec::new();
    let mut rows: Vec<Candidate> = Vec::new();
    for variant in ij_key_variants(&query) {
        for candidate in candidates(&variant) {
            if seen.contains(&candidate.row.entry_key) {
                continue;
            }
            seen.push(candidate.row.entry_key.clone());
            if lemma_from_key(&candidate.row.entry_key) == query {
                rows.push(candidate);
            }
        }
    }
    if rows.is_empty() {
        return None;
    }

    let longest = longest_article(&rows);
    let mut ranked: Vec<(Candidate, WordTable, Option<ParadigmTable>, i64)> = rows
        .into_iter()
        .filter_map(|candidate| {
            let detail = load_word_table(&candidate.row.entry_key, letterform)?;
            let table = detail.table.clone().or_else(|| extra_table(&candidate.row));
            let score = rank(&candidate, detail.word.class, table.as_ref(), prefer, longest);
            Some((candidate, detail, table, score))
        })
        .collect();
    ranked.sort_by(|left, right| {
        right.3.cmp(&left.3).then_with(|| {
            let (a, b) = (&left.0.row.entry_key, &right.0.row.entry_key);
            js::len(a).cmp(&js::len(b)).then_with(|| js::locale_compare(a, b))
        })
    });

    let (_, detail, table, _) = ranked.into_iter().next()?;
    let word = detail.word;
    Some(ParadigmHit {
        ok: true,
        word: ParadigmWord {
            key: word.key,
            headword: word.headword,
            principal: word.principal,
            class: word.class,
            gloss: word.gloss,
            declension: word.declension,
            conjugation: word.conjugation,
        },
        table,
    })
}

/// Entries reviewed as the usual word of their spelling where article length says otherwise
/// (see `usualNamesakes` in `paradigm-lookup.ts`, which reads the same file).
static USUAL_NAMESAKES: LazyLock<Vec<String>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../api/src/dictionary/usual-namesakes.json"))
        .expect("usual-namesakes.json")
});

/// The longest article among the common words (not names) that have a gloss.
fn longest_article(rows: &[Candidate]) -> i64 {
    rows.iter()
        .filter(|item| item.has_gloss() && !item.row.entry_key.starts_with(|c: char| c.is_ascii_uppercase()))
        .map(|item| item.article_length)
        .max()
        .unwrap_or(0)
}

/// `kind` is the class the word page shows, not the stored part of speech: volo (want) is stored as
/// "adj.adv.".
fn rank(candidate: &Candidate, kind: WordClass, table: Option<&ParadigmTable>, prefer: Prefer, longest: i64) -> i64 {
    let preferred = match prefer {
        Prefer::Noun => WordClass::Noun,
        Prefer::Verb => WordClass::Verb,
    };
    let mut score = 0;
    if kind == preferred {
        score += 100;
    } else if kind == WordClass::Noun || kind == WordClass::Verb {
        score += 20;
    }
    if table.is_some() {
        score += 50;
    }
    // Rare namesakes have a gloss too. One whose article is under half as long as the longest is the
    // less usual word: litus (a smearing) beside litus (shore).
    if USUAL_NAMESAKES.contains(&candidate.row.entry_key) {
        score += 6;
    } else if candidate.has_gloss() {
        score += if 2 * candidate.article_length < longest { 4 } else { 5 };
    }
    score
}

fn extra_table(row: &EntryRow) -> Option<ParadigmTable> {
    if classify_part(row.part_of_speech.as_deref()) == WordClass::Noun {
        return textbook_noun(row);
    }
    None
}

/// Paradigm table from entry metadata only (safe to call from load_word).
pub fn paradigm_table_from_entry(row: &EntryRow) -> Option<ParadigmTable> {
    extra_table(row)
}

static FIRST_GENITIVE_SPLIT: LazyLock<Regex> = LazyLock::new(|| Regex::new(r",?\s+(?:and|or)\s+").unwrap());
static INDECLINABLE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?i)^indecl\.?$").unwrap());
static LETTERS: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[a-z]+$").unwrap());
static LETTERS_3: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[a-z]{3,}$").unwrap());

fn stem_endings(stem: &str, suffixes: &[&str]) -> Vec<String> {
    suffixes.iter().map(|s| format!("{stem}{s}")).collect()
}

fn textbook_noun(row: &EntryRow) -> Option<ParadigmTable> {
    let ortho = row.title_orthography.as_deref().map(js::trim).unwrap_or("");
    let nominative = if ortho.is_empty() { lemma_from_key(&row.entry_key) } else { ortho.to_string() }.replace('-', "");
    // Lewis & Short lists alternate genitives ("ūs and i" on domus); the first is the one the
    // stored declension follows.
    let genitive_field = row.title_genitive.as_deref().map(js::trim).unwrap_or("");
    let ending = js::trim(FIRST_GENITIVE_SPLIT.split(genitive_field).next().unwrap_or("")).to_string();
    if nominative.is_empty() || ending.is_empty() {
        return None;
    }

    if let Some(plural) = plurale_tantum(&nominative, &ending) {
        let stem = js::slice_to(&fold_latin(&nominative), -(plural.strip.len() as isize));
        return Some(decline_plural(plural.endings.iter().map(|suffix| format!("{stem}{}", fold_latin(suffix))).collect()));
    }

    if INDECLINABLE.is_match(&ending) {
        return indeclinable_noun(&nominative);
    }
    if let Some(greek) = greek_noun(&nominative, &ending, declension_number(row.declension, &ending)) {
        return Some(greek);
    }

    let expanded = expand_genitive(&nominative, &ending)?;
    let declension = declension_number(row.declension, &ending)?;

    let nom = fold_latin(&nominative);
    let genitive_form = fold_latin(&expanded);
    if !LETTERS.is_match(&nom) || !LETTERS.is_match(&genitive_form) {
        return None;
    }
    let neuter = js::first_upper(row.gender.as_deref()) == "N";
    let s = |stem: &str, suffix: &str| format!("{stem}{suffix}");

    if declension == 1 && nom.ends_with('a') && genitive_form.ends_with("ae") {
        let stem = js::slice_to(&nom, -1);
        return Some(decline(
            stem_endings(&stem, &["a", "ae", "ae", "am", "ā", "a"]),
            stem_endings(&stem, &["ae", "arum", "is", "as", "is", "ae"]),
            None,
        ));
    }
    if declension == 2 && nom.ends_with("us") && genitive_form.ends_with('i') {
        let stem = js::slice_to(&nom, -2);
        let mut singular = stem_endings(&stem, &["us", "i", "o", "um", "o", "e"]);
        if vocative_in_i(&nominative) {
            singular[5] = format!("{}i", js::slice_to(&nom, -3));
        }
        return Some(decline(singular, stem_endings(&stem, &["i", "orum", "is", "os", "is", "i"]), None));
    }
    if declension == 2 && nom.ends_with("um") && genitive_form.ends_with('i') {
        let stem = js::slice_to(&nom, -2);
        return Some(decline(
            stem_endings(&stem, &["um", "i", "o", "um", "o", "um"]),
            stem_endings(&stem, &["a", "orum", "is", "a", "is", "a"]),
            None,
        ));
    }
    if declension == 2 && (nom.ends_with("er") || nom.ends_with("ir")) && genitive_form.ends_with('i') {
        let stem = js::slice_to(&genitive_form, -1);
        return Some(decline(
            vec![nom.clone(), genitive_form.clone(), s(&stem, "o"), s(&stem, "um"), s(&stem, "o"), nom.clone()],
            stem_endings(&stem, &["i", "orum", "is", "os", "is", "i"]),
            None,
        ));
    }
    if declension == 3 && genitive_form.ends_with("is") && js::len(&genitive_form) > 2 {
        let stem = js::slice_to(&genitive_form, -2);
        let kind = third_declension_stem(&nominative, &expanded, row.gender.as_deref());
        let gen_pl = if kind == ThirdDeclensionStem::Consonant { s(&stem, "um") } else { s(&stem, "ium") };
        if neuter && kind == ThirdDeclensionStem::Pure {
            return Some(decline(
                vec![nom.clone(), genitive_form.clone(), s(&stem, "i"), nom.clone(), s(&stem, "i"), nom.clone()],
                vec![s(&stem, "ia"), gen_pl, s(&stem, "ibus"), s(&stem, "ia"), s(&stem, "ibus"), s(&stem, "ia")],
                None,
            ));
        }
        if neuter {
            return Some(decline(
                vec![nom.clone(), genitive_form.clone(), s(&stem, "i"), nom.clone(), s(&stem, "e"), nom.clone()],
                vec![s(&stem, "a"), gen_pl, s(&stem, "ibus"), s(&stem, "a"), s(&stem, "ibus"), s(&stem, "a")],
                None,
            ));
        }
        let (accusative, ablative) =
            if kind == ThirdDeclensionStem::Pure { (s(&stem, "im"), s(&stem, "i")) } else { (s(&stem, "em"), s(&stem, if ablative_in_i(&nominative) { "i" } else { "e" })) };
        return Some(decline(
            vec![nom.clone(), genitive_form.clone(), s(&stem, "i"), accusative, ablative, nom.clone()],
            vec![s(&stem, "es"), gen_pl, s(&stem, "ibus"), s(&stem, "es"), s(&stem, "ibus"), s(&stem, "es")],
            None,
        ));
    }
    if declension == 4 && nom.ends_with("us") {
        let stem = js::slice_to(&nom, -2);
        if neuter {
            return Some(decline(
                vec![nom.clone(), nom.clone(), s(&stem, "u"), nom.clone(), s(&stem, "u"), nom.clone()],
                vec![s(&stem, "ua"), s(&stem, "uum"), s(&stem, "ibus"), s(&stem, "ua"), s(&stem, "ibus"), s(&stem, "ua")],
                None,
            ));
        }
        return Some(decline(
            vec![nom.clone(), s(&stem, "us"), s(&stem, "ui"), s(&stem, "um"), s(&stem, "u"), nom.clone()],
            vec![s(&stem, "us"), s(&stem, "uum"), s(&stem, "ibus"), s(&stem, "us"), s(&stem, "ibus"), s(&stem, "us")],
            None,
        ));
    }
    if declension == 4 && neuter && nom.ends_with('u') && genitive_form.ends_with("us") {
        let stem = js::slice_to(&nom, -1);
        return Some(decline(
            vec![nom.clone(), s(&stem, "us"), nom.clone(), nom.clone(), nom.clone(), nom.clone()],
            vec![s(&stem, "ua"), s(&stem, "uum"), s(&stem, "ibus"), s(&stem, "ua"), s(&stem, "ibus"), s(&stem, "ua")],
            None,
        ));
    }
    if declension == 5 && nom.ends_with("es") && genitive_form.ends_with("ei") {
        let stem = js::slice_to(&nom, -2);
        return Some(decline(
            vec![nom.clone(), genitive_form.clone(), genitive_form.clone(), s(&stem, "em"), s(&stem, "e"), nom.clone()],
            vec![nom.clone(), s(&stem, "erum"), s(&stem, "ebus"), nom.clone(), s(&stem, "ebus"), nom.clone()],
            None,
        ));
    }
    None
}

const GREEK_FIRST_PLURAL: [&str; 6] = ["ae", "arum", "is", "as", "is", "ae"];
const GREEK_SECOND_PLURAL: [&str; 6] = ["i", "orum", "is", "os", "is", "i"];

const GREEK_FIRST_E: &str = "A Greek noun of the first declension: the singular ends in -ē, -ēs, -ae, -ēn, -ē. Latin texts often Latinize it (accusative -am, ablative -ā).";
const GREEK_FIRST_ES: &str = "A Greek masculine of the first declension: nominative -ēs, accusative -ēn, ablative and vocative -ē. Latin texts often Latinize it (accusative -am, ablative and vocative -ā).";
const GREEK_FIRST_AS: &str = "A Greek masculine of the first declension: nominative -ās, accusative -ān, ablative and vocative -ā. Latin texts often Latinize the accusative to -am.";
const GREEK_SECOND_OS: &str = "A Greek noun of the second declension: it differs from the Latin -us nouns in the nominative -os, the accusative -on (also written -um) and the vocative -e.";
const GREEK_SECOND_ON: &str = "A Greek neuter of the second declension: nominative and accusative -on (also written -um in Latin texts).";

/// Greek nouns of the first and second declensions, which Latin borrowed with their own endings.
fn greek_noun(nominative: &str, ending: &str, declension: Option<i64>) -> Option<ParadigmTable> {
    let nom = fold_latin(nominative);
    let genitive_form = fold_latin(ending);
    if !LETTERS_3.is_match(&nom) || !LETTERS.is_match(&genitive_form) {
        return None;
    }
    let same_as = |suffix: &str, length: usize| js::len(&nom) > length && nom.ends_with(suffix);
    let stem = |cut: isize| js::slice_to(&nom, -cut);
    if declension == Some(1) && genitive_form == "es" && same_as("e", 1) {
        let stem = stem(1);
        return Some(decline(stem_endings(&stem, &["e", "es", "ae", "en", "e", "e"]), stem_endings(&stem, &GREEK_FIRST_PLURAL), Some(GREEK_FIRST_E)));
    }
    if declension == Some(1) && genitive_form == "ae" && same_as("es", 2) {
        let stem = stem(2);
        return Some(decline(stem_endings(&stem, &["es", "ae", "ae", "en", "e", "e"]), stem_endings(&stem, &GREEK_FIRST_PLURAL), Some(GREEK_FIRST_ES)));
    }
    if declension == Some(1) && genitive_form == "ae" && same_as("as", 2) {
        let stem = stem(2);
        return Some(decline(stem_endings(&stem, &["as", "ae", "ae", "an", "a", "a"]), stem_endings(&stem, &GREEK_FIRST_PLURAL), Some(GREEK_FIRST_AS)));
    }
    if declension == Some(2) && (genitive_form == "i" || genitive_form == "ii") && same_as("os", 2) {
        let stem = stem(2);
        return Some(decline(stem_endings(&stem, &["os", "i", "o", "on", "o", "e"]), stem_endings(&stem, &GREEK_SECOND_PLURAL), Some(GREEK_SECOND_OS)));
    }
    if declension == Some(2) && (genitive_form == "i" || genitive_form == "ii") && same_as("on", 2) {
        let stem = stem(2);
        return Some(decline(
            stem_endings(&stem, &["on", "i", "o", "on", "o", "on"]),
            stem_endings(&stem, &["a", "orum", "is", "a", "is", "a"]),
            Some(GREEK_SECOND_ON),
        ));
    }
    None
}

/// A foreign or Hebrew name with no inflection: one form serves every case.
fn indeclinable_noun(nominative: &str) -> Option<ParadigmTable> {
    let form = fold_latin(nominative);
    if !LETTERS.is_match(&form) {
        return None;
    }
    Some(ParadigmTable::declension(
        &["Case", "Singular and plural"],
        CASES.iter().map(|label| row(label, vec![form.clone()])).collect(),
        Some("Indeclinable: the same form is used in every case and number.".to_string()),
    ))
}

fn declension_number(stored: Option<i64>, genitive: &str) -> Option<i64> {
    match stored {
        Some(value @ 1..=5) => Some(value),
        _ => derive_declension(genitive).map(|d| d.number()),
    }
}

/// Table for a plural-only noun: no singular column.
fn decline_plural(plural: Vec<String>) -> ParadigmTable {
    ParadigmTable::declension(
        &["Case", "Plural"],
        CASES.iter().enumerate().map(|(index, label)| row(label, vec![plural.get(index).cloned().unwrap_or_default()])).collect(),
        None,
    )
}
