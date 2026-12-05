//! Port of `match-meta.ts`.

use super::paradigm::{WordClass, classify_part, parse_verb_header};
use crate::js;

fn is_adverb(part_of_speech: Option<&str>) -> bool {
    let lower = part_of_speech.map(|p| js::trim(p).to_lowercase()).unwrap_or_default();
    lower.contains("adverb") || lower.starts_with("adv")
}

/// Declension and conjugation numbers for dictionary match lists (search, suggest).
pub fn paradigm_numbers(
    entry_key: &str,
    part_of_speech: Option<&str>,
    declension: Option<i64>,
    main_notes: Option<&str>,
) -> (Option<i64>, Option<i64>) {
    let class_name = classify_part(part_of_speech);
    if class_name == WordClass::Verb {
        let header = parse_verb_header(main_notes, entry_key);
        return (None, header.map(|h| h.conjugation));
    }
    let keeps =
        matches!(class_name, WordClass::Noun | WordClass::Adjective) || is_adverb(part_of_speech);
    (if keeps { declension } else { None }, None)
}
