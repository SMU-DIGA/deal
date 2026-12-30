//! Shared decision engine for the native server and the browser.
#[cfg(test)]
mod api_tests;
mod design;
mod events;
mod examples;
#[cfg(any(target_arch = "wasm32", test))]
mod framing;
mod intake;
mod language;
mod lottery;
mod mechanisms;
#[cfg(any(target_arch = "wasm32", test))]
mod quick;
mod research;

#[cfg(not(target_arch = "wasm32"))]
pub use events::router;
#[cfg(not(target_arch = "wasm32"))]
pub use language::available;

use serde::Deserialize;
use serde_json::Value;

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

async fn suggest(d: Description) -> events::Api<Value> {
    let text = d.description.trim();
    if text.is_empty() || text.chars().count() > 1500 || !(2..=6).contains(&d.people) {
        return Err(events::bad(
            "Describe the decision in 1 to 1,500 characters and choose 2 to 6 people.",
        ));
    }
    Ok(language::suggest(text, d.people).await)
}
