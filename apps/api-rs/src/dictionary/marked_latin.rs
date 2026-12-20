//! Port of `marked-latin.ts`: Lewis & Short vowel marks applied to generated paradigm cells.

use std::sync::LazyLock;

use regex::Regex;
use unicode_normalization::UnicodeNormalization;

use super::daily::{base_starts, expand_genitive};
use super::latin::{Letterform, fold_latin, format_latin};
use super::noun_stems::{ThirdDeclensionStem, ablative_in_i, plurale_tantum, third_declension_stem, vocative_in_i};
use super::paradigm::{
    AdjectivePattern, ParadigmTable, TableKind, WordClass, is_pronominal, keeps_e, parse_adjective_header,
    parse_verb_header, resolve_adjective_pattern,
};
use crate::js;

const MACRON: char = '\u{0304}';
const BREVE: char = '\u{0306}';

pub struct ParadigmMarkInput<'a> {
    pub class_name: WordClass,
    pub orthography: Option<&'a str>,
    pub genitive: Option<&'a str>,
    pub gender: Option<&'a str>,
    pub declension: Option<i64>,
    pub main_notes: Option<&'a str>,
    pub key: Option<&'a str>,
}

/// Apply Lewis & Short vowel marks to generated paradigm cells when we can infer them.
pub fn mark_paradigm_table(table: ParadigmTable, input: &ParadigmMarkInput) -> ParadigmTable {
    if table.kind == TableKind::Conjugation {
        return mark_conjugation(table, input);
    }

    if let Some(pattern) = build_marked_declension_pattern(input) {
        if let Some(applied) = apply_pattern(&table, &pattern) {
            return fix_first_declension_confusable_singles(applied, input);
        }
    }

    let references = collect_references(input);
    if references.is_empty() {
        return fix_first_declension_confusable_singles(table, input);
    }
    fix_first_declension_confusable_singles(mark_by_references(table, &references), input)
}

/// A first-declension ablative singular is long (-ā) even when the nominative is written short;
/// mark it when both singular cells are still the same string.
fn fix_first_declension_confusable_singles(mut table: ParadigmTable, input: &ParadigmMarkInput) -> ParadigmTable {
    if input.class_name != WordClass::Noun || input.declension != Some(1) {
        return table;
    }
    if js::first_upper(input.gender) == "N" {
        return table;
    }
    let orthography = input.orthography.map(|o| js::trim(o).replace('-', "")).unwrap_or_default();
    if orthography.is_empty() || !fold_latin(&orthography).ends_with('a') {
        return table;
    }

    let first_cell = |label: &str| {
        table.rows.iter().find(|row| row.label == label).and_then(|row| row.cells.first()).filter(|c| !c.is_empty()).cloned()
    };
    let (Some(nom_sg), Some(abl_sg)) = (first_cell("Nominative"), first_cell("Ablative")) else {
        return table;
    };
    if nom_sg != abl_sg {
        return table;
    }
    let ablative_long: String = format!("{nom_sg}{MACRON}").nfc().collect();
    if let Some(row) = table.rows.iter_mut().find(|row| row.label == "Ablative") {
        row.cells[0] = normalize_display(&ablative_long);
    }
    table
}

static OR_AND: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\s+(?:or|and)\s+").unwrap());
static NOT_LETTER: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"[^a-z]").unwrap());
static PERFECT_TENSE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^(?:Perfect|Pluperfect|Future perfect)$").unwrap());

#[derive(Clone, Copy, PartialEq, Eq)]
enum ColumnKind {
    Present,
    Perfect,
    Participle,
}

/// Mark a conjugation from the principal parts, each reference only on the forms it describes.
fn mark_conjugation(mut table: ParadigmTable, input: &ParadigmMarkInput) -> ParadigmTable {
    let header = match (input.main_notes, input.key) {
        (Some(notes), Some(key)) if !notes.is_empty() && !key.is_empty() => parse_verb_header(Some(notes), key),
        _ => None,
    };
    let Some(header) = header else { return table };

    let pieces: Vec<String> =
        header.clause.split(',').map(|piece| js::trim(piece).to_string()).filter(|p| !p.is_empty()).collect();
    let lemma: Vec<String> = pieces.iter().take(1).cloned().collect();
    let mut perfect = Vec::new();
    let mut participle = Vec::new();
    for piece in pieces.iter().skip(1) {
        for alternative in OR_AND.split(piece) {
            let letters = NOT_LETTER.replace_all(&fold_latin(alternative), "").into_owned();
            if letters.ends_with("um") || letters.ends_with("us") || letters.ends_with("urus") {
                participle.push(alternative.to_string());
            } else if letters.ends_with('i') && !(letters.ends_with("re") || letters.ends_with("ri")) {
                perfect.push(alternative.to_string());
            }
        }
    }
    if lemma.is_empty() {
        return table;
    }

    let column_count = table.columns.len().saturating_sub(1);
    let columns: Vec<(Vec<String>, ColumnKind)> = (0..column_count)
        .map(|column| {
            let cells: Vec<String> =
                table.rows.iter().map(|row| row.cells.get(column).cloned().unwrap_or_default()).collect();
            let tense = table.columns.get(column + 1).map(String::as_str).unwrap_or("");
            let kind = if cells.iter().any(|cell| cell.contains(' ')) {
                ColumnKind::Participle
            } else if PERFECT_TENSE.is_match(tense) {
                ColumnKind::Perfect
            } else {
                ColumnKind::Present
            };
            (cells, kind)
        })
        .collect();
    // Anchor each part on its own first-person form (amavi, amatus sum), the form it spells out.
    let sample_for = |kind: ColumnKind| -> String {
        columns
            .iter()
            .find(|(_, k)| *k == kind)
            .and_then(|(cells, _)| cells.iter().find(|c| !c.is_empty()))
            .map(|cell| cell.split(' ').next().unwrap_or("").to_string())
            .unwrap_or_default()
    };
    // An anchored part already carries the lemma's marks on the stem it shares (dīxi from dīco),
    // so the lemma itself is only a fallback: its ē must not reach accessi from accēdo.
    let references_for = |kind: ColumnKind, parts: &[String]| -> Vec<String> {
        if parts.is_empty() {
            lemma.clone()
        } else {
            parts.iter().map(|piece| anchor_principal_part(piece, &sample_for(kind), &lemma)).collect()
        }
    };
    let present_refs = lemma.clone();
    let perfect_refs = references_for(ColumnKind::Perfect, &perfect);
    let participle_refs = references_for(ColumnKind::Participle, &participle);
    let marked: Vec<Vec<String>> = columns
        .iter()
        .map(|(cells, kind)| {
            let refs = match kind {
                ColumnKind::Present => &present_refs,
                ColumnKind::Perfect => &perfect_refs,
                ColumnKind::Participle => &participle_refs,
            };
            mark_cell_list(cells, refs)
        })
        .collect();

    for (index, row) in table.rows.iter_mut().enumerate() {
        row.cells = (0..row.cells.len())
            .map(|column| marked.get(column).and_then(|m| m.get(index)).cloned().unwrap_or_default())
            .collect();
    }
    if let Some(imperative) = table.imperative.as_mut() {
        for row in imperative.rows.iter_mut() {
            row.cells = row.cells.iter().map(|cell| mark_keeping_own(cell, &lemma)).collect();
        }
    }
    table
}

/// Rebuild an abbreviated principal part (āvi) from a form in the table: am + āvi is amāvi.
fn anchor_principal_part(piece: &str, sample: &str, lemma: &[String]) -> String {
    let fragment = NOT_LETTER.replace_all(&fold_latin(piece), "").into_owned();
    let target = fold_latin(sample);
    let mut length = js::len(&fragment) as isize;
    while length >= 2 {
        let at = js::last_index_of(&target, &js::slice_to(&fragment, length));
        if at > 0 {
            let stem = apply_reference_marks(sample, lemma);
            let starts = base_starts(&stem);
            let cut = starts.get(at as usize).map(|&i| i as isize);
            let head = match cut {
                Some(cut) => js::slice_to(&stem, cut),
                // `stem.slice(0, undefined)` keeps the whole stem.
                None => stem.clone(),
            };
            return format!("{head}{}", piece.strip_prefix('-').unwrap_or(piece));
        }
        if at == 0 {
            return piece.to_string();
        }
        length -= 1;
    }
    piece.to_string()
}

/// Mark the stem from the references and keep the long vowels the generator wrote in the ending.
fn mark_keeping_own(cell: &str, references: &[String]) -> String {
    let own = letters_with_marks(cell);
    let referenced = apply_reference_marks(cell, references);
    let from_references = letters_with_marks(&referenced);
    let target: String = own.iter().map(|l| l.char).collect();
    let from_target: String = from_references.iter().map(|l| l.char).collect();
    if target.is_empty() || from_target != target {
        return normalize_display(cell);
    }
    let marks: Vec<Option<VowelMark>> = own
        .iter()
        .enumerate()
        .map(|(index, letter)| {
            let long = letter.mark == Some(VowelMark::Long)
                || from_references.get(index).is_some_and(|l| l.mark == Some(VowelMark::Long));
            long.then_some(VowelMark::Long)
        })
        .collect();
    let rendered = render_marked(&target, &marks);
    // A proper-noun verb (Christianizo) keeps the capital the references gave the grid.
    if js::starts_upper(&referenced) { js::capitalize(&rendered) } else { rendered }
}

fn collect_references(input: &ParadigmMarkInput) -> Vec<String> {
    let mut refs = Vec::new();
    let nominative = input.orthography.map(|o| js::trim(o).replace('-', "")).unwrap_or_default();
    if !nominative.is_empty() {
        refs.push(nominative.clone());
    }
    let first = first_genitive(input.genitive);
    if !nominative.is_empty() && !first.is_empty() {
        if let Some(genitive) = expand_genitive(&nominative, &first) {
            refs.push(genitive);
        }
    }
    if let (Some(notes), Some(key)) = (input.main_notes.filter(|n| !n.is_empty()), input.key.filter(|k| !k.is_empty())) {
        if input.class_name == WordClass::Adjective {
            if let Some(header) = parse_adjective_header(Some(notes), key) {
                if !header.masculine.is_empty() {
                    refs.push(header.masculine);
                }
            }
        }
        if input.class_name == WordClass::Verb {
            if let Some(header) = parse_verb_header(Some(notes), key) {
                for piece in header.clause.split(',') {
                    let trimmed = js::trim(piece);
                    if !trimmed.is_empty() {
                        refs.push(trimmed.to_string());
                    }
                }
            }
        }
    }
    refs
}

enum DeclensionPattern {
    TwoColumn { singular: Vec<String>, plural: Vec<String> },
    PluralOnly { plural: Vec<String> },
    Adjective { columns: Vec<Vec<String>> },
}

static FIRST_GENITIVE_SPLIT: LazyLock<Regex> = LazyLock::new(|| Regex::new(r",?\s+(?:and|or)\s+").unwrap());

/// The first of Lewis & Short's alternate genitives ("ūs and i" on pinus, "ŏris or ĭnis" on femur).
fn first_genitive(genitive: Option<&str>) -> String {
    let trimmed = genitive.map(js::trim).unwrap_or("");
    js::trim(FIRST_GENITIVE_SPLIT.split(trimmed).next().unwrap_or("")).to_string()
}

static IN_ON_IS: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?:in|on)is$").unwrap());
static LETTERS: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[a-z]+$").unwrap());

fn two_column(singular: Vec<String>, plural: Vec<String>) -> Option<DeclensionPattern> {
    Some(DeclensionPattern::TwoColumn { singular, plural })
}

fn build_marked_declension_pattern(input: &ParadigmMarkInput) -> Option<DeclensionPattern> {
    if input.class_name == WordClass::Adjective {
        return build_marked_adjective_pattern(input);
    }
    if input.class_name != WordClass::Noun {
        return None;
    }

    let mut nominative = input.orthography.map(|o| js::trim(o).replace('-', "")).unwrap_or_default();
    let ending = first_genitive(input.genitive);
    if nominative.is_empty() || ending.is_empty() {
        return None;
    }

    if let Some(plural) = plurale_tantum(&nominative, &ending) {
        let stem = drop_marked_suffix(&nominative, plural.strip).filter(|s| !s.is_empty())?;
        return Some(DeclensionPattern::PluralOnly { plural: join_without_merge(&stem, plural.endings) });
    }

    let genitive = expand_genitive(&nominative, &ending)?;
    let nom_fold = fold_latin(&nominative);
    let gen_fold = fold_latin(&genitive);
    let gender = js::first_upper(input.gender);
    let declension = input.declension;
    let stem_of = |value: &str, suffix: &str| drop_marked_suffix(value, suffix).filter(|s| !s.is_empty());

    if declension == Some(1) && gender != "N" && nom_fold.ends_with('a') && gen_fold.ends_with("ae") {
        let stem = stem_of(&nominative, "a")?;
        return two_column(
            join_without_merge(&stem, &["a", "ae", "ae", "am", "ā", "a"]),
            join_without_merge(&stem, &["ae", "ārum", "īs", "ās", "īs", "ae"]),
        );
    }

    // Feminine -us nouns (humus; towns, islands and trees) decline like dominus.
    if declension == Some(2) && gender != "N" && nom_fold.ends_with("us") && gen_fold.ends_with('i') {
        let stem = stem_of(&nominative, "us")?;
        let mut singular = join_without_merge(&stem, &["us", "ī", "ō", "um", "ō", "e"]);
        // fīlius, fīlī; Vergilius, Vergilī: the stem's i becomes long ī.
        if vocative_in_i(&nominative) {
            if let Some(i_stem) = stem_of(&nominative, "ius") {
                singular[5] = format!("{i_stem}ī");
            }
        }
        return two_column(singular, join_without_merge(&stem, &["ī", "ōrum", "īs", "ōs", "īs", "ī"]));
    }

    if declension == Some(2) && gender == "N" && nom_fold.ends_with("um") && gen_fold.ends_with('i') {
        let stem = stem_of(&nominative, "um")?;
        return two_column(
            join_without_merge(&stem, &["um", "ī", "ō", "um", "ō", "um"]),
            join_without_merge(&stem, &["a", "ōrum", "īs", "a", "īs", "a"]),
        );
    }

    if declension == Some(2)
        && gender == "M"
        && (nom_fold.ends_with("er") || nom_fold.ends_with("ir"))
        && gen_fold.ends_with('i')
    {
        let stem = stem_of(&genitive, "i")?;
        let s = join_without_merge(&stem, &["ī", "ō", "um", "ō"]);
        return two_column(
            vec![nominative.clone(), s[0].clone(), s[1].clone(), s[2].clone(), s[3].clone(), nominative],
            join_without_merge(&stem, &["ī", "ōrum", "īs", "ōs", "īs", "ī"]),
        );
    }

    if declension == Some(3) && gen_fold.ends_with("is") && js::len(&gen_fold) > 2 {
        let stem = stem_of(&genitive, "is")?;
        // Nominatives in -ō (legiō, homō, Carthāgō) are long; Lewis & Short leaves the final o unmarked.
        if gender != "N" && nom_fold.ends_with('o') && IN_ON_IS.is_match(&gen_fold) {
            let base = drop_marked_suffix(&nominative, "o");
            let decomposed: String = nominative.nfd().collect();
            let marked_end = decomposed.ends_with(MACRON) || decomposed.ends_with(BREVE);
            if let Some(base) = base {
                if !marked_end {
                    nominative = format!("{base}ō");
                }
            }
        }
        let kind = third_declension_stem(&nominative, &genitive, input.gender);
        let gen_pl = if kind == ThirdDeclensionStem::Consonant { "um" } else { "ium" };
        if gender == "N" && kind == ThirdDeclensionStem::Pure {
            let s = join_without_merge(&stem, &["ī", "ī"]);
            return two_column(
                vec![nominative.clone(), genitive.clone(), s[0].clone(), nominative.clone(), s[1].clone(), nominative],
                join_without_merge(&stem, &["ia", gen_pl, "ibus", "ia", "ibus", "ia"]),
            );
        }
        if gender == "N" {
            let dative = join_without_merge(&stem, &["ī"]).remove(0);
            let ablative = join_without_merge(&stem, &["e"]).remove(0);
            return two_column(
                vec![nominative.clone(), genitive.clone(), dative, nominative.clone(), ablative, nominative],
                join_without_merge(&stem, &["a", gen_pl, "ibus", "a", "ibus", "a"]),
            );
        }
        let dative = join_without_merge(&stem, &["ī"]).remove(0);
        let endings: [&str; 2] = if kind == ThirdDeclensionStem::Pure {
            ["im", "ī"]
        } else {
            ["em", if ablative_in_i(&nominative) { "ī" } else { "e" }]
        };
        let s = join_without_merge(&stem, &endings);
        return two_column(
            vec![nominative.clone(), genitive.clone(), dative, s[0].clone(), s[1].clone(), nominative],
            join_without_merge(&stem, &["ēs", gen_pl, "ibus", "ēs", "ibus", "ēs"]),
        );
    }

    // Neuter fourth declension: cornū, cornūs; the singular is long -ū throughout.
    if declension == Some(4) && gender == "N" && nom_fold.ends_with('u') && gen_fold.ends_with("us") {
        let stem = stem_of(&nominative, "u")?;
        let s = join_without_merge(&stem, &["ū", "ūs"]);
        let long = s[0].clone();
        return two_column(
            vec![long.clone(), s[1].clone(), long.clone(), long.clone(), long.clone(), long],
            join_without_merge(&stem, &["ua", "uum", "ibus", "ua", "ibus", "ua"]),
        );
    }

    if declension == Some(4) && nom_fold.ends_with("us") {
        let stem = stem_of(&nominative, "us")?;
        if gender == "N" {
            let s = join_without_merge(&stem, &["ūs", "ū", "ū"]);
            return two_column(
                vec![nominative.clone(), s[0].clone(), s[1].clone(), nominative.clone(), s[2].clone(), nominative],
                join_without_merge(&stem, &["ua", "uum", "ibus", "ua", "ibus", "ua"]),
            );
        }
        let s = join_without_merge(&stem, &["ūs", "uī", "um", "ū"]);
        return two_column(
            vec![nominative.clone(), s[0].clone(), s[1].clone(), s[2].clone(), s[3].clone(), nominative],
            join_without_merge(&stem, &["ūs", "uum", "ibus", "ūs", "ibus", "ūs"]),
        );
    }

    if declension == Some(5) && nom_fold.ends_with("es") && gen_fold.ends_with("ei") {
        let stem = stem_of(&nominative, "es")?;
        // diēī after a vowel, reī / fideī after a consonant.
        let vowel_stem = fold_latin(&stem).chars().last().is_some_and(|c| "aeiouy".contains(c));
        let s = join_without_merge(&stem, &["ēs", if vowel_stem { "ēī" } else { "eī" }, "em", "ē"]);
        let p = join_without_merge(&stem, &["ērum", "ēbus", "ēbus"]);
        let (nom_sg, gen_sg, acc_sg, abl_sg) = (s[0].clone(), s[1].clone(), s[2].clone(), s[3].clone());
        return two_column(
            vec![nom_sg.clone(), gen_sg.clone(), gen_sg, acc_sg, abl_sg, nom_sg.clone()],
            vec![nom_sg.clone(), p[0].clone(), p[1].clone(), nom_sg.clone(), p[2].clone(), nom_sg],
        );
    }
    None
}

fn adjective_pattern(columns: [Vec<String>; 6]) -> Option<DeclensionPattern> {
    Some(DeclensionPattern::Adjective { columns: columns.into() })
}

fn build_marked_adjective_pattern(input: &ParadigmMarkInput) -> Option<DeclensionPattern> {
    let key = input.key.unwrap_or("");
    let resolved = resolve_adjective_pattern(input.main_notes, key, input.declension, input.orthography)?;
    // acer, acris, acre has the -er shape of a second-declension adjective but declines in the third.
    if resolved.pattern == AdjectivePattern::Aum && input.declension == Some(3) {
        return None;
    }

    // Compound-division hyphens (at-tractus, prae-dĭtus) are not part of the forms.
    let masculine = resolved.masculine.replace('-', "");
    let word = fold_latin(&masculine);
    if !LETTERS.is_match(&word) {
        return None;
    }

    if resolved.pattern == AdjectivePattern::Aum {
        if word.ends_with("us") {
            let stem = drop_marked_suffix(&masculine, "us").filter(|s| !s.is_empty())?;
            // A stem-final i stays before -ī endings (mediīs); only the pronominal -īus absorbs it (alīus).
            let join = |suffixes: &[&str]| -> Vec<String> {
                suffixes.iter().map(|suffix| attach_suffix(&stem, suffix, *suffix == "īus")).collect()
            };
            if is_pronominal(key) {
                return adjective_pattern([
                    join(&["us", "īus", "ī", "um", "ō", "e"]),
                    join(&["a", "īus", "ī", "am", "ā", "a"]),
                    join(&["um", "īus", "ī", "um", "ō", "um"]),
                    join(&["ī", "ōrum", "īs", "ōs", "īs", "ī"]),
                    join(&["ae", "ārum", "īs", "ās", "īs", "ae"]),
                    join(&["a", "ōrum", "īs", "a", "īs", "a"]),
                ]);
            }
            return adjective_pattern([
                join(&["us", "ī", "ō", "um", "ō", "e"]),
                join(&["a", "ae", "ae", "am", "ā", "a"]),
                join(&["um", "ī", "ō", "um", "ō", "um"]),
                join(&["ī", "ōrum", "īs", "ōs", "īs", "ī"]),
                join(&["ae", "ārum", "īs", "ās", "īs", "ae"]),
                join(&["a", "ōrum", "īs", "a", "īs", "a"]),
            ]);
        }
        // satur, sătŭra, sătŭrum keeps its u like miser keeps its e.
        if word.ends_with("er") || word.ends_with("ir") || word.ends_with("ur") {
            let keep_e = !word.ends_with("er") || resolved.keeps_e.unwrap_or_else(|| keeps_e(&word));
            let stem_marked = if keep_e {
                masculine.clone()
            } else {
                format!("{}r", drop_marked_suffix(&masculine, "er").unwrap_or_default())
            };
            let j = |suffixes: &[&str]| join_stem_suffixes(&stem_marked, suffixes);
            let masculine_column = |middle: &[&str]| {
                let mut column = vec![masculine.clone()];
                column.extend(j(middle));
                column.push(masculine.clone());
                column
            };
            if is_pronominal(key) {
                return adjective_pattern([
                    masculine_column(&["īus", "ī", "um", "ō"]),
                    j(&["a", "īus", "ī", "am", "ā", "a"]),
                    j(&["um", "īus", "ī", "um", "ō", "um"]),
                    j(&["ī", "ōrum", "īs", "ōs", "īs", "ī"]),
                    j(&["ae", "ārum", "īs", "ās", "īs", "ae"]),
                    j(&["a", "ōrum", "īs", "a", "īs", "a"]),
                ]);
            }
            return adjective_pattern([
                masculine_column(&["ī", "ō", "um", "ō"]),
                j(&["a", "ae", "ae", "am", "ā", "a"]),
                j(&["um", "ī", "ō", "um", "ō", "um"]),
                j(&["ī", "ōrum", "īs", "ōs", "īs", "ī"]),
                j(&["ae", "ārum", "īs", "ās", "īs", "ae"]),
                j(&["a", "ōrum", "īs", "a", "īs", "a"]),
            ]);
        }
    }

    if resolved.pattern == AdjectivePattern::ThreeE && word.ends_with("is") {
        let stem = drop_marked_suffix(&masculine, "is").filter(|s| !s.is_empty())?;
        // i-stem: omnis, omne; abl. sg. omnī; pl. omnēs, omnia, omnium, omnibus.
        let s = join_without_merge(&stem, &["e", "i", "em", "ī"]);
        let (neuter, dative, acc_sg, abl_sg) = (s[0].clone(), s[1].clone(), s[2].clone(), s[3].clone());
        let mf_singular = vec![masculine.clone(), masculine.clone(), dative.clone(), acc_sg, abl_sg.clone(), masculine.clone()];
        let n_singular = vec![neuter.clone(), masculine.clone(), dative, neuter.clone(), abl_sg, neuter];
        let p = join_without_merge(&stem, &["es", "ia", "ium", "ibus"]);
        let (mf_nom_pl, n_nom_pl, gen_pl, dat_pl) = (p[0].clone(), p[1].clone(), p[2].clone(), p[3].clone());
        let mf_plural =
            vec![mf_nom_pl.clone(), gen_pl.clone(), dat_pl.clone(), mf_nom_pl.clone(), dat_pl.clone(), mf_nom_pl];
        let n_plural = vec![n_nom_pl.clone(), gen_pl, dat_pl.clone(), n_nom_pl.clone(), dat_pl, n_nom_pl];
        return adjective_pattern([mf_singular.clone(), mf_singular, n_singular, mf_plural.clone(), mf_plural, n_plural]);
    }
    None
}

fn apply_pattern(table: &ParadigmTable, pattern: &DeclensionPattern) -> Option<ParadigmTable> {
    let mut out = table.clone();
    match pattern {
        DeclensionPattern::TwoColumn { singular, plural } => {
            if table.columns.len() != 3 || singular.len() != table.rows.len() {
                return None;
            }
            for (index, row) in out.rows.iter_mut().enumerate() {
                let sg = singular.get(index).cloned().or_else(|| row.cells.first().cloned()).unwrap_or_default();
                let pl = plural.get(index).cloned().or_else(|| row.cells.get(1).cloned()).unwrap_or_default();
                row.cells = vec![normalize_display(&sg), normalize_display(&pl)];
            }
        }
        DeclensionPattern::PluralOnly { plural } => {
            if table.columns.len() != 2 || plural.len() != table.rows.len() {
                return None;
            }
            for (index, row) in out.rows.iter_mut().enumerate() {
                let pl = plural.get(index).cloned().or_else(|| row.cells.first().cloned()).unwrap_or_default();
                row.cells = vec![normalize_display(&pl)];
            }
        }
        DeclensionPattern::Adjective { columns } => {
            if table.columns.len() != 7 {
                return None;
            }
            for (row_index, row) in out.rows.iter_mut().enumerate() {
                row.cells = row
                    .cells
                    .iter()
                    .enumerate()
                    .map(|(column, cell)| {
                        let value = columns.get(column).and_then(|c| c.get(row_index)).unwrap_or(cell);
                        normalize_display(value)
                    })
                    .collect();
            }
        }
    }
    Some(out)
}

fn mark_by_references(mut table: ParadigmTable, references: &[String]) -> ParadigmTable {
    let cells: Vec<String> = table.rows.iter().flat_map(|row| row.cells.iter().cloned()).collect();
    let mut marked = mark_cell_list(&cells, references).into_iter();
    for row in table.rows.iter_mut() {
        for cell in row.cells.iter_mut() {
            *cell = marked.next().unwrap_or_default();
        }
    }
    table
}

/// Mark each cell from the references, and let forms that came out marked mark the ones that share their stem.
fn mark_cell_list(cells: &[String], references: &[String]) -> Vec<String> {
    let mut refs: Vec<String> = references.to_vec();
    let mut marked: Vec<String> = cells.iter().map(|cell| apply_reference_marks(cell, &refs)).collect();

    for _round in 0..6 {
        let mut changed = false;
        for index in 0..cells.len() {
            let next = apply_reference_marks(&cells[index], &refs);
            if next != marked[index] {
                marked[index] = next.clone();
                changed = true;
            }
            let folded = fold_latin(&cells[index]);
            if fold_latin(&next) == folded && !refs.iter().any(|r| fold_latin(r) == folded) {
                refs.push(next);
            }
        }
        if !changed {
            break;
        }
    }
    marked.iter().map(|m| normalize_display(m)).collect()
}

fn apply_reference_marks(unmarked: &str, references: &[String]) -> String {
    let target = fold_latin(unmarked);
    if target.is_empty() {
        return unmarked.to_string();
    }
    for reference in references {
        if fold_latin(reference) == target {
            return normalize_display(reference);
        }
    }

    let target_len = js::len(&target);
    let mut marks: Vec<Option<VowelMark>> = vec![None; target_len];
    for reference in references {
        let letters = letters_with_marks(reference);
        let ref_fold: String = letters.iter().map(|l| l.char).collect();
        if target.starts_with(&ref_fold) {
            copy_marks(&letters, &mut marks, js::len(&ref_fold));
        }
        if ref_fold.starts_with(&target) {
            copy_marks(&letters, &mut marks, target_len);
        }
        let shared = common_prefix_length(&ref_fold, &target);
        if shared > 0 {
            copy_marks(&letters, &mut marks, shared);
        }
    }

    let rendered = render_marked(&target, &marks);
    // Proper nouns (Pulcher, Pulchrōrum) keep the headword's capital on every form.
    let target_first = target.chars().next();
    let capital = references.iter().any(|r| js::starts_upper(r) && fold_latin(r).chars().next() == target_first);
    if capital { js::capitalize(&rendered) } else { rendered }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum VowelMark {
    Long,
    Short,
}

struct MarkedLetter {
    char: char,
    mark: Option<VowelMark>,
}

fn is_vowel(c: char) -> bool {
    matches!(c, 'a' | 'e' | 'i' | 'o' | 'u' | 'y')
}

fn letters_with_marks(word: &str) -> Vec<MarkedLetter> {
    // In NFD a combining mark follows its base letter, so it belongs to the previous vowel.
    let mut out: Vec<MarkedLetter> = Vec::new();
    for ch in word.nfd() {
        if ch == MACRON || ch == BREVE {
            if let Some(last) = out.last_mut() {
                if is_vowel(last.char) {
                    last.mark = Some(if ch == MACRON { VowelMark::Long } else { VowelMark::Short });
                }
            }
            continue;
        }
        // `/[a-z]/i` without the u flag matches ASCII letters only.
        if !ch.is_ascii_alphabetic() {
            continue;
        }
        out.push(MarkedLetter { char: ch.to_ascii_lowercase(), mark: None });
    }
    out
}

fn copy_marks(letters: &[MarkedLetter], target: &mut [Option<VowelMark>], length: usize) {
    for index in 0..length.min(letters.len()) {
        if let Some(mark) = letters[index].mark {
            if let Some(slot) = target.get_mut(index) {
                *slot = Some(mark);
            }
        }
    }
}

fn render_marked(unmarked: &str, marks: &[Option<VowelMark>]) -> String {
    let mut out = String::new();
    for (index, c) in unmarked.chars().enumerate() {
        out.push(c);
        if marks.get(index).copied().flatten() == Some(VowelMark::Long) && is_vowel(c) {
            out.push(MACRON);
        }
    }
    out.nfc().collect()
}

fn normalize_display(value: &str) -> String {
    value.nfd().filter(|&c| c != BREVE).nfc().collect()
}

fn common_prefix_length(left: &str, right: &str) -> usize {
    left.chars().zip(right.chars()).take_while(|(a, b)| a == b).count()
}

fn join_stem_suffixes(stem: &str, suffixes: &[&str]) -> Vec<String> {
    suffixes.iter().map(|suffix| attach_suffix(stem, suffix, true)).collect()
}

/// Join without merging a stem-final i into an ending that starts with i: glōri + īs is glōriīs.
fn join_without_merge(stem: &str, suffixes: &[&str]) -> Vec<String> {
    suffixes.iter().map(|suffix| attach_suffix(stem, suffix, false)).collect()
}

fn attach_suffix(stem: &str, suffix: &str, merge_i: bool) -> String {
    let stem_fold = fold_latin(stem);
    let suffix_fold = fold_latin(suffix);
    let cut_last_base = || {
        let indexes = base_starts(stem);
        let cut = indexes.last().copied().unwrap_or(js::len(stem));
        format!("{}{suffix}", js::slice_to(stem, cut as isize))
    };
    // Merging drops the stem's final i and keeps the whole ending: ali + īus is alīus.
    if merge_i && stem_fold.ends_with('i') && suffix_fold.starts_with('i') && js::len(&suffix_fold) > 1 {
        return cut_last_base();
    }
    if let Some(last) = js::last_char(&stem_fold) {
        if !is_vowel(last) && suffix_fold.starts_with(last) {
            return cut_last_base();
        }
    }
    format!("{stem}{suffix}")
}

pub fn drop_marked_suffix(value: &str, folded_suffix: &str) -> Option<String> {
    let folded = fold_latin(value);
    if !folded.ends_with(folded_suffix) {
        return None;
    }
    let keep = js::len(&folded) as isize - js::len(folded_suffix) as isize;
    if keep < 0 {
        return None;
    }
    let indexes = base_starts(value);
    if keep == 0 {
        return Some(String::new());
    }
    let keep = keep as usize;
    if keep >= indexes.len() {
        return Some(value.to_string());
    }
    Some(js::slice_to(value, indexes[keep] as isize))
}

pub fn display_marked_paradigm_table(
    table: Option<ParadigmTable>,
    input: &ParadigmMarkInput,
    letterform: Letterform,
) -> Option<ParadigmTable> {
    table.map(|table| format_paradigm_table(mark_paradigm_table(table, input), letterform))
}

/// Render a table's Latin cells in the requested I/J letterform.
pub fn format_paradigm_table(mut marked: ParadigmTable, letterform: Letterform) -> ParadigmTable {
    let format_cells = |cells: &mut Vec<String>| {
        for cell in cells.iter_mut() {
            *cell = format_latin(cell, letterform);
        }
    };
    for row in marked.rows.iter_mut() {
        format_cells(&mut row.cells);
    }
    if let Some(imperative) = marked.imperative.as_mut() {
        for row in imperative.rows.iter_mut() {
            format_cells(&mut row.cells);
        }
    }
    if let Some(forms) = marked.forms.as_mut() {
        for form in forms.iter_mut() {
            form.value = format_latin(&form.value, letterform);
        }
    }
    marked
}
