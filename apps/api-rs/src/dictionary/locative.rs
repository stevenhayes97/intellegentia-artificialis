//! Port of `locative.ts`: the Locative row for towns, cities, small islands and domus, rūs, humus.

use std::sync::LazyLock;

use rusqlite::OptionalExtension;

use super::db::with_db;
use super::latin::fold_latin;
use super::paradigm::{ParadigmTable, TableKind, row};
use crate::js;
use crate::regex_js;

/// Common nouns with a locative. domus is hand-marked in irregular_nouns.
const COMMON_LOCATIVES: &[&str] = &["domus", "rus", "humus"];

/// Towns and islands whose Lewis & Short sense does not open with "a town", "an island" and so on.
const EXTRA_PLACES: &[&str] = &[
    "Carthago1", "Troja", "Tyrus", "Damascus", "Caere", "Firmum", "Demetrias", "Setia", "Sicca", "Lupiae", "Lilybaeum",
    "Lipara1", "Samos", "Misenum", "Pisae", "Ilium1", "Astypalaea",
];

/// Large islands, which take in + ablative (in Siciliā) rather than a locative.
const LARGE_ISLANDS: &[&str] = &[
    "Sicilia", "Sardinia", "Corsica", "Britannia", "Hibernia", "Euboea", "Taprobane", "Thule", "Balcia", "Berrice",
    "Cephalenia",
];

// Leading Greek or notes before the English: "= Κόρινθος, Corinth, a …", "Lit., Tyre, a …".
static LEAD_IN: LazyLock<regex::Regex> =
    LazyLock::new(|| regex::Regex::new(r"^\s*(?:=\s*[^,]*,|(?:Lit|Plur|Masc|Fem|Gr|Heb)\.[^,]*,)\s*").unwrap());

// Words that end the description before a place noun: "a part of the city", "a people whose capital".
const STOP: &str = "of|in|on|at|near|with|by|to|from|after|whose|which|who|whom|its|their|called|name|part|people|tribe|inhabitants|king|son|daughter|country|province|district|region|river|mountain|gate|large|largest";

// JavaScript's \w and \b are ASCII.
static PLACE_HEAD: LazyLock<fancy_regex::Regex> = LazyLock::new(|| {
    // `\w` inside a class, and `\b` after a word that ends in a letter: no word char follows.
    let w = "A-Za-z0-9_";
    let end = "(?![A-Za-z0-9_])";
    regex_js::compile(&format!(
        r"^(?:[A-Z][{w}'-]*(?:\s+[A-Z][{w}'-]*)*,\s*)?(?:(?:[Tt]he|[Aa]n?)\s+)?(?:(?!(?:{STOP}){end})[{w}'-]+\s+){{0,4}}?(?:[a-z]+-)?(?:town|city|capital|colony|island|isle|municipium|seaport|port|stronghold|fortress){end}"
    ))
});

/// Whether Lewis & Short's first sense describes the entry as a town, city or small island.
pub fn describes_town_or_island(sense: &str) -> bool {
    let mut text = js::trim(sense).to_string();
    for _ in 0..3 {
        let next = LEAD_IN.replace(&text, "").into_owned();
        if next == text {
            break;
        }
        text = next;
    }
    regex_js::test(&PLACE_HEAD, &text)
}

fn first_sense(entry_key: &str) -> Option<String> {
    with_db(|db| {
        db.prepare_cached(
            "SELECT sense_text FROM senses
             WHERE entry_key = ? AND trim(coalesce(sense_text, '')) <> ''
             ORDER BY sort_key
             LIMIT 1",
        )
        .and_then(|mut statement| statement.query_row([entry_key], |row| row.get::<_, Option<String>>(0)).optional())
        .ok()
        .flatten()
        .flatten()
    })
}

/// Whether the noun has a locative: a common noun in the short list, or a town, city or small island.
pub fn has_locative(entry_key: &str) -> bool {
    if COMMON_LOCATIVES.contains(&entry_key) {
        return true;
    }
    if !js::starts_upper(entry_key) {
        return false;
    }
    if LARGE_ISLANDS.contains(&entry_key) {
        return false;
    }
    if EXTRA_PLACES.contains(&entry_key) {
        return true;
    }
    first_sense(entry_key).is_some_and(|sense| describes_town_or_island(&sense))
}

#[derive(Clone, Copy)]
enum LocativePattern {
    Plural,
    Genitive,
    Third,
}

const LEAD: &str = "Locative: \"at\" or \"in\" a town, city or small island, with no preposition.";

fn locative_note(pattern: LocativePattern) -> String {
    match pattern {
        LocativePattern::Plural => format!("{LEAD} A plural place name uses its ablative plural form (Athēnīs, at Athens), not the genitive."),
        LocativePattern::Genitive => format!("{LEAD} For a singular first- or second-declension name it has the same form as the genitive singular (Rōmae, at Rome)."),
        LocativePattern::Third => format!("{LEAD} A third-declension name uses its dative or ablative singular form (Carthāginī or Carthāgine, at Carthage), not the genitive."),
    }
}

fn cell_of(table: &ParadigmTable, label: &str, column: usize) -> String {
    table
        .rows
        .iter()
        .find(|row| row.label == label)
        .and_then(|row| row.cells.get(column))
        .map(|cell| js::trim(cell).to_string())
        .unwrap_or_default()
}

struct LocativeForm {
    singular: String,
    plural: String,
    pattern: LocativePattern,
}

/// The locative form read off a finished declension table, or None when its pattern has none we can state.
fn locative_form(table: &ParadigmTable) -> Option<LocativeForm> {
    if table.kind != TableKind::Declension {
        return None;
    }
    let first = table.columns.get(1).map(String::as_str);
    let second = table.columns.get(2).map(String::as_str);
    if first == Some("Plural") && second.is_none() {
        let ablative = cell_of(table, "Ablative", 0);
        if ablative.is_empty() {
            return None;
        }
        return Some(LocativeForm { singular: String::new(), plural: ablative, pattern: LocativePattern::Plural });
    }
    if first != Some("Singular") || second != Some("Plural") {
        return None;
    }

    let genitive = cell_of(table, "Genitive", 0);
    let folded = fold_latin(&genitive);
    if genitive.is_empty() || genitive.contains(',') {
        return None;
    }
    if folded.ends_with("ae") || (folded.ends_with('i') && !folded.ends_with("ei")) {
        return Some(LocativeForm { singular: genitive, plural: String::new(), pattern: LocativePattern::Genitive });
    }
    if folded.ends_with("is") {
        let dative = cell_of(table, "Dative", 0);
        let ablative = cell_of(table, "Ablative", 0);
        if dative.is_empty() || !fold_latin(&dative).ends_with('i') {
            return None;
        }
        let forms = if !ablative.is_empty() && ablative != dative { format!("{dative}, {ablative}") } else { dative };
        return Some(LocativeForm { singular: forms, plural: String::new(), pattern: LocativePattern::Third });
    }
    None
}

/// Add a Locative row (after Vocative) to the table of a noun that has one.
pub fn with_locative(table: Option<ParadigmTable>, entry_key: &str) -> Option<ParadigmTable> {
    let mut table = table?;
    if table.kind != TableKind::Declension {
        return Some(table);
    }
    if table.rows.iter().any(|row| row.label == "Locative") {
        return Some(table);
    }
    if !has_locative(entry_key) {
        return Some(table);
    }
    let Some(form) = locative_form(&table) else { return Some(table) };
    let cells = if table.columns.len() == 2 { vec![form.plural] } else { vec![form.singular, form.plural] };
    let note = if COMMON_LOCATIVES.contains(&entry_key) {
        table.note.clone()
    } else {
        let parts: Vec<String> = [table.note.clone(), Some(locative_note(form.pattern))]
            .into_iter()
            .flatten()
            .filter(|part| !part.is_empty())
            .collect();
        Some(parts.join(" "))
    };
    table.rows.push(row("Locative", cells));
    if let Some(note) = note.filter(|n| !n.is_empty()) {
        table.note = Some(note);
    }
    Some(table)
}

#[cfg(test)]
mod tests {
    use super::*;

    // Checks that descriptions of towns and islands are recognized, including plural names and Greek cross-references, while peoples, districts and a townsman are not.
    // The locative row is added from this test, and a false match would give a locative to words that have none.
    #[test]
    fn reads_place_descriptions() {
        assert!(describes_town_or_island("a town of Latium"));
        assert!(describes_town_or_island("= Κόρινθος, Corinth, a celebrated city"));
        assert!(describes_town_or_island("Plur., a town in Campania"));
        assert!(!describes_town_or_island("a people whose capital was Rome"));
        assert!(!describes_town_or_island("a part of the city"));
        assert!(!describes_town_or_island("a townsman"));
    }
}
