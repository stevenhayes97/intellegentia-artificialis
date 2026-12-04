//! Rust port of the Latin paradigm tables and word of the day from `apps/api`.

// The dictionary modules follow the TypeScript line by line so the two can be read side by side;
// these lints would reshape that code (nested `if`s, index loops) away from its TypeScript twin.
#![allow(clippy::collapsible_if, clippy::needless_range_loop)]

pub mod dictionary;
pub mod js;
pub mod regex_js;
pub mod server;
