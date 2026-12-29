//! Recognize bounded day, part of day and clock expressions in either language.
//! A partial match cannot establish availability for a different time.
use super::{DAYS, Label, TIMES, say};

#[derive(Clone, Debug, Default, PartialEq, Eq, PartialOrd, Ord)]
pub(super) struct Slot {
    day: Option<usize>,
    part: Option<usize>,
    clock: String,
}

impl Slot {
    pub fn label(&self, zh: bool) -> String {
        let mut words = Vec::new();
        if let Some((cn, en)) = self.day.map(|d| DAYS[d]) {
            words.push(say(zh, cn, en).to_owned());
        }
        if let Some((cn, en)) = self.part.map(|p| TIMES[p]) {
            words.push(if !zh && self.day.is_some() {
                en.to_lowercase()
            } else {
                say(zh, cn, en).into()
            });
        }
        if !self.clock.is_empty() {
            words.push(self.clock.clone());
        }
        words.join(if zh { "" } else { " " })
    }

    pub fn covers(&self, candidate: &Self) -> bool {
        (self.day.is_none() || self.day == candidate.day)
            && (self.part.is_none() || self.part == candidate.part)
            && (self.clock.is_empty() || self.clock == candidate.clock)
    }

    // A weekday can overlap “Wednesday” and a weekend can overlap “Sunday”.
    // For an exclusive statement infer only provable differences.
    pub fn disjoint(&self, other: &Self) -> bool {
        self.day
            .zip(other.day)
            .is_some_and(|(a, b)| a < 7 && b < 7 && a != b)
            || self.part.zip(other.part).is_some_and(|(a, b)| a != b)
            || distinct_hours(&self.clock, &other.clock)
    }

    pub fn is_day(&self) -> bool {
        self.day.is_some()
    }

    pub fn alternative(&self, zh: bool) -> String {
        let mut other = self.clone();
        if let Some(day) = self.day {
            other.day = Some(if day < 7 {
                (day + 1) % 7
            } else if day == 7 {
                8
            } else {
                7
            });
        } else {
            other.part = Some(if self.part == Some(0) { 2 } else { 0 });
            other.clock.clear();
        }
        other.label(zh)
    }
}

fn prefix<'a>(s: &'a str, labels: &[Label]) -> Option<(usize, &'a str)> {
    labels.iter().enumerate().find_map(|(i, (cn, en))| {
        if let Some(after) = s.strip_prefix(cn) {
            return (!after.starts_with('次')).then_some((i, after));
        }
        let (word, after) = s.split_at_checked(en.len())?;
        (word.eq_ignore_ascii_case(en) && !after.starts_with(|c: char| c.is_ascii_alphabetic()))
            .then_some((i, after))
    })
}

fn digits(s: &str) -> (&str, &str) {
    s.split_at(
        s.find(|c: char| !c.is_ascii_digit() && !"零一二两三四五六七八九十".contains(c))
            .unwrap_or(s.len()),
    )
}

fn distinct_hours(left: &str, right: &str) -> bool {
    let (a, x) = digits(left);
    let (b, y) = digits(right);
    x == y
        && matches!(x.trim(), "点" | "时" | "am" | "pm")
        && a.parse::<u8>()
            .ok()
            .zip(b.parse::<u8>().ok())
            .is_some_and(|(a, b)| a % 12 != b % 12)
}

fn clock(s: &str) -> Option<(&str, &str)> {
    let (hour, mut rest) = digits(s);
    if hour.is_empty()
        || hour.chars().count() > 3
        || (hour.is_ascii() && (hour.len() > 2 || hour.parse::<u8>().ok()? > 23))
    {
        return None;
    }
    if let Some(r) = rest.trim_start().strip_prefix(['点', '时']) {
        rest = r.strip_prefix('半').unwrap_or(r);
        let (minute, tail) = digits(r);
        if !minute.is_empty()
            && minute.chars().count() <= 3
            && let Some(t) = tail.strip_prefix('分')
        {
            rest = t;
        }
    } else {
        let with_minutes = rest.starts_with([':', '：']);
        if with_minutes {
            let (minutes, tail) = digits(rest.trim_start_matches([':', '：']));
            if minutes.len() != 2 || minutes.parse::<u8>().ok()? > 59 {
                return None;
            }
            rest = tail;
        }
        let suffix = rest.trim_start();
        if let Some(t) = suffix
            .strip_prefix("am")
            .or_else(|| suffix.strip_prefix("pm"))
        {
            if t.starts_with(|c: char| c.is_ascii_alphabetic()) {
                return None;
            }
            rest = t;
        } else if !with_minutes {
            return None;
        }
    }
    let label = &s[..s.len() - rest.len()];
    (label.chars().count() <= 12 && !label.chars().any(char::is_control)).then_some((label, rest))
}

fn qualified_clock(s: &str) -> Option<(String, &str)> {
    let s = s.strip_prefix("at ").unwrap_or(s);
    let start = s
        .strip_prefix("after ")
        .or_else(|| s.strip_prefix("before "))
        .unwrap_or(s);
    let (_, mut rest) = clock(start)?;
    if let Some(end) = ["到", "至", "-", "–", " to "]
        .iter()
        .find_map(|p| rest.strip_prefix(p))
        && let Some((_, tail)) = clock(end)
    {
        rest = tail;
    }
    for suffix in ["以后", "之后", "之前", "以前", "前", "后", "左右"] {
        if let Some(tail) = rest.strip_prefix(suffix) {
            rest = tail;
            break;
        }
    }
    let label = &s[..s.len() - rest.len()];
    (label.chars().count() <= 26).then_some((label.into(), rest))
}

fn take(s: &str) -> Option<(Slot, &str)> {
    let mut slot = Slot::default();
    let mut rest = s;
    if let Some((day, tail)) = prefix(s, DAYS) {
        slot.day = Some(day);
        rest = tail;
    }
    let next = rest.trim_start();
    let next = ["的", "只有", "只能", "只在", "in the "]
        .iter()
        .find_map(|p| next.strip_prefix(p))
        .unwrap_or(next);
    if let Some((part, tail)) = prefix(next, TIMES) {
        slot.part = Some(part);
        rest = tail;
    } else if slot.day.is_some() && next.starts_with(['早', '晚']) {
        slot.part = Some(if next.starts_with('早') { 0 } else { 3 });
        rest = &next['早'.len_utf8()..];
    }
    let next = rest.trim_start();
    if let Some((value, tail)) = qualified_clock(next) {
        slot.clock = value;
        rest = tail;
    }
    (rest.len() < s.len()).then_some((slot, rest))
}

pub(super) fn exact(s: &str) -> Option<Slot> {
    let (slot, rest) = take(s)?;
    rest.is_empty().then_some(slot)
}

pub(super) fn find(mut text: &str) -> Vec<Slot> {
    let mut slots = Vec::new();
    let original = text;
    while let Some(first) = text.chars().next() {
        if let Some((slot, rest)) = take(text) {
            // Standalone 一点 often means “a little”, without a time.
            if slot.day.is_some() || slot.part.is_some() || slot.clock != "一点" {
                slots.push(slot);
            }
            text = rest;
        } else if first.is_ascii_alphanumeric() {
            text = text.trim_start_matches(|c: char| c.is_ascii_alphanumeric());
        } else {
            text = &text[first.len_utf8()..];
        }
    }
    // Avoid silently suggesting a broader slot if, for example, only one
    // endpoint of a numeric range was recognized.
    if !slots.is_empty()
        && original.chars().filter(char::is_ascii_digit).ne(slots
            .iter()
            .flat_map(|s| s.clock.chars())
            .filter(char::is_ascii_digit))
    {
        return vec![];
    }
    slots
}
