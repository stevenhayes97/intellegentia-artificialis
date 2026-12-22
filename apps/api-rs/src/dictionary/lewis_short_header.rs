//! Port of `lewis-short-header.ts`: an article's opening line as Lewis & Short prints it, for
//! the entries whose senses leave part of it out (db-fixes/0064 builds the table).

use std::collections::HashMap;
use std::sync::LazyLock;

use super::db::with_db;

static HEADERS: LazyLock<HashMap<String, String>> = LazyLock::new(|| {
    with_db(|db| {
        let mut statement = db
            .prepare("SELECT entry_key, header FROM lewis_short_headers")
            .expect("the dictionary has a lewis_short_headers table (db-fixes/0064)");
        statement
            .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))
            .expect("read lewis_short_headers")
            .collect::<Result<_, _>>()
            .expect("read lewis_short_headers")
    })
});

/// The entry's opening line, or None when the senses already hold the whole article.
pub fn lewis_short_header(key: &str) -> Option<String> {
    HEADERS.get(key).cloned()
}
