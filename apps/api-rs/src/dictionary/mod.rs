//! Rust port of the dictionary modules behind `/api/paradigm` and `/api/word-of-the-day`.
//! Each file mirrors the TypeScript module of the same name in `apps/api/src/dictionary`.

pub mod daily;
pub mod db;
pub mod irregular_nouns;
pub mod irregular_verbs;
pub mod key_index;
pub mod latin;
pub mod locative;
pub mod marked_latin;
pub mod noun_principal;
pub mod noun_stems;
pub mod paradigm;
pub mod paradigm_lookup;
pub mod pronouns;
pub mod word;
