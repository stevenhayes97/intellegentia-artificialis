//! In-memory index of `entries.entry_key`, so lookups that SQLite answers with a full table scan
//! (`lower(entry_key) = ...`, `GLOB ... || '[0-9]*'`, `COLLATE NOCASE`) become hash lookups.
//!
//! Results match the SQL exactly: SQLite's `lower()` and NOCASE fold ASCII letters only, and
//! rows come back in the order the scan would return them (rowid order for the table scan).

use std::collections::HashMap;
use std::sync::LazyLock;

use super::db::with_db;

pub struct KeyIndex {
    /// `lower(entry_key)` and every prefix of it that ends right before an ASCII digit, so
    /// `lower(key) = v OR lower(key) GLOB v || '[0-9]*'` is one lookup of `v`. Rowids ascend.
    candidates: HashMap<String, Vec<i64>>,
    /// `lower(entry_key)` to the keys equal to it under NOCASE.
    nocase: HashMap<String, Vec<String>>,
}

/// SQLite's built-in `lower()` (without ICU): ASCII letters only.
pub fn sqlite_lower(value: &str) -> String {
    value.to_ascii_lowercase()
}

static INDEX: LazyLock<KeyIndex> = LazyLock::new(|| {
    let keys: Vec<(i64, String)> = with_db(|db| {
        let mut statement = db.prepare("SELECT rowid, entry_key FROM entries ORDER BY rowid").expect("entry keys query");
        statement
            .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))
            .and_then(|rows| rows.collect())
            .expect("entry keys")
    });
    KeyIndex::build(keys)
});

impl KeyIndex {
    fn build(keys: Vec<(i64, String)>) -> Self {
        let mut candidates: HashMap<String, Vec<i64>> = HashMap::new();
        let mut nocase: HashMap<String, Vec<String>> = HashMap::new();
        for (rowid, key) in keys {
            let lowered = sqlite_lower(&key);
            for (at, byte) in lowered.bytes().enumerate() {
                if byte.is_ascii_digit() {
                    candidates.entry(lowered[..at].to_string()).or_default().push(rowid);
                }
            }
            candidates.entry(lowered.clone()).or_default().push(rowid);
            nocase.entry(lowered).or_default().push(key);
        }
        // A prefix and the full key are different strings, so a rowid appears at most once per
        // entry; rows were read in rowid order, so each list is already sorted.
        Self { candidates, nocase }
    }

    /// Rowids where `lower(entry_key) = lower(variant) OR lower(entry_key) GLOB lower(variant) || '[0-9]*'`,
    /// or `None` when `variant` holds a GLOB metacharacter and the caller must ask SQLite.
    fn candidate_rowids(&self, variant: &str) -> Option<&[i64]> {
        if variant.contains(['*', '?', '[', ']']) {
            return None;
        }
        Some(self.candidates.get(&sqlite_lower(variant)).map_or(&[], Vec::as_slice))
    }

    fn nocase_keys(&self, key: &str) -> &[String] {
        self.nocase.get(&sqlite_lower(key)).map_or(&[], Vec::as_slice)
    }
}

pub fn candidate_rowids(variant: &str) -> Option<&'static [i64]> {
    INDEX.candidate_rowids(variant)
}

/// Keys equal to `key` under `COLLATE NOCASE`.
pub fn nocase_keys(key: &str) -> &'static [String] {
    INDEX.nocase_keys(key)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn index() -> KeyIndex {
        KeyIndex::build(
            ["cano", "amo1", "amo2", "Amor", "Roma", "roma2", "a1b2", "viden'?"]
                .iter()
                .enumerate()
                .map(|(rowid, key)| (rowid as i64 + 1, key.to_string()))
                .collect(),
        )
    }

    // Checks that the in-memory key index returns the same candidate rows, in the same order, as the SQL query it replaces, including GLOB matches on trailing digits and no answer for keys the query cannot handle.
    // The index exists only to speed up lookups, so any difference from the SQL would change search results.
    #[test]
    fn matches_the_sql_candidate_query() {
        let index = index();
        assert_eq!(index.candidate_rowids("amo"), Some(&[2, 3][..]));
        assert_eq!(index.candidate_rowids("AMOR"), Some(&[4][..]));
        assert_eq!(index.candidate_rowids("roma"), Some(&[5, 6][..]));
        // GLOB 'a1b' || '[0-9]*' matches a1b2, and 'a' || '[0-9]*' matches it too.
        assert_eq!(index.candidate_rowids("a1b"), Some(&[7][..]));
        assert_eq!(index.candidate_rowids("a"), Some(&[7][..]));
        assert_eq!(index.candidate_rowids("am"), Some(&[][..]));
        assert_eq!(index.candidate_rowids("viden'?"), None);
    }

    // Checks that case folding only affects ASCII letters, like SQLite's NOCASE and lower().
    // Folding accented letters would match rows that the original SQL never matched.
    #[test]
    fn folds_ascii_only_like_nocase() {
        let index = index();
        assert_eq!(index.nocase_keys("ROMA"), ["Roma".to_string()]);
        assert!(index.nocase_keys("RÔMA").is_empty());
        assert_eq!(sqlite_lower("ĀMO"), "Āmo");
    }
}
