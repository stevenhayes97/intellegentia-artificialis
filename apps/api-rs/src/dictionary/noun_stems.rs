//! Port of `noun-stems.ts`: third-declension stem classes, -ius vocatives, plurālia tantum.

use std::sync::LazyLock;

use regex::Regex;
use unicode_normalization::UnicodeNormalization;

use super::latin::fold_latin;
use crate::js;

/// Stem class of a third-declension noun (Allen & Greenough §§ 65–79, 114).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ThirdDeclensionStem {
    Consonant,
    Mixed,
    Pure,
}

/// Nouns the rules would call i-stems that take -um in the genitive plural (A&G § 114 b).
const CONSONANT_STEM_EXCEPTIONS: &[&str] =
    &["canis", "iuvenis", "juvenis", "panis", "parens", "sedes", "strues", "vates", "volucris"];

/// Masculine and feminine nouns in -is with acc. sg. -im and abl. sg. -ī (A&G §§ 75–76).
const PURE_I_STEMS: &[&str] = &[
    "amussis", "buris", "cucumis", "febris", "puppis", "ravis", "restis", "securis", "sementis", "sitis", "Tiberis",
    "tussis", "turris",
];

/// Adjectives used as nouns whose ablative singular is -ī, though the accusative keeps
/// -em: aquālis, aquālem, aquālī. A&G § 76 a 2 gives the ones that always take it (aequālis
/// to tribūlis). Of those that take it "sometimes" (§ 76 b 2), the ships and the axe are
/// listed too, because the classical passages Lewis & Short cites all have -ī (in
/// quadrirēmī, in quinquerēmī, Cic. Verr.; dūrā bipennī, Verg. A. 2, 479). The rest
/// (affīnis, nāvālis...) keep -e here.
const ABLATIVE_IN_I: &[&str] = &[
    "aequalis", "annalis", "aqualis", "bipennis", "consularis", "gentilis", "molaris", "primipilaris", "quadriremis",
    "quinqueremis", "triremis", "tribulis",
];

/// Whether a mixed-stem noun has its ablative singular in -ī only (aquālī, not aquāle).
pub fn ablative_in_i(nominative: &str) -> bool {
    ABLATIVE_IN_I.contains(&fold_latin(&nominative.replace('-', "")).as_str())
}

static LONG_A_LR_IS: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"ā[lr]is$").unwrap());
static TWO_CONSONANTS_END: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"[^aeiouy]{2}$").unwrap());
static VOWEL: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"[aeiouy]").unwrap());

pub fn third_declension_stem(nominative: &str, genitive: &str, gender: Option<&str>) -> ThirdDeclensionStem {
    use ThirdDeclensionStem::*;
    let nom = fold_latin(&nominative.replace('-', ""));
    let genitive_form = fold_latin(genitive);
    if !genitive_form.ends_with("is") || js::len(&genitive_form) <= 2 {
        return Consonant;
    }
    if CONSONANT_STEM_EXCEPTIONS.contains(&nom.as_str()) {
        return Consonant;
    }
    let stem = js::slice_to(&genitive_form, -2);
    let bare: String = nominative.replace('-', "").nfd().filter(|&c| !js::is_mark(c)).collect();
    if PURE_I_STEMS.contains(&nom.as_str()) || PURE_I_STEMS.contains(&bare.as_str()) {
        return Pure;
    }
    let neuter = js::first_upper(gender) == "N";

    if neuter {
        if nom.ends_with('e') && stem == js::slice_to(&nom, -1) {
            return Pure;
        }
        if (nom.ends_with("al") || nom.ends_with("ar"))
            && stem == nom
            && LONG_A_LR_IS.is_match(&genitive.nfc().collect::<String>().to_lowercase())
        {
            return Pure;
        }
    } else {
        if (nom.ends_with("is") || nom.ends_with("es")) && js::slice_to(&nom, -2) == stem {
            return Mixed;
        }
        if nom.ends_with("ns") || nom.ends_with("rs") {
            return Mixed;
        }
    }
    if syllables(&nom) == 1 && TWO_CONSONANTS_END.is_match(&stem) {
        return Mixed;
    }
    Consonant
}

/// Whether a second-declension noun in -ius has its vocative in -ī (A&G § 49 c).
pub fn vocative_in_i(nominative: &str) -> bool {
    let bare = nominative.replace('-', "");
    let bare = js::trim(&bare);
    let nom = fold_latin(bare);
    if !nom.ends_with("ius") || js::len(&nom) <= 3 {
        return false;
    }
    if nom == "filius" || nom == "genius" {
        return true;
    }
    js::starts_upper(bare)
}

fn syllables(word: &str) -> usize {
    let merged = word.replace("ae", "a").replace("oe", "a").replace("au", "a");
    VOWEL.find_iter(&merged).count()
}

/// Plural-only noun (plūrāle tantum): the folded ending to strip and the six plural endings.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PluraleTantum {
    pub strip: &'static str,
    pub endings: &'static [&'static str],
}

struct PluralRule {
    nominative: &'static str,
    genitive: &'static str,
    strip: &'static str,
    endings: &'static [&'static str],
}

const PLURALE_TANTUM: &[PluralRule] = &[
    PluralRule { nominative: "ae", genitive: "arum", strip: "ae", endings: &["ae", "ārum", "īs", "ās", "īs", "ae"] },
    PluralRule { nominative: "i", genitive: "orum", strip: "i", endings: &["ī", "ōrum", "īs", "ōs", "īs", "ī"] },
    PluralRule { nominative: "a", genitive: "orum", strip: "a", endings: &["a", "ōrum", "īs", "a", "īs", "a"] },
    PluralRule { nominative: "ia", genitive: "ium", strip: "ia", endings: &["ia", "ium", "ibus", "ia", "ibus", "ia"] },
    PluralRule { nominative: "a", genitive: "um", strip: "a", endings: &["a", "um", "ibus", "a", "ibus", "a"] },
    PluralRule { nominative: "es", genitive: "ium", strip: "es", endings: &["ēs", "ium", "ibus", "ēs", "ibus", "ēs"] },
    PluralRule { nominative: "es", genitive: "um", strip: "es", endings: &["ēs", "um", "ibus", "ēs", "ibus", "ēs"] },
    PluralRule { nominative: "us", genitive: "uum", strip: "us", endings: &["ūs", "uum", "ibus", "ūs", "ibus", "ūs"] },
];

static GENITIVE_SPLIT: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\s+(?:or|and)\s+|[\s,(]").unwrap());
static LETTERS: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[a-z]+$").unwrap());

pub fn plurale_tantum(nominative: &str, genitive: &str) -> Option<PluraleTantum> {
    let nom = fold_latin(js::trim(&nominative.replace('-', "")));
    // First alternative only: "um or ium" reads "um"; a trailing note is ignored.
    let gen_trimmed = js::trim(genitive);
    let first = GENITIVE_SPLIT.split(gen_trimmed).next().unwrap_or("");
    let genitive_form = fold_latin(first);
    if !LETTERS.is_match(&nom) || !LETTERS.is_match(&genitive_form) {
        return None;
    }
    for rule in PLURALE_TANTUM {
        if !nom.ends_with(rule.nominative) || js::len(&nom) <= rule.strip.len() {
            continue;
        }
        let stem = js::slice_to(&nom, -(rule.strip.len() as isize));
        if genitive_form == rule.genitive || genitive_form == format!("{stem}{}", rule.genitive) {
            return Some(PluraleTantum { strip: rule.strip, endings: rule.endings });
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    // Checks third-declension stem types (consonant, mixed, pure), the -ī vocative rule, and the plural-only ending.
    // These decide endings like -ium and -im in the tables, and the port must agree with the TypeScript rules.
    #[test]
    fn stems() {
        assert_eq!(third_declension_stem("rēx", "rēgis", Some("m")), ThirdDeclensionStem::Consonant);
        assert_eq!(third_declension_stem("nāvis", "nāvis", Some("f")), ThirdDeclensionStem::Mixed);
        assert_eq!(third_declension_stem("animal", "animālis", Some("n")), ThirdDeclensionStem::Pure);
        assert_eq!(third_declension_stem("turris", "turris", Some("f")), ThirdDeclensionStem::Pure);
        assert!(vocative_in_i("Vergilius"));
        assert!(!vocative_in_i("nuntius"));
        assert_eq!(plurale_tantum("dīvitiae", "ārum").map(|p| p.strip), Some("ae"));
    }
}
