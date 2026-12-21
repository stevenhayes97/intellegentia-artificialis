//! Compares the Rust port with the TypeScript API.
//!
//!   node apps/api-rs/golden/run.mjs                    # dump, cache and compare in one step
//!
//! or by hand:
//!
//!   npx tsx apps/api-rs/golden/dump.ts > ts.jsonl      # TypeScript answers
//!   cargo run --release --bin golden -- ts.jsonl       # recompute and diff (several files allowed)
//!
//! Every line the two disagree on is printed as JSON (`ts` and `rs` side by side, with the file
//! and line it came from); the exit status is 1 when any line differs.

use std::io::{BufRead, BufReader, Write};
use std::sync::atomic::{AtomicUsize, Ordering};

use api_rs::dictionary::daily::{noun_pool, word_of_the_day};
use api_rs::dictionary::form_recognizer::is_recognized_latin_form;
use api_rs::dictionary::latin::{Letterform, letterform_from_query};
use api_rs::dictionary::paradigm_lookup::{Prefer, lookup_paradigm};
use api_rs::dictionary::word::load_word;
use api_rs::server::{WordList, lookup_request, word_list};
use chrono::{DateTime, Utc};
use serde_json::{Value, json};

/// Lines a thread takes from the shared queue at a time. Record costs range from microseconds
/// (recognize) to hundreds of milliseconds (English searches), and the dump groups them by type,
/// so threads take small batches as they go rather than one fixed slice each.
const BATCH: usize = 16;

fn letterform(record: &Value) -> Letterform {
    letterform_from_query(record["letterform"].as_str())
}

fn recompute(record: &Value) -> Value {
    match record["t"].as_str() {
        Some("paradigm") => {
            let prefer = if record["kind"] == "verb" { Prefer::Verb } else { Prefer::Noun };
            let hit = lookup_paradigm(record["q"].as_str().unwrap_or(""), prefer, letterform(record));
            serde_json::to_value(hit).unwrap()
        }
        Some("word") => serde_json::to_value(load_word(record["key"].as_str().unwrap_or(""), letterform(record))).unwrap(),
        Some("list") => {
            let list = if record["list"] == "search" { WordList::Search } else { WordList::Suggest };
            let pos: Option<Vec<&str>> = record["pos"].as_array().map(|values| values.iter().filter_map(Value::as_str).collect());
            let result = word_list(
                list,
                record["q"].as_str().unwrap_or(""),
                record["mode"].as_str(),
                pos.as_deref().unwrap_or(&[]),
                letterform(record),
            );
            serde_json::to_value(result).unwrap()
        }
        Some("lookup") => serde_json::to_value(lookup_request(
            record["q"].as_str().unwrap_or(""),
            record["mode"].as_str(),
            record["context"].as_str(),
            letterform(record),
        ))
        .unwrap(),
        Some("pool") => serde_json::to_value(noun_pool(letterform(record))).unwrap(),
        Some("daily") => {
            let at = DateTime::<Utc>::from_timestamp_millis(record["at"].as_i64().unwrap()).unwrap();
            serde_json::to_value(word_of_the_day(at, letterform(record))).unwrap()
        }
        Some("recognize") => json!(is_recognized_latin_form(record["w"].as_str().unwrap_or(""))),
        other => panic!("unknown record type {other:?}"),
    }
}

/// One dump line and where it came from.
struct Line {
    file: usize,
    number: usize,
    text: String,
}

fn main() {
    let paths: Vec<String> = std::env::args().skip(1).collect();
    assert!(!paths.is_empty(), "usage: golden <ts.jsonl>...");
    let mut lines: Vec<Line> = Vec::new();
    for (file, path) in paths.iter().enumerate() {
        let reader = BufReader::new(std::fs::File::open(path).unwrap_or_else(|err| panic!("open {path}: {err}")));
        for (index, text) in reader.lines().enumerate() {
            lines.push(Line { file, number: index + 1, text: text.unwrap() });
        }
    }

    // Differences are printed as soon as they are found, so an interrupted run keeps them.
    let out = std::sync::Mutex::new(std::io::stdout());
    let next = AtomicUsize::new(0);
    let done = AtomicUsize::new(0);
    let differ = AtomicUsize::new(0);
    let threads = std::thread::available_parallelism().map_or(4, |n| n.get());
    let total = lines.len();
    std::thread::scope(|scope| {
        for _ in 0..threads {
            let (lines, paths, out, next, done, differ) = (&lines, &paths, &out, &next, &done, &differ);
            scope.spawn(move || {
                loop {
                    let start = next.fetch_add(BATCH, Ordering::Relaxed);
                    if start >= total {
                        break;
                    }
                    for line in &lines[start..(start + BATCH).min(total)] {
                        let record: Value = serde_json::from_str(&line.text).expect("parse dump line");
                        let ours = recompute(&record);
                        if ours != record["r"] {
                            differ.fetch_add(1, Ordering::Relaxed);
                            let mut input = record.clone();
                            if let Value::Object(map) = &mut input {
                                map.remove("r");
                            }
                            let report = json!({
                                "file": paths[line.file],
                                "line": line.number,
                                "input": input,
                                "ts": record["r"],
                                "rs": ours,
                            });
                            let mut out = out.lock().unwrap();
                            writeln!(out, "{report}").unwrap();
                            out.flush().unwrap();
                        }
                        let count = done.fetch_add(1, Ordering::Relaxed) + 1;
                        if count % 20000 == 0 {
                            eprintln!("{count} of {total} compared, {} differ", differ.load(Ordering::Relaxed));
                        }
                    }
                }
            });
        }
    });

    let count = differ.load(Ordering::Relaxed);
    eprintln!("{total} lines compared, {count} differ");
    std::process::exit(if count == 0 { 0 } else { 1 });
}
