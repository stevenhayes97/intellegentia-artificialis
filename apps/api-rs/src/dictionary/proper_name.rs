//! Port of `proper-name.ts`.

use std::sync::LazyLock;

use regex::Regex;
use serde::Serialize;

use super::paradigm::WordClass;

/// Lewis & Short capitalizes headwords for names and gentilics (`Roma`, `Achaeus2`).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ProperNameKind {
    ProperNoun,
    ProperAdjective,
}

static UPPERCASE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\p{Lu}").unwrap());

pub fn proper_name_kind(entry_key: &str, word_class: WordClass) -> Option<ProperNameKind> {
    let stem = entry_key.trim_end_matches(|c: char| c.is_ascii_digit());
    let first = stem.chars().next()?;
    if !UPPERCASE.is_match(first.encode_utf8(&mut [0; 4])) {
        return None;
    }
    match word_class {
        WordClass::Noun => Some(ProperNameKind::ProperNoun),
        WordClass::Adjective => Some(ProperNameKind::ProperAdjective),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // Checks that capitalized noun and adjective keys are marked as proper names, while verbs, lowercase keys and digits are not.
    // Proper names are labelled differently on the page, and the Rust result must match the TypeScript one.
    #[test]
    fn capitalized_keys() {
        assert_eq!(proper_name_kind("Roma", WordClass::Noun), Some(ProperNameKind::ProperNoun));
        assert_eq!(proper_name_kind("Achaeus2", WordClass::Adjective), Some(ProperNameKind::ProperAdjective));
        assert_eq!(proper_name_kind("Roma", WordClass::Verb), None);
        assert_eq!(proper_name_kind("rosa", WordClass::Noun), None);
        assert_eq!(proper_name_kind("12", WordClass::Noun), None);
    }
}
