//! Compares the Rust port with the TypeScript API.
//!
//!   npx tsx apps/api-rs/golden/dump.ts > ts.jsonl      # TypeScript answers
//!   cargo run --release --bin golden -- ts.jsonl       # recompute and diff
//!
//! Every line the two disagree on is printed as JSON (`ts` and `rs` side by side); the exit
//! status is 1 when any line differs.

use std::io::{BufRead, BufReader, Write};
use std::sync::atomic::Ordering;

use api_rs::dictionary::daily::{noun_pool, word_of_the_day};
use api_rs::dictionary::form_recognizer::is_recognized_latin_form;
use api_rs::dictionary::latin::{Letterform, letterform_from_query};
use api_rs::dictionary::paradigm_lookup::{Prefer, lookup_paradigm};
use api_rs::dictionary::word::load_word;
use api_rs::server::{WordList, lookup_request, word_list};
use chrono::{DateTime, Utc};
use serde_json::{Value, json};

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

fn main() {
    let path = std::env::args().nth(1).expect("usage: golden <ts.jsonl>");
    let file = std::fs::File::open(&path).expect("open dump");
    let lines: Vec<String> = BufReader::new(file).lines().map(Result::unwrap).collect();

    // Differences are printed as soon as they are found, so an interrupted run keeps them.
    let out = std::sync::Mutex::new(std::io::stdout());
    let done = std::sync::atomic::AtomicUsize::new(0);
    let differ = std::sync::atomic::AtomicUsize::new(0);
    let threads = std::thread::available_parallelism().map_or(4, |n| n.get());
    let total = lines.len();
    let chunk = total.div_ceil(threads).max(1);
    std::thread::scope(|scope| {
        for (part, slice) in lines.chunks(chunk).enumerate() {
            let (out, done, differ) = (&out, &done, &differ);
            scope.spawn(move || {
                for (offset, line) in slice.iter().enumerate() {
                    let record: Value = serde_json::from_str(line).expect("parse dump line");
                    let ours = recompute(&record);
                    if ours != record["r"] {
                        differ.fetch_add(1, Ordering::Relaxed);
                        let mut input = record.clone();
                        if let Value::Object(map) = &mut input {
                            map.remove("r");
                        }
                        let line = json!({ "line": part * chunk + offset + 1, "input": input, "ts": record["r"], "rs": ours });
                        let mut out = out.lock().unwrap();
                        writeln!(out, "{line}").unwrap();
                        out.flush().unwrap();
                    }
                    let count = done.fetch_add(1, Ordering::Relaxed) + 1;
                    if count % 5000 == 0 {
                        eprintln!("{count} of {total} compared, {} differ", differ.load(Ordering::Relaxed));
                    }
                }
            });
        }
    });

    let count = differ.load(Ordering::Relaxed);
    eprintln!("{} lines compared, {count} differ", lines.len());
    std::process::exit(if count == 0 { 0 } else { 1 });
}
