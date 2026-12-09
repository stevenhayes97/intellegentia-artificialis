//! String helpers with JavaScript semantics, so the port can follow the TypeScript line by line.
//!
//! JavaScript indexes strings by UTF-16 code unit; these helpers index by `char`. The two agree
//! for every character in the Basic Multilingual Plane, which covers Latin, Greek and the
//! combining vowel marks the dictionary uses.

/// `String.prototype.trim` whitespace: Unicode White_Space without U+0085, plus U+FEFF.
pub fn is_space(c: char) -> bool {
    c == '\u{FEFF}' || (c.is_whitespace() && c != '\u{85}')
}

pub fn trim(s: &str) -> &str {
    s.trim_matches(is_space)
}

pub fn trim_end(s: &str) -> &str {
    s.trim_end_matches(is_space)
}

/// Length in chars (JavaScript `length` for BMP text).
pub fn len(s: &str) -> usize {
    s.chars().count()
}

fn resolve(index: isize, len: usize) -> usize {
    if index < 0 {
        len.saturating_sub(index.unsigned_abs())
    } else {
        (index as usize).min(len)
    }
}

/// `s.slice(start, end)` with JavaScript's negative indexes.
pub fn slice(s: &str, start: isize, end: Option<isize>) -> String {
    let n = len(s);
    let from = resolve(start, n);
    let to = end.map_or(n, |end| resolve(end, n));
    if from >= to {
        return String::new();
    }
    s.chars().skip(from).take(to - from).collect()
}

/// `s.slice(start)`.
pub fn slice_from(s: &str, start: isize) -> String {
    slice(s, start, None)
}

/// `s.slice(0, end)`.
pub fn slice_to(s: &str, end: isize) -> String {
    slice(s, 0, Some(end))
}

/// `s[index]` as a one-char string, or "" past the end.
pub fn at(s: &str, index: usize) -> String {
    s.chars().nth(index).map(String::from).unwrap_or_default()
}

pub fn char_at(s: &str, index: usize) -> Option<char> {
    s.chars().nth(index)
}

/// `s.at(-1)`.
pub fn last_char(s: &str) -> Option<char> {
    s.chars().next_back()
}

/// `s.indexOf(pattern, from)` in chars, or -1.
pub fn index_of(s: &str, pattern: &str, from: usize) -> isize {
    let chars: Vec<char> = s.chars().collect();
    let needle: Vec<char> = pattern.chars().collect();
    let from = from.min(chars.len());
    if needle.is_empty() {
        return from as isize;
    }
    if needle.len() > chars.len() {
        return -1;
    }
    (from..=chars.len() - needle.len())
        .find(|&i| chars[i..i + needle.len()] == needle[..])
        .map_or(-1, |i| i as isize)
}

/// `s.lastIndexOf(pattern)` in chars, or -1.
pub fn last_index_of(s: &str, pattern: &str) -> isize {
    let chars: Vec<char> = s.chars().collect();
    let needle: Vec<char> = pattern.chars().collect();
    if needle.len() > chars.len() {
        return -1;
    }
    if needle.is_empty() {
        return chars.len() as isize;
    }
    (0..=chars.len() - needle.len())
        .rev()
        .find(|&i| chars[i..i + needle.len()] == needle[..])
        .map_or(-1, |i| i as isize)
}

/// `s.startsWith(pattern, position)`.
pub fn starts_with_at(s: &str, pattern: &str, position: usize) -> bool {
    let rest: String = s.chars().skip(position).collect();
    rest.starts_with(pattern)
}

/// Char index of a byte offset (regex match positions to JavaScript indexes).
pub fn char_index(s: &str, byte: usize) -> usize {
    s[..byte].chars().count()
}

/// `s.split(sep)[0]`.
pub fn first_split<'a>(s: &'a str, sep: &str) -> &'a str {
    s.split(sep).next().unwrap_or(s)
}

/// Uppercase the first char: `s.charAt(0).toUpperCase() + s.slice(1)`.
pub fn capitalize(s: &str) -> String {
    let mut chars = s.chars();
    match chars.next() {
        Some(first) => first.to_uppercase().chain(chars).collect(),
        None => String::new(),
    }
}

/// `/^\p{Lu}/u.test(s)`.
pub fn starts_upper(s: &str) -> bool {
    s.chars().next().is_some_and(char::is_uppercase)
}

/// Whether a char is in Unicode general category Mark (`\p{M}`).
pub fn is_mark(c: char) -> bool {
    unicode_normalization::char::is_combining_mark(c)
}

/// `value?.trim()[0]?.toUpperCase() ?? ""` on a gender field.
pub fn first_upper(value: Option<&str>) -> String {
    value
        .map(trim)
        .and_then(|v| v.chars().next())
        .map(|c| c.to_uppercase().collect())
        .unwrap_or_default()
}

/// `a.localeCompare(b)` for entry keys: case-insensitive first, lowercase before uppercase on a tie.
pub fn locale_compare(a: &str, b: &str) -> std::cmp::Ordering {
    let primary = a.to_lowercase().cmp(&b.to_lowercase());
    if primary != std::cmp::Ordering::Equal {
        return primary;
    }
    for (x, y) in a.chars().zip(b.chars()) {
        if x != y {
            return if x.is_lowercase() { std::cmp::Ordering::Less } else { std::cmp::Ordering::Greater };
        }
    }
    a.len().cmp(&b.len())
}

#[cfg(test)]
mod tests {
    use super::*;

    // Checks that slicing follows JavaScript semantics, including negative indexes, out-of-range bounds and characters with macrons.
    // The Rust port follows the TypeScript code line by line, so these helpers must behave exactly like JavaScript.
    #[test]
    fn slices_like_javascript() {
        assert_eq!(slice("domus", 0, Some(-2)), "dom");
        assert_eq!(slice_from("domus", -2), "us");
        assert_eq!(slice("ab", 3, None), "");
        assert_eq!(slice_to("ab", -5), "");
        assert_eq!(slice("rēx", 1, Some(2)), "ē");
    }

    // Checks that index_of, last_index_of, starts_with_at and trim behave like their JavaScript counterparts, including -1 for not found and trimming the BOM.
    // Small differences in string helpers would make the port give different answers from the TypeScript code.
    #[test]
    fn finds_like_javascript() {
        assert_eq!(index_of("ducere", "e", 1), 3);
        assert_eq!(last_index_of("ducere", "e"), 5);
        assert_eq!(last_index_of("abc", "z"), -1);
        assert!(starts_with_at("suspicio", "sp", 2));
        assert_eq!(trim("\u{FEFF} rosa "), "rosa");
    }
}
