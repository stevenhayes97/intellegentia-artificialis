//! Backtracking regexes for the patterns that need lookahead, with match positions in chars
//! (JavaScript `match.index` and `match[0].length` for BMP text).

use std::collections::HashMap;
use std::sync::{Arc, LazyLock, Mutex};

use fancy_regex::Regex;

use crate::js;

pub struct Exec {
    /// Char index where the match starts.
    pub index: usize,
    /// Char index one past the match.
    pub end: usize,
    /// The whole match, then each group (None when a group did not take part).
    pub groups: Vec<Option<String>>,
}

impl Exec {
    pub fn group(&self, index: usize) -> &str {
        self.groups.get(index).and_then(|g| g.as_deref()).unwrap_or("")
    }

    /// `match[0].length`.
    pub fn len(&self) -> usize {
        self.end - self.index
    }

    /// `match[0].length === 0`.
    pub fn is_empty(&self) -> bool {
        self.end == self.index
    }
}

/// `re.exec(text)` for a compiled pattern.
pub fn exec(re: &Regex, text: &str) -> Option<Exec> {
    let captures = re.captures(text).ok().flatten()?;
    let whole = captures.get(0)?;
    Some(Exec {
        index: js::char_index(text, whole.start()),
        end: js::char_index(text, whole.end()),
        groups: (0..captures.len()).map(|i| captures.get(i).map(|m| m.as_str().to_string())).collect(),
    })
}

pub fn test(re: &Regex, text: &str) -> bool {
    re.is_match(text).unwrap_or(false)
}

static CACHE: LazyLock<Mutex<HashMap<String, Arc<Regex>>>> = LazyLock::new(|| Mutex::new(HashMap::new()));

/// A pattern built at run time (around a lemma), compiled once and kept.
pub fn dynamic(pattern: &str) -> Arc<Regex> {
    let mut cache = CACHE.lock().unwrap();
    if let Some(found) = cache.get(pattern) {
        return found.clone();
    }
    let compiled = Arc::new(Regex::new(pattern).unwrap_or_else(|err| panic!("bad pattern {pattern}: {err}")));
    // Lemmas are unbounded; keep the cache from growing without limit.
    if cache.len() > 20_000 {
        cache.clear();
    }
    cache.insert(pattern.to_string(), compiled.clone());
    compiled
}

pub fn compile(pattern: &str) -> Regex {
    Regex::new(pattern).unwrap_or_else(|err| panic!("bad pattern {pattern}: {err}"))
}
