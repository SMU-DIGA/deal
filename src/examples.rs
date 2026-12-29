//! Fictional, editable profiles use the same solvers as private events.
//! No draft or result here is written to the event database.
use crate::{Report, resolve};
use axum::{Json, extract::Path, http::StatusCode};
use serde_json::{Value, json};

type Reply = Result<Json<Value>, (StatusCode, Json<Value>)>;

fn evaluate(kind: &str, edited: Option<Vec<Report>>) -> Reply {
    let examples: Value = serde_json::from_str(include_str!("examples.json")).unwrap();
    let mut ex = examples
        .get(kind)
        .ok_or((
            StatusCode::NOT_FOUND,
            Json(json!({"error":"Example not found."})),
        ))?
        .clone();
    let mut reports: Vec<Report> = serde_json::from_value(ex["reports"].clone()).unwrap();
    let options: Vec<String> = serde_json::from_value(ex["options"].clone()).unwrap();
    let total = ex["total"].as_i64().unwrap();
    if let Some(rows) = edited {
        let invalid = rows.len() != reports.len()
            || rows.iter().any(|r| {
                let range = match kind {
                    "rent" => 0..=total,
                    "research" => -1..=100,
                    _ => 0..=100,
                };
                r.values.len() != options.len()
                    || r.values.iter().any(|x| !range.contains(x))
                    || (kind == "rent" && r.values.iter().sum::<i64>() != total)
                    || !(0..=100).contains(&r.floor)
                    || (kind != "research" && r.floor != 0)
            });
        if invalid {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(
                    json!({"error":"Check the scores and each person's total before running the example."}),
                ),
            ));
        }
        for (row, change) in reports.iter_mut().zip(rows) {
            row.values = change.values;
            row.floor = change.floor;
        }
    }
    ex["result"] = resolve(kind, &options, total, &reports, false);
    ex["kind"] = json!(kind);
    ex["people"] = json!(reports.len());
    ex["reports"] = json!(reports);
    Ok(Json(ex))
}

pub async fn show(Path(kind): Path<String>) -> Reply {
    evaluate(&kind, None)
}

pub async fn run(Path(kind): Path<String>, Json(reports): Json<Vec<Report>>) -> Reply {
    evaluate(&kind, Some(reports))
}

#[test]
fn every_example_runs_and_replays() {
    for kind in ["rent", "goods", "chores", "choice", "research"] {
        let Json(event) = evaluate(kind, None).unwrap();
        let reports = serde_json::from_value(event["reports"].clone()).unwrap();
        assert_eq!(evaluate(kind, Some(reports)).unwrap().0, event);
        assert!(
            event["result"]["checks"]
                .as_array()
                .unwrap()
                .iter()
                .all(|c| c["passed"] == true)
        );
        assert!(evaluate(kind, Some(vec![])).is_err());
    }
}
