//! Port of `curated-lookup.ts`: resolve a query to curated learner glosses only (no Lewis & Short).

use rusqlite::OptionalExtension;
use serde::Serialize;

use super::db::with_db;
use super::english_gloss::is_english_stopword;
use super::latin::{Letterform, display_headword};
use super::search::{SearchFormsOptions, search_forms};
use super::suggest::{SearchMode, WordSuggestion};
use super::word::CustomDefinition;
use crate::js;

pub const LOOKUP_MATCH_LIMIT: usize = 10;

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct CuratedWord {
    pub key: String,
    pub headword: String,
    pub definitions: Vec<CustomDefinition>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct CuratedLookupResult {
    pub ok: bool,
    pub query: String,
    pub stopword: bool,
    pub matches: Vec<WordSuggestion>,
    pub word: Option<CuratedWord>,
}

/// The entry's curated definitions (trimmed, blanks dropped) under its display headword, or
/// None when it has none. `matches` supplies the headword when the entry row is missing.
pub fn word_from_key(key: &str, matches: &[WordSuggestion], letterform: Letterform) -> Option<CuratedWord> {
    let (rows, entry) = with_db(|db| {
        let rows: Vec<(i64, String)> = db
            .prepare_cached("SELECT rank, definition FROM curated_definitions WHERE entry_key = ? ORDER BY rank")
            .and_then(|mut s| s.query_map([key], |row| Ok((row.get(0)?, row.get(1)?)))?.collect())
            .expect("curated definitions query");
        let entry: Option<(String, Option<String>)> = db
            .prepare_cached("SELECT entry_key, title_orthography FROM entries WHERE entry_key = ?")
            .and_then(|mut s| s.query_row([key], |row| Ok((row.get(0)?, row.get(1)?))).optional())
            .expect("entry headword query");
        (rows, entry)
    });
    if rows.is_empty() {
        return None;
    }

    let headword = match entry {
        Some((entry_key, orthography)) => display_headword(&entry_key, orthography.as_deref(), letterform),
        None => matches.iter().find(|m| m.key == key).map_or_else(|| key.to_string(), |m| m.headword.clone()),
    };
    let definitions = rows
        .into_iter()
        .map(|(rank, definition)| CustomDefinition { rank, text: js::trim(&definition).to_string() })
        .filter(|row| !row.text.is_empty())
        .collect();
    Some(CuratedWord { key: key.to_string(), headword, definitions })
}

pub fn lookup_curated(
    raw_query: &str,
    letterform: Letterform,
    mode: Option<SearchMode>,
    context_latin: Option<&str>,
) -> CuratedLookupResult {
    let empty = |query: String, stopword: bool| CuratedLookupResult { ok: true, query, stopword, matches: Vec::new(), word: None };
    let trimmed = js::trim(raw_query);
    if trimmed.is_empty() {
        return empty(String::new(), false);
    }

    let stopword = mode == Some(SearchMode::English) && is_english_stopword(trimmed);
    let options = SearchFormsOptions {
        letterform,
        mode: mode.unwrap_or(SearchMode::Dictionary),
        context_latin,
        parts_of_speech: None,
    };
    let found = search_forms(trimmed, &options);
    let mut matches = found.matches;
    matches.truncate(LOOKUP_MATCH_LIMIT);

    if stopword || matches.is_empty() {
        return empty(found.query, stopword);
    }

    let word = word_from_key(&matches[0].key, &matches, letterform);
    CuratedLookupResult { ok: true, query: found.query, stopword: false, matches, word }
}
