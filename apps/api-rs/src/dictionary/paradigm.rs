//! Port of `paradigm.ts`: principal-part headers, declension tables and conjugation tables.

use std::collections::HashMap;
use std::sync::LazyLock;

use regex::Regex;
use serde::Serialize;
use unicode_normalization::UnicodeNormalization;

use super::daily::expand_genitive;
use super::db::with_db;
use super::latin::{fold_latin, lemma_from_key};
use super::noun_stems::vocative_in_i;
use crate::js;
use crate::regex_js::{self, Exec};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum WordClass {
    Noun,
    Verb,
    Adjective,
    Other,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum TableKind {
    Declension,
    Conjugation,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Row {
    pub label: String,
    pub cells: Vec<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Group {
    pub label: String,
    pub span: usize,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Form {
    pub label: String,
    pub value: String,
}

/// Commands, outside the person grid: one row per tense with the second person singular and plural.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct ImperativeTable {
    pub columns: Vec<String>,
    pub rows: Vec<Row>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct ParadigmTable {
    pub kind: TableKind,
    pub columns: Vec<String>,
    pub rows: Vec<Row>,
    /// Header cells spanning the columns after the first, e.g. "Indicative active" over six tenses.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub groups: Option<Vec<Group>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub imperative: Option<ImperativeTable>,
    /// Forms outside the person grid: infinitives, participles.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub forms: Option<Vec<Form>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
}

impl ParadigmTable {
    pub fn declension(columns: &[&str], rows: Vec<Row>, note: Option<String>) -> Self {
        ParadigmTable {
            kind: TableKind::Declension,
            columns: strings(columns),
            rows,
            groups: None,
            imperative: None,
            forms: None,
            note,
        }
    }
}

pub fn strings(items: &[&str]) -> Vec<String> {
    items.iter().map(|s| s.to_string()).collect()
}

pub fn row(label: &str, cells: Vec<String>) -> Row {
    Row { label: label.to_string(), cells }
}

pub fn form(label: &str, value: impl Into<String>) -> Form {
    Form { label: label.to_string(), value: value.into() }
}

pub const IMPERATIVE_COLUMNS: [&str; 3] = ["Tense", "you (sg.)", "you (pl.)"];

/// Present imperative, second person singular and plural: imperative_table("amā", "amāte").
pub fn imperative_table(singular: impl Into<String>, plural: impl Into<String>) -> ImperativeTable {
    ImperativeTable {
        columns: strings(&IMPERATIVE_COLUMNS),
        rows: vec![row("Present", vec![singular.into(), plural.into()])],
    }
}

#[derive(Clone, Debug, PartialEq)]
pub struct VerbHeader {
    pub clause: String,
    pub conjugation: i64,
    pub lemma: String,
    pub present_has_alternate: bool,
    /// Lewis & Short labels the verb `v. n.` right after the conjugation digit.
    pub intransitive: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AdjectivePattern {
    Aum,
    ThreeE,
}

#[derive(Clone, Debug, PartialEq)]
pub struct AdjectiveHeader {
    pub clause: String,
    pub lemma: String,
    pub masculine: String,
    pub pattern: AdjectivePattern,
    /// -er adjectives: whether the e survives in the oblique stem (miser, misera) or drops (pulcher, pulchra).
    pub keeps_e: Option<bool>,
}

pub const CASES: [&str; 6] = ["Nominative", "Genitive", "Dative", "Accusative", "Ablative", "Vocative"];
const PERSONS: [&str; 6] = ["I", "you (sg.)", "he, she, it", "we", "you (pl.)", "they"];

const IRREGULARS: &[&str] = &["sum", "eo", "fero", "volo", "nolo", "malo", "fio"];

macro_rules! re {
    ($name:ident, $pattern:expr) => {
        static $name: LazyLock<Regex> = LazyLock::new(|| Regex::new($pattern).unwrap());
    };
}
macro_rules! fancy {
    ($name:ident, $pattern:expr) => {
        static $name: LazyLock<fancy_regex::Regex> = LazyLock::new(|| regex_js::compile($pattern));
    };
}

re!(LETTERS, r"^[a-z]+$");
// Verbs (and their compounds) whose future participle stands on the present stem.
re!(PRESENT_STEM_FUTURE, r"(?:orior|nascor|fruor|^ruo)$");
re!(V_LABEL_START, r"^v\. (?:a|n|dep|freq|inch|impers)");
// JavaScript's \b is ASCII: a word char on one side only.
re!(VERB_LABEL, r"(?i)(?:^|[^A-Za-z0-9_])v\.\s*(?:a|n|dep|freq|inch|impers)(?:$|[^A-Za-z0-9_])");
re!(P_A_LABEL, r"(?i)^p\.\s*a\.");
re!(PARTICIPLE_LABEL, r"(?i)^(?:p\.\s*a\.|participle$)");
re!(INTRANSITIVE_LABEL, r"^\s*,?\s*v\.\s*n\.");
fancy!(CONJUGATION_DIGIT, r",\s*([1-4])(?=\s*(?:[,;]|$))");
re!(OR_AND, r"\s+(?:or|and)\s+");
re!(SUM_END, r"\s+sum$");
re!(SPACE_COMMA, r"\s+,");
re!(SPACES_2, r"\s{2,}");
re!(SPACES, r"\s+");
re!(WS_OR_HYPHEN, r"[\s-]");
re!(PARENTHESIS, r"\([^()]*\)");
fancy!(AUM, r",\s*a,?\s*um(?=[\s,;:]|$)");
fancy!(THREE_E, r",\s*e(?=[\s,;:]|$)");
fancy!(LEMMA_PARENTHESIS, r"^\s*\((?:[^()]|\([^()]*\))*\)");

/// Principal parts for verbs whose notes the dictionary file garbled, as Lewis & Short print them.
/// Entries move into the data as db-fixes repair the rows or, where the printed header stays
/// unreadable, into the `verb_headers` table (db-fixes/0037, 0039, 0040, 0076).
fn header_override(key: &str) -> Option<&'static str> {
    Some(match key {
        "dido1" => "dī-do, dĭdi, dĭtum, 3",
        "erodo" => "ē-rōdo, si, sum, 3",
        "inalbo" => "ĭn-albo, āre, 1",
        "incurro" => "in-curro, curri, cursum, 3",
        "interjacio" => "inter-jăcĭo, jēci, jectum, 3",
        "ligurio" => "lĭgūrĭo, īvi, ītum, 4",
        "lucesco" => "lūcesco, luxi, 3",
        "maledico" => "mălĕ-dīco, xi, ctum, 3",
        "nubilo" => "nūbĭlo, āre, 1",
        "oboedio" => "ŏb-oedĭo, īvi, ītum, 4",
        "ostendo" => "ostendo, di, sum, 3",
        "pando2" => "pando, pandi, passum, 3",
        "parco" => "parco, pĕperci, parsum, 3",
        "pejero" => "pējĕro, āvi, ātum, 1",
        "petesso" => "pĕtesso, ĕre, 3",
        "praesento" => "praesento, āre, 1",
        "prehendo" => "prĕhendo, di, sum, 3",
        "punio" => "pūnĭo, īvi, ītum, 4",
        "reverto" => "rĕ-verto, ti, sum, 3",
        "semustulo" => "sēmustŭlo, āre, 1",
        "surgo" => "surgo, surrexi, surrectum, 3",
        "tergeo" => "tergĕo, si, sum, 2",
        "traicio" => "trā-ĭcĭo, jēci, jectum, 3",
        "transilio" => "trans-ĭlĭo, ŭi, 4",
        "venumdo" => "vēnum-do, dĕdi, dătum, 1",
        "vestigo" => "vestīgo, āvi, ātum, 1",
        "vilico1" => "vīlĭco, āre, 1",
        _ => return None,
    })
}

pub fn classify_part(part_of_speech: Option<&str>) -> WordClass {
    let raw = part_of_speech.map(js::trim).unwrap_or("");
    if raw.is_empty() {
        return WordClass::Other;
    }
    let lower = raw.to_lowercase();
    if lower.starts_with("noun") {
        return WordClass::Noun;
    }
    if lower == "adjective" || lower.starts_with("adj") {
        return WordClass::Adjective;
    }
    if lower.starts_with("verb") {
        return WordClass::Verb;
    }
    if V_LABEL_START.is_match(&lower) {
        return WordClass::Verb;
    }
    WordClass::Other
}

/// Class used to build tables: a participial adjective whose header reads as adjective endings
/// or that declines in the third (sapiens, entis) is an adjective; a derived-word label before a verb header is the verb.
pub fn table_class(
    part_of_speech: Option<&str>,
    main_notes: Option<&str>,
    key: &str,
    declension: Option<i64>,
) -> WordClass {
    let listed = classify_part(part_of_speech);
    if listed != WordClass::Other {
        return listed;
    }
    let label = part_of_speech.map(js::trim).unwrap_or("");
    if VERB_LABEL.is_match(label) && parse_verb_header(main_notes, key).is_some() {
        return WordClass::Verb;
    }
    if PARTICIPLE_LABEL.is_match(label) && parse_adjective_header(main_notes, key).is_some() {
        return WordClass::Adjective;
    }
    if P_A_LABEL.is_match(label) && declension == Some(3) {
        return WordClass::Adjective;
    }
    listed
}

struct Loose {
    loose: String,
    /// For each char of `loose`, the char index in the input it came from.
    origins: Vec<usize>,
}

impl Loose {
    fn index_at(&self, loose_index: isize) -> Option<usize> {
        if loose_index < 0 {
            return None;
        }
        self.origins.get(loose_index as usize).copied()
    }
}

/// Fold each char of the input (no marks, no hyphens, lowercase) and remember where it came from.
fn loosen(input: &str, max_loose: usize) -> Loose {
    let mut loose = String::new();
    let mut origins = Vec::new();
    for (index, character) in input.chars().enumerate() {
        if origins.len() >= max_loose {
            break;
        }
        let base = fold_latin(&character.to_string()).replace('-', "");
        for unit in base.chars() {
            origins.push(index);
            loose.push(unit);
        }
    }
    Loose { loose, origins }
}

/// Blank out a parenthesis right after the lemma ("colligo (conl-), legi, …") so the principal
/// parts after it are read. Spaces keep every index the same; `span` is the blanked range.
fn mask_lemma_parenthesis(loose: &str, lemma: &str) -> (String, Option<(usize, usize)>) {
    let lemma_len = js::len(lemma);
    let rest = js::slice_from(loose, lemma_len as isize);
    let Some(paren) = regex_js::exec(&LEMMA_PARENTHESIS, &rest) else {
        return (loose.to_string(), None);
    };
    let end = lemma_len + paren.len();
    let masked = format!("{}{}{}", js::slice_to(loose, lemma_len as isize), " ".repeat(paren.len()), js::slice_from(loose, end as isize));
    (masked, Some((lemma_len, end)))
}

fn escape(text: &str) -> String {
    regex::escape(text)
}

static VERB_HEADERS: LazyLock<HashMap<String, String>> = LazyLock::new(|| {
    with_db(|db| {
        let mut statement = db
            .prepare("SELECT entry_key, principal_parts FROM verb_headers")
            .expect("the dictionary has a verb_headers table (db-fixes/0037)");
        statement
            .query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))
            .expect("read verb_headers")
            .collect::<Result<_, _>>()
            .expect("read verb_headers")
    })
});

/// Curated principal-part clause from `verb_headers` (db-fixes/0037), for a verb whose
/// `main_notes` is a header the parser cannot read the way Lewis & Short mean it. It is
/// read in place of `main_notes`, which keeps the dictionary text.
fn curated_verb_header(key: &str) -> Option<&'static str> {
    VERB_HEADERS.get(key).map(String::as_str)
}

/// Principal-part clause when `main_notes` opens with the lemma and a conjugation digit.
pub fn parse_verb_header(notes: Option<&str>, key: &str) -> Option<VerbHeader> {
    let trimmed = curated_verb_header(key)
        .or_else(|| header_override(key))
        .unwrap_or_else(|| notes.map(js::trim).unwrap_or(""))
        .to_string();
    let lemma = lemma_from_key(key);
    if trimmed.is_empty() || lemma.is_empty() {
        return None;
    }

    let loose = loosen(&trimmed, 220);
    if !loose.loose.starts_with(&lemma) {
        return None;
    }

    let (masked, span) = mask_lemma_parenthesis(&loose.loose, &lemma);
    let head = js::first_split(&masked, "(").to_string();
    let found = regex_js::exec(&CONJUGATION_DIGIT, &head);
    // A digit that cannot belong to this lemma (caveo "3") is a citation number, not the conjugation.
    let found = found.filter(|m| conjugation_fits_lemma(&lemma, m.group(1).parse().unwrap_or(0)));
    let (conjugation, loose_end) = match found {
        Some(m) => (m.group(1).parse::<i64>().unwrap_or(0), m.end as isize),
        None => {
            // The digit may follow a parenthesis further along; failing that, the principal
            // parts may end with the infinitive and no digit (`do, dedi, datum, dare`).
            if let Some(past) = parse_verb_header_past_parentheses(&trimmed, &lemma) {
                return Some(past);
            }
            infinitive_conjugation(&head, &lemma)
                .or_else(|| deponent_infinitive(&head, &lemma))
                .or_else(|| inferred_conjugation(&head, &lemma))?
        }
    };
    let origin = loose.index_at(loose_end - 1)?;

    // Drop the parenthesis after the lemma from the clause: it holds spelling variants and
    // editors' names, not principal parts.
    let paren_start = span.and_then(|(a, _)| loose.index_at(a as isize));
    let paren_end = span.and_then(|(_, b)| loose.index_at(b as isize));
    let clause = match (paren_start, paren_end) {
        (Some(start), Some(end)) => format!(
            "{}{}",
            js::slice_to(&trimmed, start as isize),
            js::slice(&trimmed, end as isize, Some(origin as isize + 1))
        ),
        _ => js::slice_to(&trimmed, origin as isize + 1),
    };

    let first = js::slice(&head, 0, Some(js::index_of(&head, ",", 0)));
    Some(VerbHeader {
        clause: js::trim(&clause).to_string(),
        conjugation,
        lemma,
        present_has_alternate: first.contains(" or "),
        intransitive: INTRANSITIVE_LABEL.is_match(&js::slice_from(&trimmed, origin as isize + 1)),
    })
}

/// Headers that end the principal parts with the infinitive and no digit: `do, dĕdi, dătum, dăre`.
fn infinitive_conjugation(head: &str, lemma: &str) -> Option<(i64, isize)> {
    // "esurio, no perf., itum, ire": "no perf." / "no sup." may stand among the parts.
    let part = r"(?:\s*no\s+(?:perf|sup)\.(?:\s+n?or\s+sup\.)?|[^,.;:()\[\]]{1,30})";
    let pattern = format!(r"^{}\s*(?:,{part}){{0,3}}?,\s*[a-z]{{0,12}}?([aei])re(?=\s*(?:,|$))", escape(lemma));
    let m = regex_js::exec(&regex_js::dynamic(&pattern), head)?;
    let conjugation = match m.group(1) {
        "a" => 1,
        "i" => 4,
        _ if lemma.ends_with("eo") => 2,
        _ => 3,
    };
    Some((conjugation, m.end as isize))
}

/// Deponents that end their principal parts with a passive infinitive and no digit.
fn deponent_infinitive(head: &str, lemma: &str) -> Option<(i64, isize)> {
    if !lemma.ends_with("or") {
        return None;
    }
    let part = r"[^,.;:()\[\]]{1,30}";
    let pattern = format!(r"^{}\s*(?:,{part}){{0,3}}?,\s*([a-z]{{1,12}}i)(?=\s*(?:[,.]|$))", escape(lemma));
    let m = regex_js::exec(&regex_js::dynamic(&pattern), head)?;
    let infinitive = m.group(1);
    let conjugation = if infinitive.ends_with("are") || infinitive.ends_with("arei") || infinitive.ends_with("ari") {
        1
    } else if infinitive.ends_with("eri") {
        if lemma.ends_with("eor") { 2 } else { 0 }
    } else if infinitive.ends_with("iri") {
        if lemma.ends_with("ior") { 4 } else { 0 }
    } else {
        3
    };
    if conjugation == 0 {
        return None;
    }
    Some((conjugation, m.end as isize))
}

/// Abbreviations that can follow the lemma where a principal part would.
const NOT_PRINCIPAL_PART: &[&str] = &["no", "id", "ib", "cf", "qs", "sc", "al", "ap", "v", "q"];

/// Headers with principal parts but no digit and no infinitive: `ăb-ŏlesco, ēvi, no`.
fn inferred_conjugation(head: &str, lemma: &str) -> Option<(i64, isize)> {
    let part = r"[a-z]{1,15}(?:\s+(?:or|and)\s+[a-z]{1,15}|\s+sum)?";
    let pattern = format!(r"^{}\s*((?:,\s*{part}){{1,3}})(?=\s*(?:[,.;]|$))", escape(lemma));
    let m = regex_js::exec(&regex_js::dynamic(&pattern), head)?;
    let group = m.group(1).to_string();

    // Walk the pieces; "no" (no supine), "id." and the like end the principal parts.
    let mut offset = m.end as isize - js::len(&group) as isize;
    let mut loose_end: isize = -1;
    let mut pieces: Vec<String> = Vec::new();
    for raw in group.split(',').skip(1) {
        offset += 1;
        let piece = js::trim(raw);
        if piece.is_empty() || NOT_PRINCIPAL_PART.contains(&piece) {
            break;
        }
        pieces.push(piece.to_string());
        loose_end = offset + js::len(js::trim_end(raw)) as isize;
        offset += js::len(raw) as isize;
    }
    if pieces.is_empty() {
        return None;
    }
    let has = |test: &dyn Fn(&str) -> bool| {
        pieces.iter().any(|piece| OR_AND.split(&SUM_END.replace(piece, "")).any(test))
    };

    let mut conjugation = 0;
    if lemma.ends_with("or") {
        if has(&|alt| alt.ends_with("atus")) {
            conjugation = 1;
        } else if lemma.ends_with("eor") {
            conjugation = if has(&|alt| alt.ends_with("itus") || alt.ends_with("sus")) { 2 } else { 0 };
        } else if lemma.ends_with("ior") {
            conjugation = if has(&|alt| alt.ends_with("itus")) {
                4
            } else if has(&|alt| alt.ends_with("sus") || alt.ends_with("tus")) {
                3
            } else {
                0
            };
        } else if has(&|alt| alt.ends_with("sus") || alt.ends_with("tus")) {
            conjugation = 3;
        }
    } else if lemma.ends_with("sco") {
        conjugation = 3;
    } else if lemma.ends_with("eo") {
        // ex-eo, ĭi / ab-eo, īvi: the perfect of eo and its compounds, which are irregular, not second.
        // rĕ-crĕo, āvi, ātum: a first-conjugation verb whose stem ends in e.
        conjugation = if has(&|alt| alt == "ii" || alt == "ivi") {
            0
        } else if has(&|alt| alt == "avi" || alt == "atum") {
            1
        } else {
            2
        };
    } else if lemma.ends_with("io") {
        conjugation = if has(&|alt| alt == "ivi" || alt == "ii") || has(&|alt| alt == "itum") { 4 } else { 0 };
    } else if lemma.ends_with('o') && !lemma.ends_with("eo") {
        conjugation = if has(&|alt| alt == "avi") || has(&|alt| alt == "atum") { 1 } else { 0 };
    }
    if conjugation == 0 { None } else { Some((conjugation, loose_end)) }
}

/// Fallback for headers whose digit comes after a parenthesis that is not right after the lemma.
fn parse_verb_header_past_parentheses(trimmed: &str, lemma: &str) -> Option<VerbHeader> {
    let loose = loosen(trimmed, 900);
    if !loose.loose.starts_with(lemma) {
        return None;
    }
    let chars: Vec<char> = loose.loose.chars().collect();

    // Loose indices kept once balanced parentheses are removed; stop at one that never closes.
    let mut kept: Vec<usize> = Vec::new();
    let mut spans: Vec<(usize, usize)> = Vec::new();
    let mut depth = 0;
    let mut start = 0;
    for (i, &ch) in chars.iter().enumerate() {
        if ch == '(' {
            if depth == 0 {
                start = i;
            }
            depth += 1;
        } else if ch == ')' && depth > 0 {
            depth -= 1;
            if depth == 0 {
                spans.push((start, i + 1));
            }
        } else if depth == 0 {
            kept.push(i);
        }
    }
    if spans.is_empty() {
        return None;
    }
    let compact: String = kept.iter().map(|&i| chars[i]).collect();

    let part = r"[^,.;:()\[\]]{1,30}";
    let pattern = format!(r"^{}\s*(?:,{part}){{0,4}}?,\s*([1-4])(?=\s*(?:[,;]|$))", escape(lemma));
    let m = regex_js::exec(&regex_js::dynamic(&pattern), &compact)?;
    let digit: i64 = m.group(1).parse().ok()?;
    if !conjugation_fits_lemma(lemma, digit) {
        return None;
    }

    let digit_loose = *kept.get(m.len().checked_sub(1)?)?;
    let origin = loose.index_at(digit_loose as isize)?;

    let mut clause = String::new();
    let mut from = 0usize;
    for &(a, b) in &spans {
        let span_start = loose.index_at(a as isize);
        let span_end = loose.index_at(b as isize).unwrap_or_else(|| js::len(trimmed));
        match span_start {
            Some(span_start) if span_start <= origin => {
                clause += &js::slice(trimmed, from as isize, Some(span_start as isize));
                from = span_end;
            }
            _ => break,
        }
    }
    clause += &js::slice(trimmed, from as isize, Some(origin as isize + 1));
    let clause = SPACE_COMMA.replace_all(&clause, ",");
    let clause = SPACES_2.replace_all(&clause, " ");

    let first = js::slice(&compact, 0, Some(js::index_of(&compact, ",", 0)));
    Some(VerbHeader {
        clause: js::trim(&clause).to_string(),
        conjugation: digit,
        lemma: lemma.to_string(),
        present_has_alternate: first.contains(" or "),
        intransitive: INTRANSITIVE_LABEL.is_match(&js::slice_from(trimmed, origin as isize + 1)),
    })
}

/// Whether a conjugation number can go with a lemma; only the impossible are refused.
fn conjugation_fits_lemma(lemma: &str, conjugation: i64) -> bool {
    if lemma.ends_with("eor") {
        return conjugation == 2;
    }
    if lemma.ends_with("or") {
        return true;
    }
    if lemma.ends_with("eo") {
        return conjugation != 3;
    }
    if lemma.ends_with("io") {
        return conjugation != 2;
    }
    if lemma.ends_with('o') {
        return conjugation == 1 || conjugation == 3;
    }
    true
}

/// Principal-part clause when `main_notes` opens with the lemma and an adjective ending marker.
pub fn parse_adjective_header(notes: Option<&str>, key: &str) -> Option<AdjectiveHeader> {
    let trimmed = notes.map(js::trim).unwrap_or("");
    let lemma = lemma_from_key(key);
    if trimmed.is_empty() || lemma.is_empty() {
        return None;
    }

    let loose = loosen(trimmed, 220);
    if !loose.loose.starts_with(&lemma) {
        return None;
    }

    let head = js::first_split(&loose.loose, "(");
    let masculine = masculine_from_notes(trimmed, &lemma)?;
    let clause_to = |m: &Exec| match loose.index_at(m.end as isize - 1) {
        None => trimmed.to_string(),
        Some(origin) => js::trim(&js::slice_to(trimmed, origin as isize + 1)).to_string(),
    };

    if lemma.ends_with("er") || lemma.ends_with("ir") {
        // `pulcher, chra, chrum` / `mĭser, ĕra, ĕrum`: the feminine fragment says whether the e stays.
        let pattern = format!(r"^{}\s*,\s*([a-z]*r)a\s*,\s*[a-z]*rum(?=[\s,;:]|$)", escape(&lemma));
        if let Some(er) = regex_js::exec(&regex_js::dynamic(&pattern), head) {
            let keeps_e = fold_latin(&masculine).ends_with(er.group(1));
            return Some(AdjectiveHeader {
                clause: clause_to(&er),
                lemma,
                masculine,
                pattern: AdjectivePattern::Aum,
                keeps_e: Some(keeps_e),
            });
        }
    }

    if let Some(aum) = regex_js::exec(&AUM, head) {
        return Some(AdjectiveHeader {
            clause: clause_to(&aum),
            lemma,
            masculine,
            pattern: AdjectivePattern::Aum,
            keeps_e: None,
        });
    }

    if let Some(three_e) = regex_js::exec(&THREE_E, head) {
        return Some(AdjectiveHeader {
            clause: clause_to(&three_e),
            lemma,
            masculine,
            pattern: AdjectivePattern::ThreeE,
            keeps_e: None,
        });
    }
    None
}

pub struct DeclensionEntry<'a> {
    pub class_name: WordClass,
    pub declension: Option<i64>,
    pub gender: Option<&'a str>,
    pub orthography: Option<&'a str>,
    pub genitive: Option<&'a str>,
    pub main_notes: Option<&'a str>,
    pub key: &'a str,
}

pub fn declension_table(entry: &DeclensionEntry) -> Option<ParadigmTable> {
    if entry.class_name == WordClass::Adjective {
        return adjective_declension_table(entry);
    }
    if entry.class_name != WordClass::Noun {
        return None;
    }
    if entry.declension != Some(1) && entry.declension != Some(2) {
        return None;
    }

    let orthography = entry.orthography.map(js::trim).unwrap_or("");
    let genitive = fold_latin(entry.genitive.map(js::trim).unwrap_or(""));
    if orthography.is_empty() || WS_OR_HYPHEN.is_match(orthography) {
        return None;
    }

    let word = fold_latin(orthography);
    if !LETTERS.is_match(&word) {
        return None;
    }
    let gender = js::first_upper(entry.gender);

    // First-declension -a nouns are feminine or masculine (agricola, nauta) alike.
    if entry.declension == Some(1) && genitive == "ae" && gender != "N" && word.ends_with('a') {
        let stem = js::slice_to(&word, -1);
        return Some(decline(
            endings(&stem, &["a", "ae", "ae", "am", "ā", "a"]),
            endings(&stem, &["ae", "arum", "is", "as", "is", "ae"]),
            None,
        ));
    }

    if entry.declension == Some(2) && genitive == "i" && gender == "M" && word.ends_with("us") {
        let stem = js::slice_to(&word, -2);
        let mut singular = endings(&stem, &["us", "i", "o", "um", "o", "e"]);
        if vocative_in_i(orthography) {
            singular[5] = format!("{}i", js::slice_to(&word, -3));
        }
        return Some(decline(singular, endings(&stem, &["i", "orum", "is", "os", "is", "i"]), None));
    }

    if entry.declension == Some(2) && gender == "M" && (word.ends_with("er") || word.ends_with("ir")) {
        let stem = er_stem(&word, &genitive)?;
        return Some(decline(
            vec![word.clone(), format!("{stem}i"), format!("{stem}o"), format!("{stem}um"), format!("{stem}o"), word],
            endings(&stem, &["i", "orum", "is", "os", "is", "i"]),
            None,
        ));
    }

    if entry.declension == Some(2) && genitive == "i" && gender == "N" && word.ends_with("um") {
        let stem = js::slice_to(&word, -2);
        return Some(decline(
            endings(&stem, &["um", "i", "o", "um", "o", "um"]),
            endings(&stem, &["a", "orum", "is", "a", "is", "a"]),
            None,
        ));
    }
    None
}

pub fn adjective_principal_clause(notes: Option<&str>, key: &str, declension: Option<i64>) -> Option<String> {
    if let Some(header) = parse_adjective_header(notes, key) {
        return Some(header.clause);
    }
    let resolved = resolve_adjective_pattern(notes, key, declension, None)?;
    Some(match resolved.pattern {
        AdjectivePattern::Aum => format!("{}, a, um", resolved.masculine),
        AdjectivePattern::ThreeE => format!("{}, e", resolved.masculine),
    })
}

fn adjective_declension_table(entry: &DeclensionEntry) -> Option<ParadigmTable> {
    if let Some(resolved) = resolve_adjective_pattern(entry.main_notes, entry.key, entry.declension, entry.orthography) {
        match resolved.pattern {
            AdjectivePattern::Aum => {
                if matches!(entry.declension, None | Some(1) | Some(2)) {
                    return aum_adjective_table(&resolved.masculine, entry.key, resolved.keeps_e);
                }
            }
            AdjectivePattern::ThreeE => {
                if matches!(entry.declension, None | Some(3)) {
                    return three_e_adjective_table(&resolved.masculine);
                }
            }
        }
    }
    // felix, ingens, vetus, melior, acer: third-declension adjectives named by their genitive.
    if entry.declension == Some(3) {
        return third_declension_adjective_table(entry.orthography, entry.genitive);
    }
    None
}

re!(STARTS_VOWEL_AEIOU, r"^[aeiou]");

/// Genitive from the headword and the tail Lewis & Short prints: biceps, cĭpĭtis; fēlix, īcis.
pub fn expand_adjective_genitive(nominative: &str, fragment: &str) -> Option<String> {
    let nom = js::trim(nominative).replace('-', "");
    let tail = js::trim(fragment);
    let nom_fold = fold_latin(&nom);
    let tail_fold = fold_latin(tail);
    if !LETTERS.is_match(&nom_fold) || !LETTERS.is_match(&tail_fold) {
        return None;
    }
    // A tail that begins with a consonant of the nominative restarts the word there: bi + cipitis.
    if !STARTS_VOWEL_AEIOU.is_match(&tail_fold) {
        let decomposed: String = nom.nfd().collect();
        let bases: Vec<usize> = decomposed
            .chars()
            .enumerate()
            .filter(|(_, c)| !js::is_mark(*c))
            .map(|(i, _)| i)
            .collect();
        let tail_first = js::at(&tail_fold, 0);
        // The last letter is the ending, never the restart: exsors, sortis is exsortis, not exsorsortis.
        for at in (1..bases.len().saturating_sub(1)).rev() {
            if fold_latin(&js::at(&decomposed, bases[at])) != tail_first {
                continue;
            }
            let head: String = js::slice_to(&decomposed, bases[at] as isize).nfc().collect();
            let candidate = format!("{head}{tail}");
            if fold_latin(&candidate).ends_with("is") {
                return Some(candidate);
            }
        }
    }
    expand_genitive(&nom, tail)
}

/// One-ending adjectives that decline as consonant stems despite ending in -x or -ns.
const CONSONANT_STEM_ADJECTIVES: &[&str] = &["supplex"];
/// One-ending adjectives that are i-stems without ending in -ns or -x: concors, concordia, concordium
/// (Allen & Greenough 117-121). Listed word by word, because the ending does not tell: vetus, dives,
/// particeps and princeps are consonant stems. A word belongs here only if a grammar or a text shows
/// its -ia or -ium.
const I_STEM_ADJECTIVES: &[&str] = &[
    "par",
    "dispar",
    "impar",
    "compar",
    "teres",
    "anceps",
    "bicors",
    "concors",
    "discors",
    "excors",
    "expers",
    "exsors",
    "hebes",
    "immisericors",
    "iners",
    "locuples",
    "misericors",
    "nostras",
    "praeceps",
    "socors",
    "sollers",
    "tardicors",
    "vecors",
];

re!(GENITIVE_IS, r"^[a-z]+is$");
re!(ENDS_E, r"^[a-z]*e$");

fn third_declension_adjective_table(orthography: Option<&str>, genitive: Option<&str>) -> Option<ParadigmTable> {
    let orthography = orthography.map(js::trim).unwrap_or("");
    let pieces: Vec<&str> = genitive.unwrap_or("").split(',').map(js::trim).collect();
    let fragment = pieces.first().copied().unwrap_or("");
    if orthography.is_empty() || fragment.is_empty() {
        return None;
    }

    let nominative = fold_latin(&orthography.replace('-', ""));
    let genitive = fold_latin(&expand_adjective_genitive(orthography, fragment).unwrap_or_default());
    if !LETTERS.is_match(&nominative) || !GENITIVE_IS.is_match(&genitive) || js::len(&genitive) < 4 {
        return None;
    }
    let stem = js::slice_to(&genitive, -2);
    let s = |suffix: &str| format!("{stem}{suffix}");

    let i_stem_plural = |neuter_nominative: &str| {
        (
            vec![s("es"), s("ium"), s("ibus"), s("es"), s("ibus"), s("es")],
            vec![neuter_nominative.to_string(), s("ium"), s("ibus"), neuter_nominative.to_string(), s("ibus"), neuter_nominative.to_string()],
        )
    };

    // acer, acris, acre / celer, celeris, celere: three endings.
    let joined = format!("{nominative}{genitive}");
    if pieces.len() > 1
        && !pieces[1].is_empty()
        && ENDS_E.is_match(&fold_latin(pieces[1]))
        && (joined.ends_with("er") || joined.ends_with("ris"))
    {
        let feminine = genitive.clone();
        let neuter = s("e");
        let singular = |nom: &str, acc: String| vec![nom.to_string(), genitive.clone(), s("i"), acc, s("i"), nom.to_string()];
        let (masculine_plural, neuter_plural) = i_stem_plural(&s("ia"));
        return Some(decline_adjective_genders(
            singular(&nominative, s("em")),
            singular(&feminine, s("em")),
            vec![neuter.clone(), genitive.clone(), s("i"), neuter.clone(), s("i"), neuter],
            masculine_plural.clone(),
            masculine_plural,
            neuter_plural,
        ));
    }

    // melior, melius: comparatives are consonant stems with a separate neuter.
    if nominative.ends_with("ior") && genitive.ends_with("oris") {
        let neuter = format!("{}us", js::slice_to(&nominative, -2));
        let mf = vec![nominative.clone(), genitive.clone(), s("i"), s("em"), s("e"), nominative.clone()];
        let mf_plural = vec![s("es"), s("um"), s("ibus"), s("es"), s("ibus"), s("es")];
        return Some(decline_adjective_genders(
            mf.clone(),
            mf,
            vec![neuter.clone(), genitive.clone(), s("i"), neuter.clone(), s("e"), neuter],
            mf_plural.clone(),
            mf_plural,
            vec![s("a"), s("um"), s("ibus"), s("a"), s("ibus"), s("a")],
        ));
    }

    let i_stem = I_STEM_ADJECTIVES.contains(&nominative.as_str())
        || (!CONSONANT_STEM_ADJECTIVES.contains(&nominative.as_str())
            && (nominative.ends_with("ns") || nominative.ends_with('x')));
    if i_stem {
        let (masculine_plural, neuter_plural) = i_stem_plural(&s("ia"));
        let masculine = vec![nominative.clone(), genitive.clone(), s("i"), s("em"), s("i"), nominative.clone()];
        return Some(decline_adjective_genders(
            masculine.clone(),
            masculine,
            vec![nominative.clone(), genitive.clone(), s("i"), nominative.clone(), s("i"), nominative.clone()],
            masculine_plural.clone(),
            masculine_plural,
            neuter_plural,
        ));
    }

    // vetus, veteris; pauper, pauperis; memor, memoris; aenipes, aenipedis.
    let masculine = vec![nominative.clone(), genitive.clone(), s("i"), s("em"), s("e"), nominative.clone()];
    let plural = vec![s("es"), s("um"), s("ibus"), s("es"), s("ibus"), s("es")];
    Some(decline_adjective_genders(
        masculine.clone(),
        masculine,
        vec![nominative.clone(), genitive.clone(), s("i"), nominative.clone(), s("e"), nominative.clone()],
        plural.clone(),
        plural,
        vec![s("a"), s("um"), s("ibus"), s("a"), s("ibus"), s("a")],
    ))
}

#[derive(Clone, Debug, PartialEq)]
pub struct ResolvedAdjective {
    pub masculine: String,
    pub pattern: AdjectivePattern,
    pub keeps_e: Option<bool>,
}

pub fn resolve_adjective_pattern(
    notes: Option<&str>,
    key: &str,
    declension: Option<i64>,
    orthography: Option<&str>,
) -> Option<ResolvedAdjective> {
    if let Some(header) = parse_adjective_header(notes, key) {
        return Some(ResolvedAdjective { masculine: header.masculine, pattern: header.pattern, keeps_e: header.keeps_e });
    }

    let trimmed = notes.map(js::trim).unwrap_or("");
    let lemma = lemma_from_key(key);
    if lemma.is_empty() {
        return None;
    }
    let masculine = masculine_from_notes(trimmed, &lemma).or_else(|| masculine_from_orthography(orthography, &lemma))?;

    let word = fold_latin(&masculine);
    let first_or_second = matches!(declension, None | Some(1) | Some(2));
    if word.ends_with("us") && first_or_second {
        return Some(ResolvedAdjective { masculine, pattern: AdjectivePattern::Aum, keeps_e: None });
    }
    if word.ends_with("er") && first_or_second {
        let keeps = keeps_e(&word);
        return Some(ResolvedAdjective { masculine, pattern: AdjectivePattern::Aum, keeps_e: Some(keeps) });
    }
    if word.ends_with("ur") && first_or_second {
        return Some(ResolvedAdjective { masculine, pattern: AdjectivePattern::Aum, keeps_e: Some(true) });
    }
    if word.ends_with("is") && matches!(declension, None | Some(3)) {
        return Some(ResolvedAdjective { masculine, pattern: AdjectivePattern::ThreeE, keeps_e: None });
    }
    None
}

/// -er adjectives whose e stays in the oblique stem when the header gives no feminine to read.
const KEEPS_E: &[&str] = &["alter", "asper", "miser", "tener", "liber", "lacer", "prosper", "exter", "dexter"];

pub fn keeps_e(word: &str) -> bool {
    // Compounds in -fer / -ger keep it (mortifer, armiger); aeger and its kin drop it.
    KEEPS_E.contains(&word) || word.ends_with("fer") || word.ends_with("iger")
}

fn masculine_from_notes(trimmed: &str, lemma: &str) -> Option<String> {
    let head = js::trim(js::first_split(trimmed, "("));
    let first = js::trim(js::first_split(head, ","));
    if first.is_empty() {
        return None;
    }
    let folded = fold_latin(first).replace('-', "");
    (folded == lemma).then(|| first.to_string())
}

fn masculine_from_orthography(orthography: Option<&str>, lemma: &str) -> Option<String> {
    let ortho = orthography.map(|o| js::trim(o).replace('-', "")).unwrap_or_default();
    if ortho.is_empty() {
        return None;
    }
    (fold_latin(&ortho) == lemma).then_some(ortho)
}

/// Pronominal adjectives: genitive singular -īus and dative -ī in every gender. Keyed by entry.
pub const PRONOMINAL_ADJECTIVES: &[&str] = &["unus", "nullus", "nonnullus", "ullus", "solus1", "totus1", "alter", "neuter"];

pub fn is_pronominal(key: &str) -> bool {
    PRONOMINAL_ADJECTIVES.contains(&key)
}

fn aum_adjective_table(masculine: &str, key: &str, keep_e: Option<bool>) -> Option<ParadigmTable> {
    // Compound-division hyphens (prae-dĭtus, non-nullus) are not part of the forms.
    let word = fold_latin(&masculine.replace('-', ""));
    if !LETTERS.is_match(&word) {
        return None;
    }

    if word.ends_with("us") {
        let stem = js::slice_to(&word, -2);
        if is_pronominal(key) {
            return Some(decline_adjective_genders(
                endings(&stem, &["us", "ius", "i", "um", "o", "e"]),
                endings(&stem, &["a", "ius", "i", "am", "ā", "a"]),
                endings(&stem, &["um", "ius", "i", "um", "o", "um"]),
                endings(&stem, &["i", "orum", "is", "os", "is", "i"]),
                endings(&stem, &["ae", "arum", "is", "as", "is", "ae"]),
                endings(&stem, &["a", "orum", "is", "a", "is", "a"]),
            ));
        }
        return Some(decline_adjective_genders(
            endings(&stem, &["us", "i", "o", "um", "o", "e"]),
            endings(&stem, &["a", "ae", "ae", "am", "ā", "a"]),
            endings(&stem, &["um", "i", "o", "um", "o", "um"]),
            endings(&stem, &["i", "orum", "is", "os", "is", "i"]),
            endings(&stem, &["ae", "arum", "is", "as", "is", "ae"]),
            endings(&stem, &["a", "orum", "is", "a", "is", "a"]),
        ));
    }

    // satur, sătŭra, sătŭrum keeps the u like miser keeps the e.
    if word.ends_with("er") || word.ends_with("ir") || word.ends_with("ur") {
        let stem = if !word.ends_with("er") || keep_e.unwrap_or_else(|| keeps_e(&word)) {
            word.clone()
        } else {
            format!("{}r", js::slice_to(&word, -2))
        };
        // alter, neuter: pronominal genitive -īus and dative -ī in every gender.
        if is_pronominal(key) {
            return Some(decline_adjective_genders(
                vec![word.clone(), format!("{stem}ius"), format!("{stem}i"), format!("{stem}um"), format!("{stem}o"), word],
                endings(&stem, &["a", "ius", "i", "am", "ā", "a"]),
                endings(&stem, &["um", "ius", "i", "um", "o", "um"]),
                endings(&stem, &["i", "orum", "is", "os", "is", "i"]),
                endings(&stem, &["ae", "arum", "is", "as", "is", "ae"]),
                endings(&stem, &["a", "orum", "is", "a", "is", "a"]),
            ));
        }
        return Some(decline_adjective_genders(
            vec![word.clone(), format!("{stem}i"), format!("{stem}o"), format!("{stem}um"), format!("{stem}o"), word],
            endings(&stem, &["a", "ae", "ae", "am", "ā", "a"]),
            endings(&stem, &["um", "i", "o", "um", "o", "um"]),
            endings(&stem, &["i", "orum", "is", "os", "is", "i"]),
            endings(&stem, &["ae", "arum", "is", "as", "is", "ae"]),
            endings(&stem, &["a", "orum", "is", "a", "is", "a"]),
        ));
    }
    None
}

fn three_e_adjective_table(masculine: &str) -> Option<ParadigmTable> {
    let word = fold_latin(&masculine.replace('-', ""));
    if !word.ends_with("is") || !LETTERS.is_match(&word) {
        return None;
    }
    let stem = js::slice_to(&word, -2);
    let oblique = js::slice_to(&word, -1);
    let neuter = format!("{stem}e");
    let mf_singular = vec![word.clone(), word.clone(), oblique.clone(), format!("{oblique}em"), format!("{oblique}i"), word.clone()];
    let n_singular = vec![neuter.clone(), word.clone(), oblique.clone(), neuter.clone(), format!("{oblique}i"), neuter];
    let mf_plural = vec![
        format!("{stem}es"),
        format!("{oblique}um"),
        format!("{oblique}ibus"),
        format!("{stem}es"),
        format!("{oblique}ibus"),
        format!("{stem}es"),
    ];
    let n_plural = vec![
        format!("{stem}ia"),
        format!("{oblique}um"),
        format!("{oblique}ibus"),
        format!("{stem}ia"),
        format!("{oblique}ibus"),
        format!("{stem}ia"),
    ];
    Some(decline_adjective_genders(mf_singular.clone(), mf_singular, n_singular, mf_plural.clone(), mf_plural, n_plural))
}

pub const GENDER_COLUMNS: [&str; 7] = ["Case", "M. sg.", "F. sg.", "N. sg.", "M. pl.", "F. pl.", "N. pl."];

fn decline_adjective_genders(
    m_sg: Vec<String>,
    f_sg: Vec<String>,
    n_sg: Vec<String>,
    m_pl: Vec<String>,
    f_pl: Vec<String>,
    n_pl: Vec<String>,
) -> ParadigmTable {
    let columns = [m_sg, f_sg, n_sg, m_pl, f_pl, n_pl];
    let rows = CASES
        .iter()
        .enumerate()
        .map(|(index, label)| row(label, columns.iter().map(|c| c.get(index).cloned().unwrap_or_default()).collect()))
        .collect();
    ParadigmTable::declension(&GENDER_COLUMNS, rows, None)
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum VerbPattern {
    First,
    Second,
    Third,
    ThirdIo,
    Fourth,
}

pub fn conjugation_table(header: Option<&VerbHeader>) -> Option<ParadigmTable> {
    // "tento or tempto": the table is built for the first spelling, which is the entry's lemma.
    let header = header?;
    let lemma = header.lemma.as_str();
    let conjugation = header.conjugation;
    // sum, eo, fero, … are built by irregular_verbs; volo "to fly" (1) is regular.
    if IRREGULARS.contains(&lemma) && conjugation != 1 {
        return None;
    }

    use VerbPattern::*;
    let deponent = lemma.ends_with("or");
    let (pattern, cut) = if deponent {
        // hortor (1), vereor (2), sequor (3), patior (3, -io), largior (4).
        match conjugation {
            1 => (Some(First), 2),
            2 if lemma.ends_with("eor") => (Some(Second), 3),
            3 if lemma.ends_with("ior") => (Some(ThirdIo), 3),
            3 if !lemma.ends_with("eor") => (Some(Third), 2),
            4 if lemma.ends_with("ior") => (Some(Fourth), 3),
            _ => (None, 0),
        }
    } else {
        match conjugation {
            1 if lemma.ends_with('o') => (Some(First), 1),
            2 if lemma.ends_with("eo") => (Some(Second), 2),
            3 if lemma.ends_with("io") => (Some(ThirdIo), 2),
            3 if lemma.ends_with('o') && !lemma.ends_with("eo") => (Some(Third), 1),
            4 if lemma.ends_with("io") => (Some(Fourth), 2),
            _ => (None, 0),
        }
    };
    let pattern = pattern?;
    let stem = js::slice_to(lemma, -cut);

    if deponent {
        let mut parts = principal_stems(header, pattern, &stem, true);
        // First-conjugation deponents always form the participle in -ātus, listed or not (adosculor, āri).
        if conjugation == 1 && parts.supine.is_none() {
            parts.supine = Some(format!("{stem}at"));
        }
        return Some(conjugate(lemma, &stem, pattern, &parts, Voice::Deponent));
    }
    let principal = principal_stems(header, pattern, &stem, false);
    if principal.perfect.is_none() && principal.supine.is_none() {
        // audeo, ausus; gaudeo, gāvīsus: only a participle is listed, so the perfect is deponent in form.
        let participial = principal_stems(header, pattern, &stem, true);
        if participial.supine.is_some() && !participial.supine_future_only {
            return Some(conjugate(lemma, &stem, pattern, &participial, Voice::Semi));
        }
    }
    let voice = if header.intransitive { Voice::Intransitive } else { Voice::Transitive };
    Some(conjugate(lemma, &stem, pattern, &principal, voice))
}

struct PresentSystem {
    present: [&'static str; 6],
    present_passive: [&'static str; 6],
    imperfect: &'static str,
    future: [&'static str; 6],
    future_passive: [&'static str; 6],
    subjunctive: &'static str,
    /// Present infinitive ending, which is also the imperfect subjunctive stem.
    infinitive: &'static str,
    infinitive_passive: &'static str,
    /// Present imperative endings, marked: amā, amāte; rege, regite.
    imperative: [&'static str; 2],
    /// A deponent's present imperative, passive in form: hortāre, hortāminī.
    deponent_imperative: [&'static str; 2],
    participle: &'static str,
}

fn present_system(pattern: VerbPattern) -> PresentSystem {
    match pattern {
        VerbPattern::First => PresentSystem {
            present: ["o", "as", "at", "amus", "atis", "ant"],
            present_passive: ["or", "aris", "atur", "amur", "amini", "antur"],
            imperfect: "aba",
            future: ["abo", "abis", "abit", "abimus", "abitis", "abunt"],
            future_passive: ["abor", "aberis", "abitur", "abimur", "abimini", "abuntur"],
            subjunctive: "e",
            infinitive: "are",
            infinitive_passive: "ari",
            imperative: ["ā", "āte"],
            deponent_imperative: ["āre", "āminī"],
            participle: "a",
        },
        VerbPattern::Second => PresentSystem {
            present: ["eo", "es", "et", "emus", "etis", "ent"],
            present_passive: ["eor", "eris", "etur", "emur", "emini", "entur"],
            imperfect: "eba",
            future: ["ebo", "ebis", "ebit", "ebimus", "ebitis", "ebunt"],
            future_passive: ["ebor", "eberis", "ebitur", "ebimur", "ebimini", "ebuntur"],
            subjunctive: "ea",
            infinitive: "ere",
            infinitive_passive: "eri",
            imperative: ["ē", "ēte"],
            deponent_imperative: ["ēre", "ēminī"],
            participle: "e",
        },
        VerbPattern::Third => PresentSystem {
            present: ["o", "is", "it", "imus", "itis", "unt"],
            present_passive: ["or", "eris", "itur", "imur", "imini", "untur"],
            imperfect: "eba",
            future: ["am", "es", "et", "emus", "etis", "ent"],
            future_passive: ["ar", "eris", "etur", "emur", "emini", "entur"],
            subjunctive: "a",
            infinitive: "ere",
            infinitive_passive: "i",
            imperative: ["e", "ite"],
            deponent_imperative: ["ere", "iminī"],
            participle: "e",
        },
        VerbPattern::ThirdIo => PresentSystem {
            present: ["io", "is", "it", "imus", "itis", "iunt"],
            present_passive: ["ior", "eris", "itur", "imur", "imini", "iuntur"],
            imperfect: "ieba",
            future: ["iam", "ies", "iet", "iemus", "ietis", "ient"],
            future_passive: ["iar", "ieris", "ietur", "iemur", "iemini", "ientur"],
            subjunctive: "ia",
            infinitive: "ere",
            infinitive_passive: "i",
            imperative: ["e", "ite"],
            deponent_imperative: ["ere", "iminī"],
            participle: "ie",
        },
        VerbPattern::Fourth => PresentSystem {
            present: ["io", "is", "it", "imus", "itis", "iunt"],
            present_passive: ["ior", "iris", "itur", "imur", "imini", "iuntur"],
            imperfect: "ieba",
            future: ["iam", "ies", "iet", "iemus", "ietis", "ient"],
            future_passive: ["iar", "ieris", "ietur", "iemur", "iemini", "ientur"],
            subjunctive: "ia",
            infinitive: "ire",
            infinitive_passive: "iri",
            imperative: ["ī", "īte"],
            deponent_imperative: ["īre", "īminī"],
            participle: "ie",
        },
    }
}

/// Endings after a tense vowel or stem: amaba-m, amare-m.
const ACTIVE_ENDINGS: [&str; 6] = ["m", "s", "t", "mus", "tis", "nt"];
const PASSIVE_ENDINGS: [&str; 6] = ["r", "ris", "tur", "mur", "mini", "ntur"];

const PERFECT: [&str; 6] = ["i", "isti", "it", "imus", "istis", "erunt"];
const PLUPERFECT: [&str; 6] = ["eram", "eras", "erat", "eramus", "eratis", "erant"];
const FUTURE_PERFECT: [&str; 6] = ["ero", "eris", "erit", "erimus", "eritis", "erint"];
const PERFECT_SUBJUNCTIVE: [&str; 6] = ["erim", "eris", "erit", "erimus", "eritis", "erint"];
const PLUPERFECT_SUBJUNCTIVE: [&str; 6] = ["issem", "isses", "isset", "issemus", "issetis", "issent"];

const SUM_PRESENT: [&str; 6] = ["sum", "es", "est", "sumus", "estis", "sunt"];
const SUM_IMPERFECT: [&str; 6] = ["eram", "eras", "erat", "eramus", "eratis", "erant"];
const SUM_FUTURE: [&str; 6] = ["ero", "eris", "erit", "erimus", "eritis", "erunt"];
const SUM_SUBJUNCTIVE: [&str; 6] = ["sim", "sis", "sit", "simus", "sitis", "sint"];
const SUM_IMPERFECT_SUBJUNCTIVE: [&str; 6] = ["essem", "esses", "esset", "essemus", "essetis", "essent"];

pub const INDICATIVE_TENSES: [&str; 6] = ["Present", "Imperfect", "Future", "Perfect", "Pluperfect", "Future perfect"];
pub const SUBJUNCTIVE_TENSES: [&str; 4] = ["Present", "Imperfect", "Perfect", "Pluperfect"];

#[derive(Clone, Debug, Default, PartialEq)]
pub struct PrincipalStems {
    /// amav-, dux-, cep-
    pub perfect: Option<String>,
    /// amat-, duct-, capt-: the perfect passive participle without -us
    pub supine: Option<String>,
    /// Only a future participle is listed (carĭtūrus): no perfect passive.
    pub supine_future_only: bool,
}

/// How a verb takes its endings (transitive, intransitive, deponent, semi-deponent).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Voice {
    Transitive,
    Intransitive,
    Deponent,
    Semi,
}

re!(DICO_DUCO_END, r"d[iu]co$");

/// dīc, dūc, fac drop the -e of the present imperative singular, and so do their compounds.
fn short_imperative(lemma: &str, pattern: VerbPattern) -> Option<String> {
    if pattern == VerbPattern::Third && DICO_DUCO_END.is_match(lemma) {
        return Some(js::slice_to(lemma, -1));
    }
    if pattern == VerbPattern::ThirdIo && lemma.ends_with("facio") {
        return Some(js::slice_to(lemma, -2));
    }
    None
}

// do and the compounds that stay in the first conjugation (circumdo, vēnumdo); addo, reddo are third.
re!(DO_VERBS, r"^(?:circum|pessum|pessun|venum|venun|satis)?do$");
// Semi-deponents with no imperative in use: soleo and its compounds, fido.
re!(NO_IMPERATIVE, r"^(?:fido|[A-Za-z0-9_]*soleo)$");

const DEPONENT_NOTE: &str = "Deponent verbs are passive in form but active in meaning: hortor means “I encourage”.";
const SEMI_DEPONENT_NOTE: &str = "Semi-deponent: the present system is active, but the perfect system is formed like a deponent (participle + sum) with an active meaning.";
const INTRANSITIVE_NOTE: &str = "Intransitive verbs use the passive only impersonally, in the third person singular (e.g. ventum est, “they came”).";

struct Block {
    group: &'static str,
    tenses: &'static [&'static str],
    columns: Vec<Option<Vec<String>>>,
}

fn conjugate(lemma: &str, stem: &str, pattern: VerbPattern, principal: &PrincipalStems, voice: Voice) -> ParadigmTable {
    let system = present_system(pattern);
    let perfect = principal.perfect.as_deref();
    let supine = principal.supine.as_deref();
    let participle_passive = supine.filter(|_| !principal.supine_future_only);
    let with_perfect = |suffixes: &[&str]| perfect.map(|p| endings(p, suffixes));
    let compound = |auxiliary: &[&str]| {
        participle_passive.map(|p| {
            auxiliary
                .iter()
                .enumerate()
                .map(|(index, form)| format!("{p}{} {form}", if index < 3 { "us" } else { "i" }))
                .collect::<Vec<_>>()
        })
    };
    let s = |suffix: &str| format!("{stem}{suffix}");

    let deponent = voice == Voice::Deponent;
    let semi = voice == Voice::Semi;
    let imperative = if deponent {
        Some(imperative_table(s(system.deponent_imperative[0]), s(system.deponent_imperative[1])))
    } else if semi && NO_IMPERATIVE.is_match(lemma) {
        None
    } else {
        Some(imperative_table(
            short_imperative(lemma, pattern).unwrap_or_else(|| s(system.imperative[0])),
            // do keeps its short a outside dās and dā: dā, date.
            if DO_VERBS.is_match(lemma) { s("ate") } else { s(system.imperative[1]) },
        ))
    };
    let passive = voice == Voice::Transitive;

    let mut blocks: Vec<Block> = if deponent {
        vec![
            Block {
                group: "Indicative",
                tenses: &INDICATIVE_TENSES,
                columns: vec![
                    Some(endings(stem, &system.present_passive)),
                    Some(endings(&s(system.imperfect), &PASSIVE_ENDINGS)),
                    Some(endings(stem, &system.future_passive)),
                    compound(&SUM_PRESENT),
                    compound(&SUM_IMPERFECT),
                    compound(&SUM_FUTURE),
                ],
            },
            Block {
                group: "Subjunctive",
                tenses: &SUBJUNCTIVE_TENSES,
                columns: vec![
                    Some(endings(&s(system.subjunctive), &PASSIVE_ENDINGS)),
                    Some(endings(&s(system.infinitive), &PASSIVE_ENDINGS)),
                    compound(&SUM_SUBJUNCTIVE),
                    compound(&SUM_IMPERFECT_SUBJUNCTIVE),
                ],
            },
        ]
    } else if semi {
        vec![
            Block {
                group: "Indicative",
                tenses: &INDICATIVE_TENSES,
                columns: vec![
                    Some(endings(stem, &system.present)),
                    Some(endings(&s(system.imperfect), &ACTIVE_ENDINGS)),
                    Some(endings(stem, &system.future)),
                    compound(&SUM_PRESENT),
                    compound(&SUM_IMPERFECT),
                    compound(&SUM_FUTURE),
                ],
            },
            Block {
                group: "Subjunctive",
                tenses: &SUBJUNCTIVE_TENSES,
                columns: vec![
                    Some(endings(&s(system.subjunctive), &ACTIVE_ENDINGS)),
                    Some(endings(&s(system.infinitive), &ACTIVE_ENDINGS)),
                    compound(&SUM_SUBJUNCTIVE),
                    compound(&SUM_IMPERFECT_SUBJUNCTIVE),
                ],
            },
        ]
    } else {
        vec![
            Block {
                group: "Indicative active",
                tenses: &INDICATIVE_TENSES,
                columns: vec![
                    Some(endings(stem, &system.present)),
                    Some(endings(&s(system.imperfect), &ACTIVE_ENDINGS)),
                    Some(endings(stem, &system.future)),
                    with_perfect(&PERFECT),
                    with_perfect(&PLUPERFECT),
                    with_perfect(&FUTURE_PERFECT),
                ],
            },
            Block {
                group: "Subjunctive active",
                tenses: &SUBJUNCTIVE_TENSES,
                columns: vec![
                    Some(endings(&s(system.subjunctive), &ACTIVE_ENDINGS)),
                    Some(endings(&s(system.infinitive), &ACTIVE_ENDINGS)),
                    with_perfect(&PERFECT_SUBJUNCTIVE),
                    with_perfect(&PLUPERFECT_SUBJUNCTIVE),
                ],
            },
        ]
    };
    if passive {
        blocks.insert(
            1,
            Block {
                group: "Indicative passive",
                tenses: &INDICATIVE_TENSES,
                columns: vec![
                    Some(endings(stem, &system.present_passive)),
                    Some(endings(&s(system.imperfect), &PASSIVE_ENDINGS)),
                    Some(endings(stem, &system.future_passive)),
                    compound(&SUM_PRESENT),
                    compound(&SUM_IMPERFECT),
                    compound(&SUM_FUTURE),
                ],
            },
        );
        blocks.push(Block {
            group: "Subjunctive passive",
            tenses: &SUBJUNCTIVE_TENSES,
            columns: vec![
                Some(endings(&s(system.subjunctive), &PASSIVE_ENDINGS)),
                Some(endings(&s(system.infinitive), &PASSIVE_ENDINGS)),
                compound(&SUM_SUBJUNCTIVE),
                compound(&SUM_IMPERFECT_SUBJUNCTIVE),
            ],
        });
    }

    let (columns, groups, filled) = lay_out(blocks);

    // A future participle on mortu-: morior, moriturus, not mortuurus. A few verbs build it on the
    // present stem instead: ŏrĭor, ortus, ŏrĭtūrus (not orturus); nascor, nascĭtūrus; fruor, fruĭtūrus;
    // ruo, ruĭtūrus. A header that spells the participle out (pario, partum, pariturus) wins.
    let present_stem_future = pattern != VerbPattern::First
        && PRESENT_STEM_FUTURE.is_match(&fold_latin(lemma).replace('-', ""))
        && !principal.supine_future_only;
    let future = supine.map(|sup| {
        if present_stem_future {
            format!("{stem}itur")
        } else if sup.ends_with('u') {
            format!("{}itur", js::slice_to(sup, -2))
        } else {
            format!("{sup}ur")
        }
    });

    let mut forms = Vec::new();
    if deponent {
        forms.push(form("Present infinitive", s(system.infinitive_passive)));
    } else {
        forms.push(form("Present infinitive", s(system.infinitive)));
        if passive {
            forms.push(form("Present passive infinitive", s(system.infinitive_passive)));
        }
        if let Some(p) = perfect {
            forms.push(form("Perfect infinitive", format!("{p}isse")));
        }
    }
    if passive || deponent || semi {
        if let Some(p) = participle_passive {
            let label = if passive { "Perfect passive infinitive" } else { "Perfect infinitive" };
            forms.push(form(label, format!("{p}us esse")));
        }
    }
    if let Some(f) = &future {
        forms.push(form("Future infinitive", format!("{f}us esse")));
    }
    forms.push(form(
        "Present participle",
        format!("{stem}{0}ns, {stem}{0}ntis", system.participle),
    ));
    if let Some(p) = participle_passive {
        let label = if passive { "Perfect passive participle" } else { "Perfect participle" };
        forms.push(form(label, format!("{p}us, -a, -um")));
    }
    if let Some(f) = &future {
        forms.push(form("Future participle", format!("{f}us, -a, -um")));
    }
    forms.push(form("Gerund", format!("{stem}{}ndi", system.participle)));
    if passive || deponent {
        forms.push(form("Gerundive", format!("{stem}{}ndus, -a, -um", system.participle)));
    }

    let note = if deponent {
        Some(DEPONENT_NOTE)
    } else if semi {
        Some(SEMI_DEPONENT_NOTE)
    } else if voice == Voice::Intransitive {
        Some(INTRANSITIVE_NOTE)
    } else {
        None
    };

    ParadigmTable {
        kind: TableKind::Conjugation,
        columns,
        rows: person_rows(&filled),
        groups: Some(groups),
        imperative,
        forms: Some(forms),
        note: note.map(str::to_string),
    }
}

/// Columns, group headers and the filled columns, skipping the tenses a verb lacks.
fn lay_out(blocks: Vec<Block>) -> (Vec<String>, Vec<Group>, Vec<Vec<String>>) {
    let mut columns = vec!["Person".to_string()];
    let mut groups = Vec::new();
    let mut filled = Vec::new();
    for block in blocks {
        let mut span = 0;
        for (index, forms) in block.columns.into_iter().enumerate() {
            let Some(forms) = forms else { continue };
            columns.push(block.tenses.get(index).copied().unwrap_or("").to_string());
            filled.push(forms);
            span += 1;
        }
        if span > 0 {
            groups.push(Group { label: block.group.to_string(), span });
        }
    }
    (columns, groups, filled)
}

pub fn person_rows(filled: &[Vec<String>]) -> Vec<Row> {
    PERSONS
        .iter()
        .enumerate()
        .map(|(index, label)| row(label, filled.iter().map(|forms| forms.get(index).cloned().unwrap_or_default()).collect()))
        .collect()
}

re!(DIGIT_PIECE, r"^[1-4]$");
re!(SC_END, r"sc$");
re!(AEI_T_START, r"^[aei]t");

/// Full perfect and supine stems from an abbreviated principal-part clause.
pub fn principal_stems(header: &VerbHeader, pattern: VerbPattern, stem: &str, participial: bool) -> PrincipalStems {
    let mut result = PrincipalStems::default();
    let clause = fold_latin(&PARENTHESIS.replace_all(&header.clause, "")).to_lowercase();
    let pieces: Vec<&str> = clause.split(',').map(js::trim).collect();
    // "ex-istĭmo or existŭmo": the stems follow the first spelling, the entry's own lemma.
    let first = pieces
        .first()
        .map(|p| SPACES.replace_all(OR_AND.split(p).next().unwrap_or(""), "").into_owned())
        .unwrap_or_default();
    if first.replace('-', "") != header.lemma {
        return result;
    }

    let hyphen = js::last_index_of(&first, "-");
    let prefix = if hyphen > 0 { js::slice_to(&first, hyphen) } else { String::new() };
    let simplex = if hyphen > 0 { js::slice_from(&first, hyphen + 1) } else { first.clone() };
    if simplex.is_empty() || !stem.starts_with(&prefix) {
        return result;
    }
    let simplex_stem = js::slice_from(stem, js::len(&prefix) as isize);

    for raw in pieces.iter().skip(1) {
        if DIGIT_PIECE.is_match(raw) {
            break;
        }
        let without_sum = SUM_END.replace(raw, "");
        let listed = js::trim(OR_AND.split(&without_sum).next().unwrap_or("")).to_string();
        if !LETTERS.is_match(&listed) {
            continue;
        }
        if participial && listed.ends_with('i') {
            continue;
        }
        // di-stringo, nxi, ctum: a perfect given with its n and a supine without it (districtum).
        let drops_n = listed == "ctum" && pieces.contains(&"nxi") && simplex_stem.ends_with("ng");
        let part = if participial && listed.ends_with("us") { format!("{}um", js::slice_to(&listed, -2)) } else { listed };
        // rē-ĭcĭo, reiēci: the part already carries the prefix.
        // A one-letter prefix must be followed by the simplex's own first letter: ā-vŏco, ātum and
        // ē-rĭpĭo, eptum only happen to start like the prefix. So does a part with no stem left after it:
        // dī-vendo, dĭtum (divenditum); rĕ-corrĭgo, rectum (recorrectum).
        let whole = !prefix.is_empty()
            && part.starts_with(&prefix)
            && js::len(&part) > js::len(&prefix) + 2
            && (js::len(&prefix) > 1 || js::at(&part, 1) == js::at(&simplex, 0))
            && !BARE_FRAGMENT.is_match(&js::slice_from(&part, js::len(&prefix) as isize));
        let join = |piece: &str| -> Option<String> {
            if whole {
                Some(js::slice_from(piece, js::len(&prefix) as isize))
            } else {
                join_principal_part(&simplex, &simplex_stem, piece, pattern)
            }
        };
        if result.perfect.is_none() && part.ends_with('i') && !part.ends_with("re") {
            if let Some(joined) = join(&part).filter(|j| !j.is_empty()) {
                result.perfect = Some(format!("{prefix}{}", js::slice_to(&joined, -1)));
            }
        } else if result.supine.is_none() && (part.ends_with("um") || part.ends_with("urus")) {
            // con-cŭpisco, cŭpīvi, ītum: an inchoative's supine sits on the perfect stem, not on -sc-.
            let inchoative = SC_END.is_match(&simplex_stem)
                && AEI_T_START.is_match(&part)
                && result.perfect.as_deref().is_some_and(|p| p.ends_with(&format!("{}v", js::at(&part, 0))));
            let joined = if drops_n {
                Some(format!("{}{part}", js::slice_to(&simplex_stem, -2)))
            } else if inchoative {
                let perfect = result.perfect.as_deref().unwrap();
                Some(format!("{}{part}", js::slice(perfect, js::len(&prefix) as isize, Some(-2))))
            } else {
                join(&part)
            };
            let Some(joined) = joined.filter(|j| !j.is_empty()) else { continue };
            result.supine_future_only = joined.ends_with("urus");
            let cut = if joined.ends_with("urus") { -4 } else { -2 };
            result.supine = Some(format!("{prefix}{}", js::slice_to(&joined, cut)));
        }
    }
    result
}

/// How a regular perfect or supine ending starts: ămo, āvi; mŏnĕo, ŭi; dēlĕo, ēvi; audĭo, īvi.
fn suffix_vowels(pattern: VerbPattern, part: &str) -> bool {
    let starts = |options: &[&str]| options.iter().any(|o| part.starts_with(o));
    match pattern {
        VerbPattern::First => starts(&["av", "at", "ui", "it"]),
        VerbPattern::Second => starts(&["ui", "it", "ev", "et"]),
        VerbPattern::Third => starts(&["ui", "ut", "iv", "ii", "it"]),
        VerbPattern::ThirdIo => starts(&["ui", "iv", "ii", "it"]),
        VerbPattern::Fourth => starts(&["iv", "ii", "it", "ui"]),
    }
}

/// Prefixes an unhyphenated compound may carry before a full principal part (suspĭcĭo, spexi).
const PREFIXES: &[&str] = &[
    "a", "ab", "abs", "ac", "ad", "af", "ag", "al", "an", "ante", "ap", "ar", "as", "at", "circum", "co", "col", "com", "con", "cor", "de", "di", "dis", "e", "ex", "in", "im",
    "il", "ir", "inter", "intro", "manu", "ob", "oc", "of", "op", "per", "prae", "praeter", "pro", "prod", "re", "red", "se",
    "su", "sub", "suc", "suf", "sup", "sus", "super", "trans", "tra",
];

re!(I_VOWEL_START, r"^i[aeiou]");
re!(VOWEL_START, r"^[aeiou]");
// Consonants and an ending only, never a whole word: xi, nsi, ctum, sum.
re!(BARE_FRAGMENT, r"^[^aeiou]+(?:i|um|urus)$");
re!(ISC_END, r"isc$");
re!(AEI_SC_END, r"[aei]sc$");
re!(I_VIT_START, r"^i[vit]");
re!(TWO_SYLLABLES_AND_ENDING, r"^[^aeiou]+[aeiou]+[^aeiou]+[aeiou]+[^aeiou]+(?:i|um|urus)$");
re!(GU_QU_END, r"([gq])u$");
re!(ONE_SYLLABLE_PART, r"^[aeiou][^aeiou]+(?:i|um|urus)$");
re!(CONSONANT_UI, r"^[^aeiou]ui$");
re!(TWO_CONSONANTS_START, r"^[^aeiou]{2}");
re!(HAS_VOWEL, r"[aeiou]");
re!(X_CT_START, r"^(?:x|ct)");
re!(QU_CT_CGH_END, r"(?:[gq]u|ct|[cgh])$");
re!(QU_CONSONANT_END, r"(?:qu|[^aeiou])$");
re!(VOWEL_END, r"[aeiou]$");

fn join_principal_part(simplex: &str, stem: &str, part: &str, pattern: VerbPattern) -> Option<String> {
    let simplex_len = js::len(simplex) as isize;
    let first = js::at(part, 0);
    // jăcĭo, jēci: consonantal i (folded from j) begins a full form, not an ending;
    // īnĭcĭo, jēci keeps its prefix (inieci).
    if I_VOWEL_START.is_match(part) && js::len(part) >= 3 {
        if I_VOWEL_START.is_match(simplex) {
            return Some(part.to_string());
        }
        let mut at = 1;
        while at < simplex_len - 1 {
            let head = js::slice_to(simplex, at);
            if js::at(simplex, at as usize) == "i" && PREFIXES.contains(&head.as_str()) {
                return Some(head + part);
            }
            at += 1;
        }
    }
    if VOWEL_START.is_match(part) {
        // psallo, i: the ending alone.
        if part == "i" {
            return Some(format!("{stem}{part}"));
        }
        // candesco, ui: the perfect of the verb under the inchoative (candui); a-scisco, īvi, ītum: ascivi.
        if (part == "ui" && AEI_SC_END.is_match(stem)) || (I_VIT_START.is_match(part) && ISC_END.is_match(stem)) {
            return Some(format!("{}{part}", js::slice_to(stem, -3)));
        }
        // in-volvo, ūtum: the v of -lv- becomes the u (involutum).
        if part.starts_with("ut") && stem.ends_with("lv") {
            return Some(format!("{}{part}", js::slice_to(stem, -1)));
        }
        // ămo, āvi; mŏnĕo, ŭi; audĭo, īvi: the regular ending after the stem (stătŭo, ŭi: one u).
        if suffix_vowels(pattern, part) && js::slice_to(part, 2) != js::slice_to(simplex, 2) {
            return Some(if stem.ends_with(&first) {
                format!("{}{part}", js::slice_to(stem, -1))
            } else {
                format!("{stem}{part}")
            });
        }
        // sŭper-illĭno, illĭtum: written in full.
        if js::len(part) >= 5 && part.starts_with(&js::slice_to(simplex, 3)) {
            return Some(part.to_string());
        }
        // ăd-ĭpiscor, eptus and ĭn-unguo, unxi: neither -isc- nor the u of gu belongs to the root.
        let root = GU_QU_END.replace(&ISC_END.replace(stem, ""), "$1").into_owned();
        let vowel = ["a", "e", "i", "o", "u"].iter().map(|letter| js::last_index_of(&root, letter)).max().unwrap_or(-1);
        // intellĕgo, exi; ăpĕrĭo, ĕrŭi; immitto, īsi: the part replaces the stem from its last matching
        // vowel; a part of one syllable replaces only the last one (pĕrĭmo, ēmi: peremi).
        let mut at = js::last_index_of(&root, &first);
        if at > 0 && ONE_SYLLABLE_PART.is_match(part) {
            at = vowel;
        }
        if at > 0 {
            return Some(format!("{}{part}", js::slice_to(&root, at)));
        }
        // ĕmo, ēmi; ardeo, arsi: written in full (but not trans-ădĭgo, actum or sub-ērĭgo, ectum).
        if first == js::at(simplex, 0) && (js::at(part, 1) == js::at(simplex, 1) || vowel <= 0) {
            return Some(part.to_string());
        }
        // dĭrĭmo, ēmi; sŭbĭgo, ēgi: an unhyphenated compound changes its last stem vowel.
        if vowel > 0 {
            return Some(format!("{}{part}", js::slice_to(&root, vowel)));
        }
        // ăgo, ēgi: a full form with a different vowel.
        return if js::len(part) >= 3 { Some(part.to_string()) } else { None };
    }
    // succensĕo, sŭi: the stem's own last consonant, repeated before the ending.
    if CONSONANT_UI.is_match(part) && stem.ends_with(&first) && !stem.ends_with("sc") {
        return Some(format!("{stem}{}", js::slice_from(part, 1)));
    }
    // sĕro, tum: r stays before t (sertum).
    if part == "tum" && stem.ends_with('r') {
        return Some(format!("{stem}{part}"));
    }
    // in-surgo, rectum: surgo is sub + rego, so its r is doubled (insurrectum).
    if part.starts_with("re") && stem.ends_with("surg") {
        return Some(format!("{}{part}", js::slice_to(stem, -1)));
    }
    if !BARE_FRAGMENT.is_match(part) {
        // Written in full after a prefix L&S did not hyphenate: suspĭcĭo, spexi.
        let opening = js::slice_to(part, 2);
        let mut at = 1;
        while at < simplex_len - 1 {
            let head = js::slice_to(simplex, at);
            if js::starts_with_at(simplex, &opening, at as usize) && PREFIXES.contains(&head.as_str()) {
                return Some(head + part);
            }
            at += 1;
        }
        // Written in full: mitto, mīsi; căpĭo, cēpi; con-sisto, stĭti (but not rē-spondĕo, sum).
        if first == js::at(simplex, 0) {
            return Some(part.to_string());
        }
        // tollo, sustŭli, sublātum: a word of its own, on another stem.
        if !simplex.contains(&first) && TWO_SYLLABLES_AND_ENDING.is_match(part) {
            return Some(part.to_string());
        }
    }
    // dē-lĕo, lēvi; jungo, nxi; mănĕo, nsi: join at the consonant the part starts with.
    if BARE_FRAGMENT.is_match(part) {
        // An ending alone joins at the end of the stem, never across a vowel (suspendo, sum is not
        // sus- + sum); the u of gu and qu is no vowel (di-stinguo, nxi; dis-torquĕo, rsi). An ending
        // that opens with two consonants replaces a doubled one (inter-curro, rsum).
        let mut at = js::last_index_of(stem, &first);
        if at > 0 && TWO_CONSONANTS_START.is_match(part) && js::at(stem, at as usize - 1) == first {
            at -= 1;
        }
        if at > 0 && !HAS_VOWEL.is_match(&GU_QU_END.replace(&js::slice_from(stem, at), "$1")) {
            return Some(format!("{}{part}", js::slice_to(stem, at)));
        }
    } else {
        // A doubled consonant stays doubled: ex-pallesco, lui.
        let found = js::index_of(simplex, &first, 1);
        let at = if js::at(simplex, (found + 1) as usize) == first { found + 1 } else { found };
        if at > 0 && (at as usize) < js::len(stem) {
            return Some(format!("{}{part}", js::slice_to(simplex, at)));
        }
    }
    // x and ct absorb a final c, g, h, gu, or qu (dūco, xi; flecto, xi; cŏquo, ctum);
    // other parts replace one consonant (scrībo, psi; sentĭo, si; dē-fendo, sum).
    // misc- loses its whole ending before xt (ad-miscĕo, xtum: admixtum).
    if part.starts_with("xt") && stem.ends_with("sc") {
        return Some(format!("{}{part}", js::slice_to(stem, -2)));
    }
    let ending = if X_CT_START.is_match(part) { &*QU_CT_CGH_END } else { &*QU_CONSONANT_END };
    let bare = ending.replace(stem, "");
    if bare != stem {
        return Some(format!("{bare}{part}"));
    }
    if VOWEL_END.is_match(stem) { Some(format!("{stem}{part}")) } else { None }
}

pub fn decline(singular: Vec<String>, plural: Vec<String>, note: Option<&str>) -> ParadigmTable {
    let rows = CASES
        .iter()
        .enumerate()
        .map(|(index, label)| {
            row(label, vec![singular.get(index).cloned().unwrap_or_default(), plural.get(index).cloned().unwrap_or_default()])
        })
        .collect();
    ParadigmTable::declension(&["Case", "Singular", "Plural"], rows, note.map(str::to_string))
}

pub fn endings(stem: &str, suffixes: &[&str]) -> Vec<String> {
    suffixes.iter().map(|suffix| format!("{stem}{suffix}")).collect()
}

re!(ER_GENITIVE, r"^[a-z]+i$");

/// Oblique stem of an -er/-ir noun from the Lewis & Short genitive fragment.
fn er_stem(word: &str, genitive: &str) -> Option<String> {
    if genitive == "i" {
        return Some(word.to_string());
    }
    if !ER_GENITIVE.is_match(genitive) {
        return None;
    }
    let tail = js::slice_to(genitive, -1);
    if word.ends_with(&tail) {
        return Some(word.to_string());
    }
    let cut = js::last_index_of(word, &js::at(&tail, 0));
    if cut <= 0 {
        return None;
    }
    Some(format!("{}{tail}", js::slice_to(word, cut)))
}

#[cfg(test)]
mod tests {
    use super::*;

    // Checks that the verb-label pattern uses ASCII word boundaries, so v. n. and P. a.v. dep. match but v. ab does not.
    // Rust's regex treats word boundaries differently from JavaScript unless told to use ASCII, which would change which entries count as verbs.
    #[test]
    fn verb_label_uses_ascii_word_boundaries() {
        assert!(VERB_LABEL.is_match("P. a.v. dep."));
        assert!(!VERB_LABEL.is_match("v. ab"));
        assert!(VERB_LABEL.is_match("v. n."));
    }

    // Checks that a verb header is parsed into its clause, conjugation and transitivity, and that the perfect and supine stems are built from the abbreviated parts.
    // Every conjugation table starts from this parse, and it must match the TypeScript result.
    #[test]
    fn parses_verb_headers() {
        let header = parse_verb_header(Some("dūco, xi, ctum, 3, v. a."), "duco").unwrap();
        assert_eq!(header.clause, "dūco, xi, ctum, 3");
        assert_eq!(header.conjugation, 3);
        assert!(!header.intransitive);
        let stems = principal_stems(&header, VerbPattern::Third, "duc", false);
        assert_eq!(stems.perfect.as_deref(), Some("dux"));
        assert_eq!(stems.supine.as_deref(), Some("duct"));
    }

    // Checks that iners and praeceps decline as i-stems (inertium, praecipitia) and princeps as a consonant stem (principum).
    // The i-stems are a word list copied from the TypeScript, and the two must agree or the word pages differ.
    #[test]
    fn tells_i_stem_adjectives_from_consonant_stems() {
        let plural = |orthography: &str, genitive: &str| {
            let table = third_declension_adjective_table(Some(orthography), Some(genitive)).unwrap();
            let last = |label: &str| table.rows.iter().find(|row| row.label == label).unwrap().cells.last().cloned().unwrap();
            (last("Nominative"), last("Genitive"))
        };
        assert_eq!(plural("iners", "ertis"), ("inertia".to_string(), "inertium".to_string()));
        assert_eq!(plural("prae-ceps", "cĭpĭtis"), ("praecipitia".to_string(), "praecipitium".to_string()));
        assert_eq!(plural("exsors", "sortis"), ("exsortia".to_string(), "exsortium".to_string()));
        assert_eq!(plural("princeps", "cĭpis"), ("principa".to_string(), "principum".to_string()));
    }

    // Checks that orior, nascor and ruo build the future participle on the present stem (oriturus, not
    // orturus), while a first-conjugation verb in -orior (glorior) keeps gloriaturus. Mirrors the TypeScript.
    #[test]
    fn builds_present_stem_future_participles() {
        let future = |notes: &str, key: &str| {
            let header = parse_verb_header(Some(notes), key).unwrap();
            let table = conjugation_table(Some(&header)).unwrap();
            table.forms.unwrap().into_iter().find(|form| form.label == "Future participle").map(|form| form.value)
        };
        assert_eq!(future("ŏrĭor, ortus, 4, v. dep.", "orior").as_deref(), Some("oriturus, -a, -um"));
        assert_eq!(future("nascor, nātus, 3, v. dep.", "nascor").as_deref(), Some("nasciturus, -a, -um"));
        assert_eq!(future("ruo, rui, rŭtum, 3, v. n.", "ruo").as_deref(), Some("ruiturus, -a, -um"));
        assert_eq!(future("glōrĭor, ātus, 1, v. dep.", "glorior").as_deref(), Some("gloriaturus, -a, -um"));
    }

    // Checks that the impersonal-passive note is added for intransitive verbs and left off transitive ones.
    // The note explains why the passive is missing, and adding it to transitive verbs would be wrong.
    #[test]
    fn impersonal_passive_note_is_for_intransitive_verbs_only() {
        let intransitive = parse_verb_header(Some("bālo, āvi, ātum, 1, v. n."), "balo");
        let note = conjugation_table(intransitive.as_ref()).unwrap().note;
        assert_eq!(note.as_deref(), Some(INTRANSITIVE_NOTE));
        let transitive = parse_verb_header(Some("dūco, xi, ctum, 3, v. a."), "duco");
        assert_eq!(conjugation_table(transitive.as_ref()).unwrap().note, None);
    }

    // Checks that an -er adjective header records whether the e is kept and gives the clean clause.
    // Whether the e is dropped decides every other form of the adjective.
    #[test]
    fn parses_adjective_headers() {
        let header = parse_adjective_header(Some("pulcher, chra, chrum, adj."), "pulcher").unwrap();
        assert_eq!(header.keeps_e, Some(false));
        assert_eq!(header.clause, "pulcher, chra, chrum");
    }
}
