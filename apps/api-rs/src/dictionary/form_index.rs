//! Port of `form-index.ts`.
//!
//! Every inflected form in the generated paradigm tables, folded (no macrons, lower case,
//! i/j and u/v as the tables spell them), mapped to the entry keys whose tables contain it.
//! Built once on first use: lets a search for "vidit", "regis" or "cepit" find video, rex
//! and capio, which guessing the lemma from the ending cannot.
//!
//! Imperatives (vide, ama, dic) are kept apart: they are short and often spelled like a
//! form of another word (rege is also the ablative of rex), so search ranks an entry found
//! only through its imperative after one whose person or case grid holds the form. The
//! irregular verbs' imperatives (es, ī, fer, nōlī) count as grid forms: those verbs are the
//! common words the spellings stand for (fer is fero, not the subjunctive of for, fārī).
//!
//! Infinitives stand outside the grid, in the table's list of other forms, and are kept apart too.
//! The active and deponent ones (amare, amavisse, mori) name the verb, so search ranks them first:
//! amare is amo before amarus, mori is morior before mos. The passive ones (regi, duci, ferri) are
//! mostly spelled like a form of a common noun, so they rank with the imperatives. Two-word
//! infinitives (amatus esse) are left out: the grid already holds their participle.
//!
//! Participles, gerundives, and gerunds stand in the same list, by their dictionary form ("amans,
//! amantis", "amatus, -a, -um", "amandi"). They are filed by stem, and a search takes the case
//! ending off the form: amantem is amant- plus -em. The vocative in -e (capture, from capturus) is
//! left out: it is rare in Latin, and it spells dozens of English words (capture, picture, culture).

use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

use super::latin::fold_latin;
use super::paradigm::{ParadigmTable, Row};
use super::word::for_each_entry_tables;
use crate::js;

struct FormIndex {
    grid: HashMap<String, Vec<String>>,
    imperative: HashMap<String, Vec<String>>,
    infinitive: HashMap<String, Vec<String>>,
    passive_infinitive: HashMap<String, Vec<String>>,
    /// By stem and dictionary ending: "amans", "amant-is", "amat-us", "amand-i" (participle_stems).
    participle: HashMap<String, Vec<String>>,
}

/// Case endings a participle's stem takes, by the ending its dictionary form shows.
const PARTICIPLE_ENDINGS: [(&str, &[&str]); 3] = [
    ("is", &["is", "i", "em", "e", "es", "ium", "um", "ibus", "ia"]),
    ("us", &["us", "a", "um", "i", "ae", "o", "am", "os", "as", "is", "orum", "arum"]),
    ("i", &["i", "o", "um"]),
];

static INDEX: LazyLock<FormIndex> = LazyLock::new(build_index);

/// Entries whose declension or conjugation grid holds the form (or an irregular verb's imperative).
pub fn entries_with_form(form: &str) -> &'static [String] {
    INDEX.grid.get(&fold_latin(form)).map(Vec::as_slice).unwrap_or(&[])
}

/// Regular verbs that have the form as an imperative and nowhere in their grid.
pub fn entries_with_imperative(form: &str) -> &'static [String] {
    INDEX.imperative.get(&fold_latin(form)).map(Vec::as_slice).unwrap_or(&[])
}

/// Verbs that have the form as an active or deponent infinitive (amare, amavisse, mori, esse).
pub fn entries_with_infinitive(form: &str) -> &'static [String] {
    INDEX.infinitive.get(&fold_latin(form)).map(Vec::as_slice).unwrap_or(&[])
}

/// Verbs that have the form as a present passive infinitive (amari, regi, ferri).
pub fn entries_with_passive_infinitive(form: &str) -> &'static [String] {
    INDEX.passive_infinitive.get(&fold_latin(form)).map(Vec::as_slice).unwrap_or(&[])
}

/// Verbs that have the form as a participle, gerundive, or gerund in any case (amantem, amandum).
pub fn entries_with_participle(form: &str) -> Vec<String> {
    let folded = fold_latin(form);
    let mut keys: Vec<String> = Vec::new();
    let mut add = |stem: &str| {
        for key in INDEX.participle.get(stem).into_iter().flatten() {
            if !keys.contains(key) {
                keys.push(key.clone());
            }
        }
    };
    add(&folded);
    for (dictionary_ending, endings) in PARTICIPLE_ENDINGS {
        for stem in endings.iter().filter_map(|ending| folded.strip_suffix(ending)) {
            add(&format!("{stem}-{dictionary_ending}"));
        }
    }
    keys
}

/// Build the index now (at server start) so the first search does not pay for it.
pub fn warm_form_index() {
    LazyLock::force(&INDEX);
}

fn build_index() -> FormIndex {
    let mut built = FormIndex {
        grid: HashMap::new(),
        imperative: HashMap::new(),
        infinitive: HashMap::new(),
        passive_infinitive: HashMap::new(),
        participle: HashMap::new(),
    };
    fn add(map: &mut HashMap<String, Vec<String>>, form: &str, key: &str) {
        let keys = map.entry(form.to_string()).or_default();
        if keys.last().map(String::as_str) != Some(key) {
            keys.push(key.to_string());
        }
    }
    for_each_entry_tables(|entry| {
        let grid = table_forms(&entry.tables);
        // Insertion order does not matter here: every map value is in entry order either way.
        for form in &grid {
            add(&mut built.grid, form, &entry.key);
        }
        for form in imperative_forms(&entry.tables) {
            if !grid.contains(&form) {
                let map = if entry.irregular { &mut built.grid } else { &mut built.imperative };
                add(map, &form, &entry.key);
            }
        }
        let (active, passive) = infinitive_forms(&entry.tables);
        for form in &active {
            add(&mut built.infinitive, form, &entry.key);
        }
        for form in &passive {
            add(&mut built.passive_infinitive, form, &entry.key);
        }
        for stem in &participle_stems(&entry.tables) {
            add(&mut built.participle, stem, &entry.key);
        }
    });
    built
}

/// Distinct single-word forms in the tables' grids, folded.
pub fn table_forms(tables: &[ParadigmTable]) -> HashSet<String> {
    cell_forms(tables.iter().flat_map(|table| table.rows.iter()))
}

/// Distinct imperative forms in the tables, folded.
pub fn imperative_forms(tables: &[ParadigmTable]) -> HashSet<String> {
    cell_forms(tables.iter().flat_map(|table| table.imperative.iter().flat_map(|i| i.rows.iter())))
}

/// Distinct one-word infinitives in the tables, folded, active then passive ("futūrus esse, fore"
/// gives fore).
pub fn infinitive_forms(tables: &[ParadigmTable]) -> (HashSet<String>, HashSet<String>) {
    let (mut active, mut passive) = (HashSet::new(), HashSet::new());
    for form in tables.iter().flat_map(|table| table.forms.iter().flatten()) {
        if !form.label.ends_with("infinitive") {
            continue;
        }
        for variant in form.value.split([',', '/']) {
            let word = js::trim(variant);
            if word.contains(js::is_space) {
                continue;
            }
            let folded: String = fold_latin(word).chars().filter(char::is_ascii_lowercase).collect();
            if !folded.is_empty() {
                if form.label.contains("passive") { &mut passive } else { &mut active }.insert(folded);
            }
        }
    }
    (active, passive)
}

/// The participles, gerundive, and gerund in the tables, folded, as stem and dictionary ending:
/// "amans, amantis" gives amans and amant-is, "amatus, -a, -um" gives amat-us, "amandi" amand-i.
fn participle_stems(tables: &[ParadigmTable]) -> HashSet<String> {
    let mut stems = HashSet::new();
    for form in tables.iter().flat_map(|table| table.forms.iter().flatten()) {
        let mut parts = form.value.split(',').map(|part| fold_latin(js::trim(part)));
        let first = parts.next().unwrap_or_default();
        if form.label == "Present participle" {
            if let Some(stem) = parts.next().as_deref().and_then(|genitive| genitive.strip_suffix("is")) {
                stems.insert(format!("{stem}-is"));
            }
            stems.insert(first);
        } else if form.label == "Gerund" {
            stems.extend(first.strip_suffix('i').map(|stem| format!("{stem}-i")));
        } else if form.label == "Gerundive" || form.label.ends_with("participle") {
            stems.extend(first.strip_suffix("us").map(|stem| format!("{stem}-us")));
        }
    }
    stems
}

fn cell_forms<'a>(rows: impl Iterator<Item = &'a Row>) -> HashSet<String> {
    let mut forms = HashSet::new();
    for row in rows {
        for cell in &row.cells {
            // Variants are separated by commas or slashes; in a phrase ("amātus sum") only the
            // first word belongs to this entry, the rest is an auxiliary.
            for variant in cell.split([',', '/']) {
                let word = js::trim(variant).split(js::is_space).next().unwrap_or("");
                let folded: String = fold_latin(word).chars().filter(char::is_ascii_lowercase).collect();
                if !folded.is_empty() {
                    forms.insert(folded);
                }
            }
        }
    }
    forms
}
