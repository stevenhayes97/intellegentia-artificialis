//! Port of `noun-principal.ts`: the genitive split into a bold stem and its case ending.

use serde::Serialize;

use super::daily::{derive_declension, expand_genitive};
use super::latin::fold_latin;
use super::marked_latin::drop_marked_suffix;
use super::noun_stems::plurale_tantum;
use crate::js;

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NounPrincipalHighlight {
    pub genitive_stem: String,
    pub genitive_ending: String,
}

/// Stem within the genitive (bold) and the genitive case ending that follows it.
pub fn noun_principal_highlight(
    nominative: &str,
    genitive_field: &str,
    declension: Option<i64>,
    gender: Option<&str>,
    genitive_is_full: bool,
) -> Option<NounPrincipalHighlight> {
    let nom = js::trim(nominative).replace('-', "");
    let field = js::trim(genitive_field);
    if nom.is_empty() || field.is_empty() {
        return None;
    }
    if plurale_tantum(&nom, field).is_some() {
        return None;
    }

    // A genitive that is already full (the word of the day stores bombi for bombus) must not be
    // read as a Lewis & Short tail again, or it is attached twice (bombubomb).
    let expanded = if genitive_is_full { Some(field.to_string()) } else { expand_genitive(&nom, field) };
    let full_gen = match expanded {
        Some(full) => full,
        None => {
            let gen_fold = fold_latin(field);
            let nom_fold = fold_latin(&nom);
            let head = js::slice_to(&nom_fold, 2.min(js::len(&nom_fold)) as isize);
            if gen_fold.starts_with(&head) && js::len(&gen_fold) >= js::len(&nom_fold) {
                field.to_string()
            } else {
                return None;
            }
        }
    };

    let nom_fold = fold_latin(&nom);
    let gen_fold = fold_latin(&full_gen);
    let g = js::first_upper(gender);
    let decl = declension.or_else(|| derive_declension(field).map(|d| d.number()));

    let stem = if decl == Some(1) && g != "N" && nom_fold.ends_with('a') && gen_fold.ends_with("ae") {
        drop_marked_suffix(&nom, "a")
    } else if decl == Some(2) && g == "M" && nom_fold.ends_with("us") && gen_fold.ends_with('i') {
        drop_marked_suffix(&nom, "us")
    } else if decl == Some(2) && g == "N" && nom_fold.ends_with("um") && gen_fold.ends_with('i') {
        drop_marked_suffix(&nom, "um")
    } else if decl == Some(2)
        && g == "M"
        && (nom_fold.ends_with("er") || nom_fold.ends_with("ir"))
        && gen_fold.ends_with('i')
    {
        drop_marked_suffix(&full_gen, "i")
    } else if decl == Some(3) && gen_fold.ends_with("is") && js::len(&gen_fold) > 2 {
        drop_marked_suffix(&full_gen, "is")
    } else if decl == Some(4) && g == "N" && nom_fold.ends_with('u') && gen_fold.ends_with("us") {
        drop_marked_suffix(&nom, "u")
    } else if decl == Some(4) && nom_fold.ends_with("us") {
        drop_marked_suffix(&nom, "us")
    } else if decl == Some(5) && nom_fold.ends_with("es") && gen_fold.ends_with("ei") {
        drop_marked_suffix(&nom, "es")
    } else if gen_fold.ends_with("ae") {
        drop_marked_suffix(&nom, "a").or_else(|| drop_marked_suffix(&full_gen, "ae"))
    } else if gen_fold.ends_with('i') {
        drop_marked_suffix(&full_gen, "i")
            .or_else(|| drop_marked_suffix(&nom, "us"))
            .or_else(|| drop_marked_suffix(&nom, "um"))
    } else if gen_fold.ends_with("is") {
        drop_marked_suffix(&full_gen, "is")
    } else if gen_fold.ends_with("us") {
        drop_marked_suffix(&nom, "us").or_else(|| drop_marked_suffix(&nom, "u"))
    } else if gen_fold.ends_with("ei") {
        drop_marked_suffix(&nom, "es")
    } else {
        None
    }?;
    // jusjurandum, jurisjurandi: both halves decline, so the stem is not the nominative's.
    let stem = if gen_fold.starts_with(&fold_latin(&stem)) {
        stem
    } else if gen_fold.ends_with('i') {
        drop_marked_suffix(&full_gen, "i")?
    } else {
        return None;
    };

    let genitive_ending = js::slice_from(&full_gen, js::len(&stem) as isize);
    if genitive_ending.is_empty() {
        return None;
    }
    Some(NounPrincipalHighlight { genitive_stem: stem, genitive_ending })
}

pub struct NounPrincipal {
    pub principal: String,
    pub highlight: Option<NounPrincipalHighlight>,
}

pub fn format_noun_principal(
    nominative: &str,
    genitive_field: &str,
    declension: Option<i64>,
    gender: Option<&str>,
    letterform: super::latin::Letterform,
) -> NounPrincipal {
    use super::latin::format_latin;
    let highlight = noun_principal_highlight(nominative, genitive_field, declension, gender, false);
    let nom = js::trim(nominative).replace('-', "");
    let expanded =
        expand_genitive(&nom, js::trim(genitive_field)).unwrap_or_else(|| js::trim(genitive_field).to_string());
    let genitive_display = match &highlight {
        Some(h) => format!("{}{}", h.genitive_stem, h.genitive_ending),
        None => expanded,
    };
    NounPrincipal {
        principal: format_latin(&format!("{nom}, {genitive_display}"), letterform),
        highlight: highlight.map(|h| NounPrincipalHighlight {
            genitive_stem: format_latin(&h.genitive_stem, letterform),
            genitive_ending: format_latin(&h.genitive_ending, letterform),
        }),
    }
}
