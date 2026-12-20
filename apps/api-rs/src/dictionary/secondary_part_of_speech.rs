//! Port of `secondary-part-of-speech.ts`: the other part of speech of a word Latin uses both
//! ways (senex: noun, also adjective; vicinus: adjective, also noun).

use std::collections::HashMap;
use std::sync::LazyLock;

use super::db::with_db;

/// Filled by db-fixes/0058-noun-and-adjective from its TSV, the one list of these words.
/// Empty when the table is missing (a database from before the fix).
static SECONDARY_BY_KEY: LazyLock<HashMap<String, String>> = LazyLock::new(|| {
    with_db(|db| {
        let table: bool = db
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'secondary_part_of_speech'",
                [],
                |row| row.get::<_, i64>(0),
            )
            .map(|n| n > 0)
            .unwrap_or(false);
        if !table {
            return HashMap::new();
        }
        let mut statement = db
            .prepare("SELECT entry_key, part_of_speech FROM secondary_part_of_speech")
            .expect("secondary part of speech query");
        statement
            .query_map([], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
            })
            .expect("secondary part of speech rows")
            .filter_map(Result::ok)
            .collect()
    })
});

/// "adjective" for senex (a noun also used as an adjective), "noun" for vicinus; None for most words.
pub fn secondary_part_of_speech(entry_key: &str) -> Option<&'static str> {
    SECONDARY_BY_KEY.get(entry_key).map(String::as_str)
}
