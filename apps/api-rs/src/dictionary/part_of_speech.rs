//! Port of `part-of-speech.ts`.

use std::sync::LazyLock;

use regex::Regex;
use serde::Serialize;

use super::paradigm::{WordClass, classify_part, parse_adjective_header};
use super::secondary_part_of_speech::secondary_part_of_speech;
use crate::js;

/// Part of speech shown to learners. `WordClass` only separates the words that get
/// paradigm tables (noun, verb, adjective) from everything else; this names the rest.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub enum PartOfSpeech {
    #[serde(rename = "noun")]
    Noun,
    #[serde(rename = "verb")]
    Verb,
    #[serde(rename = "adjective")]
    Adjective,
    #[serde(rename = "participle")]
    Participle,
    #[serde(rename = "participial adjective")]
    ParticipialAdjective,
    #[serde(rename = "adverb")]
    Adverb,
    #[serde(rename = "pronoun")]
    Pronoun,
    #[serde(rename = "preposition")]
    Preposition,
    #[serde(rename = "conjunction")]
    Conjunction,
    #[serde(rename = "interjection")]
    Interjection,
    #[serde(rename = "numeral")]
    Numeral,
    #[serde(rename = "particle")]
    Particle,
    #[serde(rename = "prefix")]
    Prefix,
    #[serde(rename = "suffix")]
    Suffix,
    #[serde(rename = "phrase")]
    Phrase,
    #[serde(rename = "letter")]
    Letter,
}

impl PartOfSpeech {
    pub fn as_str(self) -> &'static str {
        use PartOfSpeech::*;
        match self {
            Noun => "noun",
            Verb => "verb",
            Adjective => "adjective",
            Participle => "participle",
            ParticipialAdjective => "participial adjective",
            Adverb => "adverb",
            Pronoun => "pronoun",
            Preposition => "preposition",
            Conjunction => "conjunction",
            Interjection => "interjection",
            Numeral => "numeral",
            Particle => "particle",
            Prefix => "prefix",
            Suffix => "suffix",
            Phrase => "phrase",
            Letter => "letter",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        use PartOfSpeech::*;
        Some(match value {
            "noun" => Noun,
            "verb" => Verb,
            "adjective" => Adjective,
            "participle" => Participle,
            "participial adjective" => ParticipialAdjective,
            "adverb" => Adverb,
            "pronoun" => Pronoun,
            "preposition" => Preposition,
            "conjunction" => Conjunction,
            "interjection" => Interjection,
            "numeral" => Numeral,
            "particle" => Particle,
            "prefix" => Prefix,
            "suffix" => Suffix,
            "phrase" => Phrase,
            "letter" => Letter,
            _ => return None,
        })
    }
}

// Lewis & Short abbreviations, as the converter left them at the start of the label.
static ABBREVIATIONS: LazyLock<Vec<(Regex, PartOfSpeech)>> = LazyLock::new(|| {
    [
        (r"(?i)^v\.\s", PartOfSpeech::Verb),
        (r"(?i)^p\.\s*a\.", PartOfSpeech::ParticipialAdjective),
        (r"(?i)^part(?:iciple|\.)", PartOfSpeech::Participle),
        (r"(?i)^adv", PartOfSpeech::Adverb),
        (r"(?i)^adj", PartOfSpeech::Adjective),
        (r"(?i)^subst", PartOfSpeech::Noun),
        (r"(?i)^prep", PartOfSpeech::Preposition),
        (r"(?i)^conj", PartOfSpeech::Conjunction),
        (r"(?i)^interj", PartOfSpeech::Interjection),
        (r"(?i)^pron", PartOfSpeech::Pronoun),
        (r"(?i)^num", PartOfSpeech::Numeral),
    ]
    .into_iter()
    .map(|(pattern, label)| (Regex::new(pattern).unwrap(), label))
    .collect()
});

/// Canonical part of speech for an entry, or None when the dictionary gives none.
///
/// The converter concatenated every label it found in the article (`adv.prep.`,
/// `v. a.P. a.adv.`), so the first label is taken as the headword's own (verbs
/// whose first label belonged to a derived word are relabelled by db-fixes/0017).
/// A substantive whose header gives adjective endings is an adjective.
pub fn part_of_speech_label(entry_key: &str, part_of_speech: Option<&str>, main_notes: Option<&str>) -> Option<PartOfSpeech> {
    let raw = part_of_speech.map(js::trim).unwrap_or("");
    if raw.is_empty() {
        return None;
    }
    match classify_part(Some(raw)) {
        WordClass::Noun => return Some(PartOfSpeech::Noun),
        WordClass::Verb => return Some(PartOfSpeech::Verb),
        WordClass::Adjective => return Some(PartOfSpeech::Adjective),
        WordClass::Other => {}
    }

    if let Some(canonical) = PartOfSpeech::parse(&raw.to_lowercase()) {
        return Some(canonical);
    }

    for (pattern, label) in ABBREVIATIONS.iter() {
        if !pattern.is_match(raw) {
            continue;
        }
        if *label == PartOfSpeech::Noun && parse_adjective_header(main_notes, entry_key).is_some() {
            return Some(PartOfSpeech::Adjective);
        }
        return Some(*label);
    }
    None
}

/// Coarse groups learners can filter English search by. Participles count as verbs,
/// participial adjectives as adjectives; anything rarer (or unlabelled) is "other".
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum PartOfSpeechFilter {
    Noun,
    Verb,
    Adjective,
    Adverb,
    Pronoun,
    Preposition,
    Conjunction,
    Interjection,
    Numeral,
    Other,
}

impl PartOfSpeechFilter {
    pub fn parse(value: &str) -> Option<Self> {
        use PartOfSpeechFilter::*;
        Some(match value {
            "noun" => Noun,
            "verb" => Verb,
            "adjective" => Adjective,
            "adverb" => Adverb,
            "pronoun" => Pronoun,
            "preposition" => Preposition,
            "conjunction" => Conjunction,
            "interjection" => Interjection,
            "numeral" => Numeral,
            "other" => Other,
            _ => return None,
        })
    }
}

pub fn part_of_speech_filter_group(label: Option<PartOfSpeech>) -> PartOfSpeechFilter {
    match label.map(PartOfSpeech::as_str) {
        Some("participle") => PartOfSpeechFilter::Verb,
        Some("participial adjective") => PartOfSpeechFilter::Adjective,
        Some(other) => PartOfSpeechFilter::parse(other).unwrap_or(PartOfSpeechFilter::Other),
        None => PartOfSpeechFilter::Other,
    }
}

/// Every filter group an entry belongs to. Words like supra (`adv.prep.adv.`) are both
/// adverb and preposition, so a function word matches each function-word label it carries.
/// Other entries (verbs, nouns) keep only their own group, since trailing labels there
/// belong to derived words.
pub fn part_of_speech_filter_groups(
    entry_key: &str,
    part_of_speech: Option<&str>,
    main_notes: Option<&str>,
) -> Vec<PartOfSpeechFilter> {
    let primary = part_of_speech_filter_group(part_of_speech_label(entry_key, part_of_speech, main_notes));
    let mut groups = vec![primary];
    // senex is a noun also used as an adjective (db-fixes/0058): the adjective filter finds it too.
    if let Some(also) = secondary_part_of_speech(entry_key) {
        let group = part_of_speech_filter_group(PartOfSpeech::parse(also));
        if !groups.contains(&group) {
            groups.push(group);
        }
    }
    if matches!(primary, PartOfSpeechFilter::Adverb | PartOfSpeechFilter::Preposition | PartOfSpeechFilter::Conjunction) {
        let raw = part_of_speech.unwrap_or("").to_lowercase();
        for (needle, group) in [
            ("adv", PartOfSpeechFilter::Adverb),
            ("prep", PartOfSpeechFilter::Preposition),
            ("conj", PartOfSpeechFilter::Conjunction),
            ("interj", PartOfSpeechFilter::Interjection),
        ] {
            if raw.contains(needle) && !groups.contains(&group) {
                groups.push(group);
            }
        }
    }
    groups
}

/// Parses `pos=noun,verb` (or repeated `pos=`) into a filter set. Unknown values are
/// dropped; returns None when nothing valid is selected (no filtering).
pub fn parse_part_of_speech_filters(raw: &[&str]) -> Option<Vec<PartOfSpeechFilter>> {
    let mut values = Vec::new();
    for value in raw.iter().flat_map(|value| value.split(',')) {
        if let Some(filter) = PartOfSpeechFilter::parse(&js::trim(value).to_lowercase())
            && !values.contains(&filter)
        {
            values.push(filter);
        }
    }
    (!values.is_empty()).then_some(values)
}

/// True when no filter is set, or the match's part of speech is in one of the groups.
/// True when no filter is set, or the match's part of speech (or its second one, `also`:
/// senex is a noun also used as an adjective) is in one of the groups.
pub fn matches_parts_of_speech(
    part_of_speech: Option<&str>,
    filters: Option<&[PartOfSpeechFilter]>,
    also: Option<&str>,
) -> bool {
    let Some(filters) = filters.filter(|f| !f.is_empty()) else {
        return true;
    };
    if filters.contains(&part_of_speech_filter_group(part_of_speech.and_then(PartOfSpeech::parse))) {
        return true;
    }
    also.is_some_and(|also| filters.contains(&part_of_speech_filter_group(PartOfSpeech::parse(also))))
}

#[cfg(test)]
mod tests {
    use super::*;

    // Checks that a function word carrying several labels (supra: adv. and prep.) matches each
    // function-word filter, while a verb keeps only its own group, as in the TypeScript version.
    #[test]
    fn filter_groups() {
        let supra = part_of_speech_filter_groups("supra", Some("adv.prep.adv."), None);
        assert!(supra.contains(&PartOfSpeechFilter::Adverb));
        assert!(supra.contains(&PartOfSpeechFilter::Preposition));
        assert_eq!(part_of_speech_filter_groups("amo", Some("v. a.adv."), None), vec![PartOfSpeechFilter::Verb]);
    }

    // Checks that Lewis & Short labels are mapped to parts of speech (adv., P. a., noun, letter), and that blank or unknown labels give none.
    // The Rust service must label words exactly like the TypeScript version so search filters and pages agree.
    #[test]
    fn labels() {
        assert_eq!(part_of_speech_label("x", Some("adv."), None), Some(PartOfSpeech::Adverb));
        assert_eq!(part_of_speech_label("x", Some("P. a."), None), Some(PartOfSpeech::ParticipialAdjective));
        assert_eq!(part_of_speech_label("x", Some("  "), None), None);
        assert_eq!(part_of_speech_label("x", Some("noun"), None), Some(PartOfSpeech::Noun));
        assert_eq!(part_of_speech_label("x", Some("letter"), None), Some(PartOfSpeech::Letter));
        assert_eq!(part_of_speech_label("x", Some("zzz"), None), None);
    }

    // Checks that filter values are parsed case-insensitively with duplicates and unknown values dropped, and that participles count as verbs and missing labels as other.
    // These rules decide which results a filtered search shows, and they must match the TypeScript service.
    #[test]
    fn filters() {
        assert_eq!(
            parse_part_of_speech_filters(&["Noun, verb", "bogus", "noun"]),
            Some(vec![PartOfSpeechFilter::Noun, PartOfSpeechFilter::Verb])
        );
        assert_eq!(parse_part_of_speech_filters(&["bogus"]), None);
        assert!(matches_parts_of_speech(Some("participle"), Some(&[PartOfSpeechFilter::Verb]), None));
        assert!(matches_parts_of_speech(None, Some(&[PartOfSpeechFilter::Other]), None));
        assert!(!matches_parts_of_speech(Some("noun"), Some(&[PartOfSpeechFilter::Verb]), None));
    }
}
