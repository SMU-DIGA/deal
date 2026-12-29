//! Exercise the actual event router, including JSON handling and SQLite.
use super::events::router;
use axum::{
    Router,
    body::{Body, to_bytes},
    http::{Request, header},
};
use rusqlite::Connection;
use serde_json::{Value, json};
use tower::ServiceExt;

fn app() -> Router {
    router(Connection::open_in_memory().unwrap())
}

fn event(kind: &str) -> Value {
    json!({
        "title":" A shared decision ", "description":"Help us choose.", "name":"Robin",
        "kind":kind, "people":2, "options":["Park","Museum"],
        "total": if kind=="rent" {3000} else {0}
    })
}

async fn send(app: &Router, method: &str, path: &str, token: &str, body: Value) -> (u16, Value) {
    let mut request = Request::builder().method(method).uri(path);
    if !token.is_empty() {
        request = request.header(header::AUTHORIZATION, format!("Bearer {token}"));
    }
    let body = if body.is_null() {
        Body::empty()
    } else {
        request = request.header(header::CONTENT_TYPE, "application/json");
        Body::from(body.to_string())
    };
    let response = app
        .clone()
        .oneshot(request.body(body).unwrap())
        .await
        .unwrap();
    assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
    let status = response.status().as_u16();
    let bytes = to_bytes(response.into_body(), 128 * 1024).await.unwrap();
    let value: Value = serde_json::from_slice(&bytes).unwrap();
    if status >= 400 {
        assert!(
            value["error"].is_string(),
            "{method} {path} returned {value}"
        );
    }
    (status, value)
}

async fn expect(
    app: &Router,
    method: &str,
    path: &str,
    token: &str,
    body: Value,
    status: u16,
) -> Value {
    let (actual, response) = send(app, method, path, token, body).await;
    assert_eq!(actual, status, "{method} {path} returned {response}");
    response
}

async fn create(app: &Router, kind: &str) -> (String, String) {
    let created = expect(app, "POST", "/api/events", "", event(kind), 200).await;
    let id = created["id"].as_str().unwrap();
    (
        format!("/api/events/{id}"),
        created["token"].as_str().unwrap().into(),
    )
}

async fn join(app: &Router, path: &str, name: &str) -> String {
    let joined = expect(
        app,
        "POST",
        &format!("{path}/join"),
        "",
        json!({"name":name}),
        200,
    )
    .await;
    joined["token"].as_str().unwrap().into()
}

async fn view(app: &Router, path: &str, token: &str) -> Value {
    expect(app, "GET", path, token, Value::Null, 200).await
}

// Strip the caller's own report and check the remaining response, including
// any nested evidence, for ballots or credentials from storage.
fn assert_private(view: &Value, own_report: Value) {
    let mut public = view.clone();
    if let Some(me) = public["me"].as_object_mut() {
        assert_eq!(me.remove("report"), Some(own_report));
    } else {
        assert!(own_report.is_null());
        assert_eq!(public["members"], json!([]));
        assert!(public["result"].is_null());
    }
    let serialized = public.to_string();
    for field in [
        "report",
        "reports",
        "values",
        "floor",
        "token",
        "token_digest",
    ] {
        assert!(
            !serialized.contains(&format!("\"{field}\":")),
            "unexpected {field}"
        );
    }
}

#[tokio::test]
async fn private_ballots_can_change_until_everyone_has_submitted() {
    let app = app();
    let (path, owner) = create(&app, "choice").await;
    let report = format!("{path}/report");
    let initial = view(&app, &path, &owner).await;
    assert_eq!(initial["title"], "A shared decision");
    assert_eq!(initial["me"]["owner"], true);
    assert_eq!(initial["joined"], 1);
    assert_eq!(initial["submitted"], 0);
    let first = expect(&app, "PUT", &report, &owner, json!({"values":[91,14]}), 200).await;
    assert!(first["result"].is_null());
    let public = view(&app, &path, "").await;
    assert_private(&public, Value::Null);
    assert!(!public.to_string().contains("Robin"));

    let guest = join(&app, &path, " Dana ").await;
    assert_ne!(owner, guest);
    let invited = view(&app, &path, &guest).await;
    assert_private(&invited, Value::Null);
    assert_eq!(invited["me"]["owner"], false);
    assert_eq!(
        invited["members"],
        json!([
            {"name":"Robin","submitted":true},{"name":"Dana","submitted":false}
        ])
    );
    let revision = json!({"values":[57,87],"floor":0});
    let pending = expect(&app, "PUT", &report, &owner, revision.clone(), 200).await;
    assert_eq!(pending["submitted"], 1);
    assert!(pending["result"].is_null());
    let ballot = json!({"values":[64,60],"floor":0});
    let closed = expect(&app, "PUT", &report, &guest, ballot.clone(), 200).await;
    assert_eq!(closed["submitted"], 2);
    assert_eq!(
        closed["result"]["allocations"][0]["items"],
        json!(["Museum"])
    );
    assert_private(&closed, ballot);
    expect(&app, "PUT", &report, &owner, json!({"values":[100,0]}), 409).await;
    let final_view = view(&app, &path, &owner).await;
    assert_private(&final_view, revision);
    assert_eq!(final_view["result"], closed["result"]);
    assert_private(&view(&app, &path, "").await, Value::Null);
}

#[tokio::test]
async fn tokens_are_event_scoped_and_only_the_organizer_can_delete() {
    let app = app();
    let (path, owner) = create(&app, "goods").await;
    let (other_path, foreign) = create(&app, "goods").await;
    let guest = join(&app, &path, "Dana").await;
    expect(&app, "GET", &path, &foreign, Value::Null, 401).await;
    for token in ["", &foreign] {
        expect(
            &app,
            "PUT",
            &format!("{path}/report"),
            token,
            json!({"values":[100,50]}),
            401,
        )
        .await;
        expect(&app, "DELETE", &path, token, Value::Null, 401).await;
    }
    expect(&app, "DELETE", &path, &guest, Value::Null, 403).await;
    assert_eq!(view(&app, &path, &owner).await["submitted"], 0);
    expect(&app, "DELETE", &path, &owner, Value::Null, 200).await;
    expect(&app, "GET", &path, &guest, Value::Null, 404).await;
    expect(
        &app,
        "POST",
        &format!("{path}/join"),
        "",
        json!({"name":"Vic"}),
        404,
    )
    .await;
    assert_eq!(view(&app, &other_path, &foreign).await["joined"], 1);
}

#[tokio::test]
async fn invalid_events_and_oversized_requests_are_rejected() {
    let app = app();
    for (field, value) in [
        ("title", json!(" ")),
        ("name", json!("a\nb")),
        ("kind", json!("unknown")),
        ("people", json!(1)),
        ("people", json!(7)),
        ("people", json!("2")),
        ("options", json!(["Park", " park "])),
        ("options", json!(["Only one"])),
        ("total", json!(500)),
        ("description", json!("a".repeat(1501))),
    ] {
        let mut body = event("choice");
        body[field] = value;
        expect(&app, "POST", "/api/events", "", body, 400).await;
    }
    let mut rent = event("rent");
    rent["people"] = json!(3);
    expect(&app, "POST", "/api/events", "", rent, 400).await;
    expect(&app, "POST", "/api/events", "", json!({}), 400).await;
    expect(
        &app,
        "POST",
        "/api/events",
        "",
        json!({"extra":"x".repeat(65536)}),
        413,
    )
    .await;
}

#[tokio::test]
async fn invalid_submissions_leave_the_previous_report_unchanged() {
    let app = app();
    for (kind, bad) in [
        ("rent", json!({"values":[1500,1499]})),
        ("rent", json!({"values":[-1,3001]})),
        ("goods", json!({"values":[-1,10]})),
        ("chores", json!({"values":[101,0]})),
        ("choice", json!({"values":[60]})),
        ("choice", json!({"values":[60,50],"floor":1})),
        ("research", json!({"values":[-2,100]})),
        ("research", json!({"values":[100,1],"floor":101})),
    ] {
        let (path, owner) = create(&app, kind).await;
        let report = format!("{path}/report");
        let values = if kind == "rent" {
            [1400, 1600]
        } else {
            [50, 75]
        };
        let before = expect(&app, "PUT", &report, &owner, json!({"values":values}), 200).await;
        expect(&app, "PUT", &report, &owner, bad, 400).await;
        assert_eq!(view(&app, &path, &owner).await, before);
    }
}

#[tokio::test]
async fn concurrent_joins_and_reports_do_not_lose_updates() {
    let app = app();
    let (path, owner) = create(&app, "research").await;
    let seat = format!("{path}/join");
    expect(&app, "POST", &seat, "", json!({"name":" roBIN "}), 409).await;
    let (a, b) = tokio::join!(
        send(&app, "POST", &seat, "", json!({"name":"Dana"})),
        send(&app, "POST", &seat, "", json!({"name":"Vic"}))
    );
    let (joined, blocked) = if a.0 == 200 { (a, b) } else { (b, a) };
    assert_eq!((joined.0, blocked.0), (200, 409));
    let guest = joined.1["token"].as_str().unwrap();
    let report = format!("{path}/report");
    let left = json!({"values":[100,0],"floor":50});
    let right = json!({"values":[0,100],"floor":50});
    let (a, b) = tokio::join!(
        expect(&app, "PUT", &report, &owner, left.clone(), 200),
        expect(&app, "PUT", &report, guest, right.clone(), 200)
    );
    assert_ne!(a["result"].is_null(), b["result"].is_null());
    let final_view = view(&app, &path, guest).await;
    assert_private(&final_view, right);
    assert_eq!(final_view["joined"], 2);
    assert_eq!(final_view["submitted"], 2);
    assert_eq!(final_view["result"]["feasible"], true);
    assert_eq!(
        final_view["result"]["allocations"][0]["items"],
        json!(["Park", "Museum"])
    );
    assert!(final_view["result"]["design"]["experiments"].is_array());
    let owner_view = view(&app, &path, &owner).await;
    assert_private(&owner_view, left);
    assert_eq!(owner_view["result"], final_view["result"]);
}

#[tokio::test]
async fn reopening_sqlite_preserves_membership_and_result_without_raw_tokens() {
    let file = std::env::temp_dir().join(format!("deal-{}.sqlite", uuid::Uuid::new_v4()));
    let app = router(Connection::open(&file).unwrap());
    let (path, owner) = create(&app, "research").await;
    let guest = join(&app, &path, "Dana").await;
    let report = format!("{path}/report");
    expect(
        &app,
        "PUT",
        &report,
        &owner,
        json!({"values":[100,-1]}),
        200,
    )
    .await;
    let result = expect(
        &app,
        "PUT",
        &report,
        &guest,
        json!({"values":[-1,100]}),
        200,
    )
    .await;
    assert_eq!(result["result"]["feasible"], false);
    assert_eq!(result["result"]["allocations"], json!([]));
    drop(app);
    let reopened = Connection::open(&file).unwrap();
    let stored: String = reopened
        .query_row("SELECT payload FROM events", [], |row| row.get(0))
        .unwrap();
    assert!(!stored.contains(&owner) && !stored.contains(&guest));
    let app = router(reopened);
    assert_eq!(view(&app, &path, &guest).await, result);
    assert_eq!(view(&app, &path, &owner).await["me"]["owner"], true);
    drop(app);
    std::fs::remove_file(file).unwrap();
}

#[tokio::test]
async fn eight_round_solution_requires_explicitly_repeatable_decision() {
    let app = app();
    for one_time in [true, false] {
        let mut data = event("research");
        data["one_time"] = json!(one_time);
        let created = expect(&app, "POST", "/api/events", "", data, 200).await;
        let path = format!("/api/events/{}", created["id"].as_str().unwrap());
        let owner = created["token"].as_str().unwrap();
        let guest = join(&app, &path, "Dana").await;
        let route = format!("{path}/report");
        let proposals = format!("{path}/proposals");
        expect(&app, "POST", &proposals, owner, json!({}), 409).await;
        expect(
            &app,
            "PUT",
            &route,
            owner,
            json!({"values":[80,0],"floor":10}),
            200,
        )
        .await;
        let ballot = json!({"values":[0,80],"floor":70});
        let closed = expect(&app, "PUT", &route, &guest, ballot.clone(), 200).await;
        assert_private(&closed, ballot);
        assert_eq!(closed["one_time"], one_time);
        let result = &closed["result"];
        assert_eq!(result["feasible"], false);
        if one_time {
            assert_eq!(result["experiments"].as_array().unwrap().len(), 1);
            assert!(result.get("extended").is_none());
            assert_eq!(
                result["allocations"][0]["items"].as_array().unwrap().len(),
                1
            );
        } else {
            assert_eq!(result["extended"]["feasible"], true);
            assert!(
                result["extended"]["title"]
                    .as_str()
                    .unwrap()
                    .contains("8-round")
            );
        }
        expect(&app, "POST", &proposals, "", json!({}), 401).await;
    }
}
