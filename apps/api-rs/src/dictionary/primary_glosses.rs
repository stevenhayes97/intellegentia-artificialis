//! Port of `primary-glosses.ts`.

use crate::js;

/// Headline glosses at the start of the curated list (e.g. imperium: command, empire).
pub const PRIMARY_GLOSS_MAX_LENGTH: usize = 40;

pub fn is_primary_gloss_line(definition: &str) -> bool {
    let text = js::trim(definition);
    let length = text.encode_utf16().count();
    length > 0 && length <= PRIMARY_GLOSS_MAX_LENGTH && !text.contains(',')
}

/// Consecutive ranks from 1 while each line is a short headline gloss (no comma, within length).
pub fn primary_gloss_parts(ranked: &[(i64, String)]) -> Vec<String> {
    let mut by_rank: std::collections::HashMap<i64, &str> = std::collections::HashMap::new();
    for (rank, definition) in ranked {
        if *rank < 1 {
            continue;
        }
        let text = js::trim(definition);
        if !text.is_empty() {
            by_rank.insert(*rank, text);
        }
    }

    let mut parts = Vec::new();
    for rank in 1.. {
        match by_rank.get(&rank) {
            Some(text) if is_primary_gloss_line(text) => parts.push(text.to_string()),
            _ => break,
        }
    }
    parts
}

pub fn primary_gloss_text(ranked: &[(i64, String)]) -> Option<String> {
    let parts = primary_gloss_parts(ranked);
    (!parts.is_empty()).then(|| parts.join(", "))
}

#[cfg(test)]
mod tests {
    use super::*;

    // Checks that short consecutive glosses from rank 1 are trimmed and joined (command, empire), stopping at a comma, and that there is no headline without rank 1.
    // Search results show this headline gloss, and it must match the TypeScript service.
    #[test]
    fn consecutive_headline_glosses() {
        let ranked = vec![(1, "command".to_string()), (2, " empire ".to_string()), (3, "a b, c".to_string()), (4, "x".to_string())];
        assert_eq!(primary_gloss_text(&ranked).as_deref(), Some("command, empire"));
        assert_eq!(primary_gloss_text(&[(2, "empire".to_string())]), None);
    }
}
