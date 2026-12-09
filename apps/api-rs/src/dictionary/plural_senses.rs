//! Port of `plural-senses.ts`: nouns whose plural has its own meaning (castrum, a fort; castra, a camp).

use std::sync::LazyLock;

use regex::Regex;
use serde::Serialize;

use super::db::with_db;
use super::latin::{Letterform, format_latin};

/// A run of an example sentence; `marked` is set on the plural word.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct PluralExampleSegment {
    pub text: String,
    pub marked: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct PluralExample {
    /// Plain sentence, without marks.
    pub latin: String,
    pub english: String,
    pub segments: Vec<PluralExampleSegment>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct PluralForm {
    /// The plural form, e.g. castra.
    pub plural: String,
    /// What the plural means, e.g. "a military camp".
    pub meaning: String,
    pub example: Option<PluralExample>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct PluralSenses {
    /// What the singular means, for contrast.
    pub singular: Option<String>,
    /// Usually one form; locus has two (loca, places; loci, passages).
    pub forms: Vec<PluralForm>,
    pub note: Option<String>,
}

struct PluralRow {
    plural: String,
    singular: Option<String>,
    meaning: String,
    latin: Option<String>,
    english: Option<String>,
    note: Option<String>,
}

/// `[castra]` marks the plural word in an example.
static PLURAL_MARK: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\[([^\]]+)\]").unwrap());

/// Split `Milites [castra] posuerunt.` into plain and marked runs.
pub fn parse_plural_example(marked: &str, letterform: Letterform) -> Vec<PluralExampleSegment> {
    let mut segments = Vec::new();
    let mut last = 0;
    for caps in PLURAL_MARK.captures_iter(marked) {
        let whole = caps.get(0).unwrap();
        if whole.start() > last {
            segments.push(PluralExampleSegment { text: format_latin(&marked[last..whole.start()], letterform), marked: false });
        }
        segments.push(PluralExampleSegment { text: format_latin(&caps[1], letterform), marked: true });
        last = whole.end();
    }
    if last < marked.len() {
        segments.push(PluralExampleSegment { text: format_latin(&marked[last..], letterform), marked: false });
    }
    segments
}

pub fn load_plural_senses(entry_key: &str, letterform: Letterform) -> Option<PluralSenses> {
    let rows = with_db(|db| {
        db.prepare_cached(
            "SELECT plural, singular, meaning, latin, english, note \
             FROM curated_plural_senses WHERE entry_key = ? ORDER BY rank",
        )
        .and_then(|mut s| {
            s.query_map([entry_key], |row| {
                Ok(PluralRow {
                    plural: row.get(0)?,
                    singular: row.get(1)?,
                    meaning: row.get(2)?,
                    latin: row.get(3)?,
                    english: row.get(4)?,
                    note: row.get(5)?,
                })
            })?
            .collect::<rusqlite::Result<Vec<_>>>()
        })
        .expect("plural senses query")
    });
    let first = rows.first()?;
    let singular = blank_to_none(first.singular.clone());
    let note = blank_to_none(first.note.clone());
    let forms = rows
        .into_iter()
        .map(|row| {
            let latin = blank_to_none(row.latin);
            let english = blank_to_none(row.english);
            let example = match (latin, english) {
                (Some(latin), Some(english)) => {
                    let segments = parse_plural_example(&latin, letterform);
                    let latin = segments.iter().map(|segment| segment.text.as_str()).collect::<String>();
                    Some(PluralExample { latin, english, segments })
                }
                _ => None,
            };
            PluralForm { plural: format_latin(&row.plural, letterform), meaning: row.meaning, example }
        })
        .collect();
    Some(PluralSenses { singular, forms, note })
}

fn blank_to_none(value: Option<String>) -> Option<String> {
    value.filter(|text| !text.trim().is_empty())
}

#[cfg(test)]
mod tests {
    use super::*;

    // Checks that castrum lists its plural castra with the meaning a military camp and an example that marks castra.
    // Words that change meaning in the plural confuse learners, and this is the classic example.
    #[test]
    fn castrum_has_a_plural_meaning() {
        let senses = load_plural_senses("castrum", Letterform::I).expect("castrum");
        assert_eq!(senses.singular.as_deref(), Some("a fort, any fortified place"));
        assert_eq!(senses.forms.len(), 1);
        assert_eq!(senses.forms[0].plural, "castra");
        assert_eq!(senses.forms[0].meaning, "a military camp");
        let example = senses.forms[0].example.as_ref().expect("example");
        assert_eq!(example.latin, "Milites castra posuerunt.");
        assert!(example.segments.iter().any(|segment| segment.marked && segment.text == "castra"));
    }

    // Checks that locus lists both its plurals, loca and loci.
    // Locus has two plurals with different meanings.
    #[test]
    fn locus_has_two_plurals() {
        let senses = load_plural_senses("locus", Letterform::I).expect("locus");
        let plurals: Vec<_> = senses.forms.iter().map(|form| form.plural.as_str()).collect();
        assert_eq!(plurals, ["loca", "loci"]);
    }

    // Checks that plural examples follow the chosen letterform (coniecerunt or conjecerunt).
    // Examples must use the same spelling as the rest of the page.
    #[test]
    fn examples_follow_the_letterform() {
        let senses = load_plural_senses("vinculum", Letterform::I).expect("vinculum");
        assert_eq!(senses.forms[0].example.as_ref().unwrap().latin, "Captivum in vincula coniecerunt.");
        let senses = load_plural_senses("vinculum", Letterform::J).expect("vinculum");
        assert_eq!(senses.forms[0].example.as_ref().unwrap().latin, "Captivum in vincula conjecerunt.");
    }

    // Checks that an ordinary noun has no plural senses.
    // The section must only appear for words that need it.
    #[test]
    fn ordinary_nouns_have_none() {
        assert_eq!(load_plural_senses("puella", Letterform::I), None);
    }
}
