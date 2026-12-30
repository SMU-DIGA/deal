//! Local, extractive reading of a disagreement. A point is a quote from a
//! note, never a vote, a proposed option or a claim about who said it.
use crate::intake::any;
use serde::Serialize;

#[derive(Serialize)]
pub(crate) struct Frame {
    points: Vec<Point>,
    urgent: bool,
}

#[derive(Serialize)]
struct Point {
    // Index of the source note. Someone can describe both sides in one note.
    person: usize,
    kind: Kind,
    text: String,
}

#[derive(Serialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
enum Kind {
    Goal,
    Concern,
    Constraint,
    Condition,
    Statement,
}

const URGENT: &str = concat!(
    "赶紧|尽快|早日|越快越好|抓紧|马上|立刻|尽早|最迟|最晚|赶在|快点|",
    "asap|as soon as possible|right away|quickly|immediately|no later than",
);
const CONDITIONAL: &str =
    "如果|只要|只有|前提|除非|取决于|if|unless|provided that|as long as|depends on";
// “主要是担心 …” contains 要是 but does not state a condition.
fn conditional(text: &str) -> bool {
    text.trim_start().starts_with("要是") || any(text, CONDITIONAL)
}
const UNCLEAR: &str = concat!(
    "是不是|能不能|要不要|会不会|还没想|想知道|不知道|不确定|不一定|没想好|",
    "不想|不希望|不打算|不急|不同意|不用|不必|没必要|不需要|并非|不是|",
    "不担心|没担心|不太担心|没有担心|不担忧|不怕|不害怕|没有顾虑|不在意|不在乎|",
    "not sure|don't|doesn't|do not|does not|not worried|aren't worried|isn't worried|",
    "not concerned|aren't concerned|isn't concerned|no concerns|not afraid|no rush|",
    "not urgent|not required|not necessary|not against|can't decide|can't tell",
);

fn classify(text: &str) -> Kind {
    // Keep reversals visible without asserting the opposite. “Worried we
    // can't finish” describes a concern, not a refusal to finish.
    if text.ends_with(['?', '？']) || any(text, UNCLEAR) {
        Kind::Statement
    } else if conditional(text) {
        Kind::Condition
    } else if any(
        text,
        concat!(
            "担心|担忧|顾虑|怕|忧虑|不放心|有风险|在意|在乎|顾及|",
            "worried|worries|worry|worrying|concern|concerns|concerned|afraid|",
            "fear|fears|risk of|anxious|uneasy|care about|cares about",
        ),
    ) {
        Kind::Concern
    } else if any(
        text,
        concat!(
            "底线|必须|务必|不能|不得|不允许|不可以|不可接受|禁止|只能|只接受|没法|无法|",
            "must|have to|has to|cannot|can't|can only|not negotiable|non-negotiable|not allowed",
        ),
    ) {
        Kind::Constraint
    } else if any(
        text,
        concat!(
            "想|希望|目标|打算|计划|争取|倾向|需要|提议|建议|要求|要做|要把|",
            "want|wants|prefer|prefers|hope|hopes|need|needs|aim|aims|goal|",
            "plan|plans|would like|propose|proposes",
        ),
    ) || any(text, URGENT)
    {
        Kind::Goal
    } else {
        Kind::Statement
    }
}

// Some speech engines supply no punctuation. Only separate an adjacent
// concern if its subject or a contrast marker gives us a clear boundary.
fn spoken_break(text: &str) -> Option<usize> {
    let at = ["担心", "担忧", "害怕", "不放心", "怕"]
        .iter()
        .filter_map(|marker| text.find(marker))
        .min()?;
    let lead = text[..at].trim_end();
    let subject = [
        "另一方",
        "另一边",
        "工程师",
        "团队",
        "同事",
        "朋友",
        "家人",
        "室友",
        "父母",
        "孩子",
        "我们",
        "他们",
        "大家",
        "有人",
        "我",
        "你",
        "他",
        "她",
        "可是",
        "不过",
        "同时",
        "又",
    ]
    .into_iter()
    .find(|s| lead.ends_with(s))?;
    let prefix = lead.strip_suffix(subject)?.trim_end();
    if prefix.ends_with(['让', '使', '替', '为', '对', '给', '叫', '请', '是', '的']) {
        return None;
    }
    (classify(prefix) == Kind::Goal && classify(&text[prefix.len()..]) == Kind::Concern)
        .then_some(prefix.len())
}

// Dictation may have no comma before “but”. Retain the actual wording and
// avoid cutting apart decimal quantities or grouped digits in a constraint.
fn clauses(note: &str) -> Vec<&str> {
    let mut parts = Vec::new();
    let mut start = 0;
    for (i, c) in note.char_indices() {
        if i < start {
            continue;
        }
        let rest = &note[i + c.len_utf8()..];
        if matches!(c, '.' | ',')
            && note[..i].ends_with(|c: char| c.is_ascii_digit())
            && rest.starts_with(|c: char| c.is_ascii_digit())
        {
            continue;
        }
        // Keep a condition together with its consequence. “If tests fail,
        // we must wait” does not establish an unconditional requirement.
        if matches!(c, ',' | '，') && conditional(&note[start..i].to_ascii_lowercase()) {
            continue;
        }
        let contrast = if c == '但' && !note[..i].ends_with('不') {
            if rest.starts_with('是') {
                "但是"
            } else {
                "但"
            }
        } else if c == ' ' {
            [" but ", " while ", " whereas "]
                .into_iter()
                .find(|word| note[i..].starts_with(word))
                .unwrap_or("")
        } else {
            ""
        };
        if !contrast.is_empty() {
            parts.push(&note[start..i]);
            start = i + contrast.len();
        } else if "，,。.;；!?！？\n".contains(c) {
            let end = if matches!(c, '?' | '？') {
                i + c.len_utf8()
            } else {
                i
            };
            parts.push(&note[start..end]);
            start = i + c.len_utf8();
        }
    }
    parts.push(&note[start..]);
    parts
        .into_iter()
        .flat_map(|part| {
            let (left, right) = part.split_at(spoken_break(part).unwrap_or(part.len()));
            [left, right]
        })
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .collect()
}

fn excerpt(text: &str, kind: Kind) -> String {
    // Truncating a requirement could hide its scope or an exception.
    if matches!(kind, Kind::Condition | Kind::Constraint) {
        return text.to_owned();
    }
    match text.char_indices().nth(96) {
        Some((end, _)) => format!("{}…", &text[..end]),
        None => text.to_owned(),
    }
}

pub(crate) fn extract(notes: &[String], options: &[String], topic: &str) -> Option<Frame> {
    let mut frame = Frame {
        points: vec![],
        urgent: false,
    };
    for (person, note) in notes.iter().enumerate() {
        let mut parts = clauses(note)
            .into_iter()
            .map(|text| {
                let lower = text.to_ascii_lowercase().replace('’', "'");
                let kind = classify(&lower);
                let urgent = matches!(kind, Kind::Goal | Kind::Constraint) && any(&lower, URGENT);
                (text, kind, urgent)
            })
            .collect::<Vec<_>>();
        // Keep every condition, even if it comes after a long preamble.
        if parts.len() > 4 {
            parts.sort_by_key(|(_, kind, _)| match kind {
                Kind::Constraint | Kind::Condition => 0,
                Kind::Goal | Kind::Concern => 1,
                Kind::Statement => 2,
            });
        }
        for (n, (text, kind, urgent)) in parts.into_iter().enumerate() {
            if n >= 4 && !matches!(kind, Kind::Constraint | Kind::Condition) {
                break;
            }
            frame.urgent |= urgent;
            frame.points.push(Point {
                person,
                kind,
                text: excerpt(text, kind),
            });
        }
    }
    if frame.points.len() < 2 {
        return None;
    }
    let has = |kind| frame.points.iter().any(|p| p.kind == kind);
    let mut goals = frame.points.iter().filter(|p| p.kind == Kind::Goal);
    let distinct_goals = options.is_empty()
        && goals
            .next()
            .is_some_and(|first| goals.any(|p| !p.text.eq_ignore_ascii_case(&first.text)));
    // Even without any recognized cue, two observations can start a
    // conversation. Preserve the original words and ask for an outcome.
    // Leave activity choices and numeric checks to their existing flows.
    let observations = topic == "unknown"
        && options.is_empty()
        && frame
            .points
            .iter()
            .any(|p| !p.text.eq_ignore_ascii_case(&frame.points[0].text))
        && !notes.iter().any(|note| {
            any(
                &note.to_ascii_lowercase(),
                concat!(
                    "喜欢|更想|想去|想吃|想玩|想看|还是|或者|说不清|不知道|不确定|",
                    "总预算|总费用|总时长|prefer|like|or|not sure|don't know|",
                    "total cost|total duration|total budget"
                ),
            )
        });
    // A concern is sufficient to question the apparent options. With just
    // preferences and limits, preserve straightforward choices where each
    // person actually named a candidate (e.g. “I can't eat sushi”).
    if observations
        || distinct_goals
        || has(Kind::Concern)
        || (has(Kind::Goal)
            && (has(Kind::Constraint) || has(Kind::Condition))
            && (options.is_empty() || frame.urgent || !crate::intake::all_named(notes, options)))
    {
        Some(frame)
    } else {
        None
    }
}
