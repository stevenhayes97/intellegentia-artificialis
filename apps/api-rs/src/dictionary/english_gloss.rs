//! Port of `english-gloss.ts`: Latin entries whose curated English definitions match the query,
//! then, to fill the list, entries whose Lewis & Short senses open with it.

use std::cmp::Ordering;
use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

use regex::Regex;
use rusqlite::OptionalExtension;
use unicode_normalization::UnicodeNormalization;

use super::db::with_db;
use super::form_index::entries_with_form;
use super::gloss_loader::apply_primary_glosses;
use super::latin::{Letterform, fold_latin, lemma_from_key};
use super::part_of_speech::{PartOfSpeechFilter, part_of_speech_filter_groups};
use super::suggest::{MATCH_COLUMNS, MatchRow, SUGGESTION_LIMIT, WordSuggestion, escape_like};
use crate::js;

/// English function words ("that", "and", "you") appear inside thousands of definitions, so a
/// gloss search for them is noise. `english-function-words.json` (shared with the TypeScript API)
/// lists, for each one, the Latin entries it stands for, most common sense first ("that" → ille,
/// is, iste, qui, ut, quod). An empty list means Latin has no word for it ("the", "of"): those are
/// the stopwords.
static ENGLISH_FUNCTION_WORDS: LazyLock<HashMap<String, Vec<String>>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../api/src/dictionary/english-function-words.json"))
        .expect("english-function-words.json")
});

/// Lower is better.
pub const GLOSS_TIER_EXACT: u8 = 0;
pub const GLOSS_TIER_LEADING: u8 = 1;
pub const GLOSS_TIER_BOUNDARY_RANK1: u8 = 2;
pub const GLOSS_TIER_BOUNDARY_LOWER: u8 = 3;
pub const GLOSS_TIER_SUBSTRING: u8 = 4;
/// The word in the opening of a Lewis & Short sense, for entries whose curated glosses miss it
/// (tracto: curated "handle", L&S "To touch, take in hand, handle, manage, wield"). Last, and only
/// to fill the list when the curated glosses find fewer than its limit.
pub const GLOSS_TIER_LEXICON: u8 = 5;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct GlossMatchScore {
    pub tier: u8,
    pub definition_rank: i64,
    pub lemma_length: usize,
    pub in_context: bool,
}

/// Cap on substring candidates; high enough that common words like "over" are not cut off arbitrarily.
const CANDIDATE_LIMIT: usize = 5000;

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

/// Latin entry keys for a one-word English function word, or None when the query is not one.
pub fn english_function_word_keys(phrase: &str) -> Option<&'static [String]> {
    let normalized = normalize_english_phrase(phrase);
    if normalized.is_empty() || normalized.contains(' ') {
        return None;
    }
    ENGLISH_FUNCTION_WORDS.get(&normalized).map(Vec::as_slice)
}

/// An English word with no Latin counterpart ("the", "a", "of").
pub fn is_english_stopword(phrase: &str) -> bool {
    english_function_word_keys(phrase).is_some_and(<[String]>::is_empty)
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

/// The phrase as a whole word or words, letter case kept.
fn case_sensitive_boundary_regex(phrase: &str) -> Regex {
    let spaced = SPACES.replace_all(&regex::escape(phrase), r"\s+").into_owned();
    Regex::new(&format!(r"(?:^|[^\p{{L}}]){spaced}(?:[^\p{{L}}]|$)")).expect("phrase boundary pattern")
}

/// Folded query variants with their word-boundary patterns, compiled once per search.
pub struct QueryVariants {
    folded: Vec<String>,
    boundaries: Vec<Regex>,
    /// The same patterns with letter case kept, for Lewis & Short senses.
    case_sensitive: Vec<Regex>,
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
        let case_sensitive = folded.iter().map(|v| case_sensitive_boundary_regex(v)).collect();
        let multi_word = folded.iter().any(|v| v.contains(' '));
        QueryVariants { folded, boundaries, case_sensitive, multi_word }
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

/// "A sword." → "sword", "To wield or handle a lance" → "wield or handle a lance".
fn leading_lexicon_sense(head: &str) -> String {
    static ARTICLE: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"^(?:a|an|the|to)[\t\n\x0B\x0C\r \x{A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]+")
            .unwrap()
    });
    static TRAILING: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"[.\t\n\x0B\x0C\r \x{A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]+$")
            .unwrap()
    });
    let lead = leading_sense(head);
    let lead = ARTICLE.replace(&lead, "");
    TRAILING.replace(&lead, "").into_owned()
}

/// Score the opening of a Lewis & Short sense (its text before the first colon, where the
/// citations begin): None unless a variant is a whole word or phrase there. Case counts after the
/// first letter, so "cat" does not find the abbreviation "Cat." (Catullus) or "cave" the Latin
/// "CAVE CANEM". definition_rank orders the tier: a sense that opens with the word ("A sword")
/// first, then entries with a curated gloss (the words learners meet), then senses nearer the top.
pub fn score_lexicon_sense(variants: &QueryVariants, raw_head: &str, depth: i64, glossed: bool) -> Option<GlossMatchScore> {
    let mut chars = raw_head.chars();
    let head: String = match chars.next() {
        Some(first) => first.to_lowercase().chain(chars).collect(),
        None => String::new(),
    };
    let hit = variants.case_sensitive.iter().any(|boundary| {
        if variants.multi_word {
            boundary.is_match(&head)
        } else {
            gloss_segments(&head).any(|segment| boundary.is_match(segment))
        }
    });
    if !hit {
        return None;
    }
    let leading = variants.folded.contains(&leading_lexicon_sense(&head));
    Some(GlossMatchScore {
        tier: GLOSS_TIER_LEXICON,
        definition_rank: if leading { 0 } else { 1000 } + if glossed { 0 } else { 100 } + depth,
        lemma_length: 0,
        in_context: false,
    })
}

/// Names rank after every common-word sense in the lexicon tier (whose ranks stay under 2000).
const NAME_SENSE_RANK: i64 = 10_000;

/// A name's entry key is capitalized (Proserpina, Athenae); a common word's is not.
pub fn is_name_key(entry_key: &str) -> bool {
    entry_key.starts_with(|c: char| c.is_ascii_uppercase())
}

/// Score the opening of a name's Lewis & Short sense: None unless its first phrase, past an
/// article, is the English name the query asks for ("Proserpine, daughter of Ceres" under
/// Proserpina, "The Rhine" under Rhenus). Only that phrase counts, so "put to death" does not list
/// everyone L&S says was executed, nor "Jupiter" all of his children. It must start with a capital
/// ("A nymph" is a description) and not end in a period ("Poet.", "Transf." are abbreviations).
/// Among senses at one depth, the Latin name spelled most like the English comes first
/// (Proserpine: Proserpina, then Persephone and Libera).
pub fn score_name_sense(variants: &QueryVariants, entry_key: &str, raw_head: &str, depth: i64) -> Option<GlossMatchScore> {
    static ARTICLE: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"(?i)^(?:a|an|the)[\t\n\x0B\x0C\r \x{A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]+")
            .unwrap()
    });
    let first = raw_head.split([',', ';']).next().unwrap_or("");
    let lead = ARTICLE.replace(js::trim(first), "");
    if !lead.starts_with(char::is_uppercase) || lead.ends_with('.') {
        return None;
    }
    let name = fold_english(&lead);
    if !variants.folded.contains(&name) {
        return None;
    }
    let lemma = lemma_from_key(entry_key).to_lowercase();
    let shared = name.chars().zip(lemma.chars()).take(99).take_while(|(n, l)| n == l).count() as i64;
    Some(GlossMatchScore {
        tier: GLOSS_TIER_LEXICON,
        definition_rank: NAME_SENSE_RANK + depth * 100 + (99 - shared),
        lemma_length: 0,
        in_context: false,
    })
}

/// True when any of the entry's filter groups is selected (partOfSpeechFilterGroups in TS).
fn in_filter_groups(row: &MatchRow, filters: &[PartOfSpeechFilter]) -> bool {
    part_of_speech_filter_groups(&row.entry_key, row.part_of_speech.as_deref(), row.main_notes.as_deref())
        .iter()
        .any(|group| filters.contains(group))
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

/// Entry keys the Latin sentence uses: by an inflected form (illa → ille, quae → qui).
fn context_entry_keys(reference_latin: Option<&str>) -> HashSet<&'static str> {
    static LETTERS: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\p{L}+").unwrap());
    let mut keys = HashSet::new();
    for token in reference_latin.map(|text| LETTERS.find_iter(text)).into_iter().flatten() {
        keys.extend(entries_with_form(token.as_str()).iter().map(String::as_str));
    }
    keys
}

fn function_word_entry(key: &str) -> Option<MatchRow> {
    let sql = format!(
        "SELECT {MATCH_COLUMNS} FROM entries e \
         LEFT JOIN curated_definitions g ON g.entry_key = e.entry_key AND g.rank = 1 \
         WHERE e.entry_key = ?"
    );
    with_db(|db| {
        db.prepare_cached(&sql)
            .and_then(|mut s| s.query_row([key], MatchRow::from_row).optional())
            .expect("function word entry query")
    })
}

/// The listed entries for an English function word, in the file's order, except that the ones the
/// Latin context sentence uses come first ("that" in "puella quae cantat" puts qui first).
fn function_word_matches(
    keys: &[String],
    context_latin: Option<&str>,
    parts_of_speech: Option<&[PartOfSpeechFilter]>,
    letterform: Letterform,
) -> Vec<WordSuggestion> {
    let context_lemmas = latin_context_lemmas(context_latin);
    let context_keys = context_entry_keys(context_latin);
    let in_context = |key: &str| context_keys.contains(key) || context_lemmas.contains(&lemma_from_key(key));
    let rows: Vec<MatchRow> = keys
        .iter()
        .filter_map(|key| function_word_entry(key))
        .filter(|row| {
            parts_of_speech.is_none_or(|filters| {
                in_filter_groups(row, filters)
            })
        })
        .collect();
    let (first, rest): (Vec<&MatchRow>, Vec<&MatchRow>) = rows.iter().partition(|row| in_context(&row.entry_key));
    apply_primary_glosses(first.into_iter().chain(rest).map(|row| row.to_match(letterform)).collect())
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

/// The opening of a Lewis & Short sense: its text before the first colon, where citations begin.
const SENSE_HEAD: &str = "SUBSTR(s.sense_text, 1, INSTR(s.sense_text || ':', ':') - 1)";

struct LexiconCandidateRow {
    entry: MatchRow,
    depth: i64,
    head: String,
}

/// "rhine" → the openings "rhine…", "the rhine…", and the same after "a" and "an".
fn name_prefix_patterns(phrases: &[String]) -> Vec<String> {
    let mut patterns: Vec<String> = Vec::new();
    for phrase in phrases {
        for article in ["", "a ", "an ", "the "] {
            let pattern = format!("{article}{}%", escape_like(phrase));
            if !patterns.contains(&pattern) {
                patterns.push(pattern);
            }
        }
    }
    patterns
}

/// Senses whose opening contains a variant, and senses of names (capitalized keys) whose opening
/// starts with one: score_name_sense keeps only those that open with the name itself. Every prefix
/// pattern implies a contains pattern, so the prefixes are only tested on names that already match.
/// Skips entries marked as false readings. Run only when the curated glosses come up short, since
/// it scans every sense.
fn fetch_lexicon_candidates(phrases: &[String]) -> Vec<LexiconCandidateRow> {
    let mut patterns: Vec<String> = Vec::new();
    for phrase in phrases {
        let pattern = like_contains(phrase);
        if !patterns.contains(&pattern) {
            patterns.push(pattern);
        }
    }
    if patterns.is_empty() {
        return Vec::new();
    }
    let prefixes = name_prefix_patterns(phrases);
    let like = |count: usize| vec![format!("UPPER({SENSE_HEAD}) LIKE UPPER(?) ESCAPE '\\'"); count].join(" OR ");
    let (contains, starts) = (like(patterns.len()), like(prefixes.len()));
    let sql = format!(
        "SELECT {MATCH_COLUMNS}, s.depth, {SENSE_HEAD} AS head \
         FROM senses s \
         JOIN entries e ON e.entry_key = s.entry_key \
         LEFT JOIN curated_definitions g ON g.entry_key = e.entry_key AND g.rank = 1 \
         WHERE ({contains}) \
           AND (UNICODE(e.entry_key) NOT BETWEEN 65 AND 90 OR ({starts})) \
           AND NOT EXISTS ( \
             SELECT 1 FROM entry_references r WHERE r.entry_key = s.entry_key AND r.relation = 'spurious' \
           ) \
         ORDER BY s.sense_id \
         LIMIT {CANDIDATE_LIMIT}"
    );
    with_db(|db| {
        db.prepare_cached(&sql)
            .and_then(|mut s| {
                s.query_map(rusqlite::params_from_iter(patterns.iter().chain(prefixes.iter())), |row| {
                    Ok(LexiconCandidateRow { entry: MatchRow::from_row(row)?, depth: row.get(7)?, head: row.get(8)? })
                })?
                .collect()
            })
            .expect("lexicon candidates query")
    })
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
    /// Drop entries whose best match is a worse (higher) tier than this.
    pub max_tier: u8,
    /// Also search the opening of each Lewis & Short sense when the curated glosses find fewer than
    /// `limit` entries. Off for a query that is a Latin word (cave, amo): the senses quote Latin, so
    /// it would find that word in the quotations.
    pub lexicon: bool,
}

impl Default for EnglishGlossSearch<'_> {
    fn default() -> Self {
        EnglishGlossSearch {
            letterform: Letterform::I,
            context_latin: None,
            limit: SUGGESTION_LIMIT,
            parts_of_speech: None,
            max_tier: GLOSS_TIER_LEXICON,
            lexicon: true,
        }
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
    let function_word_keys = english_function_word_keys(&phrase);
    if function_word_keys.is_some_and(<[String]>::is_empty) {
        return EnglishGlossSearchResult { phrase, stopword: true, best_tier: None, matches: Vec::new() };
    }

    let parts_of_speech = options.parts_of_speech.filter(|p| !p.is_empty());
    if let Some(keys) = function_word_keys {
        let mut matches = function_word_matches(keys, options.context_latin, parts_of_speech, options.letterform);
        matches.truncate(options.limit);
        let best_tier = (!matches.is_empty()).then_some(GLOSS_TIER_EXACT);
        return EnglishGlossSearchResult { phrase, stopword: false, best_tier, matches };
    }

    let variants = english_query_variants(&phrase);
    let compiled = QueryVariants::new(&variants);
    let rows: Vec<GlossCandidateRow> = fetch_gloss_candidates(&variants)
        .into_iter()
        .filter(|row| {
            parts_of_speech.is_none_or(|filters| {
                in_filter_groups(&row.entry, filters)
            })
        })
        .collect();
    let context_lemmas = latin_context_lemmas(options.context_latin);

    // Best score per entry; on a tie the first row seen stays.
    let mut best: Vec<(GlossMatchScore, &MatchRow)> = Vec::new();
    let mut by_key: HashMap<&str, usize> = HashMap::new();
    fn keep<'r>(
        best: &mut Vec<(GlossMatchScore, &'r MatchRow)>,
        by_key: &mut HashMap<&'r str, usize>,
        context_lemmas: &HashSet<String>,
        entry: &'r MatchRow,
        mut score: GlossMatchScore,
    ) {
        let lemma = lemma_from_key(&entry.entry_key);
        score.lemma_length = js_length(&lemma);
        score.in_context = context_lemmas.contains(&lemma);
        match by_key.get(entry.entry_key.as_str()) {
            Some(&at) => {
                if compare_gloss_scores(&score, &best[at].0) == Ordering::Less {
                    best[at] = (score, entry);
                }
            }
            None => {
                by_key.insert(&entry.entry_key, best.len());
                best.push((score, entry));
            }
        }
    }
    for row in &rows {
        if let Some(score) = score_english_definition(&compiled, row.def_rank, &row.definition) {
            keep(&mut best, &mut by_key, &context_lemmas, &row.entry, score);
        }
    }

    let curated = best.iter().filter(|(score, _)| score.tier <= options.max_tier).count();
    let lexicon_rows: Vec<LexiconCandidateRow> =
        if options.lexicon && options.max_tier >= GLOSS_TIER_LEXICON && curated < options.limit {
            fetch_lexicon_candidates(&variants)
        } else {
            Vec::new()
        };
    for row in &lexicon_rows {
        let allowed = parts_of_speech.is_none_or(|filters| {
            in_filter_groups(&row.entry, filters)
        });
        if !allowed {
            continue;
        }
        let score = if is_name_key(&row.entry.entry_key) {
            score_name_sense(&compiled, &row.entry.entry_key, &row.head, row.depth)
        } else {
            let glossed = row.entry.gloss.as_deref().is_some_and(|gloss| !js::trim(gloss).is_empty());
            score_lexicon_sense(&compiled, &row.head, row.depth, glossed)
        };
        if let Some(score) = score {
            keep(&mut best, &mut by_key, &context_lemmas, &row.entry, score);
        }
    }

    best.retain(|(score, _)| score.tier <= options.max_tier);
    best.sort_by(|left, right| {
        compare_gloss_scores(&left.0, &right.0).then_with(|| compare_keys(&left.1.entry_key, &right.1.entry_key))
    });
    best.truncate(options.limit);
    let best_tier = best.iter().map(|(score, _)| score.tier).min();
    let matches = apply_primary_glosses(best.iter().map(|(_, entry)| entry.to_match(options.letterform)).collect());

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
        assert!(!is_english_stopword("that"));
    }

    #[test]
    fn function_words_map_to_latin_entries() {
        let keys = |q: &str| {
            let options = EnglishGlossSearch::default();
            search_english_glosses(q, &options).matches.into_iter().map(|m| m.key).collect::<Vec<_>>()
        };
        assert_eq!(keys("that"), vec!["ille", "is", "iste", "qui1", "ut", "quod1"]);
        let context = EnglishGlossSearch { context_latin: Some("Puella quae cantat laeta est."), ..Default::default() };
        assert_eq!(search_english_glosses("That", &context).matches[0].key, "qui1");
        assert!(search_english_glosses("the", &EnglishGlossSearch::default()).stopword);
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

    // Checks that wield finds tracto from its Lewis & Short sense, after every curated match, as in the TypeScript API.
    // tracto's curated glosses ("handle", "manage") never say wield, though the translator uses it for wield.
    #[test]
    fn lexicon_fills_after_curated() {
        let keys: Vec<String> =
            search_english_glosses("wield", &EnglishGlossSearch::default()).matches.into_iter().map(|m| m.key).collect();
        assert_eq!(keys[..4], ["gesto", "quatio", "habeo", "inhabilis"]);
        assert!(keys.contains(&"tracto".to_string()));
        let off = EnglishGlossSearch { lexicon: false, ..Default::default() };
        assert_eq!(search_english_glosses("wield", &off).matches.len(), 4);
    }

    // Checks the Lewis & Short tier's scoring: whole words, case kept after the first letter, a sense that opens with the word first.
    #[test]
    fn scores_lexicon_senses() {
        let sword = QueryVariants::new(&english_query_variants("sword"));
        let opens = score_lexicon_sense(&sword, "A sword, brand.", 0, true).unwrap();
        let mentions = score_lexicon_sense(&sword, "In late Lat., a sword", 0, true).unwrap();
        assert_eq!(opens.tier, GLOSS_TIER_LEXICON);
        assert!(opens.definition_rank < mentions.definition_rank);
        let cat = QueryVariants::new(&english_query_variants("cat"));
        assert!(score_lexicon_sense(&cat, "A kind of plant, Cat. 4, 5", 0, true).is_none());
        let cave = QueryVariants::new(&english_query_variants("cave"));
        assert!(score_lexicon_sense(&cave, "CAVE CANEM, beware of the dog", 2, true).is_none());
    }

    // Checks the name rule: the sense's first phrase, past an article, must be the name, capitalized, and not an abbreviation; the nearest spelling ranks first.
    // Otherwise Jupiter would list his children, nymph every nymph, and poet every sense that opens "Poet.".
    #[test]
    fn scores_name_senses() {
        let proserpine = QueryVariants::new(&english_query_variants("Proserpine"));
        let opens = score_name_sense(&proserpine, "Proserpina", "Proserpine, daughter of Ceres and Jupiter", 0).unwrap();
        let farther = score_name_sense(&proserpine, "Libera", "Proserpine, daughter of Ceres, and sister of Liber", 0).unwrap();
        assert_eq!(opens.tier, GLOSS_TIER_LEXICON);
        assert!(opens.definition_rank < farther.definition_rank);
        let rhine = QueryVariants::new(&english_query_variants("rhine"));
        assert!(score_name_sense(&rhine, "Rhenus", "The Rhine, the river which divided Gaul from Germany", 0).is_some());
        let jupiter = QueryVariants::new(&english_query_variants("jupiter"));
        assert!(score_name_sense(&jupiter, "Aegle", "A nymph, daughter of Jupiter and Neoera", 0).is_none());
        let nymph = QueryVariants::new(&english_query_variants("nymph"));
        assert!(score_name_sense(&nymph, "Aegle", "A nymph, daughter of Jupiter and Neoera", 0).is_none());
        let poet = QueryVariants::new(&english_query_variants("poet"));
        assert!(score_name_sense(&poet, "Achaia", "Poet., opp. to Trojan", 0).is_none());
    }

    // Checks that an English name finds the Latin names whose sense opens with it, nearest spelling first, and that a phrase only mentioned in names' senses lists none.
    #[test]
    fn finds_names_by_english_form() {
        let keys = |query: &str| -> Vec<String> {
            search_english_glosses(query, &EnglishGlossSearch::default()).matches.into_iter().map(|m| m.key).collect()
        };
        assert_eq!(keys("Proserpine"), ["Proserpina", "Persephone", "Libera"]);
        assert_eq!(keys("proserpine"), ["Proserpina", "Persephone", "Libera"]);
        let death = keys("put to death");
        assert!(death.contains(&"neco".to_string()));
        assert!(death.iter().all(|key| !is_name_key(key)), "{death:?}");
    }
}
