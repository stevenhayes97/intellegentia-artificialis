//! Port of `english-gloss.ts`: Latin entries whose curated English definitions match the query.

use std::cmp::Ordering;
use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

use regex::Regex;
use unicode_normalization::UnicodeNormalization;

use super::db::with_db;
use super::gloss_loader::apply_primary_glosses;
use super::latin::{Letterform, fold_latin, lemma_from_key};
use super::part_of_speech::{PartOfSpeechFilter, PartOfSpeech, part_of_speech_filter_group};
use super::suggest::{MATCH_COLUMNS, MatchRow, SUGGESTION_LIMIT, WordSuggestion, escape_like};
use crate::js;

const ENGLISH_STOPWORDS: &[&str] = &[
    "a", "an", "and", "as", "at", "be", "but", "by", "for", "from", "he", "her", "him", "his", "i", "if", "in", "into",
    "is", "it", "its", "me", "my", "no", "not", "of", "on", "or", "she", "so", "than", "that", "the", "their", "them",
    "then", "there", "they", "this", "to", "too", "us", "was", "we", "were", "what", "when", "who", "with", "you", "your",
];

/// Lower is better.
pub const GLOSS_TIER_EXACT: u8 = 0;
pub const GLOSS_TIER_LEADING: u8 = 1;
pub const GLOSS_TIER_BOUNDARY_RANK1: u8 = 2;
pub const GLOSS_TIER_BOUNDARY_LOWER: u8 = 3;
pub const GLOSS_TIER_SUBSTRING: u8 = 4;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct GlossMatchScore {
    pub tier: u8,
    pub definition_rank: i64,
    pub lemma_length: usize,
    pub in_context: bool,
}

const CANDIDATE_LIMIT: usize = 200;

/// JavaScript `length` (UTF-16 code units), for the length thresholds below.
fn js_length(value: &str) -> usize {
    value.encode_utf16().count()
}

/// JavaScript `/\s+/g`: the whitespace `String.prototype.trim` removes.
static SPACES: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"[\t\n\x0B\x0C\r \x{A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]+")
        .unwrap()
});

fn like_contains(phrase: &str) -> String {
    format!("%{}%", escape_like(phrase))
}

fn normalize_english_phrase(raw: &str) -> String {
    SPACES.replace_all(js::trim(raw), " ").to_lowercase()
}

/// Keep spaces so multi-word English ("young girl") can match inside a definition.
pub fn english_phrase(raw: &str) -> String {
    SPACES.replace_all(js::trim(raw), " ").into_owned()
}

/// `value.replace(/\s+/g, "")`.
pub fn strip_spaces(value: &str) -> String {
    SPACES.replace_all(value, "").into_owned()
}

pub fn is_english_stopword(phrase: &str) -> bool {
    let normalized = normalize_english_phrase(phrase);
    if normalized.is_empty() || normalized.contains(' ') {
        return false;
    }
    ENGLISH_STOPWORDS.contains(&normalized.as_str())
}

fn ends_with_doubled_letter(word: &str) -> bool {
    let mut last = word.chars().rev();
    matches!((last.next(), last.next()), (Some(a), Some(b)) if a == b)
}

/// Simple learner English variants (stem) with guards for very short tokens.
pub fn english_query_variants(raw: &str) -> Vec<String> {
    let phrase = normalize_english_phrase(raw);
    if phrase.is_empty() {
        return Vec::new();
    }

    let mut variants: Vec<String> = vec![phrase.clone()];
    if phrase.contains(' ') {
        return variants;
    }
    let mut add = |variant: String| {
        if !variants.contains(&variant) {
            variants.push(variant);
        }
    };

    let length = js_length(&phrase);
    if length >= 5 && phrase.ends_with("ing") && length > 5 {
        let stem = js::slice_to(&phrase, -3);
        // A doubled final consonant is undone: running → run (and runn), but singing → sing only.
        if ends_with_doubled_letter(&stem) {
            add(js::slice_to(&stem, -1));
        }
        add(stem);
    }
    if length >= 4 && phrase.ends_with("ied") {
        add(format!("{}y", js::slice_to(&phrase, -3)));
    }
    if length >= 4 && phrase.ends_with("ed") {
        let base = js::slice_to(&phrase, -2);
        add(base.clone());
        // stopped → stop (and stopp), but walked → walk only.
        if js_length(&base) >= 4 && ends_with_doubled_letter(&base) {
            add(js::slice_to(&base, -1));
        }
    }
    if length >= 4 && phrase.ends_with("es") {
        add(js::slice_to(&phrase, -2));
        add(js::slice_to(&phrase, -1));
    }
    if length >= 3 && phrase.ends_with('s') && !phrase.ends_with("ss") {
        add(js::slice_to(&phrase, -1));
    }
    variants
}

fn fold_english(value: &str) -> String {
    value.nfkd().filter(|&c| !js::is_mark(c)).collect::<String>().to_lowercase()
}

fn leading_sense(definition: &str) -> String {
    let head = definition.split([',', ';']).next().unwrap_or("");
    fold_english(js::trim(head))
}

fn gloss_segments(definition: &str) -> impl Iterator<Item = &str> {
    definition.split([',', ';']).map(js::trim).filter(|part| !part.is_empty())
}

/// The phrase as a whole word or words: not preceded or followed by a letter, case ignored.
fn phrase_word_boundary_regex(phrase: &str) -> Regex {
    let spaced = SPACES.replace_all(&regex::escape(phrase), r"\s+").into_owned();
    Regex::new(&format!(r"(?i)(?:^|[^\p{{L}}]){spaced}(?:[^\p{{L}}]|$)")).expect("phrase boundary pattern")
}

/// Folded query variants with their word-boundary patterns, compiled once per search.
pub struct QueryVariants {
    folded: Vec<String>,
    boundaries: Vec<Regex>,
    multi_word: bool,
}

impl QueryVariants {
    pub fn new(variants: &[String]) -> Self {
        let mut folded: Vec<String> = Vec::new();
        for variant in variants {
            let f = fold_english(variant);
            if !folded.contains(&f) {
                folded.push(f);
            }
        }
        let boundaries = folded.iter().map(|v| phrase_word_boundary_regex(v)).collect();
        let multi_word = folded.iter().any(|v| v.contains(' '));
        QueryVariants { folded, boundaries, multi_word }
    }
}

pub fn score_english_definition(variants: &QueryVariants, definition_rank: i64, definition: &str) -> Option<GlossMatchScore> {
    let folded_def = fold_english(definition);
    let rank1 = definition_rank == 1;

    // Every candidate differs only in tier, so the best is the lowest tier considered.
    let mut best: Option<u8> = None;
    fn consider(best: &mut Option<u8>, tier: u8) {
        if best.is_none_or(|b| tier < b) {
            *best = Some(tier);
        }
    }

    if rank1 {
        if variants.folded.contains(&folded_def) {
            consider(&mut best, GLOSS_TIER_EXACT);
        }
        let lead = leading_sense(definition);
        if variants.folded.contains(&lead) {
            consider(&mut best, GLOSS_TIER_LEADING);
        }
    }

    let boundary_tier = if rank1 { GLOSS_TIER_BOUNDARY_RANK1 } else { GLOSS_TIER_BOUNDARY_LOWER };
    for boundary in &variants.boundaries {
        let hit = if variants.multi_word {
            boundary.is_match(definition)
        } else {
            gloss_segments(definition).any(|segment| boundary.is_match(segment))
        };
        if hit {
            consider(&mut best, boundary_tier);
        }
    }

    if best.is_none() {
        for variant in &variants.folded {
            if js_length(variant) >= 3 && folded_def.contains(variant.as_str()) {
                consider(&mut best, GLOSS_TIER_SUBSTRING);
            }
        }
    }

    best.map(|tier| GlossMatchScore { tier, definition_rank, lemma_length: 0, in_context: false })
}

pub fn compare_gloss_scores(left: &GlossMatchScore, right: &GlossMatchScore) -> Ordering {
    left.tier
        .cmp(&right.tier)
        .then_with(|| right.in_context.cmp(&left.in_context))
        .then_with(|| left.definition_rank.cmp(&right.definition_rank))
        .then_with(|| left.lemma_length.cmp(&right.lemma_length))
}

/// Folded lemmas of the words in a Latin reference sentence.
pub fn latin_context_lemmas(reference_latin: Option<&str>) -> HashSet<String> {
    static LETTERS: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\p{L}+").unwrap());
    let mut lemmas = HashSet::new();
    let Some(text) = reference_latin.filter(|t| !js::trim(t).is_empty()) else {
        return lemmas;
    };
    for token in LETTERS.find_iter(text) {
        lemmas.insert(fold_latin(token.as_str()).trim_end_matches(|c: char| c.is_ascii_digit()).to_string());
    }
    lemmas
}

struct GlossCandidateRow {
    entry: MatchRow,
    def_rank: i64,
    definition: String,
}

fn query_candidates(where_clause: &str, params: &[String]) -> Vec<GlossCandidateRow> {
    let sql = format!(
        "SELECT {MATCH_COLUMNS}, d.rank AS def_rank, d.definition \
         FROM curated_definitions d \
         JOIN entries e ON e.entry_key = d.entry_key \
         LEFT JOIN curated_definitions g ON g.entry_key = e.entry_key AND g.rank = 1 \
         WHERE {where_clause}"
    );
    with_db(|db| {
        db.prepare_cached(&sql)
            .and_then(|mut s| {
                s.query_map(rusqlite::params_from_iter(params.iter()), |row| {
                    Ok(GlossCandidateRow { entry: MatchRow::from_row(row)?, def_rank: row.get(7)?, definition: row.get(8)? })
                })?
                .collect()
            })
            .expect("gloss candidates query")
    })
}

/// High-quality gloss hits first: exact rank-1 and leading-sense equals are not crowded out
/// by arbitrary LIKE '%eat%' rows under LIMIT. One row per entry and rank, in first-seen order.
fn fetch_gloss_candidates(phrases: &[String]) -> Vec<GlossCandidateRow> {
    let mut folded: Vec<String> = Vec::new();
    for phrase in phrases {
        let f = fold_english(phrase);
        if !f.is_empty() && !folded.contains(&f) {
            folded.push(f);
        }
    }
    if folded.is_empty() {
        return Vec::new();
    }

    let mut rows: Vec<GlossCandidateRow> = Vec::new();
    let mut seen: HashSet<(String, i64)> = HashSet::new();
    let mut merge = |found: Vec<GlossCandidateRow>, rows: &mut Vec<GlossCandidateRow>| {
        for row in found {
            if seen.insert((row.entry.entry_key.clone(), row.def_rank)) {
                rows.push(row);
            }
        }
    };

    let placeholders = vec!["?"; folded.len()].join(", ");
    merge(query_candidates(&format!("d.rank = 1 AND LOWER(TRIM(d.definition)) IN ({placeholders})"), &folded), &mut rows);
    merge(
        query_candidates(
            &format!(
                "d.rank = 1 AND LOWER(TRIM( \
                   CASE \
                     WHEN INSTR(d.definition, ',') > 0 THEN SUBSTR(d.definition, 1, INSTR(d.definition, ',') - 1) \
                     WHEN INSTR(d.definition, ';') > 0 THEN SUBSTR(d.definition, 1, INSTR(d.definition, ';') - 1) \
                     ELSE d.definition \
                   END \
                 )) IN ({placeholders})"
            ),
            &folded,
        ),
        &mut rows,
    );

    let remaining = CANDIDATE_LIMIT.saturating_sub(rows.len());
    if remaining > 0 {
        let mut patterns: Vec<String> = Vec::new();
        for phrase in phrases {
            let pattern = like_contains(phrase);
            if !patterns.contains(&pattern) {
                patterns.push(pattern);
            }
        }
        if !patterns.is_empty() {
            let where_parts = vec!["UPPER(d.definition) LIKE UPPER(?) ESCAPE '\\'"; patterns.len()].join(" OR ");
            merge(query_candidates(&format!("{where_parts} LIMIT {remaining}"), &patterns), &mut rows);
        }
    }
    rows
}

/// TypeScript `compareKeys`: case-insensitive, then by code unit. Entry keys are ASCII, where
/// `localeCompare` on the lower-cased keys is plain code-point order.
pub fn compare_keys(left: &str, right: &str) -> Ordering {
    left.to_lowercase().cmp(&right.to_lowercase()).then_with(|| left.cmp(right))
}

pub struct EnglishGlossSearch<'a> {
    pub letterform: Letterform,
    /// Boost entries whose lemma appears in the Latin reference sentence.
    pub context_latin: Option<&'a str>,
    pub limit: usize,
    /// Keep only entries in these part-of-speech groups (all when None or empty).
    pub parts_of_speech: Option<&'a [PartOfSpeechFilter]>,
}

impl Default for EnglishGlossSearch<'_> {
    fn default() -> Self {
        EnglishGlossSearch { letterform: Letterform::I, context_latin: None, limit: SUGGESTION_LIMIT, parts_of_speech: None }
    }
}

pub struct EnglishGlossSearchResult {
    pub phrase: String,
    pub stopword: bool,
    /// Lowest (best) gloss tier among returned matches; None when there are no matches.
    pub best_tier: Option<u8>,
    pub matches: Vec<WordSuggestion>,
}

pub fn search_english_glosses(raw_query: &str, options: &EnglishGlossSearch) -> EnglishGlossSearchResult {
    let phrase = english_phrase(raw_query);
    if phrase.is_empty() {
        return EnglishGlossSearchResult { phrase, stopword: false, best_tier: None, matches: Vec::new() };
    }
    if is_english_stopword(&phrase) {
        return EnglishGlossSearchResult { phrase, stopword: true, best_tier: None, matches: Vec::new() };
    }

    let variants = english_query_variants(&phrase);
    let compiled = QueryVariants::new(&variants);
    let parts_of_speech = options.parts_of_speech.filter(|p| !p.is_empty());
    let rows: Vec<GlossCandidateRow> = fetch_gloss_candidates(&variants)
        .into_iter()
        .filter(|row| {
            parts_of_speech.is_none_or(|filters| {
                let label = row.entry.part_of_speech_label().and_then(PartOfSpeech::parse);
                filters.contains(&part_of_speech_filter_group(label))
            })
        })
        .collect();
    let context_lemmas = latin_context_lemmas(options.context_latin);

    // Best score per entry; on a tie the first row seen stays.
    let mut best: Vec<(GlossMatchScore, &GlossCandidateRow)> = Vec::new();
    let mut by_key: HashMap<&str, usize> = HashMap::new();
    for row in &rows {
        let Some(mut score) = score_english_definition(&compiled, row.def_rank, &row.definition) else {
            continue;
        };
        let lemma = lemma_from_key(&row.entry.entry_key);
        score.lemma_length = js_length(&lemma);
        score.in_context = context_lemmas.contains(&lemma);

        match by_key.get(row.entry.entry_key.as_str()) {
            Some(&at) => {
                if compare_gloss_scores(&score, &best[at].0) == Ordering::Less {
                    best[at] = (score, row);
                }
            }
            None => {
                by_key.insert(&row.entry.entry_key, best.len());
                best.push((score, row));
            }
        }
    }

    best.sort_by(|left, right| {
        compare_gloss_scores(&left.0, &right.0).then_with(|| compare_keys(&left.1.entry.entry_key, &right.1.entry.entry_key))
    });
    best.truncate(options.limit);
    let best_tier = best.iter().map(|(score, _)| score.tier).min();
    let matches = apply_primary_glosses(best.iter().map(|(_, row)| row.entry.to_match(options.letterform)).collect());

    EnglishGlossSearchResult { phrase, stopword: false, best_tier, matches }
}

#[cfg(test)]
mod tests {
    use super::*;

    // Checks that English query variants match the TypeScript version exactly, in order (running, carried, stopped, singing, walked, glasses, a multi-word phrase), and that stopwords are detected only for single words.
    // The order and set of variants decide search ranking, so any difference would reorder results between the two services.
    #[test]
    fn variants_like_typescript() {
        assert_eq!(english_query_variants("Running"), vec!["running", "run", "runn"]);
        assert_eq!(english_query_variants("carried"), vec!["carried", "carry", "carri"]);
        assert_eq!(english_query_variants("stopped"), vec!["stopped", "stopp", "stop"]);
        assert_eq!(english_query_variants("singing"), vec!["singing", "sing"]);
        assert_eq!(english_query_variants("walked"), vec!["walked", "walk"]);
        assert_eq!(english_query_variants("glasses"), vec!["glasses", "glass", "glasse"]);
        assert_eq!(english_query_variants("  young   girl "), vec!["young girl"]);
        assert!(is_english_stopword(" The "));
        assert!(!is_english_stopword("the end"));
    }

    // Checks that definitions are scored into the right tiers: exact, leading, word match at rank 1, word match lower down, and substring, with no score for a non-match.
    // These tiers order English search results, and they must match the TypeScript scoring.
    #[test]
    fn scores_tiers() {
        let variants = QueryVariants::new(&english_query_variants("girl"));
        assert_eq!(score_english_definition(&variants, 1, "girl").unwrap().tier, GLOSS_TIER_EXACT);
        assert_eq!(score_english_definition(&variants, 1, "girl, maiden").unwrap().tier, GLOSS_TIER_LEADING);
        assert_eq!(score_english_definition(&variants, 1, "a young girl").unwrap().tier, GLOSS_TIER_BOUNDARY_RANK1);
        assert_eq!(score_english_definition(&variants, 2, "a little girl").unwrap().tier, GLOSS_TIER_BOUNDARY_LOWER);
        assert_eq!(score_english_definition(&variants, 2, "girlhood").unwrap().tier, GLOSS_TIER_SUBSTRING);
        assert!(score_english_definition(&variants, 1, "boy").is_none());
    }
}
