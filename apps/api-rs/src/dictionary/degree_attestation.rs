//! Port of `degree-attestation.ts`.

use std::collections::HashSet;
use std::sync::LazyLock;

use regex::Regex;

use super::db::with_db;
use super::latin::fold_latin;

/// Comparative and superlative forms that Lewis & Short actually quotes or names anywhere in
/// the dictionary (headers, definitions and citations), so an adjective is only shown a degree
/// table when its degree is attested. `(?-u:\b)` is JavaScript's ASCII word boundary.
static DEGREE_TOKEN: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"[a-z]+(?:ior|iorem|iore|iores|ioris|iori|iorum|ioribus|iora|ius|(?:issim|rim|lim)[a-z]{1,4})(?-u:\b)")
        .unwrap()
});

/// Built once, on first use.
static TOKENS: LazyLock<HashSet<String>> = LazyLock::new(|| {
    let mut found = HashSet::new();
    let mut scan = |text: Option<String>| {
        if let Some(text) = text {
            for token in DEGREE_TOKEN.find_iter(&fold_latin(&text)) {
                found.insert(token.as_str().to_string());
            }
        }
    };
    with_db(|db| {
        for sql in ["SELECT sense_text FROM senses", "SELECT main_notes FROM entries"] {
            let mut statement = db.prepare(sql).expect("prepare degree scan");
            let rows = statement.query_map([], |row| row.get::<_, Option<String>>(0)).expect("degree scan");
            for text in rows {
                scan(text.expect("degree scan row"));
            }
        }
    });
    found
});

/// True when the dictionary text contains this inflected form (vowel marks and i/j ignored).
pub fn is_attested_degree_form(form: &str) -> bool {
    TOKENS.contains(&fold_latin(form))
}
