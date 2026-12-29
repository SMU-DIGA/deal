//! Event storage and participant-scoped HTTP views. Never serialize a stored
//! event directly into a response. The first member owns the event.
mod guided;

use crate::{Report, language, resolve};
use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, Path, State, rejection::JsonRejection},
    http::{HeaderMap, HeaderValue, StatusCode, header},
    middleware,
    response::{IntoResponse, Response},
    routing::{get, post, put},
};
use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    sync::{Arc, Mutex},
    time::{SystemTime, UNIX_EPOCH},
};
use uuid::Uuid;

pub fn router(db: Connection) -> Router {
    Router::new()
        .route("/api/guided", post(guided::create))
        .route("/api/events/{id}/guide", post(guided::change))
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

#[derive(Debug)]
struct Error(StatusCode, &'static str);

type Api<T> = Result<T, Error>;
type Reply = Api<Json<Value>>;
type Body<T> = Result<Json<T>, JsonRejection>;
const UNAUTHORIZED: Error = Error(
    StatusCode::UNAUTHORIZED,
    "Use your personal access token for this event.",
);
const STORAGE_ERROR: Error = Error(
    StatusCode::INTERNAL_SERVER_ERROR,
    "Could not access event storage.",
);
const CLOSED: Error = Error(
    StatusCode::CONFLICT,
    "All reports are in. This event is closed.",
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

fn bad(message: &'static str) -> Error {
    Error(StatusCode::BAD_REQUEST, message)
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

#[derive(Deserialize, Serialize)]
struct Event {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    guided: Option<guided::Guide>,
    #[serde(default)]
    one_time: bool,
    title: String,
    description: String,
    people: usize,
    kind: String,
    options: Vec<String>,
    total: i64,
    created: u64,
    members: Vec<Member>,
    result: Option<Value>,
}

#[derive(Deserialize, Serialize)]
struct Member {
    name: String,
    token_digest: [u8; 32],
    report: Option<Ballot>,
}

#[derive(Deserialize, Serialize)]
struct Ballot {
    values: Vec<i64>,
    #[serde(default)]
    floor: i64,
}

#[derive(Deserialize)]
struct Create {
    #[serde(default)]
    one_time: bool,
    title: String,
    description: String,
    people: usize,
    kind: String,
    options: Vec<String>,
    #[serde(default)]
    total: i64,
    name: String,
}

#[derive(Deserialize)]
struct Join {
    name: String,
}

#[derive(Deserialize)]
struct Note {
    note: String,
}

fn text(value: &str, max: usize, multiline: bool, error: &'static str) -> Api<String> {
    let s = value.trim();
    if s.is_empty()
        || s.chars().count() > max
        || s.chars()
            .any(|c| c.is_control() && !(multiline && matches!(c, '\n' | '\r' | '\t')))
    {
        return Err(bad(error));
    }
    Ok(s.to_owned())
}

fn member(name: &str) -> Api<(Member, String)> {
    let name = text(name, 32, false, "Use a name of 1 to 32 characters.")?;
    let token = Uuid::new_v4().simple().to_string();
    let token_digest = Sha256::digest(token.as_bytes()).into();
    Ok((
        Member {
            name,
            token_digest,
            report: None,
        },
        token,
    ))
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
        let digest: [u8; 32] = Sha256::digest(token.as_bytes()).into();
        self.members
            .iter()
            .position(|m| m.token_digest == digest)
            .map(Some)
            .ok_or(UNAUTHORIZED)
    }

    fn require_member(&self, headers: &HeaderMap) -> Api<usize> {
        self.viewer(headers)?.ok_or(UNAUTHORIZED)
    }

    fn view(&self, id: &str, viewer: Option<usize>) -> Json<Value> {
        let members = if viewer.is_some() {
            self.members
                .iter()
                .map(|m| json!({"name":m.name, "submitted":m.report.is_some()}))
                .collect::<Vec<_>>()
        } else {
            vec![]
        };
        let me = viewer.map(|i| {
            let member = &self.members[i];
            json!({"name":member.name, "owner":i == 0, "report":member.report})
        });
        let mut view = json!({
            "id":id, "title":self.title, "description":self.description, "people":self.people,
            "kind":self.kind, "options":self.options, "total":self.total, "created":self.created,
            "one_time":self.one_time,
            "joined":self.members.len(), "submitted":self.members.iter().filter(|m| m.report.is_some()).count(),
            "members":members, "me":me, "result":viewer.and(self.result.as_ref())
        });
        if let Some(guide) = &self.guided {
            guide.add_view(&mut view, viewer);
        }
        Json(view)
    }

    fn require_manual(&self) -> Api<()> {
        if self.guided.is_some() {
            return Err(Error(
                StatusCode::CONFLICT,
                "Use the guided review for this event.",
            ));
        }
        Ok(())
    }

    fn submit(&mut self, index: usize, ballot: Ballot) -> Api<()> {
        if self.result.is_some() {
            return Err(CLOSED);
        }
        if ballot.values.len() != self.options.len() {
            return Err(bad("Give each option exactly one score."));
        }
        if !(0..=100).contains(&ballot.floor) || (self.kind != "research" && ballot.floor != 0) {
            return Err(bad(
                "Use a minimum from 0 to 100 for research and 0 for other methods.",
            ));
        }
        let values = &ballot.values;
        match self.kind.as_str() {
            "rent"
                if values.iter().any(|x| !(0..=self.total).contains(x))
                    || values.iter().sum::<i64>() != self.total =>
            {
                return Err(bad(
                    "Room values must be nonnegative whole dollars adding up to the rent.",
                ));
            }
            "research" if values.iter().any(|x| !(-1..=100).contains(x)) => {
                return Err(bad("Use scores from 0 to 100 or −1 to veto an option."));
            }
            "goods" | "chores" | "choice" if values.iter().any(|x| !(0..=100).contains(x)) => {
                return Err(bad("Use whole-number scores from 0 to 100."));
            }
            _ => {}
        }
        self.members[index].report = Some(ballot);
        if self.members.len() == self.people && self.members.iter().all(|m| m.report.is_some()) {
            let reports: Vec<_> = self
                .members
                .iter()
                .map(|m| {
                    let r = m.report.as_ref().unwrap();
                    Report {
                        name: m.name.clone(),
                        values: r.values.clone(),
                        floor: r.floor,
                    }
                })
                .collect();
            self.result = Some(resolve(
                &self.kind,
                &self.options,
                self.total,
                &reports,
                self.one_time,
            ));
        }
        Ok(())
    }
}

async fn create(State(db): State<Store>, body: Body<Create>) -> Reply {
    let input = parse(body)?;
    if !(2..=6).contains(&input.people) {
        return Err(bad("Choose 2 to 6 participants."));
    }
    if !matches!(
        input.kind.as_str(),
        "rent" | "goods" | "chores" | "choice" | "research"
    ) {
        return Err(bad("Unknown event type."));
    }
    if !(2..=10).contains(&input.options.len()) {
        return Err(bad("List 2 to 10 options."));
    }
    if input.kind == "rent" {
        if input.options.len() != input.people || !(1..=1_000_000).contains(&input.total) {
            return Err(bad(
                "List one room per person and enter a total rent of $1 to $1,000,000.",
            ));
        }
    } else if input.total != 0 {
        return Err(bad("Only rent events have a total."));
    }
    let mut options = Vec::new();
    let mut unique = std::collections::HashSet::new();
    for item in input.options {
        let label = text(&item, 48, false, "Use 1 to 48 characters per option.")?;
        if !unique.insert(label.to_lowercase()) {
            return Err(bad("Give each option a different name."));
        }
        options.push(label);
    }
    let (owner, token) = member(&input.name)?;
    let event = Event {
        guided: None,
        title: text(
            &input.title,
            80,
            false,
            "Use a title of 1 to 80 characters.",
        )?,
        description: text(
            &input.description,
            1500,
            true,
            "Use a description of 1 to 1,500 characters.",
        )?,
        one_time: input.one_time && input.kind == "research",
        kind: input.kind,
        people: input.people,
        total: input.total,
        options,
        created: SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as u64,
        members: vec![owner],
        result: None,
    };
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
    Ok(event.view(&id, event.viewer(&headers)?))
}

async fn join(State(db): State<Store>, Path(id): Path<String>, body: Body<Join>) -> Reply {
    let mut name = parse(body)?.name;
    db.edit(id, move |event, id| {
        if event.members.len() >= event.people {
            return Err(Error(StatusCode::CONFLICT, "This event is full."));
        }
        if let Some(guide) = &event.guided
            && name.trim().is_empty()
        {
            // Pick the nickname under the same lock as the seat allocation.
            name = guide.nickname(&event.members);
        }
        let (new_member, token) = member(&name)?;
        let name = new_member.name.to_lowercase();
        if event.members.iter().any(|m| m.name.to_lowercase() == name) {
            return Err(Error(StatusCode::CONFLICT, "That name is already in use."));
        }
        event.members.push(new_member);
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
        Ok(event.view(id, Some(index)))
    })
    .await
}

async fn extract(
    State(db): State<Store>,
    Path(id): Path<String>,
    headers: HeaderMap,
    body: Body<Note>,
) -> Reply {
    let note = text(
        &parse(body)?.note,
        1500,
        true,
        "Use a note of 1 to 1,500 characters.",
    )?;
    let event = db.read(&id).await?;
    event.require_member(&headers)?;
    event.require_manual()?;
    if event.result.is_some() {
        return Err(CLOSED);
    }
    Ok(Json(
        language::extract(&event.kind, &event.options, event.total, &note).await,
    ))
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
        return Ok(event.view(&id, Some(index)));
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
        Ok(event.view(id, Some(index)))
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
        let invitation = event.view(id, None).0.to_string();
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
