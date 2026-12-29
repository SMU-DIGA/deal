//! Elicit a common decision before collecting private, explicit confirmations.
//! Stories and draft ratings are separate from the ballots consumed by resolve.
use super::*;
use crate::intake::{self, Hints, Model};
use std::collections::BTreeMap;

const STALE: Error = Error(
    StatusCode::CONFLICT,
    "The group changed the draft. Review the latest version before continuing.",
);
const INCOMPLETE: Error = Error(
    StatusCode::CONFLICT,
    "Wait for everyone to share and for at least two proposals before confirming.",
);

#[derive(Clone, Serialize, Deserialize)]
struct Story {
    note: String,
    #[serde(default)]
    ai: bool,
}

impl Story {
    fn checked(mut self) -> Api<Self> {
        self.note = text(
            &self.note,
            1500,
            true,
            "Share a thought in 1 to 1,500 characters.",
        )?;
        Ok(self)
    }
}

// Retain only confirmed answers. Inferred hints must never turn into
// remembered choices just because someone edits a proposal twice.
#[derive(Default, Serialize, Deserialize)]
struct Answers {
    by_label: BTreeMap<String, i64>,
    floor: Option<i64>,
}

#[derive(Serialize, Deserialize)]
pub(super) struct Guide {
    zh: bool,
    revision: u64,
    // These vectors use stable member indices. A vacant seat has no story.
    stories: Vec<Option<Story>>,
    hints: Vec<Hints>,
    question: String,
    mode: String,
    #[serde(default)]
    previous: Option<Value>,
    #[serde(default)]
    answers: Vec<Answers>,
}

impl Guide {
    pub(super) fn nickname(&self, members: &[Member]) -> String {
        let label = if self.zh { "成员" } else { "Member" };
        let mut n = members.len() + 1;
        loop {
            let name = format!("{label} {n}");
            if !members.iter().any(|m| m.name.eq_ignore_ascii_case(&name)) {
                return name;
            }
            n += 1;
        }
    }

    fn complete(&self) -> bool {
        self.stories.iter().all(Option::is_some)
    }

    pub(super) fn add_view(&self, view: &mut Value, viewer: Option<usize>) {
        let Some(index) = viewer else {
            // Invitation links never expose text inferred from participants.
            view["guided"] = json!({"zh":self.zh});
            view["options"] = json!([]);
            return;
        };
        let stage = if !self.complete() {
            "collecting"
        } else if self.hints.is_empty() {
            "clarify"
        } else if view["result"].is_null() {
            "review"
        } else {
            "done"
        };
        view["guided"] = json!({
            "zh": self.zh, "revision": self.revision, "stage": stage,
            "question": self.question, "mode": self.mode, "previous": self.previous,
        });
        for (member, story) in view["members"]
            .as_array_mut()
            .unwrap()
            .iter_mut()
            .zip(&self.stories)
        {
            member["contributed"] = json!(story.is_some());
        }
        if let Some(story) = &self.stories[index] {
            view["me"]["note"] = json!(story.note);
            view["me"]["ai"] = json!(story.ai);
        }
        view["me"]["hints"] = json!(self.hints.get(index));
    }

    async fn draft(&mut self, input: Option<Model>, previous: &Event) -> Model {
        let notes: Vec<_> = self
            .stories
            .iter()
            .flatten()
            .map(|s| s.note.clone())
            .collect();
        let use_ai = self.stories.iter().flatten().all(|s| s.ai) && language::available();
        let zh = self.zh;
        let model = match input {
            Some(edited) => edited,
            None => {
                // Only the shared question, candidate actions, frequency and
                // feasibility go back into a follow-up. Exclude all ballots.
                let context = (!self.mode.is_empty()).then(|| {
                    let met = previous
                        .result
                        .as_ref()
                        .and_then(|r| r.get("extended").unwrap_or(r)["feasible"].as_bool());
                    json!({"question":self.question,"options":previous.options,
                           "one_time":previous.one_time,"met_requirements":met})
                });
                intake::propose(&notes, zh, use_ai, context).await
            }
        };
        self.question.clone_from(&model.question);
        self.mode.clone_from(&model.mode);
        self.hints.clear();
        if model.options.len() >= 2 {
            // Run independent drafts concurrently, preserving member order.
            let mut tasks = Vec::new();
            for note in &notes {
                let own = note.clone();
                let options = model.options.clone();
                tasks.push(tokio::spawn(async move {
                    intake::interpret(&own, &options, zh, use_ai).await
                }));
            }
            for (task, note) in tasks.into_iter().zip(&notes) {
                self.hints.push(match task.await {
                    Ok(hints) => hints,
                    Err(_) => intake::interpret(note, &model.options, zh, false).await,
                });
            }
        }
        model
    }

    fn carry_answers(&mut self, event: &Event, options: &[String], changed: Option<usize>) {
        self.answers.resize_with(event.people, Answers::default);
        for (i, saved) in self.answers.iter_mut().enumerate() {
            if changed == Some(i) {
                *saved = Answers::default();
                continue;
            }
            if let Some(old) = &event.members[i].report {
                saved.floor = Some(old.floor);
                saved.by_label = event
                    .options
                    .iter()
                    .cloned()
                    .zip(old.values.iter().copied())
                    .collect();
            }
            saved.by_label.retain(|label, _| options.contains(label));
            let Some(hints) = self.hints.get_mut(i) else {
                continue;
            };
            hints.floor = saved.floor.or(hints.floor);
            if saved.by_label.is_empty() {
                continue;
            }
            for (label, value) in options.iter().zip(&mut hints.values) {
                if let Some(&old) = saved.by_label.get(label) {
                    *value = Some(old);
                }
            }
            hints.mode = "revised".into();
            hints.question = if self.zh {
                "没改动的方案沿用了你之前的选择，还合适吗？"
            } else {
                "Your earlier choices are marked on unchanged options. Do they still work?"
            }
            .into();
        }
    }
}

#[derive(Deserialize)]
pub(super) struct Start {
    name: String,
    people: usize,
    zh: bool,
    #[serde(flatten)]
    story: Story,
}

pub(super) async fn create(State(db): State<Store>, body: Body<Start>) -> Reply {
    let Start {
        name,
        people,
        zh,
        story,
    } = parse(body)?;
    if !(2..=6).contains(&people) {
        return Err(bad("Choose 2 to 6 participants."));
    }
    let (owner, token) = member(&name)?;
    let mut stories = vec![None; people];
    stories[0] = Some(story.checked()?);
    let event = Event {
        guided: Some(Guide {
            zh,
            revision: 1,
            stories,
            hints: vec![],
            question: String::new(),
            mode: String::new(),
            previous: None,
            answers: vec![],
        }),
        title: if zh {
            "一起商量"
        } else {
            "Talk it through"
        }
        .into(),
        description: String::new(),
        people,
        kind: "research".into(),
        one_time: true,
        total: 0,
        options: vec![],
        created: SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as u64,
        members: vec![owner],
        result: None,
    };
    insert(db, event, token).await
}

#[derive(Deserialize)]
pub(super) struct Change {
    revision: u64,
    #[serde(flatten)]
    action: Action,
}

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "lowercase")]
enum Action {
    Story(Story),
    Model {
        options: Vec<String>,
        one_time: bool,
    },
    Confirm {
        values: Vec<i64>,
        floor: i64,
    },
}

fn editable(options: Vec<String>, one_time: bool) -> Api<Model> {
    if !(2..=6).contains(&options.len()) {
        return Err(bad("Give the group 2 to 6 proposals."));
    }
    let mut seen = std::collections::HashSet::new();
    let mut checked = Vec::new();
    for name in options {
        let name = text(&name, 48, false, "Use 1 to 48 characters per proposal.")?;
        if !seen.insert(name.to_lowercase()) {
            return Err(bad("Give each proposal a different name."));
        }
        checked.push(name);
    }
    Ok(Model {
        options: checked,
        one_time,
        question: String::new(),
        mode: "edited".into(),
    })
}

fn current(event: &Event, revision: u64) -> Api<&Guide> {
    let guide = event
        .guided
        .as_ref()
        .ok_or(Error(StatusCode::CONFLICT, "This is a manual event."))?;
    if guide.revision != revision {
        return Err(STALE);
    }
    Ok(guide)
}

fn cycle_plan(options: &[String], cycle: &Value) -> Vec<String> {
    options
        .iter()
        .enumerate()
        .filter_map(|(j, name)| {
            let n = cycle["counts"][j].as_str()?;
            (n != "0").then(|| format!("{name} × {n}"))
        })
        .collect()
}

// A counterfactual uses the same minimums and vetoes. Never replace the
// single-choice result, infer consent to rotate, or publish individual data.
fn rotation_preview(options: &[String], members: &[Member]) -> Option<Value> {
    let reports: Vec<_> = members
        .iter()
        .map(|m| {
            let ballot = m.report.as_ref()?;
            Some(Report {
                name: String::new(),
                values: ballot.values.clone(),
                floor: ballot.floor,
            })
        })
        .collect::<Option<_>>()?;
    let occasional = (0..options.len()).any(|j| {
        reports.iter().all(|r| r.values[j] >= 0) && reports.iter().any(|r| r.values[j] == 10)
    });
    if !occasional {
        return None;
    }
    let short = crate::research::solve(options, &reports, false);
    if short["feasible"] == true {
        let plan = short["allocations"][0]["items"].as_array()?;
        return Some(json!({"period":plan.len().to_string(), "plan":plan}));
    }
    let long = crate::lottery::investigate(options, &reports);
    (long["feasible"] == true)
        .then(|| json!({"period":long["period"], "plan":cycle_plan(options, &long)}))
}

pub(super) async fn change(
    State(db): State<Store>,
    Path(id): Path<String>,
    headers: HeaderMap,
    body: Body<Change>,
) -> Reply {
    let Change { revision, action } = parse(body)?;
    if let Action::Confirm { values, floor } = action {
        let ballot = Ballot { values, floor };
        return db
            .edit(id, move |event, id| {
                let index = event.require_member(&headers)?;
                if current(event, revision)?.hints.is_empty() {
                    return Err(INCOMPLETE);
                }
                if !ballot.values.iter().all(|v| matches!(v, -1 | 10 | 50 | 90)) {
                    return Err(bad("Choose a response to every proposal."));
                }
                event.submit(index, ballot)?;
                if event.one_time
                    && let Some(result) = event.result.as_mut()
                    && result["feasible"] == false
                    && result["eligible"].as_u64().unwrap_or(0) >= 2
                    && let Some(preview) = rotation_preview(&event.options, &event.members)
                {
                    result["rotation_preview"] = preview;
                }
                if let Some(result) = event.result.as_mut()
                    && result.get("extended").unwrap_or(result)["feasible"] == false
                    && result.get("rotation_preview").is_none()
                    && let Some(guide) = &event.guided
                {
                    let notes: Vec<_> = guide
                        .stories
                        .iter()
                        .flatten()
                        .map(|s| s.note.clone())
                        .collect();
                    if let Some(idea) = intake::next_option(&event.options, guide.zh, &notes) {
                        result["next_option"] = json!(idea);
                    }
                }
                Ok(event.view(id, Some(index)))
            })
            .await;
    }

    // Model calls may take time. Keep the committed version available until
    // every draft is ready, then compare revisions inside the write transaction.
    let mut snapshot = db.read(&id).await?;
    let index = snapshot.require_member(&headers)?;
    current(&snapshot, revision)?;
    let mut guide = snapshot.guided.take().unwrap();
    let mut changed = None;
    let edited = match action {
        Action::Story(story) => {
            let story = story.checked()?;
            if guide.stories[index]
                .as_ref()
                .is_none_or(|old| old.note != story.note)
            {
                changed = Some(index);
            }
            guide.stories[index] = Some(story);
            None
        }
        Action::Model { options, one_time } => {
            if !guide.complete() {
                return Err(INCOMPLETE);
            }
            Some(editable(options, one_time)?)
        }
        Action::Confirm { .. } => unreachable!(),
    };
    let model = if guide.complete() {
        Some(guide.draft(edited, &snapshot).await)
    } else {
        None
    };
    db.edit(id, move |event, id| {
        current(event, revision)?;
        // Keep the last shared outcome for comparison, without its proof.
        if let Some(result) = &event.result {
            let (feasible, plan) = if let Some(x) = result.get("extended") {
                (&x["feasible"], json!(cycle_plan(&event.options, x)))
            } else {
                (
                    &result["feasible"],
                    result["allocations"][0]["items"].clone(),
                )
            };
            guide.previous = Some(json!({"feasible": feasible, "plan": plan}));
        }
        if let Some(model) = model {
            guide.carry_answers(event, &model.options, changed);
            event.options = model.options;
            event.one_time = model.one_time;
        }
        guide.revision += 1;
        event.guided = Some(guide);
        event.result = None;
        for member in &mut event.members {
            member.report = None;
        }
        Ok(event.view(id, Some(index)))
    })
    .await
}
