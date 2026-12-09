use std::sync::LazyLock;

use regex::Regex;
use unicode_normalization::UnicodeNormalization;

use crate::js;

/// Strip macrons, breves, and case. Hyphens stay; callers drop them when matching a key.
pub fn fold_latin(value: &str) -> String {
    let stripped: String = value
        .nfkd()
        .filter(|&c| !is_search_noise(c) && !js::is_mark(c))
        .collect();
    stripped.to_lowercase().replace('æ', "ae").replace('œ', "oe").replace('j', "i")
}

/// Invisible characters pasted around a query.
fn is_search_noise(c: char) -> bool {
    matches!(c, '\u{FEFF}' | '\u{00AD}' | '\u{200B}'..='\u{200D}' | '\u{2060}'..='\u{2064}')
}

/// Lewis & Short J vs classical I in API responses (`?letterform=i|j`, default i).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Letterform {
    #[default]
    I,
    J,
}

/// Query value for `letterform`; omitted or unknown values use classical I.
pub fn letterform_from_query(raw: Option<&str>) -> Letterform {
    match raw {
        Some(value) if js::trim(value).to_lowercase() == "j" => Letterform::J,
        _ => Letterform::I,
    }
}

/// Lewis & Short stores consonantal I as J; classical display uses I.
pub fn format_latin(value: &str, letterform: Letterform) -> String {
    match letterform {
        Letterform::J => value.to_string(),
        Letterform::I => value.replace('j', "i").replace('J', "I"),
    }
}

static TRAILING_DIGITS: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"[0-9]+$").unwrap());
static NOT_KEY_CHAR: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"[^a-z0-9]+").unwrap());

/// `amicus2` and `sum1` share a lemma with the unsuffixed headword.
pub fn lemma_from_key(key: &str) -> String {
    TRAILING_DIGITS.replace(&fold_latin(key), "").replace('-', "")
}

/// Letters and digits only, so a typed query can prefix-match an entry key.
pub fn normalize_search(raw: &str) -> String {
    let folded = fold_latin(js::trim(raw)).replace('-', "");
    NOT_KEY_CHAR.replace_all(&folded, "").into_owned()
}

/// Entry keys may use J where a query uses I (and vice versa): every spelling needed to hit them.
pub fn ij_key_variants(folded: &str) -> Vec<String> {
    let chars: Vec<char> = folded.chars().collect();
    let indices: Vec<usize> = (0..chars.len()).filter(|&i| chars[i] == 'i' || chars[i] == 'j').collect();
    if indices.is_empty() {
        return vec![folded.to_string()];
    }

    let mut variants = vec![folded.to_string()];
    let mut add = |value: String| {
        if !variants.contains(&value) {
            variants.push(value);
        }
    };
    if indices.len() > 6 {
        add(folded.replace('i', "j"));
        add(folded.replace('j', "i"));
        return variants;
    }

    for mask in 0..(1u32 << indices.len()) {
        let mut next = chars.clone();
        for (bit, &at) in indices.iter().enumerate() {
            if (mask >> bit) & 1 == 1 {
                next[at] = if next[at] == 'i' { 'j' } else { 'i' };
            }
        }
        add(next.into_iter().collect());
    }
    variants
}

pub fn display_headword(key: &str, orthography: Option<&str>, letterform: Letterform) -> String {
    match orthography.map(js::trim) {
        Some(ortho) if !ortho.is_empty() => format_latin(ortho, letterform),
        _ => format_latin(&TRAILING_DIGITS.replace(key, ""), letterform),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // Checks that Latin folding removes breves and macrons, expands ligatures, turns j into i, and drops soft hyphens.
    // Every comparison between student text and dictionary keys depends on this folding.
    #[test]
    fn folds_marks_ligatures_and_j() {
        assert_eq!(fold_latin("Ăb-ŏlēsco"), "ab-olesco");
        assert_eq!(fold_latin("Æquor"), "aequor");
        assert_eq!(fold_latin("jăcĭo"), "iacio");
        assert_eq!(fold_latin("pu\u{00AD}er"), "puer");
    }

    // Checks that lemmas are taken from keys (homograph digits and hyphens removed), that search text is cleaned, and that every i/j spelling variant of a key is generated.
    // The database stores J spellings, so lookups must try every variant to find the entry.
    #[test]
    fn keys_and_variants() {
        assert_eq!(lemma_from_key("amicus2"), "amicus");
        assert_eq!(lemma_from_key("con-sisto"), "consisto");
        assert_eq!(normalize_search("  cōn-sisto! "), "consisto");
        assert_eq!(ij_key_variants("iaci"), vec!["iaci", "jaci", "iacj", "jacj"]);
    }
}
