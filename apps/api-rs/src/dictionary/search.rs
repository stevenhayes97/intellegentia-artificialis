//! Port of `search.ts` (with `endpoints/search-mode.ts`): inflected-form matches,
//! type-ahead suggestions (`/api/words`) and search (`/api/search`).

use std::collections::HashMap;

use super::db::with_db;
use super::english_gloss::{
    EnglishGlossSearch, GLOSS_TIER_BOUNDARY_RANK1, GLOSS_TIER_LEADING, Lexicon, compare_keys, english_phrase, search_english_glosses, strip_spaces,
};
use super::form_index::{
    entries_with_form, entries_with_imperative, entries_with_infinitive, entries_with_participle,
    entries_with_passive_infinitive,
};
use super::key_index;
use super::gloss_loader::apply_primary_glosses;
use super::latin::{Letterform, ij_key_variants, lemma_from_key, normalize_search};
use super::part_of_speech::{PartOfSpeechFilter, matches_parts_of_speech};
use super::secondary_part_of_speech::secondary_part_of_speech;
use super::suggest::{MATCH_COLUMNS, MatchRow, SUGGESTION_LIMIT, SearchMode, SuggestionList, WordSuggestion, suggest_words};
use crate::js;

/// `?mode=`: english, latin, or dictionary (also `both`); anything else is the default.
pub fn parse_search_mode(raw: Option<&str>) -> Option<SearchMode> {
    match js::trim(raw?).to_lowercase().as_str() {
        "english" => Some(SearchMode::English),
        "latin" => Some(SearchMode::Latin),
        "dictionary" | "both" => Some(SearchMode::Dictionary),
        _ => None,
    }
}

pub struct SearchFormsOptions<'a> {
    pub letterform: Letterform,
    pub mode: SearchMode,
    /// Latin reference text for English gloss disambiguation.
    pub context_latin: Option<&'a str>,
    /// Keep only entries in these part-of-speech groups (all when None or empty).
    pub parts_of_speech: Option<&'a [PartOfSpeechFilter]>,
}

/// Latin form hits sort ahead of every English gloss tier in dictionary mode.
const FORM_RANK: i64 = 0;

/// Headword itself, then entries with a curated gloss (the common words), then key order.
/// Within each gloss tier an entry reached only through its imperative, passive infinitive,
/// participle, or gerund comes after one whose grid holds the form: rege finds rex (ablative) before rego (imperative), regi
/// finds rex before rego (passive infinitive). A glossed verb reached through its active or
/// deponent infinitive comes before both: amare finds amo before amarus.
const HEADWORD_RANK: i64 = 0;
const GLOSSED_INFINITIVE_RANK: i64 = 1;
const GLOSSED_RANK: i64 = 2;
const GLOSSED_SECONDARY_RANK: i64 = 3;
const UNGLOSSED_RANK: i64 = 4;
const UNGLOSSED_SECONDARY_RANK: i64 = 5;

/// How an entry was reached: secondary is an imperative, passive infinitive, participle, or gerund.
#[derive(Clone, Copy)]
enum FormSource {
    Infinitive,
    Grid,
    Secondary,
}

const MATCH_FROM: &str = "FROM entries e LEFT JOIN curated_definitions g ON g.entry_key = e.entry_key AND g.rank = 1";

fn by_key(key: &str) -> Option<MatchRow> {
    use rusqlite::OptionalExtension;
    with_db(|db| {
        db.prepare_cached(&format!("SELECT {MATCH_COLUMNS} {MATCH_FROM} WHERE e.entry_key = ?"))
            .and_then(|mut s| s.query_row([key], MatchRow::from_row).optional())
            .expect("entry by key query")
    })
}

/// `entry_key = v COLLATE NOCASE OR lower(entry_key) GLOB v || '[0-9]*'`. The key index answers
/// it without a table scan when `v` has no ASCII capital (the GLOB side compares it unlowered)
/// and no GLOB metacharacter; otherwise SQLite does.
fn by_lemma(variant: &str) -> Vec<MatchRow> {
    // Outside `with_db`: the index reads the connection itself the first time it is used.
    let rowids = if variant.bytes().any(|b| b.is_ascii_uppercase()) { None } else { key_index::candidate_rowids(variant) };
    with_db(|db| match rowids {
        Some(rowids) => {
            let mut statement = db
                .prepare_cached(&format!("SELECT {MATCH_COLUMNS} {MATCH_FROM} WHERE e.rowid = ?"))
                .expect("entry by rowid query");
            rowids.iter().filter_map(|rowid| statement.query_row([rowid], MatchRow::from_row).ok()).collect()
        }
        None => db
            .prepare_cached(&format!(
                "SELECT {MATCH_COLUMNS} {MATCH_FROM} WHERE e.entry_key = ? COLLATE NOCASE OR lower(e.entry_key) GLOB ?"
            ))
            .and_then(|mut s| s.query_map([variant, &format!("{variant}[0-9]*")], MatchRow::from_row)?.collect())
            .expect("entries by lemma query"),
    })
}

/// Ranked matches in first-found order (a later find of the same entry is ignored).
#[derive(Default)]
struct Ranked {
    items: Vec<(i64, WordSuggestion)>,
    index: HashMap<String, usize>,
}

impl Ranked {
    fn get(&self, key: &str) -> Option<i64> {
        self.index.get(key).map(|&at| self.items[at].0)
    }

    /// `Map.set`: a new key goes last, an existing one is replaced in place.
    fn set(&mut self, rank: i64, item: WordSuggestion) {
        match self.index.get(&item.key) {
            Some(&at) => self.items[at] = (rank, item),
            None => {
                self.index.insert(item.key.clone(), self.items.len());
                self.items.push((rank, item));
            }
        }
    }

    fn sorted(mut self) -> Vec<(i64, WordSuggestion)> {
        self.items.sort_by(|l, r| l.0.cmp(&r.0).then_with(|| compare_keys(&l.1.key, &r.1.key)));
        self.items
    }
}

pub fn find_inflected_form_matches(
    form: &str,
    letterform: Letterform,
    parts_of_speech: Option<&[PartOfSpeechFilter]>,
) -> Vec<WordSuggestion> {
    let mut found = Ranked::default();
    let mut add = |row: &MatchRow, source: FormSource| {
        if found.get(&row.entry_key).is_some() {
            return;
        }
        let headword = lemma_from_key(&row.entry_key) == form
            || normalize_search(row.title_orthography.as_deref().map(js::trim).unwrap_or("")) == form;
        let glossed = row.gloss.as_deref().is_some_and(|g| !js::trim(g).is_empty());
        let rank = match (headword, source, glossed) {
            (true, _, _) => HEADWORD_RANK,
            (false, FormSource::Secondary, true) => GLOSSED_SECONDARY_RANK,
            (false, FormSource::Secondary, false) => UNGLOSSED_SECONDARY_RANK,
            (false, _, false) => UNGLOSSED_RANK,
            (false, FormSource::Infinitive, true) => GLOSSED_INFINITIVE_RANK,
            (false, FormSource::Grid, true) => GLOSSED_RANK,
        };
        found.set(rank, row.to_match(letterform));
    };

    let mut add_all = |keys: &[String], source: FormSource| {
        for key in keys {
            if let Some(row) = by_key(key) {
                add(&row, source);
            }
        }
    };

    // Active and deponent infinitives (videre → video, mori → morior), ranked before the grid hits.
    add_all(entries_with_infinitive(form), FormSource::Infinitive);
    // Every form in the word pages' grids, looked up directly (covers perfect stems and
    // third-declension oblique stems: vidit → video, regis → rex).
    add_all(entries_with_form(form), FormSource::Grid);
    // Imperatives (vide → video, dic → dico), passive infinitives (videri → video), participles and
    // gerunds (videntem, videndi → video), ranked after the grid hits above.
    add_all(entries_with_imperative(form), FormSource::Secondary);
    add_all(entries_with_passive_infinitive(form), FormSource::Secondary);
    add_all(&entries_with_participle(form), FormSource::Secondary);
    // Headwords spelled like the query (including words with no generated table).
    for variant in ij_key_variants(form) {
        for row in by_lemma(&variant) {
            add(&row, FormSource::Grid);
        }
    }
    apply_primary_glosses(
        found
            .sorted()
            .into_iter()
            .map(|(_, item)| item)
            .filter(|item| matches_parts_of_speech(item.part_of_speech, parts_of_speech, secondary_part_of_speech(&item.key)))
            .take(SUGGESTION_LIMIT)
            .collect(),
    )
}

/// Type-ahead suggestions: dictionary words the typed text is an inflected form of
/// (videt → video, agricolam → agricola), then headwords and glosses that start with it.
pub fn suggest_with_forms(raw_query: &str, options: &SearchFormsOptions) -> SuggestionList {
    if options.mode == SearchMode::English {
        return search_forms(raw_query, options);
    }

    let parts_of_speech = options.parts_of_speech;
    let prefix = suggest_words(raw_query, options.letterform, options.mode, parts_of_speech);
    if prefix.query.is_empty() {
        return prefix;
    }
    let mut seen: Vec<String> = Vec::new();
    let mut matches: Vec<WordSuggestion> = Vec::new();
    let forms = find_inflected_form_matches(&prefix.query, options.letterform, parts_of_speech);
    for item in forms.into_iter().chain(prefix.matches) {
        if seen.contains(&item.key) {
            continue;
        }
        seen.push(item.key.clone());
        matches.push(item);
    }
    matches.truncate(SUGGESTION_LIMIT);
    SuggestionList::new(prefix.query, matches)
}

/// Whether a Latin form match is a common word rather than a name (capitalized key). The Lewis &
/// Short senses quote common words in lower case (cave, amo), so such a query is not looked up in
/// them. Names they quote with a capital, which the case-sensitive sense match passes over, so an
/// English word that is only spelled like a name's form still is: scythe (Scythes), zone (Zone).
fn has_common_word(matches: &[WordSuggestion]) -> bool {
    matches.iter().any(|item| !item.key.starts_with(|c: char| c.is_ascii_uppercase()))
}

/// Whether an English search may also read the Lewis & Short senses, which quote Latin. Not for a
/// query that is a headword, a form in the word pages' grids, or an imperative (cave, amo). Beans
/// (from beo) and humans (from humo) are Latin only as a participle, so there a curated gloss that
/// holds the word decides that it is English; amandi has none.
fn lexicon_for(form: &str, form_matches: &[WordSuggestion]) -> Lexicon {
    if !has_common_word(form_matches) {
        return Lexicon::On;
    }
    let latin = !entries_with_form(form).is_empty()
        || !entries_with_imperative(form).is_empty()
        || ij_key_variants(form).iter().any(|variant| !by_lemma(variant).is_empty());
    if latin { Lexicon::Off } else { Lexicon::WithCurated }
}

pub fn search_forms(raw_query: &str, options: &SearchFormsOptions) -> SuggestionList {
    let letterform = options.letterform;
    let form = normalize_search(raw_query);
    let mut english_options = EnglishGlossSearch {
        letterform,
        context_latin: options.context_latin,
        parts_of_speech: options.parts_of_speech,
        ..Default::default()
    };

    if options.mode == SearchMode::English {
        if !form.is_empty() {
            english_options.lexicon = lexicon_for(&form, &find_inflected_form_matches(&form, letterform, None));
        }
        let result = search_english_glosses(raw_query, &english_options);
        if result.stopword {
            return SuggestionList::new(english_phrase(raw_query).to_lowercase(), Vec::new());
        }
        let query = if form.is_empty() { strip_spaces(&english_phrase(raw_query).to_lowercase()) } else { form };
        return SuggestionList::new(query, result.matches);
    }

    if form.is_empty() {
        return SuggestionList::new("", Vec::new());
    }

    let form_matches = find_inflected_form_matches(&form, letterform, options.parts_of_speech);
    english_options.lexicon = lexicon_for(&form, &form_matches);
    let latin_headword = form_matches.iter().any(|item| lemma_from_key(&item.key) == form);
    let phrase = english_phrase(raw_query);
    let with_english = options.mode != SearchMode::Latin && !phrase.is_empty();

    // An English word that in Latin is only a name (scythe: Scythes, a Scythian; zone: Zone, a town)
    // is searched in full, and the names follow what it means. They keep a place in a full list.
    // A name's own headword (cilicia, triarius) takes more to be read as English than a form of it.
    if with_english && !form_matches.is_empty() && !has_common_word(&form_matches) {
        let english = search_english_glosses(raw_query, &english_options);
        let needed = if latin_headword { 2 } else { 1 };
        if english.english_evidence >= needed && !english.stopword && !english.matches.is_empty() {
            let room = SUGGESTION_LIMIT.saturating_sub(form_matches.len());
            let mut matches: Vec<WordSuggestion> = english
                .matches
                .into_iter()
                .filter(|item| !form_matches.iter().any(|name| name.key == item.key))
                .take(room)
                .collect();
            matches.extend(form_matches);
            return SuggestionList::new(form, matches);
        }
    }

    // A query that is itself a Latin headword (malum) keeps only English hits in an entry's
    // rank-1 gloss. Lower-ranked definitions quote Latin ("malum immedicabile cancer" under
    // cancer) and hold incidental words, so a match there is noise beside the Latin entries.
    if latin_headword {
        english_options.max_tier = GLOSS_TIER_BOUNDARY_RANK1;
    }
    let english = with_english.then(|| search_english_glosses(raw_query, &english_options));
    let prefer_english = english.as_ref().and_then(|e| e.best_tier).is_some_and(|tier| tier <= GLOSS_TIER_LEADING);

    let mut found = Ranked::default();
    for item in form_matches {
        if prefer_english && lemma_from_key(&item.key) != form {
            continue;
        }
        found.set(FORM_RANK, item);
    }

    if let Some(english) = english.filter(|e| !e.stopword) {
        let mut gloss_rank = if prefer_english { FORM_RANK } else { 10 };
        for item in english.matches {
            if found.get(&item.key).is_some_and(|rank| rank <= gloss_rank) {
                // It keeps its place in the English order, so Hercules stays above "daughter of a Hercules".
                gloss_rank += 1;
                continue;
            }
            found.set(gloss_rank, item);
            gloss_rank += 1;
        }
    }

    let matches = found.sorted().into_iter().map(|(_, item)| item).take(SUGGESTION_LIMIT).collect();
    SuggestionList::new(form, matches)
}

#[cfg(test)]
mod tests {
    use super::*;

    // Checks that the search mode is parsed with whitespace and case ignored, that both means dictionary, and that unknown or missing values give none.
    // Old links send both, and the Rust service must read modes the same way as the TypeScript one.
    #[test]
    fn search_modes() {
        assert_eq!(parse_search_mode(Some(" English ")), Some(SearchMode::English));
        assert_eq!(parse_search_mode(Some("both")), Some(SearchMode::Dictionary));
        assert_eq!(parse_search_mode(Some("x")), None);
        assert_eq!(parse_search_mode(None), None);
    }

    // Checks that a Latin headword query skips English hits below an entry's rank-1 gloss, as search.ts does.
    // cancer was listed for malum because a lower-ranked definition quotes "malum immedicabile cancer".
    #[test]
    fn latin_headword_skips_quoted_latin() {
        let search = |q: &str, mode: SearchMode| {
            let options = SearchFormsOptions { letterform: Letterform::I, mode, context_latin: None, parts_of_speech: None };
            search_forms(q, &options).matches.into_iter().map(|m| m.key).collect::<Vec<_>>()
        };
        let malum = search("malum", SearchMode::Dictionary);
        assert!(malum.contains(&"malum1".to_string()) && malum.contains(&"malus2".to_string()));
        assert!(!malum.contains(&"cancer1".to_string()));
        assert_eq!(search("puella", SearchMode::Dictionary), vec!["puella".to_string()]);
        // A lower-ranked English definition is still found (cancer1 rank 5, "in medicine a spreading eating ulcer").
        assert!(search("eating ulcer", SearchMode::English).contains(&"cancer1".to_string()));
        // Its Latin quotation (malum immedicabile cancer) is now a usage example, which English search does not read (db-fix 0055).
        assert!(!search("malum", SearchMode::English).contains(&"cancer1".to_string()));
    }
}
