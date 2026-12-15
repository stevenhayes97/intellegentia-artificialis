//! Port of `entry-reference.ts`: entries that are not words with a meaning of their own
//! (db-fixes/0052 builds the `entry_references` table).

use std::collections::HashMap;
use std::sync::LazyLock;

use serde::Serialize;

use super::db::with_db;
use super::latin::{Letterform, format_latin};

/// `spurious`: a false reading, corrupt word or assumed form; `see`: the entry only points to
/// another; `same_as`: it only equates itself with another; `see_end`: its meaning is at the
/// end of another article.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum EntryReferenceRelation {
    Spurious,
    See,
    SameAs,
    SeeEnd,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EntryReference {
    pub relation: EntryReferenceRelation,
    /// The target as Lewis & Short prints it; None for spurious entries.
    pub target: Option<String>,
    /// The target's entry key when one entry matches; None when ambiguous or missing.
    pub target_key: Option<String>,
    /// The section the pointer names ("II. E.", "P. a."), if any.
    pub detail: Option<String>,
}

struct ReferenceRow {
    relation: EntryReferenceRelation,
    target: Option<String>,
    target_key: Option<String>,
    detail: Option<String>,
}

static REFERENCES: LazyLock<HashMap<String, ReferenceRow>> = LazyLock::new(|| {
    with_db(|db| {
        let mut statement = db
            .prepare("SELECT entry_key, relation, target, target_key, detail FROM entry_references")
            .expect("the dictionary has an entry_references table (db-fixes/0052)");
        statement
            .query_map([], |row| {
                let relation = match row.get::<_, String>(1)?.as_str() {
                    "spurious" => EntryReferenceRelation::Spurious,
                    "same_as" => EntryReferenceRelation::SameAs,
                    "see_end" => EntryReferenceRelation::SeeEnd,
                    _ => EntryReferenceRelation::See,
                };
                Ok((
                    row.get::<_, String>(0)?,
                    ReferenceRow { relation, target: row.get(2)?, target_key: row.get(3)?, detail: row.get(4)? },
                ))
            })
            .expect("read entry_references")
            .collect::<Result<_, _>>()
            .expect("read entry_references")
    })
});

/// What the entry points to instead of having a meaning of its own, or None for an ordinary entry.
pub fn entry_reference(key: &str, letterform: Letterform) -> Option<EntryReference> {
    let row = REFERENCES.get(key)?;
    Some(EntryReference {
        relation: row.relation,
        target: row.target.as_deref().map(|target| format_latin(target, letterform)),
        target_key: row.target_key.clone(),
        detail: row.detail.clone(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    // Checks the three kinds of marked entry and an ordinary word, so the Rust word page and
    // search results carry the same reference as the TypeScript ones.
    #[test]
    fn marks_pointers_and_spurious_entries() {
        let abjicio = entry_reference("abjicio", Letterform::J).unwrap();
        assert_eq!(abjicio.relation, EntryReferenceRelation::See);
        assert_eq!(abjicio.target_key.as_deref(), Some("abicio"));
        // "ācre, v. 2. acer" + "Fin.": the homograph number picks acer2.
        let acre = entry_reference("acre", Letterform::I).unwrap();
        assert_eq!(acre.relation, EntryReferenceRelation::SeeEnd);
        assert_eq!(acre.target_key.as_deref(), Some("acer2"));
        let acclamito = entry_reference("acclamito", Letterform::I).unwrap();
        assert_eq!(acclamito.relation, EntryReferenceRelation::Spurious);
        assert_eq!(acclamito.target, None);
        assert!(acclamito.detail.unwrap().contains("false read."));
        assert_eq!(entry_reference("amo", Letterform::I), None);
    }
}
