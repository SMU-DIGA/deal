//! Shared event rules. The first member owns the event.
#[cfg(target_arch = "wasm32")]
mod browser;
mod guided;
#[cfg(not(target_arch = "wasm32"))]
mod server;
#[cfg(not(target_arch = "wasm32"))]
pub use server::router;

use crate::{Report, language, resolve};
use http::StatusCode;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};

#[derive(Debug)]
pub(crate) struct Error(pub(crate) StatusCode, pub(crate) &'static str);

pub(crate) type Api<T> = Result<T, Error>;
const UNAUTHORIZED: Error = Error(
    StatusCode::UNAUTHORIZED,
    "Use your personal access token for this event.",
);
const CLOSED: Error = Error(
    StatusCode::CONFLICT,
    "All reports are in. This event is closed.",
);

pub(crate) fn bad(message: &'static str) -> Error {
    Error(StatusCode::BAD_REQUEST, message)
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

fn member(name: &str, token: &str) -> Api<Member> {
    let name = text(name, 32, false, "Use a name of 1 to 32 characters.")?;
    Ok(Member {
        name,
        token_digest: Sha256::digest(token.as_bytes()).into(),
        report: None,
    })
}

impl Event {
    fn index(&self, token: &str) -> Api<usize> {
        let digest: [u8; 32] = Sha256::digest(token.as_bytes()).into();
        self.members
            .iter()
            .position(|m| m.token_digest == digest)
            .ok_or(UNAUTHORIZED)
    }

    fn view(&self, id: &str, viewer: Option<usize>) -> Value {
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
        view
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

    fn join(&mut self, Join { mut name }: Join, token: &str) -> Api<()> {
        if self.members.len() >= self.people {
            return Err(Error(StatusCode::CONFLICT, "This event is full."));
        }
        if let Some(guide) = &self.guided
            && name.trim().is_empty()
        {
            // Pick the nickname under the same lock as the seat allocation.
            name = guide.nickname(&self.members);
        }
        let new_member = member(&name, token)?;
        let name = new_member.name.to_lowercase();
        if self.members.iter().any(|m| m.name.to_lowercase() == name) {
            return Err(Error(StatusCode::CONFLICT, "That name is already in use."));
        }
        self.members.push(new_member);
        Ok(())
    }

    async fn extract(&self, input: Note) -> Api<Value> {
        let note = text(
            &input.note,
            1500,
            true,
            "Use a note of 1 to 1,500 characters.",
        )?;
        self.require_manual()?;
        if self.result.is_some() {
            return Err(CLOSED);
        }
        Ok(language::extract(&self.kind, &self.options, self.total, &note).await)
    }
}

fn manual(input: Create, token: &str, created: u64) -> Api<Event> {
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
    let owner = member(&input.name, token)?;
    Ok(Event {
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
        created,
        members: vec![owner],
        result: None,
    })
}
