//! Port of `gloss-loader.ts`.

use std::collections::HashMap;

use super::db::with_db;
use super::primary_glosses::primary_gloss_text;
use super::suggest::WordSuggestion;

/// Primary headline glosses for many entries in one query (search / suggest lists).
pub fn primary_glosses_by_keys(keys: &[&str]) -> HashMap<String, Option<String>> {
    let mut unique: Vec<&str> = Vec::new();
    for key in keys {
        if !unique.contains(key) {
            unique.push(key);
        }
    }
    let mut result = HashMap::new();
    if unique.is_empty() {
        return result;
    }

    let placeholders = vec!["?"; unique.len()].join(", ");
    let sql = format!(
        "SELECT entry_key, rank, definition FROM curated_definitions WHERE entry_key IN ({placeholders}) ORDER BY entry_key, rank"
    );
    let rows: Vec<(String, i64, String)> = with_db(|db| {
        db.prepare_cached(&sql)
            .and_then(|mut s| {
                s.query_map(rusqlite::params_from_iter(unique.iter()), |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))?
                    .collect()
            })
            .expect("primary glosses query")
    });

    let mut grouped: HashMap<String, Vec<(i64, String)>> = HashMap::new();
    for (key, rank, definition) in rows {
        grouped.entry(key).or_default().push((rank, definition));
    }
    for key in unique {
        let gloss = primary_gloss_text(grouped.get(key).map(Vec::as_slice).unwrap_or(&[]));
        result.insert(key.to_string(), gloss);
    }
    result
}

/// Replaces each match's gloss with its primary headline gloss, when it has one.
pub fn apply_primary_glosses(mut matches: Vec<WordSuggestion>) -> Vec<WordSuggestion> {
    let keys: Vec<&str> = matches.iter().map(|m| m.key.as_str()).collect();
    let glosses = primary_glosses_by_keys(&keys);
    for m in matches.iter_mut() {
        if let Some(Some(gloss)) = glosses.get(&m.key) {
            m.gloss = Some(gloss.clone());
        }
    }
    matches
}
