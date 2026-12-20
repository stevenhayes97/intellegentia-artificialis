//! Port of `suggest.ts`: headwords and rank-1 glosses that start with the typed text.
//!
//! Also holds the match shape and the row-to-match conversion that `search.ts`,
//! `english-gloss.ts` and `suggest.ts` each repeat as `toMatch`.

use rusqlite::Row;
use serde::Serialize;

use super::db::with_db;
use super::gloss_loader::apply_primary_glosses;
use super::latin::{Letterform, display_headword, ij_key_variants, normalize_search};
use super::match_meta::paradigm_numbers;
use super::paradigm::{WordClass, classify_part};
use super::part_of_speech::{PartOfSpeechFilter, matches_parts_of_speech, part_of_speech_label};
use super::secondary_part_of_speech::secondary_part_of_speech;
use super::entry_reference::{EntryReference, entry_reference};
use super::proper_name::{ProperNameKind, proper_name_kind};
use crate::js;

pub const SUGGESTION_LIMIT: usize = 25;

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WordSuggestion {
    pub key: String,
    pub headword: String,
    pub part_of_speech: Option<&'static str>,
    pub class: WordClass,
    pub gloss: Option<String>,
    pub gender: Option<String>,
    pub declension: Option<i64>,
    pub conjugation: Option<i64>,
    pub proper_name_kind: Option<ProperNameKind>,
    /// Set for false readings and entries that only point to another entry.
    pub reference: Option<EntryReference>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct SuggestionList {
    pub ok: bool,
    pub query: String,
    pub matches: Vec<WordSuggestion>,
}

impl SuggestionList {
    pub fn new(query: impl Into<String>, matches: Vec<WordSuggestion>) -> Self {
        SuggestionList { ok: true, query: query.into(), matches }
    }
}

/// Search modes of `/api/words` and `/api/search` (`search.ts` `SearchMode`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SearchMode {
    Dictionary,
    English,
    Latin,
}

/// The entry columns every match list reads, with the rank-1 curated gloss.
#[derive(Clone, Debug)]
pub struct MatchRow {
    pub entry_key: String,
    pub title_orthography: Option<String>,
    pub part_of_speech: Option<String>,
    pub declension: Option<i64>,
    pub gender: Option<String>,
    pub main_notes: Option<String>,
    pub gloss: Option<String>,
}

/// Select list for `MatchRow::from_row`, over `entries e` joined to `curated_definitions g` (rank 1).
pub const MATCH_COLUMNS: &str =
    "e.entry_key, e.title_orthography, e.part_of_speech, e.declension, e.gender, e.main_notes, g.definition AS gloss";

impl MatchRow {
    /// Reads the first seven columns, in `MATCH_COLUMNS` order.
    pub fn from_row(row: &Row) -> rusqlite::Result<Self> {
        Ok(MatchRow {
            entry_key: row.get(0)?,
            title_orthography: row.get(1)?,
            part_of_speech: row.get(2)?,
            declension: row.get(3)?,
            gender: row.get(4)?,
            main_notes: row.get(5)?,
            gloss: row.get(6)?,
        })
    }

    pub fn part_of_speech_label(&self) -> Option<&'static str> {
        part_of_speech_label(&self.entry_key, self.part_of_speech.as_deref(), self.main_notes.as_deref()).map(|p| p.as_str())
    }

    pub fn to_match(&self, letterform: Letterform) -> WordSuggestion {
        let blank_to_none = |value: &Option<String>| value.as_deref().map(js::trim).filter(|v| !v.is_empty()).map(str::to_string);
        let part_of_speech = blank_to_none(&self.part_of_speech);
        let (declension, conjugation) = paradigm_numbers(
            &self.entry_key,
            self.part_of_speech.as_deref(),
            self.declension,
            self.main_notes.as_deref(),
        );
        let class_name = classify_part(part_of_speech.as_deref());
        WordSuggestion {
            key: self.entry_key.clone(),
            headword: display_headword(&self.entry_key, self.title_orthography.as_deref(), letterform),
            part_of_speech: self.part_of_speech_label(),
            class: class_name,
            gloss: blank_to_none(&self.gloss),
            gender: blank_to_none(&self.gender),
            declension,
            conjugation,
            proper_name_kind: proper_name_kind(&self.entry_key, class_name),
            reference: entry_reference(&self.entry_key, letterform),
        }
    }
}

/// Rows read before a part-of-speech filter, so filtering does not empty the list.
const FILTERED_CANDIDATE_LIMIT: usize = 500;

/// `mode` is Dictionary or Latin; Latin skips the gloss prefix.
pub fn suggest_words(
    raw_query: &str,
    letterform: Letterform,
    mode: SearchMode,
    parts_of_speech: Option<&[PartOfSpeechFilter]>,
) -> SuggestionList {
    let query = normalize_search(raw_query);
    if query.is_empty() {
        return SuggestionList::new("", Vec::new());
    }

    let key_variants = ij_key_variants(&query);
    let key_clauses = vec!["e.entry_key LIKE ? ESCAPE '\\'"; key_variants.len()].join(" OR ");
    let latin = mode == SearchMode::Latin;
    let gloss_clause = if latin { "" } else { " OR g.definition LIKE ? ESCAPE '\\'" };
    let filtered = parts_of_speech.is_some_and(|p| !p.is_empty());
    let limit = if filtered { FILTERED_CANDIDATE_LIMIT } else { SUGGESTION_LIMIT };
    let sql = format!(
        "SELECT {MATCH_COLUMNS} FROM entries e \
         LEFT JOIN curated_definitions g ON g.entry_key = e.entry_key AND g.rank = 1 \
         WHERE ({key_clauses}){gloss_clause} \
         ORDER BY e.entry_key COLLATE NOCASE, e.entry_key LIMIT {limit}"
    );
    let mut params: Vec<String> = key_variants.iter().map(|v| like_prefix(v)).collect();
    if !latin {
        params.push(like_prefix(&query));
    }
    let rows: Vec<MatchRow> = with_db(|db| {
        db.prepare_cached(&sql)
            .and_then(|mut s| s.query_map(rusqlite::params_from_iter(params.iter()), MatchRow::from_row)?.collect())
            .expect("suggest query")
    });
    let kept: Vec<WordSuggestion> = rows
        .iter()
        .map(|row| row.to_match(letterform))
        .filter(|m| matches_parts_of_speech(m.part_of_speech, parts_of_speech, secondary_part_of_speech(&m.key)))
        .take(SUGGESTION_LIMIT)
        .collect();
    SuggestionList::new(query, apply_primary_glosses(kept))
}

/// `LIKE` pattern for text starting with the query (`\`, `%` and `_` escaped).
pub fn like_prefix(query: &str) -> String {
    format!("{}%", escape_like(query))
}

pub fn escape_like(value: &str) -> String {
    let mut escaped = String::with_capacity(value.len());
    for c in value.chars() {
        if matches!(c, '\\' | '%' | '_') {
            escaped.push('\\');
        }
        escaped.push(c);
    }
    escaped
}
