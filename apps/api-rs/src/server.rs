//! HTTP layer: `/health`, `/api/paradigm`, `/api/words`, `/api/words/:key`, `/api/search`,
//! `/api/lookup` and `/api/word-of-the-day`, with the TypeScript API's
//! CORS rule (WEB_ORIGIN) and its 100 requests a minute per client.

use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use axum::Router;
use axum::extract::{ConnectInfo, Path, Query, Request, State};
use axum::http::{HeaderMap, HeaderValue, StatusCode, header};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Json, Response};
use axum::routing::get;
use serde_json::{Value, json};
use tower_http::cors::{AllowOrigin, CorsLayer};

use crate::dictionary::daily::word_of_the_day;
use crate::dictionary::latin::{Letterform, letterform_from_query};
use crate::dictionary::paradigm_lookup::{Prefer, lookup_paradigm};
use crate::dictionary::curated_lookup::{CuratedLookupResult, lookup_curated};
use crate::dictionary::part_of_speech::parse_part_of_speech_filters;
use crate::dictionary::search::{SearchFormsOptions, parse_search_mode, search_forms, suggest_with_forms};
use crate::dictionary::suggest::{SearchMode, SuggestionList};
use crate::dictionary::word::load_word;

pub fn app() -> Router {
    let limiter = RateLimiter::new(100, Duration::from_secs(60));
    Router::new()
        .route("/health", get(health))
        .route("/api/paradigm", get(paradigm))
        .route("/api/words", get(suggest))
        .route("/api/words/{key}", get(word))
        .route("/api/search", get(search))
        .route("/api/lookup", get(lookup))
        .route("/api/word-of-the-day", get(daily_noun))
        .layer(middleware::from_fn_with_state(limiter, rate_limit))
        .layer(cors(std::env::var("WEB_ORIGIN").ok().as_deref()))
}

async fn health() -> Json<Value> {
    Json(json!({ "ok": true }))
}

/// First value of a query parameter (Express reads `?q=a&q=b` as an array and the handlers take the first).
fn first<'a>(query: &'a [(String, String)], name: &str) -> Option<&'a str> {
    query.iter().find(|(key, _)| key == name).map(|(_, value)| value.as_str())
}

fn letterform(query: &[(String, String)]) -> Letterform {
    letterform_from_query(first(query, "letterform"))
}

async fn paradigm(Query(query): Query<Vec<(String, String)>>) -> Response {
    let text = first(&query, "q").unwrap_or("").to_string();
    let prefer = if first(&query, "kind") == Some("verb") { Prefer::Verb } else { Prefer::Noun };
    let letterform = letterform(&query);
    let hit = tokio::task::spawn_blocking(move || lookup_paradigm(&text, prefer, letterform))
        .await
        .expect("paradigm lookup");
    match hit {
        Some(hit) => Json(hit).into_response(),
        None => not_found(),
    }
}

fn not_found() -> Response {
    (
        StatusCode::NOT_FOUND,
        Json(json!({ "ok": false, "error": { "code": "not_found", "message": "No entry for that word." } })),
    )
        .into_response()
}

async fn word(Path(key): Path<String>, Query(query): Query<Vec<(String, String)>>) -> Response {
    let letterform = letterform(&query);
    let detail = tokio::task::spawn_blocking(move || load_word(&key, letterform)).await.expect("word lookup");
    match detail {
        Some(detail) => Json(detail).into_response(),
        None => not_found(),
    }
}

/// Which word list a request asks for (`endpoints/suggest.ts` and `endpoints/search.ts`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum WordList {
    Suggest,
    Search,
}

/// `q` (first value), `mode`, every `pos` value (read only in english and latin modes) and the
/// letterform, as the two TypeScript endpoints read them.
pub fn word_list(list: WordList, q: &str, mode: Option<&str>, pos: &[&str], letterform: Letterform) -> SuggestionList {
    let mode = parse_search_mode(mode);
    let filters = match mode {
        Some(SearchMode::English | SearchMode::Latin) => parse_part_of_speech_filters(pos),
        _ => None,
    };
    let options = SearchFormsOptions {
        letterform,
        mode: mode.unwrap_or(SearchMode::Dictionary),
        context_latin: None,
        parts_of_speech: filters.as_deref(),
    };
    match list {
        WordList::Suggest => suggest_with_forms(q, &options),
        WordList::Search => search_forms(q, &options),
    }
}

async fn word_list_response(list: WordList, query: Vec<(String, String)>) -> Response {
    let letterform = letterform(&query);
    let list = tokio::task::spawn_blocking(move || {
        let q = first(&query, "q").unwrap_or("");
        let pos: Vec<&str> = query.iter().filter(|(key, _)| key == "pos").map(|(_, value)| value.as_str()).collect();
        word_list(list, q, first(&query, "mode"), &pos, letterform)
    })
    .await
    .expect("word list");
    Json(list).into_response()
}

async fn suggest(Query(query): Query<Vec<(String, String)>>) -> Response {
    word_list_response(WordList::Suggest, query).await
}

async fn search(Query(query): Query<Vec<(String, String)>>) -> Response {
    word_list_response(WordList::Search, query).await
}

/// `/api/lookup` as `endpoints/lookup.ts` reads it: `q` and `mode`, and `context` trimmed (blank is none).
pub fn lookup_request(q: &str, mode: Option<&str>, context: Option<&str>, letterform: Letterform) -> CuratedLookupResult {
    let context = context.map(crate::js::trim).filter(|c| !c.is_empty());
    lookup_curated(q, letterform, parse_search_mode(mode), context)
}

async fn lookup(Query(query): Query<Vec<(String, String)>>) -> Response {
    let letterform = letterform(&query);
    let result = tokio::task::spawn_blocking(move || {
        lookup_request(first(&query, "q").unwrap_or(""), first(&query, "mode"), first(&query, "context"), letterform)
    })
    .await
    .expect("lookup");
    Json(result).into_response()
}

async fn daily_noun(Query(query): Query<Vec<(String, String)>>) -> Response {
    let letterform = letterform(&query);
    let noun = tokio::task::spawn_blocking(move || word_of_the_day(jiff::Timestamp::now(), letterform))
        .await
        .expect("word of the day");
    let mut body = serde_json::to_value(noun).expect("serialize noun");
    if let Value::Object(map) = &mut body {
        map.insert("ok".to_string(), Value::Bool(true));
    }
    let mut response = Json(body).into_response();
    response.headers_mut().insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    response
}

/// Port of `origin.ts`: WEB_ORIGIN is a comma-separated list; bare hosts get https (http for localhost).
pub fn allowed_web_origins(value: Option<&str>, fallback: &str) -> Vec<String> {
    let normalize = |raw: &str| -> String {
        let raw = raw.trim().trim_end_matches('/');
        if raw.is_empty() {
            return String::new();
        }
        let lower = raw.to_lowercase();
        if lower.starts_with("http://") || lower.starts_with("https://") {
            return raw.to_string();
        }
        let host = raw.split(':').next().unwrap_or("").to_lowercase();
        let port_ok = raw.split_once(':').is_none_or(|(_, port)| !port.is_empty() && port.chars().all(|c| c.is_ascii_digit()));
        let local = (host == "localhost" || host == "127.0.0.1") && port_ok;
        format!("{}://{raw}", if local { "http" } else { "https" })
    };
    let parts: Vec<&str> = value.unwrap_or("").split(',').map(str::trim).filter(|p| !p.is_empty()).collect();
    let origins: Vec<String> = if parts.is_empty() {
        let chosen = value.map(str::trim).filter(|v| !v.is_empty()).unwrap_or(fallback);
        let normalized = normalize(chosen);
        vec![if normalized.is_empty() { fallback.to_string() } else { normalized }]
    } else {
        parts.into_iter().map(normalize).filter(|o| !o.is_empty()).collect()
    };
    let mut unique = Vec::new();
    for origin in origins {
        if !unique.contains(&origin) {
            unique.push(origin);
        }
    }
    unique
}

fn cors(web_origin: Option<&str>) -> CorsLayer {
    let allowed = allowed_web_origins(web_origin, "http://localhost:5173");
    CorsLayer::new()
        .allow_origin(AllowOrigin::predicate(move |origin: &HeaderValue, _| {
            origin.to_str().is_ok_and(|o| allowed.iter().any(|a| a == o))
        }))
        .allow_methods(tower_http::cors::Any)
        .allow_headers(tower_http::cors::Any)
}

/// Fixed one-minute window per client, like express-rate-limit's default store.
#[derive(Clone)]
struct RateLimiter {
    limit: u32,
    window: Duration,
    hits: Arc<Mutex<HashMap<String, (Instant, u32)>>>,
}

impl RateLimiter {
    fn new(limit: u32, window: Duration) -> Self {
        RateLimiter { limit, window, hits: Arc::new(Mutex::new(HashMap::new())) }
    }

    fn allow(&self, client: &str) -> bool {
        let now = Instant::now();
        let mut hits = self.hits.lock().unwrap();
        if hits.len() > 50_000 {
            hits.retain(|_, (start, _)| now.duration_since(*start) < self.window);
        }
        let entry = hits.entry(client.to_string()).or_insert((now, 0));
        if now.duration_since(entry.0) >= self.window {
            *entry = (now, 0);
        }
        entry.1 += 1;
        entry.1 <= self.limit
    }
}

/// Client address with one trusted proxy in front (Express `trust proxy` 1): the last
/// X-Forwarded-For entry, else the peer address.
fn client_address(headers: &HeaderMap, peer: Option<SocketAddr>) -> String {
    headers
        .get("x-forwarded-for")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.rsplit(',').next())
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
        .or_else(|| peer.map(|p| p.ip().to_string()))
        .unwrap_or_default()
}

/// Off with DICTIONARY_FUZZ=1 (as in the TypeScript API) or RATE_LIMIT=off, for when this service
/// is reached only through the Express API, which already limits every request.
fn rate_limit_enabled() -> bool {
    std::env::var("DICTIONARY_FUZZ").as_deref() != Ok("1") && std::env::var("RATE_LIMIT").as_deref() != Ok("off")
}

async fn rate_limit(State(limiter): State<RateLimiter>, request: Request, next: Next) -> Response {
    let peer = request.extensions().get::<ConnectInfo<SocketAddr>>().map(|c| c.0);
    let client = client_address(request.headers(), peer);
    if rate_limit_enabled() && !limiter.allow(&client) {
        return (StatusCode::TOO_MANY_REQUESTS, "Too many requests, please try again later.").into_response();
    }
    next.run(request).await
}

#[cfg(test)]
mod tests {
    use super::*;

    // Checks that the Rust server builds its allowed web origins the same way as origin.ts: default when unset, https added to bare hosts, trailing slashes removed, duplicates dropped, and http for localhost.
    // Both servers must accept the same browsers, or switching the dictionary to Rust would break CORS for the web app.
    #[test]
    fn origins_like_origin_ts() {
        assert_eq!(allowed_web_origins(None, "http://localhost:5173"), vec!["http://localhost:5173"]);
        assert_eq!(
            allowed_web_origins(Some("example.com, https://a.up.railway.app/ ,example.com"), "x"),
            vec!["https://example.com", "https://a.up.railway.app"]
        );
        assert_eq!(allowed_web_origins(Some("localhost:5173"), "x"), vec!["http://localhost:5173"]);
    }
}
