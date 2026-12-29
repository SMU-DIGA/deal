//! The Rust server embeds the UI so the release binary is portable.
#[cfg(test)]
mod api_tests;
mod design;
mod events;
mod examples;
mod intake;
mod language;
mod lottery;
mod mechanisms;
mod research;

use axum::{
    Json, Router,
    extract::DefaultBodyLimit,
    http::{HeaderValue, StatusCode, header},
    middleware,
    response::{Html, Response},
    routing::{get, post},
};
use serde::Deserialize;
use serde_json::{Value, json};

#[derive(Clone, Debug, serde::Serialize, Deserialize)]
pub struct Report {
    pub name: String,
    pub values: Vec<i64>,
    #[serde(default)]
    pub floor: i64,
}

/// Both fictional examples and private events enter the same decision engine.
fn resolve(
    kind: &str,
    options: &[String],
    total: i64,
    reports: &[Report],
    one_time: bool,
) -> Value {
    if kind != "research" {
        return mechanisms::solve(kind, options, total, reports);
    }
    let mut result = research::solve(options, reports, one_time);
    if !one_time && result["feasible"] == false {
        let extended = lottery::investigate(options, reports);
        if !extended.is_null() {
            result["extended"] = extended;
        }
    }
    result["design"] = design::investigate(options, reports);
    result
}

#[derive(Deserialize)]
struct Description {
    description: String,
    people: usize,
}

async fn suggest(Json(d): Json<Description>) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let text = d.description.trim();
    if text.is_empty() || text.chars().count() > 1500 || !(2..=6).contains(&d.people) {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(
                json!({"error":"Describe the decision in 1 to 1,500 characters and choose 2 to 6 people."}),
            ),
        ));
    }
    Ok(Json(language::suggest(text, d.people).await))
}

async fn page() -> Html<&'static str> {
    Html(include_str!("../static/index.html"))
}

async fn headers(mut response: Response) -> Response {
    let h = response.headers_mut();
    h.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    h.insert(
        header::REFERRER_POLICY,
        HeaderValue::from_static("no-referrer"),
    );
    h.insert(header::CONTENT_SECURITY_POLICY, HeaderValue::from_static("default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"));
    if !h.contains_key(header::CACHE_CONTROL) {
        h.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-cache"));
    }
    response
}

fn app(connection: rusqlite::Connection) -> Router {
    let mut router = Router::new()
        .route(
            "/api/config",
            get(async || Json(json!({"ai": language::available()}))),
        )
        .route("/api/suggest", post(suggest))
        .route(
            "/api/examples/{kind}",
            get(examples::show).post(examples::run),
        )
        .route("/", get(page))
        .route("/new", get(page))
        .route("/methods", get(page))
        .route("/events", get(page))
        .route("/events/{id}", get(page))
        .route("/examples/{kind}", get(page));
    for (path, mime, contents) in [
        (
            "/app.css",
            "text/css",
            include_bytes!("../static/app.css").as_slice(),
        ),
        (
            "/app.js",
            "text/javascript",
            include_bytes!("../static/app.js"),
        ),
        (
            "/guided.js",
            "text/javascript",
            include_bytes!("../static/guided.js"),
        ),
        (
            "/guided-result.js",
            "text/javascript",
            include_bytes!("../static/guided-result.js"),
        ),
        (
            "/icons.js",
            "text/javascript",
            include_bytes!("../static/icons.js"),
        ),
        (
            "/mark.svg",
            "image/svg+xml",
            include_bytes!("../static/mark.svg"),
        ),
        (
            "/picnic.webp",
            "image/webp",
            include_bytes!("../static/picnic.webp"),
        ),
    ] {
        router = router.route(
            path,
            get(async move || ([(header::CONTENT_TYPE, mime)], contents)),
        );
    }
    router
        .layer(DefaultBodyLimit::max(64 * 1024))
        .merge(events::router(connection))
        .layer(middleware::map_response(headers))
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let address = std::env::var("DEAL_ADDR").unwrap_or_else(|_| "127.0.0.1:3030".into());
    let db = std::env::var("DEAL_DB").unwrap_or_else(|_| "var/deal.sqlite".into());
    if let Some(dir) = std::path::Path::new(&db).parent() {
        std::fs::create_dir_all(dir)?;
    }
    let connection = rusqlite::Connection::open(db)?;
    let listener = tokio::net::TcpListener::bind(address).await?;
    println!("Deal is running at http://{}/", listener.local_addr()?);
    println!(
        "Preference drafts use {}.",
        if language::available() {
            "OpenAI with local fallback"
        } else {
            "local rules"
        }
    );
    axum::serve(listener, app(connection)).await?;
    Ok(())
}
