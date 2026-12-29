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
        assert!(result.get("rotation_preview").is_none());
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

async fn guided_pair(app: &Router, note: &str) -> (String, String, String, Value) {
    let input = json!({"name":"甲","people":2,"zh":true,"note":note,"ai":false});
    let created = expect(app, "POST", "/api/guided", "", input, 200).await;
    let path = format!("/api/events/{}", created["id"].as_str().unwrap());
    let owner = created["token"].as_str().unwrap().to_owned();
    let guest = join(app, &path, "乙").await;
    let initial = view(app, &path, &owner).await;
    assert_eq!(initial["guided"]["stage"], "collecting");
    assert_eq!(initial["me"]["note"], note);
    (path, owner, guest, initial["guided"]["revision"].clone())
}

fn confirm(revision: &Value, values: [i64; 2]) -> Value {
    json!({"action":"confirm","revision":revision,"values":values,"floor":50})
}

#[tokio::test]
async fn guided_drafts_need_confirmation_and_respect_a_chinese_veto() {
    let app = app();
    let (path, owner, guest, start) =
        guided_pair(&app, "周三我要接孩子，绝对不能开会，只能周五。").await;
    let route = format!("{path}/guide");
    let story = json!({"action":"story","revision":start,"note":"我希望周三开会，周五也可以。"});
    let review = expect(&app, "POST", &route, &guest, story, 200).await;
    assert!(!review.to_string().contains("接孩子"));
    let revision = &review["guided"]["revision"];
    assert_ne!(revision, &start);
    assert_eq!(review["guided"]["stage"], "review");
    assert_eq!(review["options"], json!(["周三", "周五"]));
    assert_eq!(review["submitted"], 0);
    let draft = view(&app, &path, &owner).await;
    assert_eq!(draft["me"]["hints"]["values"][0], -1);
    assert!(draft["me"]["report"].is_null());
    assert!(draft["result"].is_null());

    let first = confirm(revision, [-1, 50]);
    let waiting = expect(&app, "POST", &route, &owner, first, 200).await;
    assert_eq!(waiting["submitted"], 1);
    assert!(waiting["result"].is_null());
    let second = confirm(revision, [90, 50]);
    let mut done = expect(&app, "POST", &route, &guest, second, 200).await;
    assert_eq!(done["guided"]["stage"], "done");
    assert_eq!(done["result"]["feasible"], true);
    assert!(done["result"].get("rotation_preview").is_none());
    assert_eq!(done["result"]["allocations"][0]["items"], json!(["周五"]));
    // The participant's own draft is private, just like their submitted report.
    done["me"].as_object_mut().unwrap().remove("hints");
    assert_private(&done, json!({"values":[90,50],"floor":50}));
    let public = view(&app, &path, "").await;
    assert_private(&public, Value::Null);
    for text in ["接孩子", "希望周三", "周三", "周五"] {
        assert!(!public.to_string().contains(text));
    }
    let changed = json!({"action":"model","revision":revision,"options":["周五","周四","周三"],"one_time":true});
    let next = expect(&app, "POST", &route, &owner, changed, 200).await;
    // “Only Friday” also rules out the new Thursday slot for the owner.
    assert_eq!(next["me"]["hints"]["values"], json!([50, -1, -1]));
    assert_eq!(next["me"]["hints"]["mode"], "revised");
    assert_eq!(next["guided"]["previous"]["plan"], json!(["周五"]));
    assert_eq!(next["submitted"], 0);
    assert!(next["result"].is_null());
    let other = view(&app, &path, &guest).await;
    assert_eq!(other["me"]["hints"]["values"], json!([50, null, 90]));
    assert!(!view(&app, &path, "").await.to_string().contains("周五"));
}

#[tokio::test]
async fn guided_clarification_and_revision_require_fresh_confirmations() {
    let app = app();
    let (path, owner, guest, start) = guided_pair(&app, "我还说不清。").await;
    let route = format!("{path}/guide");
    let story = json!({"action":"story","revision":start,"note":"不知道。"});
    let clarify = expect(&app, "POST", &route, &guest, story, 200).await;
    let guide = &clarify["guided"];
    assert_eq!(guide["stage"], "clarify");
    assert!(!guide["question"].as_str().unwrap().trim().is_empty());
    let model = |revision: &Value, one_time: bool| json!({"action":"model","revision":revision,"options":["周三","周五"],"one_time":one_time});
    let mut current = guide["revision"].clone();
    for once in [true, false] {
        let update = model(&current, once);
        let review = expect(&app, "POST", &route, &owner, update, 200).await;
        let revision = &review["guided"]["revision"];
        assert_ne!(revision, &current);
        assert_eq!(review["guided"]["stage"], "review");
        assert_eq!(review["submitted"], 0);
        assert!(review["result"].is_null());
        assert!(view(&app, &path, &guest).await["me"]["report"].is_null());
        let stale = confirm(&current, [90, 10]);
        expect(&app, "POST", &route, &guest, stale, 409).await;
        let first = confirm(revision, [90, 10]);
        let second = confirm(revision, [10, 90]);
        let waiting = expect(&app, "POST", &route, &owner, first, 200).await;
        assert!(waiting["result"].is_null());
        let done = expect(&app, "POST", &route, &guest, second, 200).await;
        assert_eq!(done["result"]["feasible"], !once);
        assert_eq!(done["one_time"], once);
        if once {
            assert_eq!(
                done["result"]["rotation_preview"],
                json!({"period":"2","plan":["周三","周五"]})
            );
            assert_eq!(done["result"]["experiments"].as_array().unwrap().len(), 1);
            assert!(done["result"].get("extended").is_none());
            let original = view(&app, &path, &owner).await;
            assert_eq!(original["result"], done["result"]);
            assert_eq!(
                original["me"]["report"],
                json!({"values":[90,10],"floor":50})
            );
        } else {
            assert!(done["result"].get("rotation_preview").is_none());
            assert_eq!(
                done["result"]["allocations"][0]["items"],
                json!(["周三", "周五"])
            );
        }
        current = revision.clone();
    }
    let edit = json!({"action":"story","revision":current,"note":"只能周五，周三不能开会。"});
    let reopened = expect(&app, "POST", &route, &guest, edit, 200).await;
    assert_ne!(reopened["guided"]["revision"], current);
    assert!(reopened["result"].is_null());
    assert_eq!(reopened["submitted"], 0);
}

#[tokio::test]
async fn guided_preview_requires_a_feasible_rotation_and_preserves_vetoes() {
    let app = app();
    for (a, b, preview) in [
        // Only the ratio 1:7 meets these minimums. Nobody may use the third slot.
        (
            ([90, 10, -1], 20),
            ([10, 90, 90], 80),
            json!({"period":"8","plan":["周三 × 1","周五 × 7"]}),
        ),
        (([90, 10, -1], 60), ([10, 90, 90], 60), Value::Null),
        (([90, -1, -1], 50), ([-1, 10, 90], 50), Value::Null),
        (([90, 50, -1], 70), ([50, 90, 10], 70), Value::Null),
    ] {
        let (path, owner, guest, start) = guided_pair(&app, "选项：周三、周五、周六").await;
        let route = format!("{path}/guide");
        let story = json!({"action":"story","revision":start,"note":"还不确定。"});
        let review = expect(&app, "POST", &route, &guest, story, 200).await;
        let ballot = |(values, floor): ([i64; 3], i64)| json!({"action":"confirm","revision":review["guided"]["revision"],"values":values,"floor":floor});
        expect(&app, "POST", &route, &owner, ballot(a), 200).await;
        let done = expect(&app, "POST", &route, &guest, ballot(b), 200).await;
        let result = &done["result"];
        assert_eq!(result["feasible"], false);
        assert_eq!(
            result.get("rotation_preview"),
            (!preview.is_null()).then_some(&preview)
        );
    }
}

#[tokio::test]
async fn guided_hints_follow_unchanged_labels_across_consecutive_edits() {
    let app = app();
    let (path, owner, guest, start) = guided_pair(&app, "还没想好。").await;
    let route = format!("{path}/guide");
    let story = json!({"action":"story","revision":start,"note":"选项：A、B"});
    let review = expect(&app, "POST", &route, &guest, story, 200).await;
    let mut revision = review["guided"]["revision"].clone();
    let mut ballot = confirm(&revision, [10, -1]);
    ballot["floor"] = json!(60);
    expect(&app, "POST", &route, &owner, ballot, 200).await;
    for (options, expected) in [
        (json!(["B", "A", "C"]), json!([-1, 10, null])),
        (json!(["A", "C", "D"]), json!([10, null, null])),
        (json!(["B", "A"]), json!([null, 10])),
    ] {
        let edit = json!({"action":"model","revision":revision,"options":options,"one_time":true});
        let update = expect(&app, "POST", &route, &guest, edit, 200).await;
        revision = update["guided"]["revision"].clone();
        let own = view(&app, &path, &owner).await;
        assert_eq!(own["submitted"], 0);
        assert!(own["me"]["report"].is_null());
        assert_eq!(own["me"]["hints"]["values"], expected);
        assert_eq!(own["me"]["hints"]["floor"], 60);
        assert_ne!(update["me"]["hints"]["mode"], "revised");
    }
    let changed = json!({"action":"story","revision":revision,"note":"我改主意了。"});
    let updated = expect(&app, "POST", &route, &owner, changed, 200).await;
    assert_ne!(updated["me"]["hints"]["mode"], "revised");
    assert!(updated["me"]["hints"]["floor"].is_null());
}

#[tokio::test]
async fn guided_actions_reject_invalid_input_and_legacy_bypasses() {
    let app = app();
    let (path, owner, guest, start) = guided_pair(&app, "周三可以。").await;
    let route = format!("{path}/guide");
    let (legacy, foreign) = create(&app, "research").await;
    let story = json!({"action":"story","revision":start,"note":"周五可以。"});
    for token in ["", &foreign] {
        expect(&app, "POST", &route, token, story.clone(), 401).await;
    }
    expect(
        &app,
        "POST",
        &format!("{legacy}/guide"),
        &foreign,
        story.clone(),
        409,
    )
    .await;
    let model = json!({"action":"model","revision":start,"options":["A","B"],"one_time":true});
    for premature in [model, confirm(&start, [90, 50])] {
        expect(&app, "POST", &route, &owner, premature, 409).await;
    }
    let review = expect(&app, "POST", &route, &guest, story, 200).await;
    let rev = &review["guided"]["revision"];
    expect(
        &app,
        "PUT",
        &format!("{path}/report"),
        &guest,
        json!({"values":[50,50]}),
        409,
    )
    .await;
    expect(
        &app,
        "POST",
        &format!("{path}/extract"),
        &guest,
        json!({"note":"50,50"}),
        409,
    )
    .await;
    for bad in [
        json!({"action":"story","revision":rev,"note":"   "}),
        json!({"action":"model","revision":rev,"options":["A"," a "],"one_time":true}),
        json!({"action":"confirm","revision":rev,"values":[null,50],"floor":50}),
        json!({"action":"confirm","revision":rev,"values":[10,50],"floor":101}),
        json!({"action":"confirm","revision":rev,"values":[10,50]}),
        confirm(rev, [1, 50]),
    ] {
        expect(&app, "POST", &route, &guest, bad, 400).await;
    }
    assert_eq!(view(&app, &path, &guest).await, review);
}

#[tokio::test]
async fn a_new_idea_does_not_change_the_result_or_inherit_an_answer() {
    let app = app();
    let (path, first, second, rev) = guided_pair(&app, "我想吃火锅").await;
    let route = format!("{path}/guide");
    let review = expect(
        &app,
        "POST",
        &route,
        &second,
        json!({"action":"story","note":"我想吃寿司","revision":rev}),
        200,
    )
    .await;
    let rev = &review["guided"]["revision"];
    assert_eq!(review["options"], json!(["火锅", "寿司"]));
    expect(&app, "POST", &route, &first, confirm(rev, [90, -1]), 200).await;
    let done = expect(&app, "POST", &route, &second, confirm(rev, [-1, 90]), 200).await;
    assert_eq!(done["result"]["feasible"], false);
    assert_eq!(done["result"]["allocations"], json!([]));
    let idea = &done["result"]["next_option"];
    assert_eq!(idea, "各自点餐，坐在一起吃");
    assert_eq!(done["options"], review["options"]);
    let model =
        json!({"action":"model","options":["火锅","寿司",idea],"one_time":true,"revision":rev});
    let draft = expect(&app, "POST", &route, &first, model, 200).await;
    assert_eq!(draft["me"]["hints"]["values"], json!([90, -1, null]));
    assert_eq!(draft["submitted"], 0);
    let other = view(&app, &path, &second).await;
    assert_eq!(other["me"]["hints"]["values"], json!([-1, 90, null]));
    let reply = |values: [i64; 3]| json!({"action":"confirm","revision":draft["guided"]["revision"],"floor":50,"values":values});
    let pending = expect(&app, "POST", &route, &first, reply([90, -1, 50]), 200).await;
    assert!(pending["result"].is_null());
    let done = expect(&app, "POST", &route, &second, reply([-1, 90, 50]), 200).await;
    assert_eq!(done["result"]["allocations"][0]["items"], json!([idea]));
    assert_eq!(done["result"]["feasible"], true);
    assert!(done["result"].get("next_option").is_none());
}
