//! Port of `irregular-nouns.ts`: hand-marked tables for nouns that mix declensions.

use super::paradigm::{ParadigmTable, row};

const CASES: [&str; 7] = ["Nominative", "Genitive", "Dative", "Accusative", "Ablative", "Vocative", "Locative"];

/// Rows past the vocative (the locative) appear only when the singular lists a form for them.
fn table(singular: &[&str], plural: &[&str], note: &str) -> ParadigmTable {
    let count = 6.max(singular.len()).min(CASES.len());
    let rows = CASES[..count]
        .iter()
        .enumerate()
        .map(|(index, label)| {
            row(
                label,
                vec![
                    singular.get(index).copied().unwrap_or("").to_string(),
                    plural.get(index).copied().unwrap_or("").to_string(),
                ],
            )
        })
        .collect();
    ParadigmTable::declension(&["Case", "Singular", "Plural"], rows, Some(note.to_string()))
}

/// A name with no plural: one column of forms.
fn singular_table(singular: &[&str], note: &str) -> ParadigmTable {
    let count = 6.max(singular.len()).min(CASES.len());
    let rows = CASES[..count]
        .iter()
        .enumerate()
        .map(|(index, label)| row(label, vec![singular.get(index).copied().unwrap_or("").to_string()]))
        .collect();
    ParadigmTable::declension(&["Case", "Singular"], rows, Some(note.to_string()))
}

/// Keyed by entry key; shipped as written (macrons included), like the irregular verbs.
pub fn irregular_noun_table(key: &str) -> Option<ParadigmTable> {
    match key {
        "domus" => Some(table(
            &["domus", "domūs", "domuī, domō", "domum", "domō, domū", "domus", "domī"],
            &["domūs", "domuum, domōrum", "domibus", "domōs, domūs", "domibus", "domūs", ""],
            "Mixes the fourth and second declensions. Locative domī (at home); domum (homeward) and domō (from home) need no preposition.",
        )),
        // vās, vāsis in the singular; the plural vāsa, vāsōrum is second declension.
        "vas2" => Some(table(
            &["vās", "vāsis", "vāsī", "vās", "vāse", "vās"],
            &["vāsa", "vāsōrum", "vāsīs", "vāsa", "vāsīs", "vāsa"],
            "Third declension in the singular (vās, vāsis); the plural vāsa, vāsōrum follows the second declension.",
        )),
        // Iuppiter (Iū-piter, "father Jove"): the oblique cases come from the stem Iov-.
        "Juppiter" => Some(singular_table(
            &["Iūppiter", "Iovis", "Iovī", "Iovem", "Iove", "Iūppiter"],
            "Third declension with an irregular nominative: Iūppiter (also spelled Iūpiter) joins Iov- and pater, and every other case is built on the stem Iov-. A name, so it has no plural.",
        )),
        _ => None,
    }
}
