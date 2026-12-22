//! Rust port of the dictionary modules behind `/api/paradigm`, `/api/words`, `/api/words/:key`,
//! `/api/search`, `/api/lookup` and `/api/word-of-the-day`.
//! Each file mirrors the TypeScript module of the same name in `apps/api/src/dictionary`.

pub mod adjective_degrees;
pub mod curated_lookup;
pub mod daily;
pub mod db;
pub mod degree_attestation;
pub mod english_gloss;
pub mod entry_reference;
pub mod form_index;
pub mod form_recognizer;
pub mod gloss_loader;
pub mod irregular_nouns;
pub mod irregular_verbs;
pub mod key_index;
pub mod latin;
pub mod lewis_short_header;
pub mod locative;
pub mod marked_latin;
pub mod match_meta;
pub mod noun_principal;
pub mod noun_stems;
pub mod paradigm;
pub mod paradigm_lookup;
pub mod part_of_speech;
pub mod plural_senses;
pub mod primary_glosses;
pub mod pronouns;
pub mod proper_name;
pub mod search;
pub mod secondary_part_of_speech;
pub mod suggest;
pub mod verb_government;
pub mod word;
pub mod word_origin;
