//! Port of `adjective-degrees.ts`.

use super::latin::fold_latin;
use super::marked_latin::drop_marked_suffix;
use super::paradigm::{
    AdjectivePattern, CASES, GENDER_COLUMNS, ParadigmTable, expand_adjective_genitive, is_pronominal, keeps_e,
    resolve_adjective_pattern, row,
};
use crate::js;

pub struct AdjectiveDegrees {
    /// None when the dictionary shows no comparative for this adjective.
    pub comparative: Option<ParadigmTable>,
    /// None when the dictionary shows no superlative for this adjective.
    pub superlative: Option<ParadigmTable>,
}

struct Irregular {
    comparative: &'static str,
    neuter: &'static str,
    superlative: &'static str,
}

/// Suppletive degrees, keyed by Lewis & Short entry key. Superlative is the stem before -us.
fn irregular_degrees(key: &str) -> Option<Irregular> {
    let (comparative, neuter, superlative) = match key {
        "bonus" => ("melior", "melius", "optim"),
        "malus1" | "malus" => ("peior", "peius", "pessim"),
        "magnus1" | "magnus" => ("maior", "maius", "maxim"),
        "parvus" => ("minor", "minus", "minim"),
        // vetustus lends its comparative; the superlative is that of the old form veter (Allen & Greenough 125).
        "vetus" => ("vetustior", "vetustius", "veterrim"),
        _ => return None,
    };
    Some(Irregular { comparative, neuter, superlative })
}

/// Adjectives whose regular degrees would be spelled like another word's, which is the one Lewis &
/// Short quotes: expertissimus is from expertus, quietior from quietus, violentior from violentus,
/// principiorum from principium; perpetior and copior are verbs.
const OTHER_WORDS_DEGREES: &[&str] =
    &["cops", "expers", "inquies2", "mundicors", "nitens2", "opulens", "perpes", "princeps1", "quies2", "violens"];

/// -lis adjectives whose superlative is -limus (facillimus), not -lissimus.
const LIMUS_ADJECTIVES: &[&str] = &["facilis", "difficilis", "similis", "dissimilis", "gracilis", "humilis"];

/// Compounds of dico, facio and volo compare on the participle stem: maledicentior,
/// magnificentissimus, benevolentior (Allen & Greenough 127). The vowel before -dicus tells
/// them from pudicus, mendicus and modicus, which are regular.
pub fn compares_in_ent(word: &str) -> bool {
    ["edicus", "idicus", "ficus", "volus"].iter().any(|ending| word.ends_with(ending))
}

/// The page shows mirificus with its only classical superlative, Terence's mirificissimus;
/// mirificentissimus is quoted only from Augustine. The form recognizer accepts both.
fn shows_ent_degrees(word: &str) -> bool {
    compares_in_ent(word) && word != "mirificus"
}

pub struct DegreeEntry<'a> {
    pub declension: Option<i64>,
    pub orthography: Option<&'a str>,
    /// As the dictionary prints it (īcis; cris, cre): third-declension adjectives compare on its stem.
    pub genitive: Option<&'a str>,
    pub main_notes: Option<&'a str>,
    pub key: &'a str,
}

/// Comparative and superlative tables for an adjective, with long vowels marked. Regular
/// formation (stem + -ior/-ius, stem + -issimus; -er adjectives take -rimus; the six -lis
/// adjectives take -limus; -dicus, -ficus and -volus take -entior, -entissimus) plus a few
/// suppletive pairs. A degree is omitted unless
/// `is_attested` accepts one of its forms, and pronominal adjectives take none. Returns None
/// when neither degree remains.
pub fn adjective_degree_tables(entry: &DegreeEntry, is_attested: impl Fn(&str) -> bool) -> Option<AdjectiveDegrees> {
    let key = entry.key;
    if is_pronominal(key) || OTHER_WORDS_DEGREES.contains(&key) {
        return None;
    }

    let DegreeBase { word, comparative, superlative } = degree_base(entry)?;

    let irregular = irregular_degrees(key);
    let (comparative, superlative) = match &irregular {
        Some(irregular) => (
            comparative_table(irregular.comparative, irregular.neuter),
            superlative_table(irregular.superlative),
        ),
        None => (
            comparative_table(&format!("{comparative}ior"), &format!("{comparative}ius")),
            superlative_table(&superlative),
        ),
    };

    // A neuter in -ius also spells proper names (Novius) and adverbs, and a genitive in -iorum
    // also belongs to nouns in -ium (maleficiorum, from maleficium), so only the other forms
    // count as evidence that the adjective itself is compared. Nothing else is spelled like
    // honorificentius.
    let ambiguous = |cell: &str| {
        let form = fold_latin(cell);
        !shows_ent_degrees(&word) && (form.ends_with("ius") || form.ends_with("iorum"))
    };
    let attested = |table: &ParadigmTable| {
        table.rows.iter().any(|row| row.cells.iter().any(|cell| !ambiguous(cell) && is_attested(cell)))
    };
    let comparative = (irregular.is_some() || attested(&comparative)).then_some(comparative);
    let superlative = (irregular.is_some() || attested(&superlative)).then_some(superlative);
    (comparative.is_some() || superlative.is_some()).then_some(AdjectiveDegrees { comparative, superlative })
}

/// The unmarked masculine, with the marked stems before -ior/-ius and before -us of the superlative.
struct DegreeBase {
    word: String,
    comparative: String,
    superlative: String,
}

fn is_plain_word(word: &str) -> bool {
    !word.is_empty() && word.bytes().all(|b| b.is_ascii_lowercase())
}

fn degree_base(entry: &DegreeEntry) -> Option<DegreeBase> {
    let resolved = resolve_adjective_pattern(entry.main_notes, entry.key, entry.declension, entry.orthography)
        .filter(|resolved| match resolved.pattern {
            AdjectivePattern::Aum => matches!(entry.declension, None | Some(1) | Some(2)),
            AdjectivePattern::ThreeE => matches!(entry.declension, None | Some(3)),
        });
    if let Some(resolved) = resolved {
        let word = fold_latin(&resolved.masculine);
        if !is_plain_word(&word) {
            return None;
        }
        let (comparative, superlative) = regular_stems(&resolved.masculine, &word, resolved.keeps_e)?;
        return Some(DegreeBase { word, comparative, superlative });
    }
    if entry.declension == Some(3) { third_declension_base(entry.orthography, entry.genitive) } else { None }
}

/// Third-declension adjectives named by their genitive: fēlīcior, fēlīcissimus; ācrior, ācerrimus;
/// pauperior, pauperrimus. A headword that is itself a comparative (superior) has no further degrees.
fn third_declension_base(orthography: Option<&str>, genitive: Option<&str>) -> Option<DegreeBase> {
    let masculine = js::trim(orthography?).replace('-', "");
    let word = fold_latin(&masculine);
    let fragment = js::trim(genitive?.split(',').next()?);
    if !is_plain_word(&word) || fragment.is_empty() || word.ends_with("ior") {
        return None;
    }
    let stem = drop_marked_suffix(&expand_adjective_genitive(&masculine, fragment)?, "is").filter(|s| !s.is_empty())?;
    let superlative = if word.ends_with("er") { format!("{masculine}rim") } else { format!("{stem}issim") };
    Some(DegreeBase { word, comparative: stem, superlative })
}

/// Marked stems before -ior/-ius and before -us of the superlative.
fn regular_stems(masculine: &str, word: &str, keep_e: Option<bool>) -> Option<(String, String)> {
    if shows_ent_degrees(word) {
        // -dicus has a short i, but its degrees have the long i of dīcēns.
        let stem = if word.ends_with("dicus") {
            format!("{}īc", drop_marked_suffix(masculine, "icus")?)
        } else {
            drop_marked_suffix(masculine, "us").filter(|s| !s.is_empty())?
        };
        return Some((format!("{stem}ent"), format!("{stem}entissim")));
    }
    if word.ends_with("us") || word.ends_with("is") {
        let stem = drop_marked_suffix(masculine, &word[word.len() - 2..]).filter(|s| !s.is_empty())?;
        let ending = if LIMUS_ADJECTIVES.contains(&word) { "lim" } else { "issim" };
        let superlative = format!("{stem}{ending}");
        return Some((stem, superlative));
    }
    if word.ends_with("er") {
        let stem = if keep_e.unwrap_or_else(|| keeps_e(word)) {
            masculine.to_string()
        } else {
            format!("{}r", drop_marked_suffix(masculine, "er").unwrap_or_default())
        };
        return Some((stem, format!("{masculine}rim")));
    }
    None
}

/// Comparatives decline like third-declension consonant stems: -or/-us, -ōris, -ōrī, -ōrem, -ōre.
fn comparative_table(masculine: &str, neuter: &str) -> ParadigmTable {
    let base = js::slice_to(masculine, -2);
    let ending = |suffixes: &[&str]| -> Vec<String> { suffixes.iter().map(|suffix| format!("{base}{suffix}")).collect() };
    let mut mf_singular = vec![masculine.to_string()];
    mf_singular.extend(ending(&["ōris", "ōrī", "ōrem", "ōre"]));
    mf_singular.push(masculine.to_string());
    let mut n_singular = vec![neuter.to_string()];
    n_singular.extend(ending(&["ōris", "ōrī"]));
    n_singular.push(neuter.to_string());
    n_singular.extend(ending(&["ōre"]));
    n_singular.push(neuter.to_string());
    let mf_plural = ending(&["ōrēs", "ōrum", "ōribus", "ōrēs", "ōribus", "ōrēs"]);
    let n_plural = ending(&["ōra", "ōrum", "ōribus", "ōra", "ōribus", "ōra"]);
    genders_table([mf_singular.clone(), mf_singular, n_singular, mf_plural.clone(), mf_plural, n_plural])
}

/// Superlatives decline like bonus, -a, -um.
fn superlative_table(stem: &str) -> ParadigmTable {
    let ending = |suffixes: &[&str]| -> Vec<String> { suffixes.iter().map(|suffix| format!("{stem}{suffix}")).collect() };
    genders_table([
        ending(&["us", "ī", "ō", "um", "ō", "e"]),
        ending(&["a", "ae", "ae", "am", "ā", "a"]),
        ending(&["um", "ī", "ō", "um", "ō", "um"]),
        ending(&["ī", "ōrum", "īs", "ōs", "īs", "ī"]),
        ending(&["ae", "ārum", "īs", "ās", "īs", "ae"]),
        ending(&["a", "ōrum", "īs", "a", "īs", "a"]),
    ])
}

fn genders_table(columns: [Vec<String>; 6]) -> ParadigmTable {
    let rows = CASES
        .iter()
        .enumerate()
        .map(|(index, label)| row(label, columns.iter().map(|c| c.get(index).cloned().unwrap_or_default()).collect()))
        .collect();
    ParadigmTable::declension(&GENDER_COLUMNS, rows, None)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entry<'a>(key: &'a str, notes: &'a str, declension: Option<i64>) -> DegreeEntry<'a> {
        DegreeEntry { declension, orthography: None, genitive: None, main_notes: Some(notes), key }
    }

    // Checks that -ficus, -dicus and -volus take -entior and -entissimus (magnificentior,
    // maledīcentior, malevolentior), while pudicus stays regular.
    // The regular rule gave magnificior, a form classical Latin had dropped.
    #[test]
    fn dicus_ficus_volus() {
        let first = |key: &str, notes: &str| {
            let degrees = adjective_degree_tables(&entry(key, notes, Some(1)), |_| true).unwrap();
            (degrees.comparative.unwrap().rows[0].cells[0].clone(), degrees.superlative.unwrap().rows[0].cells[0].clone())
        };
        let pair = |comparative: &str, superlative: &str| (comparative.to_string(), superlative.to_string());
        assert_eq!(first("magnificus", "magnĭfĭcus, a, um"), pair("magnĭfĭcentior", "magnĭfĭcentissimus"));
        assert_eq!(first("maledicus", "mălĕdĭcus, a, um"), pair("mălĕdīcentior", "mălĕdīcentissimus"));
        assert_eq!(first("malevolus", "mălĕvŏlus, a, um"), pair("mălĕvŏlentior", "mălĕvŏlentissimus"));
        assert_eq!(first("mirificus", "mīrĭfĭcus, a, um").1, "mīrĭfĭcissimus");
        assert_eq!(first("pudicus", "pŭdīcus, a, um"), pair("pŭdīcior", "pŭdīcissimus"));
    }

    // Checks that third-declension adjectives named by their genitive compare on its stem (fēlīcior), -er ones with -errimus, and that expers gets no degrees.
    // Without the genitive, felix, acer and sapiens had no comparison tables at all.
    #[test]
    fn third_declension() {
        let first = |key: &str, orthography: &str, genitive: &str| {
            let entry = DegreeEntry {
                declension: Some(3),
                orthography: Some(orthography),
                genitive: Some(genitive),
                main_notes: None,
                key,
            };
            adjective_degree_tables(&entry, |_| true)
                .map(|d| (d.comparative.unwrap().rows[0].cells[0].clone(), d.superlative.unwrap().rows[0].cells[0].clone()))
        };
        let pair = |comparative: &str, superlative: &str| Some((comparative.to_string(), superlative.to_string()));
        assert_eq!(first("felix1", "fēlix", "īcis"), pair("fēlīcior", "fēlīcissimus"));
        assert_eq!(first("acer2", "ācer", "cris, cre"), pair("ācrior", "ācerrimus"));
        assert_eq!(first("vetus", "vĕtus", "ĕris"), pair("vetustior", "veterrimus"));
        assert_eq!(first("superior", "sŭpĕrĭor", "ōris"), None);
        assert_eq!(first("expers", "expers", "tis"), None);
    }

    // Checks that a noun's genitive plural (prodigiorum, from prodigium) does not count as a comparative of prodigus.
    // Showing prodigior on that evidence would teach a form no author used.
    #[test]
    fn noun_genitive_is_not_a_comparative() {
        let prodigus = adjective_degree_tables(&entry("prodigus", "prodigus, a, um", Some(1)), |f| fold_latin(f) == "prodigiorum");
        assert!(prodigus.is_none());
    }

    // Checks regular degrees (altior, altissimus), suppletive ones (meliōris), that no tables are given when nothing is attested, and that unus has no degrees.
    // Degree tables must show only real forms, with irregular adjectives handled by hand.
    #[test]
    fn regular_and_suppletive() {
        let altus = adjective_degree_tables(&entry("altus", "altus, a, um", Some(1)), |_| true).unwrap();
        assert_eq!(altus.comparative.unwrap().rows[0].cells[0], "altior");
        assert_eq!(altus.superlative.unwrap().rows[0].cells[0], "altissimus");
        let bonus = adjective_degree_tables(&entry("bonus", "bonus, a, um", Some(1)), |_| false).unwrap();
        assert_eq!(bonus.comparative.unwrap().rows[1].cells[0], "meliōris");
        assert!(adjective_degree_tables(&entry("altus", "altus, a, um", Some(1)), |_| false).is_none());
        assert!(adjective_degree_tables(&entry("unus", "unus, a, um", Some(1)), |_| true).is_none());
    }
}
