//! HTTP transport and SQLite transactions. Only member-scoped views may
//! cross this boundary. The full event is used for persistence only.
use super::*;
use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, Path, State, rejection::JsonRejection},
    http::{HeaderMap, HeaderValue, header},
    middleware,
    response::{IntoResponse, Response},
    routing::{get, post, put},
};
use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params};
use std::{
    sync::{Arc, Mutex},
    time::{SystemTime, UNIX_EPOCH},
};
use uuid::Uuid;

pub fn router(db: Connection) -> Router {
    Router::new()
        .route(
            "/api/config",
            get(async || Json(json!({"ai": language::available()}))),
        )
        .route(
            "/api/suggest",
            post(async |Json(input)| crate::suggest(input).await.map(Json)),
        )
        .route(
            "/api/examples/{kind}",
            get(async |Path(kind): Path<String>| crate::examples::evaluate(&kind, None).map(Json))
                .post(async |Path(kind): Path<String>, Json(rows)| {
                    crate::examples::evaluate(&kind, Some(rows)).map(Json)
                }),
        )
        .route("/api/guided", post(start))
        .route("/api/events/{id}/guide", post(change))
        .route("/api/events", post(create))
        .route("/api/events/{id}", get(show).delete(remove))
        .route("/api/events/{id}/join", post(join))
        .route("/api/events/{id}/report", put(report))
        .route("/api/events/{id}/extract", post(extract))
        .route("/api/events/{id}/explain", post(explain))
        .route("/api/events/{id}/proposals", post(proposals))
        .layer(DefaultBodyLimit::max(64 * 1024))
        .layer(middleware::map_response(
            |mut response: Response| async move {
                // Axum may reject a malformed path before a handler runs.
                if response.status() == StatusCode::BAD_REQUEST
                    && response
                        .headers()
                        .get(header::CONTENT_TYPE)
                        .is_none_or(|ct| ct != "application/json")
                {
                    response = bad("Invalid event request.").into_response();
                }
                response
                    .headers_mut()
                    .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
                response
            },
        ))
        .with_state(Store::new(db))
}

type Reply = Api<Json<Value>>;
type Body<T> = Result<Json<T>, JsonRejection>;
const STORAGE_ERROR: Error = Error(
    StatusCode::INTERNAL_SERVER_ERROR,
    "Could not access event storage.",
);

impl IntoResponse for Error {
    fn into_response(self) -> Response {
        (self.0, Json(json!({"error":self.1}))).into_response()
    }
}

impl From<rusqlite::Error> for Error {
    fn from(_: rusqlite::Error) -> Self {
        STORAGE_ERROR
    }
}

impl From<serde_json::Error> for Error {
    fn from(_: serde_json::Error) -> Self {
        STORAGE_ERROR
    }
}

fn parse<T>(body: Body<T>) -> Api<T> {
    match body {
        Ok(Json(data)) => Ok(data),
        Err(e) if e.status() == StatusCode::PAYLOAD_TOO_LARGE => Err(Error(
            StatusCode::PAYLOAD_TOO_LARGE,
            "The request is too large.",
        )),
        Err(_) => Err(bad(
            "Send a JSON object with all required fields in the expected format.",
        )),
    }
}

#[derive(Clone)]
struct Store(Arc<Mutex<Connection>>);

impl Store {
    fn new(db: Connection) -> Self {
        db.execute_batch(
            "CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY NOT NULL, payload TEXT NOT NULL);",
        )
        .expect("Could not initialize event storage");
        Self(Arc::new(Mutex::new(db)))
    }

    // Run synchronous SQLite calls and finite searches off the async executor.
    async fn run<T: Send + 'static>(
        &self,
        f: impl FnOnce(&mut Connection) -> Api<T> + Send + 'static,
    ) -> Api<T> {
        let db = self.0.clone();
        tokio::task::spawn_blocking(move || {
            let mut conn = db.lock().map_err(|_| STORAGE_ERROR)?;
            f(&mut conn)
        })
        .await
        .map_err(|_| STORAGE_ERROR)?
    }

    async fn read(&self, id: &str) -> Api<Event> {
        let id = id.to_owned();
        self.run(move |conn| load(conn, &id)).await
    }

    // Joins and last-report checks must see the previous committed write,
    // including when another process has the same SQLite file open.
    async fn edit(
        &self,
        id: String,
        change: impl FnOnce(&mut Event, &str) -> Reply + Send + 'static,
    ) -> Reply {
        self.run(move |conn| {
            let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
            let mut event = load(&tx, &id)?;
            let response = change(&mut event, &id)?;
            tx.execute(
                "UPDATE events SET payload=?1 WHERE id=?2",
                params![serde_json::to_string(&event)?, id],
            )?;
            tx.commit()?;
            Ok(response)
        })
        .await
    }
}

fn load(conn: &Connection, id: &str) -> Api<Event> {
    let text: String = conn
        .query_row("SELECT payload FROM events WHERE id=?1", [id], |row| {
            row.get(0)
        })
        .optional()?
        .ok_or(Error(StatusCode::NOT_FOUND, "Event not found."))?;
    Ok(serde_json::from_str(&text)?)
}

impl Event {
    fn viewer(&self, headers: &HeaderMap) -> Api<Option<usize>> {
        let Some(auth) = headers.get(header::AUTHORIZATION) else {
            return Ok(None);
        };
        let (scheme, token) = auth
            .to_str()
            .ok()
            .and_then(|s| s.split_once(' '))
            .ok_or(UNAUTHORIZED)?;
        if !scheme.eq_ignore_ascii_case("Bearer") || token.is_empty() {
            return Err(UNAUTHORIZED);
        }
        self.index(token).map(Some)
    }

    fn require_member(&self, headers: &HeaderMap) -> Api<usize> {
        self.viewer(headers)?.ok_or(UNAUTHORIZED)
    }
}

fn token() -> String {
    Uuid::new_v4().simple().to_string()
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

async fn create(State(db): State<Store>, body: Body<Create>) -> Reply {
    let token = token();
    let event = manual(parse(body)?, &token, now())?;
    insert(db, event, token).await
}

async fn start(State(db): State<Store>, body: Body<guided::Start>) -> Reply {
    let token = token();
    let event = guided::start(parse(body)?, &token, now())?;
    insert(db, event, token).await
}

async fn insert(db: Store, event: Event, token: String) -> Reply {
    let id = Uuid::new_v4().to_string();
    db.run(move |conn| {
        conn.execute(
            "INSERT INTO events (id,payload) VALUES (?1,?2)",
            params![id, serde_json::to_string(&event)?],
        )?;
        Ok(Json(json!({"id":id, "token":token})))
    })
    .await
}

async fn show(State(db): State<Store>, Path(id): Path<String>, headers: HeaderMap) -> Reply {
    let event = db.read(&id).await?;
    Ok(Json(event.view(&id, event.viewer(&headers)?)))
}

async fn join(State(db): State<Store>, Path(id): Path<String>, body: Body<Join>) -> Reply {
    let input = parse(body)?;
    db.edit(id, move |event, id| {
        let token = token();
        event.join(input, &token)?;
        Ok(Json(json!({"id":id, "token":token})))
    })
    .await
}

async fn report(
    State(db): State<Store>,
    Path(id): Path<String>,
    headers: HeaderMap,
    body: Body<Ballot>,
) -> Reply {
    let ballot = parse(body)?;
    db.edit(id, move |event, id| {
        let index = event.require_member(&headers)?;
        event.require_manual()?;
        event.submit(index, ballot)?;
        Ok(Json(event.view(id, Some(index))))
    })
    .await
}

async fn extract(
    State(db): State<Store>,
    Path(id): Path<String>,
    headers: HeaderMap,
    body: Body<Note>,
) -> Reply {
    let note = parse(body)?;
    let event = db.read(&id).await?;
    event.require_member(&headers)?;
    event.extract(note).await.map(Json)
}

async fn change(
    State(db): State<Store>,
    Path(id): Path<String>,
    headers: HeaderMap,
    body: Body<guided::Change>,
) -> Reply {
    let change = parse(body)?;
    // Remote drafting can take time. Only commit if the revision is still
    // current. Apply to the latest data, including concurrent confirmations.
    let snapshot = db.read(&id).await?;
    let index = snapshot.require_member(&headers)?;
    let update = change.prepare(&snapshot, index).await?;
    db.edit(id, move |event, id| {
        update(event)?;
        Ok(Json(event.view(id, Some(index))))
    })
    .await
}

async fn explain(
    State(db): State<Store>,
    Path(id): Path<String>,
    headers: HeaderMap,
    body: Body<Value>,
) -> Reply {
    if !parse(body)?.is_object() {
        return Err(bad("Send an empty JSON object."));
    }
    let event = db.read(&id).await?;
    let index = event.require_member(&headers)?;
    event.require_manual()?;
    let result = event.result.as_ref().ok_or(Error(
        StatusCode::CONFLICT,
        "Wait for all reports before requesting an explanation.",
    ))?;
    if result.get("explanation").is_some() {
        return Ok(Json(event.view(&id, Some(index))));
    }
    let explanation = language::explain(
        &event.description,
        &event.kind,
        &event.options,
        event.people,
        result,
    )
    .await;
    if explanation.is_empty() {
        return Err(Error(
            StatusCode::SERVICE_UNAVAILABLE,
            "AI explanation is unavailable. The verified result is unchanged.",
        ));
    }
    // The request may have raced a deletion or another explanation.
    db.edit(id, move |event, id| {
        let index = event.require_member(&headers)?;
        let result = event.result.as_mut().ok_or(STORAGE_ERROR)?;
        if result.get("explanation").is_none() {
            result["explanation"] = json!(explanation);
        }
        Ok(Json(event.view(id, Some(index))))
    })
    .await
}

async fn proposals(State(db): State<Store>, Path(id): Path<String>, headers: HeaderMap) -> Reply {
    let event = db.read(&id).await?;
    event.require_member(&headers)?;
    event.require_manual()?;
    let result = event
        .result
        .as_ref()
        .filter(|_| event.kind == "research")
        .ok_or(Error(
            StatusCode::CONFLICT,
            "Finish a custom decision before requesting a new experiment.",
        ))?;
    language::propose(&event.description, &event.options, event.one_time, result)
        .await.map(Json).ok_or(Error(StatusCode::SERVICE_UNAVAILABLE, "No new AI proposals were available. You can still enter alternatives with Reuse event setup."))
}

async fn remove(State(db): State<Store>, Path(id): Path<String>, headers: HeaderMap) -> Reply {
    db.run(move |conn| {
        let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
        if load(&tx, &id)?.require_member(&headers)? != 0 {
            return Err(Error(
                StatusCode::FORBIDDEN,
                "Only the organizer can delete this event.",
            ));
        }
        tx.execute("DELETE FROM events WHERE id=?1", [id])?;
        tx.commit()?;
        Ok(Json(json!({"ok":true})))
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn last_slot_is_atomic_and_only_token_digests_are_stored() {
        let store = Store::new(Connection::open_in_memory().unwrap());
        let Json(created) = create(
            State(store.clone()),
            Ok(Json(Create {
                one_time: false,
                name: "Organizer".into(),
                title: "Coffee".into(),
                description: "When can we meet?".into(),
                people: 2,
                kind: "choice".into(),
                options: vec!["Noon".into(), "Evening".into()],
                total: 0,
            })),
        )
        .await
        .unwrap();
        let id = created["id"].as_str().unwrap();
        let signup = |name: &str| {
            join(
                State(store.clone()),
                Path(id.to_owned()),
                Ok(Json(Join { name: name.into() })),
            )
        };
        let (a, b) = tokio::join!(signup("A"), signup("B"));
        let (Ok(Json(guest)), Err(Error(StatusCode::CONFLICT, _))) =
            (if a.is_ok() { (a, b) } else { (b, a) })
        else {
            panic!("Exactly one join should succeed")
        };
        let event = store.read(id).await.unwrap();
        assert_eq!(event.members.len(), 2);
        let payload = serde_json::to_string(&event).unwrap();
        let invitation = event.view(id, None).to_string();
        assert!(!invitation.contains("Organizer"));
        assert!(!invitation.contains("token_digest"));
        for (index, credentials) in [created, guest].iter().enumerate() {
            let token = credentials["token"].as_str().unwrap();
            assert!(!payload.contains(token));
            let mut headers = HeaderMap::new();
            headers.insert(
                header::AUTHORIZATION,
                format!("Bearer {token}").parse().unwrap(),
            );
            assert_eq!(event.require_member(&headers).unwrap(), index);
        }
    }
}
