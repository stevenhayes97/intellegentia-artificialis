//! Port of `word.ts`: the word page (`/api/words/:key`) and the entry class, principal parts and
//! finished (marked, letterform-formatted, locative-extended) table that `/api/paradigm` also uses.

use rusqlite::{OptionalExtension, Row};
use serde::Serialize;

use super::adjective_degrees::{DegreeEntry, adjective_degree_tables};
use super::db::with_db;
use super::degree_attestation::is_attested_degree_form;
use super::entry_reference::{EntryReference, entry_reference};
use super::irregular_nouns::irregular_noun_table;
use super::irregular_verbs::{IrregularVerb, irregular_verb};
use super::latin::{Letterform, display_headword, format_latin, ij_key_variants, normalize_search};
use super::lewis_short_header::lewis_short_header;
use super::locative::with_locative;
use super::marked_latin::{ParadigmMarkInput, display_marked_paradigm_table, format_paradigm_table};
use super::noun_principal::{NounPrincipalHighlight, format_noun_principal};
use super::paradigm::{
    DeclensionEntry, ParadigmTable, VerbHeader, WordClass, adjective_principal_clause, conjugation_table,
    declension_table, parse_verb_header, table_class,
};
use super::paradigm_lookup::paradigm_table_from_entry;
use super::part_of_speech::part_of_speech_label;
use super::secondary_part_of_speech::secondary_part_of_speech;
use super::plural_senses::{PluralSenses, load_plural_senses};
use super::pronouns::{PronounPart, pronoun_paradigm};
use super::proper_name::{ProperNameKind, proper_name_kind};
use super::word_origin::{WordOrigin, word_origin};
use super::verb_government::{VerbGovernment, curated_verb_government, lewis_short_verb_government};
use crate::js;

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct SenseNode {
    pub path: String,
    pub text: String,
    pub children: Vec<SenseNode>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PronunciationGuide {
    pub headword: String,
    pub syllables: String,
    pub syllable_count: i64,
    pub stress_syllable: Option<i64>,
    pub ipa: String,
    pub simplified: String,
    pub stress_certain: bool,
    /// "title_orthography", "main_notes", "entry_key" or "gaffiot".
    pub source: String,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WordSummary {
    pub key: String,
    pub headword: String,
    pub principal: Option<String>,
    /// Genitive principal part split for display (noun stem bold, case ending plain).
    pub principal_highlight: Option<NounPrincipalHighlight>,
    pub part_of_speech: Option<&'static str>,
    /// The word's other use, for words Latin uses both ways (senex: noun, also adjective).
    pub also_part_of_speech: Option<&'static str>,
    pub class: WordClass,
    pub gender: Option<String>,
    pub declension: Option<i64>,
    pub conjugation: Option<i64>,
    pub gloss: Option<String>,
    pub proper_name_kind: Option<ProperNameKind>,
}

/// Attested comparative and superlative tables for an adjective; each is None when the dictionary shows none.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Degrees {
    pub comparative: Option<ParadigmTable>,
    pub superlative: Option<ParadigmTable>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct CustomDefinition {
    pub rank: i64,
    pub text: String,
}

/// A Latin phrase or quotation showing a definition in use; `english` is None for a bare list of forms.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct DefinitionExample {
    pub latin: String,
    pub english: Option<String>,
}

/// A curated definition on the word page: plain English meaning, with its usage examples kept apart.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct WordDefinition {
    pub rank: i64,
    pub text: String,
    pub examples: Vec<DefinitionExample>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct CustomSentence {
    pub latin: String,
    pub english: String,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WordDetail {
    pub ok: bool,
    pub word: WordSummary,
    pub pronunciation: Option<PronunciationGuide>,
    pub table: Option<ParadigmTable>,
    pub degrees: Option<Degrees>,
    /// Cases the verb takes (e.g. pareo + dative); None for non-verbs and unknown verbs.
    pub government: Option<VerbGovernment>,
    /// What the noun means in the plural, when that differs from the singular (castra, a camp); None otherwise.
    pub plural: Option<PluralSenses>,
    pub custom_definition: Vec<WordDefinition>,
    pub custom_sentence: Option<CustomSentence>,
    /// The article's opening line as printed (forms, etymology, labels), when the senses leave it out.
    pub lewis_short_header: Option<String>,
    pub lewis_short: Vec<SenseNode>,
    /// Set when the entry is a false reading or only points to another entry; None for ordinary words.
    pub reference: Option<EntryReference>,
    /// Where the word comes from; None when no source says.
    pub origin: Option<WordOrigin>,
}

/// The word summary and shipped table only: what `/api/paradigm` reads from the word page.
pub struct WordTable {
    pub word: WordSummary,
    pub table: Option<ParadigmTable>,
}

#[derive(Clone, Debug)]
pub struct EntryRow {
    pub entry_key: String,
    pub part_of_speech: Option<String>,
    pub title_orthography: Option<String>,
    pub title_genitive: Option<String>,
    pub declension: Option<i64>,
    pub gender: Option<String>,
    pub main_notes: Option<String>,
}

impl EntryRow {
    fn from_row(row: &Row) -> rusqlite::Result<Self> {
        Ok(EntryRow {
            entry_key: row.get(0)?,
            part_of_speech: row.get(1)?,
            title_orthography: row.get(2)?,
            title_genitive: row.get(3)?,
            declension: row.get(4)?,
            gender: row.get(5)?,
            main_notes: row.get(6)?,
        })
    }
}

const ENTRY_COLUMNS: &str =
    "entry_key, part_of_speech, title_orthography, title_genitive, declension, gender, main_notes";

struct EntryParadigm {
    class_name: WordClass,
    irregular: Option<IrregularVerb>,
    pronoun_part: Option<PronounPart>,
    orthography: Option<String>,
    genitive: Option<String>,
    header: Option<VerbHeader>,
    curated: Option<ParadigmTable>,
    table: Option<ParadigmTable>,
}

fn blank_to_null(value: Option<&str>) -> Option<String> {
    value.map(js::trim).filter(|v| !v.is_empty()).map(str::to_string)
}

/// Word class and unformatted paradigm for an entry: the same table the word page shows.
fn entry_paradigm(entry: &EntryRow) -> EntryParadigm {
    let key = entry.entry_key.as_str();
    let listed_class = table_class(entry.part_of_speech.as_deref(), entry.main_notes.as_deref(), key, entry.declension);
    // Irregular verbs are named by entry key; the converter filed some under another label (possum: "P. a.").
    let irregular = irregular_verb(key, listed_class == WordClass::Verb);
    let pronoun = if irregular.is_some() {
        None
    } else {
        pronoun_paradigm(
            key,
            entry.title_orthography.as_deref(),
            entry.title_genitive.as_deref(),
            entry.main_notes.as_deref(),
        )
    };
    let pronoun_part = pronoun.as_ref().map(|p| p.part_of_speech);
    // Pronouns and numerals are not nouns, verbs or adjectives, whatever label the dictionary gave them.
    let class_name = if irregular.is_some() {
        WordClass::Verb
    } else if pronoun.is_some() {
        WordClass::Other
    } else {
        listed_class
    };
    let orthography = blank_to_null(entry.title_orthography.as_deref());
    let genitive = blank_to_null(entry.title_genitive.as_deref());
    let header = if class_name == WordClass::Verb { parse_verb_header(entry.main_notes.as_deref(), key) } else { None };
    // Hand-marked tables (irregular verbs, pronouns, numerals) are shipped as written.
    let curated = irregular
        .as_ref()
        .map(|i| i.table.clone())
        .or_else(|| pronoun.map(|p| p.table))
        .or_else(|| if class_name == WordClass::Noun { irregular_noun_table(key) } else { None });
    let gender = blank_to_null(entry.gender.as_deref());
    let mut table = if class_name == WordClass::Verb {
        conjugation_table(header.as_ref())
    } else {
        declension_table(&DeclensionEntry {
            class_name,
            declension: entry.declension,
            gender: gender.as_deref(),
            orthography: orthography.as_deref(),
            genitive: genitive.as_deref(),
            main_notes: entry.main_notes.as_deref(),
            key,
        })
    };
    if table.is_none() && class_name == WordClass::Noun {
        table = paradigm_table_from_entry(entry);
    }
    EntryParadigm { class_name, irregular, pronoun_part, orthography, genitive, header, curated, table }
}

pub struct EntryTables {
    pub key: String,
    pub tables: Vec<ParadigmTable>,
    /// The hand-written tables of sum, eo, fero, nolo, fio and their compounds.
    pub irregular: bool,
}

/// Every entry with the unformatted tables its word page shows (paradigm, then adjective
/// comparative and superlative), in table order. Used to build the inflected-form search index.
pub fn all_entry_tables() -> Vec<EntryTables> {
    let mut found = Vec::new();
    for_each_entry_tables(|tables| found.push(tables));
    found
}

/// Like `all_entry_tables`, but hands each entry over one at a time so the caller can drop it
/// before the next is built: the full set of tables is hundreds of megabytes.
pub fn for_each_entry_tables(mut each: impl FnMut(EntryTables)) {
    // Read every row first: building a table can query the database itself.
    let entries: Vec<EntryRow> = with_db(|db| {
        db.prepare(&format!("SELECT {ENTRY_COLUMNS} FROM entries"))
            .and_then(|mut s| s.query_map([], EntryRow::from_row)?.collect())
            .expect("all entries query")
    });
    for entry in &entries {
        let EntryParadigm { class_name, orthography, curated, irregular, table, .. } = entry_paradigm(entry);
        let mut tables: Vec<ParadigmTable> = curated.or(table).into_iter().collect();
        if class_name == WordClass::Adjective
            && let Some(degrees) = adjective_degree_tables(
                &DegreeEntry {
                    declension: entry.declension,
                    orthography: orthography.as_deref(),
                    genitive: entry.title_genitive.as_deref(),
                    main_notes: entry.main_notes.as_deref(),
                    key: &entry.entry_key,
                },
                is_attested_degree_form,
            )
        {
            tables.extend(degrees.comparative);
            tables.extend(degrees.superlative);
        }
        if !tables.is_empty() {
            each(EntryTables { key: entry.entry_key.clone(), tables, irregular: irregular.is_some() });
        }
    }
}

/// "Iūppiter, Iovis" from a hand-marked noun table, for nouns whose genitive is not built
/// from the nominative, so the headword fields cannot give the principal parts.
fn table_principal(table: &ParadigmTable) -> Option<String> {
    let cell = |label: &str| {
        table
            .rows
            .iter()
            .find(|row| row.label == label)
            .and_then(|row| row.cells.first())
            .map(|cell| cell.trim().to_string())
            .filter(|cell| !cell.is_empty())
    };
    Some(format!("{}, {}", cell("Nominative")?, cell("Genitive")?))
}

/// The word page's summary (headword, principal parts, part of speech, gender, declension or
/// conjugation), without formatting the paradigm table.
fn word_summary(entry: &EntryRow, paradigm: &EntryParadigm, gloss: Option<String>, letterform: Letterform) -> WordSummary {
    let key = entry.entry_key.as_str();
    let EntryParadigm { class_name, irregular, pronoun_part, orthography, genitive, header, curated, .. } = paradigm;
    let class_name = *class_name;
    let gender = blank_to_null(entry.gender.as_deref());

    let noun_principal = match (&orthography, &genitive) {
        (Some(o), Some(g)) if class_name == WordClass::Noun => {
            Some(format_noun_principal(o, g, entry.declension, gender.as_deref(), letterform))
        }
        _ => None,
    };
    let principal_raw = match (&orthography, &genitive) {
        (Some(o), Some(g)) if class_name == WordClass::Adjective => Some(format!("{o}, {g}")),
        _ => {
            if let Some(irregular) = &irregular {
                Some(irregular.principal.clone())
            } else if class_name == WordClass::Verb && header.is_some() {
                header.as_ref().map(|h| h.clause.clone())
            } else if class_name == WordClass::Adjective {
                adjective_principal_clause(entry.main_notes.as_deref(), key, entry.declension)
            } else if class_name == WordClass::Noun {
                curated.as_ref().and_then(table_principal)
            } else {
                None
            }
        }
    };
    let (principal, principal_highlight) = match noun_principal {
        Some(n) => (Some(n.principal), n.highlight),
        None => (principal_raw.filter(|p| !p.is_empty()).map(|p| format_latin(&p, letterform)), None),
    };

    let part_of_speech = if irregular.is_some() {
        Some("verb")
    } else if let Some(part) = pronoun_part {
        Some(part.label())
    } else if class_name == WordClass::Verb {
        Some("verb")
    } else {
        part_of_speech_label(key, entry.part_of_speech.as_deref(), entry.main_notes.as_deref()).map(|p| p.as_str())
    };

    WordSummary {
        key: entry.entry_key.clone(),
        headword: display_headword(key, orthography.as_deref(), letterform),
        principal,
        principal_highlight,
        part_of_speech,
        also_part_of_speech: if irregular.is_some() || pronoun_part.is_some() {
            None
        } else {
            secondary_part_of_speech(key)
        },
        class: class_name,
        gender,
        declension: entry.declension,
        conjugation: header.as_ref().map(|h| h.conjugation),
        gloss,
        proper_name_kind: proper_name_kind(key, class_name),
    }
}

/// Everything on the word page that comes from the entry row alone, plus the gloss.
fn word_table(entry: &EntryRow, paradigm: EntryParadigm, gloss: Option<String>, letterform: Letterform) -> WordTable {
    let key = entry.entry_key.as_str();
    let word = word_summary(entry, &paradigm, gloss, letterform);
    let EntryParadigm { class_name, orthography, genitive, curated, table, .. } = paradigm;
    let gender = blank_to_null(entry.gender.as_deref());
    let formatted = match curated {
        Some(curated) => Some(format_paradigm_table(curated, letterform)),
        None => display_marked_paradigm_table(
            table,
            &ParadigmMarkInput {
                class_name,
                orthography: orthography.as_deref(),
                genitive: genitive.as_deref(),
                gender: gender.as_deref(),
                declension: entry.declension,
                main_notes: entry.main_notes.as_deref(),
                key: Some(key),
            },
            letterform,
        ),
    };
    // Added after macron marking so the locative reuses the marked genitive, dative or ablative cell.
    let shipped = if class_name == WordClass::Noun { with_locative(formatted, key) } else { formatted };
    WordTable { word, table: shipped }
}

/// The word page's summary alone, without tables, senses or pronunciation (the Sentences word
/// lookup shows it under the headword). None when the key is not an entry. Mirrors `loadWordSummary`.
pub fn load_word_summary(raw_key: &str, letterform: Letterform) -> Option<WordSummary> {
    let entry = find_entry(js::trim(raw_key))?;
    let paradigm = entry_paradigm(&entry);
    let gloss = definition_rank_one(&entry.entry_key);
    Some(word_summary(&entry, &paradigm, gloss, letterform))
}

/// The word summary and table for `/api/paradigm`, without the senses, pronunciation,
/// government and degree tables that only the word page shows.
pub fn load_word_table(raw_key: &str, letterform: Letterform) -> Option<WordTable> {
    let entry = find_entry(js::trim(raw_key))?;
    let paradigm = entry_paradigm(&entry);
    let gloss = definition_rank_one(&entry.entry_key);
    Some(word_table(&entry, paradigm, gloss, letterform))
}

pub fn load_word(raw_key: &str, letterform: Letterform) -> Option<WordDetail> {
    let entry = find_entry(js::trim(raw_key))?;
    let key = entry.entry_key.as_str();
    let paradigm = entry_paradigm(&entry);
    let class_name = paradigm.class_name;
    let orthography = paradigm.orthography.clone();
    let definitions = definitions(key);
    let gloss = definitions.iter().find(|item| item.rank == 1).map(|item| item.text.clone());
    let sense_rows = senses(key);
    let government = curated_verb_government(key, letterform).or_else(|| {
        if class_name == WordClass::Verb {
            lewis_short_verb_government(sense_rows.iter().map(|row| row.sense_text.as_deref()))
        } else {
            None
        }
    });
    let WordTable { word, table } = word_table(&entry, paradigm, gloss, letterform);

    Some(WordDetail {
        ok: true,
        word,
        pronunciation: load_pronunciation(key, letterform),
        table,
        degrees: adjective_degrees(&entry, class_name, orthography.as_deref(), letterform),
        government,
        plural: load_plural_senses(key, letterform),
        custom_definition: with_examples(key, definitions, letterform),
        custom_sentence: sentence(key).map(|(latin, english)| CustomSentence { latin: format_latin(&latin, letterform), english }),
        lewis_short_header: lewis_short_header(key),
        lewis_short: sense_tree(sense_rows),
        reference: entry_reference(key, letterform),
        origin: word_origin(key, letterform),
    })
}

fn adjective_degrees(
    entry: &EntryRow,
    class_name: WordClass,
    orthography: Option<&str>,
    letterform: Letterform,
) -> Option<Degrees> {
    if class_name != WordClass::Adjective {
        return None;
    }
    let degrees = adjective_degree_tables(
        &DegreeEntry {
            declension: entry.declension,
            orthography,
            genitive: entry.title_genitive.as_deref(),
            main_notes: entry.main_notes.as_deref(),
            key: &entry.entry_key,
        },
        is_attested_degree_form,
    )?;
    Some(Degrees {
        comparative: degrees.comparative.map(|table| format_paradigm_table(table, letterform)),
        superlative: degrees.superlative.map(|table| format_paradigm_table(table, letterform)),
    })
}

fn load_pronunciation(entry_key: &str, letterform: Letterform) -> Option<PronunciationGuide> {
    let row = with_db(|db| {
        db.prepare_cached(
            "SELECT headword, syllables, syllable_count, stress_syllable, academic, simplified, stress_certain, source \
             FROM pronunciations WHERE entry_key = ?",
        )
        .and_then(|mut s| {
            s.query_row([entry_key], |row| {
                Ok(PronunciationGuide {
                    headword: row.get(0)?,
                    syllables: row.get(1)?,
                    syllable_count: row.get(2)?,
                    stress_syllable: row.get(3)?,
                    ipa: row.get(4)?,
                    simplified: row.get(5)?,
                    stress_certain: row.get::<_, i64>(6)? == 1,
                    source: row.get(7)?,
                })
            })
            .optional()
        })
        .expect("pronunciation query")
    })?;
    if !matches!(row.source.as_str(), "title_orthography" | "main_notes" | "entry_key" | "gaffiot") {
        return None;
    }
    Some(PronunciationGuide {
        headword: format_latin(&row.headword, letterform),
        syllables: format_latin(&row.syllables, letterform),
        ..row
    })
}

/// Attaches each definition's usage examples, in order, with the Latin in the reader's letterform.
fn with_examples(key: &str, definitions: Vec<CustomDefinition>, letterform: Letterform) -> Vec<WordDefinition> {
    let rows: Vec<(i64, String, Option<String>)> = with_db(|db| {
        db.prepare_cached(
            "SELECT rank, latin, english FROM curated_definition_examples WHERE entry_key = ? ORDER BY rank, position",
        )
        .and_then(|mut s| {
            s.query_map([key], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))?
                .collect::<rusqlite::Result<Vec<_>>>()
        })
        .expect("definition examples query")
    });
    definitions
        .into_iter()
        .map(|item| WordDefinition {
            examples: rows
                .iter()
                .filter(|(rank, _, _)| *rank == item.rank)
                .map(|(_, latin, english)| DefinitionExample { latin: format_latin(latin, letterform), english: english.clone() })
                .collect(),
            rank: item.rank,
            text: item.text,
        })
        .collect()
}

fn definitions(key: &str) -> Vec<CustomDefinition> {
    with_db(|db| {
        db.prepare_cached("SELECT rank, definition FROM curated_definitions WHERE entry_key = ? ORDER BY rank")
            .and_then(|mut s| {
                s.query_map([key], |row| Ok(CustomDefinition { rank: row.get(0)?, text: row.get(1)? }))?
                    .collect::<rusqlite::Result<Vec<_>>>()
            })
            .expect("definitions query")
    })
}

fn sentence(key: &str) -> Option<(String, String)> {
    with_db(|db| {
        db.prepare_cached("SELECT latin, english FROM curated_sentences WHERE entry_key = ?")
            .and_then(|mut s| s.query_row([key], |row| Ok((row.get(0)?, row.get(1)?))).optional())
            .expect("sentence query")
    })
}

fn definition_rank_one(key: &str) -> Option<String> {
    with_db(|db| {
        db.prepare_cached("SELECT definition FROM curated_definitions WHERE entry_key = ? AND rank = 1")
            .and_then(|mut s| s.query_row([key], |row| row.get::<_, String>(0)).optional())
            .ok()
            .flatten()
    })
}

fn entry_by_key(key: &str) -> Option<EntryRow> {
    with_db(|db| {
        db.prepare_cached(&format!("SELECT {ENTRY_COLUMNS} FROM entries WHERE entry_key = ?"))
            .and_then(|mut s| s.query_row([key], EntryRow::from_row).optional())
            .ok()
            .flatten()
    })
}

fn find_entry(key: &str) -> Option<EntryRow> {
    if key.is_empty() {
        return None;
    }
    if let Some(exact) = entry_by_key(key) {
        return Some(exact);
    }
    for variant in ij_key_variants(&normalize_search(key)) {
        if let Some(alternate) = entry_by_key(&variant) {
            return Some(alternate);
        }
    }
    // `entry_key = ? COLLATE NOCASE`, answered from the key index instead of a table scan.
    let folded = super::key_index::nocase_keys(key);
    if folded.len() != 1 {
        return None;
    }
    entry_by_key(&folded[0])
}

struct SenseRow {
    sense_id: i64,
    parent_sense_id: Option<i64>,
    path: String,
    sense_text: Option<String>,
}

fn senses(key: &str) -> Vec<SenseRow> {
    with_db(|db| {
        db.prepare_cached(
            "SELECT sense_id, parent_sense_id, path, sense_text FROM senses WHERE entry_key = ? ORDER BY sort_key",
        )
        .and_then(|mut s| {
            s.query_map([key], |row| {
                Ok(SenseRow { sense_id: row.get(0)?, parent_sense_id: row.get(1)?, path: row.get(2)?, sense_text: row.get(3)? })
            })?
            .collect::<rusqlite::Result<Vec<_>>>()
        })
        .expect("senses query")
    })
}

/// Nests senses under their parents (in row order); a sense whose parent is missing is a root.
/// Senses with blank text are dropped and their children moved up in their place.
fn sense_tree(rows: Vec<SenseRow>) -> Vec<SenseNode> {
    // sense_id is the table's primary key, so each id is one row.
    let index: std::collections::HashMap<i64, usize> =
        rows.iter().enumerate().map(|(at, row)| (row.sense_id, at)).collect();
    let mut children: Vec<Vec<usize>> = vec![Vec::new(); rows.len()];
    let mut roots: Vec<usize> = Vec::new();
    for (node, row) in rows.iter().enumerate() {
        match row.parent_sense_id.and_then(|parent| index.get(&parent)) {
            Some(&parent) => children[parent].push(node),
            None => roots.push(node),
        }
    }

    fn prune(nodes: &[usize], data: &[SenseRow], children: &[Vec<usize>], depth: usize) -> Vec<SenseNode> {
        let mut kept = Vec::new();
        // A parent cycle in the data would recurse forever in TypeScript too; stop instead.
        if depth > 64 {
            return kept;
        }
        for &node in nodes {
            let below = prune(&children[node], data, children, depth + 1);
            let text = data[node].sense_text.clone().unwrap_or_default();
            if js::trim(&text).is_empty() {
                kept.extend(below);
                continue;
            }
            kept.push(SenseNode { path: data[node].path.clone(), text, children: below });
        }
        kept
    }
    prune(&roots, &rows, &children, 0)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn definition(key: &str, rank: i64, letterform: Letterform) -> WordDefinition {
        let detail = load_word(key, letterform).expect("word");
        detail.custom_definition.into_iter().find(|item| item.rank == rank).expect("definition")
    }

    // Checks that a definition keeps only its English meaning and its quotation comes back as an example (db-fix 0055).
    #[test]
    fn definition_examples_are_kept_apart() {
        let asinus = definition("asinus", 4, Letterform::J);
        assert_eq!(asinus.text, "as an insult, a dolt or blockhead");
        assert_eq!(
            asinus.examples,
            vec![DefinitionExample {
                latin: "quid tu huic, asine, auscultas".into(),
                english: Some("why listen to him, you ass".into()),
            }]
        );
        assert!(definition("asinus", 1, Letterform::J).examples.is_empty());
        assert_eq!(definition("in1", 5, Letterform::J).examples[0].english, None);
        assert_eq!(definition("jus2", 4, Letterform::I).examples[0].latin, "in ius ire");
    }
}
