//! The Rust server embeds the UI so the release binary is portable.
use axum::{
    Router,
    extract::DefaultBodyLimit,
    http::{HeaderValue, header},
    middleware,
    response::{Html, Response},
    routing::get,
};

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
            "/header.js",
            "text/javascript",
            include_bytes!("../static/header.js"),
        ),
        (
            "/methods.js",
            "text/javascript",
            include_bytes!("../static/methods.js"),
        ),
        (
            "/voice.js",
            "text/javascript",
            include_bytes!("../static/voice.js"),
        ),
        (
            "/voice.css",
            "text/css",
            include_bytes!("../static/voice.css").as_slice(),
        ),
        (
            "/route.js",
            "text/javascript",
            include_bytes!("../static/route.js"),
        ),
        (
            "/local.js",
            "text/javascript",
            include_bytes!("../static/local.js"),
        ),
        (
            "/conversation.js",
            "text/javascript",
            include_bytes!("../static/conversation.js"),
        ),
        (
            "/open.js",
            "text/javascript",
            include_bytes!("../static/open.js"),
        ),
        (
            "/answer.js",
            "text/javascript",
            include_bytes!("../static/answer.js"),
        ),
        (
            "/solver-answer.js",
            "text/javascript",
            include_bytes!("../static/solver-answer.js"),
        ),
        (
            "/bounds.js",
            "text/javascript",
            include_bytes!("../static/bounds.js"),
        ),
        (
            "/quick.js",
            "text/javascript",
            include_bytes!("../static/quick.js"),
        ),
        (
            "/picker.js",
            "text/javascript",
            include_bytes!("../static/picker.js"),
        ),
        (
            "/everyday.js",
            "text/javascript",
            include_bytes!("../static/everyday.js"),
        ),
        (
            "/small-tools.js",
            "text/javascript",
            include_bytes!("../static/small-tools.js"),
        ),
        (
            "/guarantees.js",
            "text/javascript",
            include_bytes!("../static/guarantees.js"),
        ),
        (
            "/median.js",
            "text/javascript",
            include_bytes!("../static/median.js"),
        ),
        (
            "/accept.js",
            "text/javascript",
            include_bytes!("../static/accept.js"),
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
        .merge(deal::router(connection))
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
        if deal::available() {
            "OpenAI with local fallback"
        } else {
            "local rules"
        }
    );
    axum::serve(listener, app(connection)).await?;
    Ok(())
}
