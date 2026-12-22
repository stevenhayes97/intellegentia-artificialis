//! Port of `word-origin.ts`: where a word comes from (borrowed, formed from other Latin words, inherited).

use rusqlite::{OptionalExtension, params};
use serde::Serialize;

use super::db::with_db;
use super::latin::{Letterform, format_latin};

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct OriginRoot {
    /// The Latin word as printed.
    pub form: String,
    /// Its entry key; None when several entries share the spelling (link a search instead).
    pub key: Option<String>,
    pub gloss: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WordOrigin {
    /// "borrowed", "greek_name", "formed", "inherited" or "unknown"; None when only Lewis & Short's wording is available.
    pub relation: Option<String>,
    pub language: Option<String>,
    /// The word in the source language, and what it means there.
    pub form: Option<String>,
    pub meaning: Option<String>,
    /// "probable" or "possible"; None when certain.
    pub certainty: Option<String>,
    /// The language that passed the word on to Latin (Hebrew, via Greek).
    pub via: Option<String>,
    pub via_form: Option<String>,
    pub roots: Vec<OriginRoot>,
    pub note: Option<String>,
    /// References a reviewed origin was checked against; None when it comes from Lewis & Short alone.
    pub sources: Option<String>,
    /// Lewis & Short's own etymology, as printed.
    pub lewis_short: Option<String>,
}

/// Where the word comes from, or None when neither Lewis & Short nor a review says.
pub fn word_origin(entry_key: &str, letterform: Letterform) -> Option<WordOrigin> {
    let (mut origin, roots) = with_db(|db| {
        db.prepare_cached(
            "SELECT relation, language, form, meaning, certainty, via, via_form, roots, note, sources, lewis_short \
             FROM word_origins WHERE entry_key = ?",
        )
        .and_then(|mut s| {
            s.query_row([entry_key], |row| {
                let origin = WordOrigin {
                    relation: row.get(0)?,
                    language: row.get(1)?,
                    form: row.get(2)?,
                    meaning: row.get(3)?,
                    certainty: row.get(4)?,
                    via: row.get(5)?,
                    via_form: row.get(6)?,
                    roots: Vec::new(),
                    note: row.get(8)?,
                    sources: row.get(9)?,
                    lewis_short: row.get(10)?,
                };
                Ok((origin, row.get::<_, Option<String>>(7)?))
            })
            .optional()
        })
        .expect("word origin query")
    })?;
    // Stored as "ob>ob|caput>caput": printed form, then entry key when one entry matches.
    if let Some(roots) = roots {
        origin.roots = roots
            .split('|')
            .map(|root| {
                let (form, key) = match root.split_once('>') {
                    Some((form, key)) => (form, Some(key.to_string())),
                    None => (root, None),
                };
                let gloss = key.as_deref().and_then(first_gloss);
                OriginRoot { form: format_latin(form, letterform), key, gloss }
            })
            .collect();
    }
    Some(origin)
}

fn first_gloss(entry_key: &str) -> Option<String> {
    with_db(|db| {
        db.prepare_cached("SELECT definition FROM curated_definitions WHERE entry_key = ? ORDER BY rank LIMIT 1")
            .and_then(|mut s| s.query_row(params![entry_key], |row| row.get(0)).optional())
            .expect("origin gloss query")
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    // Checks that philosophia is borrowed from Greek and shows the Greek word.
    // Greek loans are the most common origin a learner will look for.
    #[test]
    fn philosophia_is_borrowed_from_greek() {
        let origin = word_origin("philosophia", Letterform::I).expect("philosophia");
        assert_eq!(origin.relation.as_deref(), Some("borrowed"));
        assert_eq!(origin.language.as_deref(), Some("Greek"));
        assert_eq!(origin.form.as_deref(), Some("φιλοσοφία"));
    }

    // Checks that a compound lists its parts with their entry keys, spelled in the chosen letterform.
    // The parts are links, and must match the spelling on the rest of the page.
    #[test]
    fn compounds_list_their_parts() {
        let roots = |letterform| word_origin("subjugus", letterform).expect("subjugus").roots;
        assert_eq!(roots(Letterform::I)[1].form, "iugum");
        assert_eq!(roots(Letterform::J)[1].form, "jugum");
        assert_eq!(roots(Letterform::I)[1].key.as_deref(), Some("jugum"));
    }

    // Checks that an entry with no known origin has none.
    // The section must not appear empty.
    #[test]
    fn no_origin_is_none() {
        assert_eq!(word_origin("no-such-entry", Letterform::I), None);
    }
}
