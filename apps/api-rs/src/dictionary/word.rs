//! The part of `word.ts` the paradigm endpoint needs: an entry's class, principal parts, gloss and
//! finished (marked, letterform-formatted, locative-extended) table.

use rusqlite::{OptionalExtension, Row};

use super::db::with_db;
use super::irregular_nouns::irregular_noun_table;
use super::irregular_verbs::{IrregularVerb, irregular_verb};
use super::latin::{Letterform, display_headword, format_latin, ij_key_variants, normalize_search};
use super::locative::with_locative;
use super::marked_latin::{ParadigmMarkInput, display_marked_paradigm_table, format_paradigm_table};
use super::noun_principal::{NounPrincipalHighlight, format_noun_principal};
use super::paradigm::{
    DeclensionEntry, ParadigmTable, VerbHeader, WordClass, adjective_principal_clause, conjugation_table,
    declension_table, parse_verb_header, table_class,
};
use super::paradigm_lookup::paradigm_table_from_entry;
use super::pronouns::{PronounParadigm, pronoun_paradigm};
use crate::js;

#[derive(Clone, Debug)]
pub struct EntryRow {
    pub entry_key: String,
    pub part_of_speech: Option<String>,
    pub title_orthography: Option<String>,
    pub title_genitive: Option<String>,
    pub declension: Option<i64>,
    pub gender: Option<String>,
    pub main_notes: Option<String>,
}

impl EntryRow {
    fn from_row(row: &Row) -> rusqlite::Result<Self> {
        Ok(EntryRow {
            entry_key: row.get(0)?,
            part_of_speech: row.get(1)?,
            title_orthography: row.get(2)?,
            title_genitive: row.get(3)?,
            declension: row.get(4)?,
            gender: row.get(5)?,
            main_notes: row.get(6)?,
        })
    }
}

const ENTRY_COLUMNS: &str =
    "entry_key, part_of_speech, title_orthography, title_genitive, declension, gender, main_notes";

pub struct WordSummary {
    pub key: String,
    pub headword: String,
    pub principal: Option<String>,
    /// Genitive principal part split for display (noun stem bold, case ending plain).
    pub principal_highlight: Option<NounPrincipalHighlight>,
    pub class: WordClass,
    pub gender: Option<String>,
    pub declension: Option<i64>,
    pub conjugation: Option<i64>,
    pub gloss: Option<String>,
}

pub struct WordDetail {
    pub word: WordSummary,
    pub table: Option<ParadigmTable>,
}

struct EntryParadigm {
    class_name: WordClass,
    irregular: Option<IrregularVerb>,
    orthography: Option<String>,
    genitive: Option<String>,
    header: Option<VerbHeader>,
    curated: Option<ParadigmTable>,
    table: Option<ParadigmTable>,
}

fn blank_to_null(value: Option<&str>) -> Option<String> {
    value.map(js::trim).filter(|v| !v.is_empty()).map(str::to_string)
}

/// Word class and unformatted paradigm for an entry: the same table the word page shows.
fn entry_paradigm(entry: &EntryRow) -> EntryParadigm {
    let key = entry.entry_key.as_str();
    let listed_class = table_class(entry.part_of_speech.as_deref(), entry.main_notes.as_deref(), key);
    // Irregular verbs are named by entry key; the converter filed some under another label (possum: "P. a.").
    let irregular = irregular_verb(key, listed_class == WordClass::Verb);
    let pronoun: Option<PronounParadigm> = if irregular.is_some() {
        None
    } else {
        pronoun_paradigm(
            key,
            entry.title_orthography.as_deref(),
            entry.title_genitive.as_deref(),
            entry.main_notes.as_deref(),
        )
    };
    // Pronouns and numerals are not nouns, verbs or adjectives, whatever label the dictionary gave them.
    let class_name = if irregular.is_some() {
        WordClass::Verb
    } else if pronoun.is_some() {
        WordClass::Other
    } else {
        listed_class
    };
    let orthography = blank_to_null(entry.title_orthography.as_deref());
    let genitive = blank_to_null(entry.title_genitive.as_deref());
    let header = if class_name == WordClass::Verb { parse_verb_header(entry.main_notes.as_deref(), key) } else { None };
    // Hand-marked tables (irregular verbs, pronouns, numerals) are shipped as written.
    let curated = irregular
        .as_ref()
        .map(|i| i.table.clone())
        .or_else(|| pronoun.map(|p| p.table))
        .or_else(|| if class_name == WordClass::Noun { irregular_noun_table(key) } else { None });
    let gender = blank_to_null(entry.gender.as_deref());
    let mut table = if class_name == WordClass::Verb {
        conjugation_table(header.as_ref())
    } else {
        declension_table(&DeclensionEntry {
            class_name,
            declension: entry.declension,
            gender: gender.as_deref(),
            orthography: orthography.as_deref(),
            genitive: genitive.as_deref(),
            main_notes: entry.main_notes.as_deref(),
            key,
        })
    };
    if table.is_none() && class_name == WordClass::Noun {
        table = paradigm_table_from_entry(entry);
    }
    EntryParadigm { class_name, irregular, orthography, genitive, header, curated, table }
}

pub fn load_word(raw_key: &str, letterform: Letterform) -> Option<WordDetail> {
    let entry = find_entry(js::trim(raw_key))?;
    let key = entry.entry_key.as_str();
    let EntryParadigm { class_name, irregular, orthography, genitive, header, curated, table } = entry_paradigm(&entry);
    let gloss = definition_rank_one(key);
    let gender = blank_to_null(entry.gender.as_deref());

    let noun_principal = match (&orthography, &genitive) {
        (Some(o), Some(g)) if class_name == WordClass::Noun => {
            Some(format_noun_principal(o, g, entry.declension, gender.as_deref(), letterform))
        }
        _ => None,
    };
    let principal_raw = match (&orthography, &genitive) {
        (Some(o), Some(g)) if class_name == WordClass::Adjective => Some(format!("{o}, {g}")),
        _ => {
            if let Some(irregular) = &irregular {
                Some(irregular.principal.clone())
            } else if class_name == WordClass::Verb && header.is_some() {
                header.as_ref().map(|h| h.clause.clone())
            } else if class_name == WordClass::Adjective {
                adjective_principal_clause(entry.main_notes.as_deref(), key, entry.declension)
            } else {
                None
            }
        }
    };
    let (principal, principal_highlight) = match noun_principal {
        Some(n) => (Some(n.principal), n.highlight),
        None => (principal_raw.filter(|p| !p.is_empty()).map(|p| format_latin(&p, letterform)), None),
    };

    let formatted = match curated {
        Some(curated) => Some(format_paradigm_table(curated, letterform)),
        None => display_marked_paradigm_table(
            table,
            &ParadigmMarkInput {
                class_name,
                orthography: orthography.as_deref(),
                genitive: genitive.as_deref(),
                gender: gender.as_deref(),
                declension: entry.declension,
                main_notes: entry.main_notes.as_deref(),
                key: Some(key),
            },
            letterform,
        ),
    };
    // Added after macron marking so the locative reuses the marked genitive, dative or ablative cell.
    let shipped = if class_name == WordClass::Noun { with_locative(formatted, key) } else { formatted };

    Some(WordDetail {
        word: WordSummary {
            key: entry.entry_key.clone(),
            headword: display_headword(key, orthography.as_deref(), letterform),
            principal,
            principal_highlight,
            class: class_name,
            gender,
            declension: entry.declension,
            conjugation: header.map(|h| h.conjugation),
            gloss,
        },
        table: shipped,
    })
}

fn definition_rank_one(key: &str) -> Option<String> {
    with_db(|db| {
        db.prepare_cached("SELECT definition FROM curated_definitions WHERE entry_key = ? AND rank = 1")
            .and_then(|mut s| s.query_row([key], |row| row.get::<_, String>(0)).optional())
            .ok()
            .flatten()
    })
}

fn entry_by_key(key: &str) -> Option<EntryRow> {
    with_db(|db| {
        db.prepare_cached(&format!("SELECT {ENTRY_COLUMNS} FROM entries WHERE entry_key = ?"))
            .and_then(|mut s| s.query_row([key], EntryRow::from_row).optional())
            .ok()
            .flatten()
    })
}

fn find_entry(key: &str) -> Option<EntryRow> {
    if key.is_empty() {
        return None;
    }
    if let Some(exact) = entry_by_key(key) {
        return Some(exact);
    }
    for variant in ij_key_variants(&normalize_search(key)) {
        if let Some(alternate) = entry_by_key(&variant) {
            return Some(alternate);
        }
    }
    let folded: Vec<String> = with_db(|db| {
        db.prepare_cached("SELECT entry_key FROM entries WHERE entry_key = ? COLLATE NOCASE")
            .and_then(|mut s| s.query_map([key], |row| row.get::<_, String>(0))?.collect())
            .unwrap_or_default()
    });
    if folded.len() != 1 {
        return None;
    }
    entry_by_key(&folded[0])
}
