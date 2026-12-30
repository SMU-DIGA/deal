//! Guided decisions start from short statements. The shared draft contains
//! candidate actions only. Private hints deliberately leave unknowns blank.
mod time;

use crate::language::ask;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Model {
    pub options: Vec<String>,
    pub one_time: bool,
    pub question: String,
    pub mode: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Hints {
    pub values: Vec<Option<i64>>,
    pub floor: Option<i64>,
    pub question: String,
    pub mode: String,
}

fn say<'a>(zh: bool, chinese: &'a str, english: &'a str) -> &'a str {
    if zh { chinese } else { english }
}

fn valid(s: &str, limit: usize) -> bool {
    !s.trim().is_empty() && s.chars().count() <= limit && !s.chars().any(char::is_control)
}

fn add(options: &mut Vec<String>, label: &str) -> bool {
    let label = label.trim();
    if options.len() >= 6
        || !valid(label, 48)
        || options
            .iter()
            .any(|s| s.to_lowercase() == label.to_lowercase())
    {
        return false;
    }
    options.push(label.to_owned());
    true
}

fn read_model(v: Value) -> Option<Model> {
    let mut options = Vec::new();
    for label in v["options"].as_array()? {
        if !add(&mut options, label.as_str()?) {
            return None;
        }
    }
    let question = v["question"].as_str()?.trim();
    if !valid(question, 180) {
        return None;
    }
    Some(Model {
        options,
        one_time: v["one_time"].as_bool()?,
        question: question.into(),
        mode: "ai".into(),
    })
}

fn read_hints(v: Value, count: usize) -> Option<Hints> {
    let values: Vec<Option<i64>> = serde_json::from_value(v["values"].clone()).ok()?;
    let floor: Option<i64> = serde_json::from_value(v.get("floor")?.clone()).ok()?;
    let question = v["question"].as_str()?.trim();
    if values.len() != count
        || values
            .iter()
            .flatten()
            .any(|n| !matches!(n, -1 | 10 | 50 | 90))
        || floor.is_some_and(|n| !(0..=100).contains(&n))
        || !valid(question, 180)
    {
        return None;
    }
    Some(Hints {
        values,
        floor,
        question: question.into(),
        mode: "ai".into(),
    })
}

pub async fn propose(notes: &[String], zh: bool, use_ai: bool, previous: Option<Value>) -> Model {
    if use_ai {
        let task = format!(
            "Write in {}. Consider all statements together. Draft 2 to 6 distinct, practical alternatives for ONE common decision (48 characters each), including a compromise addressing different needs when possible. If unclear return [] or the one clear option. Use the prior question and options, if present, to interpret short follow-up replies. When a previous attempt failed, vary a concrete feature of the options in response to the notes. Never assume a person will relax a constraint. Assume one_time unless repetition makes sense and nobody rules it out. Ask one short, concrete follow-up question (180 characters max) that could clarify the biggest uncertainty or test an assumption. Avoid jargon. This is shared. Do not quote anyone, include names or personal circumstances, infer preferences, announce a winner or promise any guarantees.",
            say(zh, "simple Chinese", "plain English")
        );
        let answer = ask(
            "shared_options",
            &task,
            json!({"statements":notes,"previous":previous}),
            json!({
                "options":{"type":"array","items":{"type":"string"}},
                "one_time":{"type":"boolean"}, "question":{"type":"string"}
            }),
        )
        .await;
        if let Some(model) = answer.and_then(read_model) {
            return model;
        }
    }
    let mut draft = local_model(notes, zh);
    if let Some(context) = previous {
        refine(&mut draft, notes, zh, &context);
    }
    draft
}

pub async fn interpret(note: &str, options: &[String], zh: bool, use_ai: bool) -> Hints {
    if use_ai {
        let task = format!(
            "Write in {}. Draft one value per option, in order, from the speaker's own statements. Use -1 for a clear absolute veto, 10 if reluctant but possible, 50 if explicitly acceptable, 90 if preferred. Use null for missing, ambiguous or contradictory evidence. Pay attention to negation and 'only'. Do not infer willingness from silence or someone else's preferences. Use null for floor unless a minimum satisfaction score out of 100 was explicitly given. Ask a single, short question (180 characters max) about the most important ambiguity or constraint to verify. Never claim a guarantee.",
            say(zh, "simple Chinese", "plain English")
        );
        let answer = ask("personal_hints", &task, json!({"statement":note, "options":options}), json!({
            "values":{"type":"array","items":{"type":["integer","null"],"enum":[-1,10,50,90,null]}},
            "floor":{"type":["integer","null"]}, "question":{"type":"string"}
        })).await;
        if let Some(hints) = answer.and_then(|v| read_hints(v, options.len())) {
            return hints;
        }
    }
    local_hints(note, options, zh)
}

// Keep the local vocabulary bounded. Only explicitly labelled lists can
// introduce arbitrary user text into a group draft.
type Label = (&'static str, &'static str);
const DAYS: &[Label] = &[
    ("周一", "Monday"),
    ("周二", "Tuesday"),
    ("周三", "Wednesday"),
    ("周四", "Thursday"),
    ("周五", "Friday"),
    ("周六", "Saturday"),
    ("周日", "Sunday"),
    ("工作日", "Weekday"),
    ("周末", "Weekend"),
];
const TIMES: &[Label] = &[
    ("上午", "Morning"),
    ("中午", "Noon"),
    ("下午", "Afternoon"),
    ("晚上", "Evening"),
];
const PLACES: &[Label] = &[
    ("家里", "Home"),
    ("办公室", "Office"),
    ("咖啡馆", "Cafe"),
    ("公园", "Park"),
    ("博物馆", "Museum"),
    ("图书馆", "Library"),
    ("线上", "Online"),
    ("线下", "In person"),
];

const FOODS: &[Label] = &[
    ("火锅", "Hot pot"),
    ("寿司", "Sushi"),
    ("披萨", "Pizza"),
    ("汉堡", "Burgers"),
    ("面条", "Noodles"),
];
const CHORES: &str =
    "家务|洗碗|拖地|扫地|倒垃圾|洗衣|chores|housework|dishes|laundry|vacuuming|cleaning";
const QUIET: &str = "安静|噪音|太吵|吵闹|quiet|noise|noisy|loud";
const MEALS: &str = "晚饭|晚餐|一起吃饭|做饭|做菜|外卖|dinner|cook|cooking|takeout";
const MEETINGS: &str = "开会|会议|时间|约见|meeting|meet|schedule|time";

fn normalize(s: &str) -> String {
    let mut text = s
        .to_lowercase()
        .replace('’', "'")
        .replace("星期", "周")
        .replace("礼拜", "周")
        .replace("周天", "周日")
        .replace("早上", "上午")
        .replace("早晨", "上午")
        .replace("傍晚", "晚上")
        .replace("hotpot", "hot pot")
        .replace("比萨", "披萨")
        .replace("夜里", "晚上")
        .replace("在家", "家里")
        .replace("咖啡店", "咖啡馆")
        .replace("远程", "线上")
        .replace("现场", "线下");
    for (_, en) in DAYS.iter().chain(TIMES) {
        let singular = en.to_lowercase();
        let plural = format!("{singular}s");
        if text.contains(&plural) {
            text = text.replace(&plural, &singular);
        }
    }
    text
}

// “Noon” must not match inside “Afternoon”. The 一 in 每周一次
// (once a week) is a count and does not specify Monday.
fn mentions(text: &str, term: &str) -> bool {
    let word = |c: char| c.is_ascii_alphanumeric();
    text.match_indices(term).any(|(i, _)| {
        let after = &text[i + term.len()..];
        (!term.starts_with(word) || !text[..i].ends_with(word))
            && (!term.ends_with(word) || !after.starts_with(word))
            && !(term.starts_with('周') && after.starts_with('次'))
    })
}

pub(crate) fn any(text: &str, alternatives: &str) -> bool {
    alternatives.split('|').any(|term| mentions(text, term))
}

fn labels(text: &str, group: &[Label], zh: bool) -> Vec<String> {
    group
        .iter()
        .filter(|(cn, en)| mentions(text, cn) || mentions(text, &en.to_lowercase()))
        .map(|(cn, en)| say(zh, cn, en).to_owned())
        .collect()
}

fn in_group(option: &str, group: &[Label]) -> bool {
    group
        .iter()
        .any(|(cn, en)| option == *cn || option.eq_ignore_ascii_case(en))
}

fn named(text: &str, option: &str) -> bool {
    mentions(text, option)
        || PLACES.iter().chain(FOODS).any(|(cn, en)| {
            let en = en.to_lowercase();
            (option == *cn && mentions(text, &en)) || (option == en && mentions(text, cn))
        })
}

#[cfg(any(target_arch = "wasm32", test))]
pub(crate) fn all_named(notes: &[String], options: &[String]) -> bool {
    let options = options.iter().map(|s| normalize(s)).collect::<Vec<_>>();
    notes.iter().all(|s| {
        let note = normalize(s);
        let slots = time::find(&note);
        options.iter().any(|option| {
            named(&note, option) || time::exact(option).is_some_and(|slot| slots.contains(&slot))
        })
    })
}

fn schedule(text: &str, zh: bool) -> Vec<String> {
    let mut slots: Vec<_> = text
        .split(['\n', '，', ',', '。', '.', ';', '；'])
        .flat_map(time::find)
        .collect();
    slots.sort();
    slots.dedup();
    // If a specific time was supplied, don't add the whole day again.
    slots
        .iter()
        .filter(|s| !slots.iter().any(|other| *s != other && s.covers(other)))
        .map(|s| s.label(zh))
        .collect()
}

fn listed(sentence: &str) -> Option<&str> {
    let (label, list) = sentence.split_once([':', '：'])?;
    matches!(
        label.trim().to_lowercase().as_str(),
        "选项" | "方案" | "option" | "options" | "proposals"
    )
    .then_some(list)
}

pub(crate) fn explicit_list(notes: &[String]) -> Vec<String> {
    let mut options = vec![];
    for list in notes
        .iter()
        .flat_map(|note| note.split(['。', '.', '\n', '！', '!', '?', '？', ';', '；']))
        .filter_map(listed)
    {
        for option in list.split([',', '，', '、', '/', '|']) {
            add(&mut options, option);
        }
    }
    options
}

// The answer to “what options?” defines candidates, never a participant's
// preference. Reject the whole list on ambiguity instead of truncating it.
#[cfg(any(target_arch = "wasm32", test))]
pub(crate) fn clarification_options(text: &str) -> Option<Vec<String>> {
    if text.chars().count() > 400 {
        return None;
    }
    let text = text
        .trim()
        .trim_end_matches(['。', '.', '?', '？', '！', '!']);
    let mut list = listed(text).unwrap_or(text).trim();
    for prefix in ["选项是", "方案是", "选项有", "方案有"] {
        if let Some(rest) = list.strip_prefix(prefix) {
            list = rest;
            break;
        }
    }
    let list = list
        .replace("，还是", "、")
        .replace("，或者", "、")
        .replace("还是", "、")
        .replace("或者", "、")
        .replace(" or ", "、")
        .replace(" OR ", "、");
    let mut options = vec![];
    for option in list.split([',', '，', '、', '/', '|', '；', ';', '\n']) {
        if !add(&mut options, option) {
            return None;
        }
    }
    (options.len() >= 2).then_some(options)
}

fn frequency(text: &str) -> Option<bool> {
    if any(
        text,
        "只选一次|只这一次|不能轮换|不轮换|不要轮换|不能轮流|不轮流|不能交替|one time|one-time|just once|no rotation|can't rotate|cannot rotate",
    ) {
        Some(true)
    } else if any(
        text,
        "每周|每个周|每天|每月|轮流|轮换|交替|weekly|daily|monthly|recurring|every week|every day|take turns|rotate|rotation|alternate",
    ) {
        Some(false)
    } else {
        None
    }
}

#[cfg(any(target_arch = "wasm32", test))]
pub(crate) fn problem_context(
    notes: &[String],
    options: &[String],
    clarified: bool,
) -> (&'static str, Option<bool>) {
    let text = normalize(&notes.join("\n"));
    let topic = if options.is_empty() {
        if any(&text, MEETINGS) {
            "time"
        } else {
            "unknown"
        }
    } else if options.iter().all(|s| time::exact(&normalize(s)).is_some()) {
        "time"
    } else if options.iter().all(|s| in_group(&normalize(s), FOODS)) {
        "meal"
    } else if options.iter().all(|s| in_group(&normalize(s), PLACES)) {
        "place"
    } else if clarified || !explicit_list(notes).is_empty() {
        "choice"
    } else if any(&text, CHORES) {
        "chores"
    } else if any(&text, QUIET) {
        "quiet"
    } else if any(&text, MEALS) {
        "meal"
    } else {
        "choice"
    };
    // A default in the scoring model is not evidence of what the group said.
    let mut stated = notes.iter().filter_map(|s| {
        let note = normalize(s);
        if note.contains(['?', '？']) || any(&note, "不确定|也许|如果|要是|might|maybe|not sure|if")
        {
            None
        } else {
            frequency(&note)
        }
    });
    let frequency = stated.next().filter(|v| stated.all(|other| *v == other));
    (topic, frequency)
}

pub(crate) fn local_model(notes: &[String], zh: bool) -> Model {
    let text = normalize(&notes.join("\n"));
    let one_time = frequency(&text).unwrap_or(true);
    let mut options = explicit_list(notes);
    let mut question = say(
        zh,
        "有没有漏掉一个你能接受的办法？",
        "Is there another option you could live with?",
    );
    if options.is_empty() {
        let times = schedule(&text, zh);
        let places = labels(&text, PLACES, zh);
        let foods = labels(&text, FOODS, zh);
        if foods.len() >= 2 {
            options = foods;
            question = say(
                zh,
                "有没有必须避开的食物？",
                "Is there any food you need to avoid?",
            );
        } else if times.len() >= 2 {
            options = times;
            question = say(
                zh,
                "这几个时间够具体吗？",
                "Are these times specific enough?",
            );
        } else if places.len() >= 2 {
            options = places;
            question = say(
                zh,
                "除了这几个地点，还有哪儿方便？",
                "Is there another place that would be easy to get to?",
            );
        } else if any(&text, CHORES) {
            options = vec![
                say(
                    zh,
                    "每人固定负责一类家务",
                    "Each person takes a fixed type of chore",
                )
                .into(),
                say(
                    zh,
                    "分成几组家务，每周交换一次",
                    "Swap chore lists each week",
                )
                .into(),
                say(
                    zh,
                    "晚饭后一起做 15 分钟家务",
                    "Do chores together for 15 minutes after dinner",
                )
                .into(),
            ];
            question = say(
                zh,
                "有没有一件家务，你完全做不了？",
                "Is there one chore you absolutely cannot do?",
            );
        } else if any(&text, QUIET) {
            options = vec![
                say(zh, "晚上 10 点后保持安静", "Keep quiet after 10 pm").into(),
                say(zh, "在公共区域用耳机", "Use headphones in shared spaces").into(),
                say(
                    zh,
                    "把有声音的活动移到另一个房间",
                    "Move noisy activities to a separate room",
                )
                .into(),
            ];
            question = say(
                zh,
                "最需要安静的是哪段时间？",
                "When is quiet most important?",
            );
        } else if !foods.is_empty() {
            options = foods;
        } else if any(&text, MEALS) {
            options = vec![
                say(
                    zh,
                    "一人做饭，另一人收拾餐具",
                    "One cooks and another cleans up",
                )
                .into(),
                say(
                    zh,
                    "各自点餐，坐在一起吃",
                    "Order separately and eat together",
                )
                .into(),
            ];
            question = say(
                zh,
                "最麻烦的是选吃的，还是准备饭菜？",
                "Is choosing or preparing the meal harder?",
            );
        } else {
            options = times.into_iter().chain(places).take(1).collect();
        }
    }
    if options.len() > 6 {
        options.clear();
        question = say(
            zh,
            "能先挑出两三个最方便的选项吗？",
            "Which two or three options would be easiest?",
        );
    } else if options.len() == 1 {
        let first = normalize(&options[0]);
        question = if let Some(slot) = time::exact(&first) {
            if slot.is_day() {
                say(
                    zh,
                    "还有哪天方便？说个星期几就行。",
                    "What other day might work? A weekday is enough.",
                )
            } else {
                say(
                    zh,
                    "还有哪个时段可以试试？",
                    "What other time of day might work?",
                )
            }
        } else if !labels(&first, FOODS, zh).is_empty() {
            say(
                zh,
                "另一个人还想吃点什么？",
                "What else would someone like to eat?",
            )
        } else {
            say(
                zh,
                "再想一个可能的办法，几个字就好。",
                "What else could you try? Just a few words will do.",
            )
        };
    } else if options.is_empty() {
        question = if any(&text, MEETINGS) {
            say(
                zh,
                "哪一天或哪个时段对你比较方便？",
                "What day or time would be easiest for you?",
            )
        } else {
            say(
                zh,
                "最近哪件小事让你觉得不方便？几个字就行。",
                "What was one small thing that felt difficult recently? A few words are enough.",
            )
        };
    }
    Model {
        options,
        one_time,
        question: question.into(),
        mode: "local".into(),
    }
}

/// A short reply can complete a previous option list. Added alternatives are
/// questions for the group and never evidence for an individual rating.
fn refine(draft: &mut Model, notes: &[String], zh: bool, prior: &Value) {
    let text = normalize(&notes.join("\n"));
    if frequency(&text).is_none()
        && let Some(once) = prior["one_time"].as_bool()
    {
        draft.one_time = once;
    }
    let mut old = Vec::new();
    for option in prior["options"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
    {
        add(&mut old, option);
    }
    let question = prior["question"].as_str().unwrap_or("");
    if draft.options.is_empty() && old.is_empty() {
        let topic = say(
            zh,
            "先点一个最接近的话题，或说说上次为了什么没商量好？",
            "Tap the closest topic, or tell us what you last disagreed about.",
        );
        if draft.question == question {
            draft.question = if any(&text, "开会|会议|时间|约见|meeting|meet|schedule|time")
            {
                say(
                    zh,
                    "只想一个时段就好，上午、下午还是晚上？",
                    "Which time of day is easiest, morning, afternoon or evening?",
                )
            } else {
                topic
            }
            .into();
        } else if question == topic {
            draft.question = say(
                zh,
                "上次发生这件事时，你最想少做哪一步？",
                "Which part of that situation would you most like to skip?",
            )
            .into();
        }
        return;
    }
    if draft.options.is_empty() && !old.is_empty() {
        draft.options.clone_from(&old);
    }
    let failed = prior["met_requirements"] == false;
    if old.is_empty() || (draft.options.len() > 1 && (!failed || old != draft.options)) {
        return;
    }
    let first = normalize(&draft.options[0]);
    let schedule = time::exact(&first);
    if draft.options.len() == 1 && old != draft.options {
        // Preserve the first answer to “What other time?” even when the UI
        // sends a short reply without the original note.
        let mut choices = vec![];
        for option in &old {
            let label = normalize(option);
            let compatible = if let (Some(a), Some(b)) = (schedule.as_ref(), time::exact(&label)) {
                !a.covers(&b) && !b.covers(a)
            } else {
                [FOODS, PLACES].iter().any(|family| {
                    !labels(&first, family, zh).is_empty() && !labels(&label, family, zh).is_empty()
                })
            };
            if compatible && label != first && choices.len() < 5 {
                add(&mut choices, option);
            }
        }
        if !choices.is_empty() {
            add(&mut choices, &draft.options[0]);
            draft.options = choices;
            draft.question = say(
                zh,
                "这样比较合适吗？",
                "Do these options make sense together?",
            )
            .into();
        }
        return;
    }
    if old != draft.options {
        return;
    }
    let added = alternative(&first, zh, failed && any(&text, "开会|会议|meeting"));
    if add(&mut draft.options, &added) {
        draft.question = say(
            zh,
            "新增的做法能解决目前的困难吗？",
            "Could the added idea address the difficulty?",
        )
        .into();
    } else if draft.question == question {
        draft.question = say(
            zh,
            "能改动其中一个细节吗？也可以请对方提一个不同的办法。",
            "Could you change one detail, or ask someone to suggest another option?",
        )
        .into();
    }
}

// Offer a concrete next experiment after a failed vote. A suggestion is
// never part of the certified result and needs a fresh review from everyone.
pub fn next_option(options: &[String], zh: bool, notes: &[String]) -> Option<String> {
    if options.len() >= 6 {
        return None;
    }
    let meeting = any(&normalize(&notes.join("\n")), "开会|会议|meeting");
    options
        .iter()
        .map(|o| alternative(o, zh, meeting))
        .find(|idea| {
            valid(idea, 48)
                && !options
                    .iter()
                    .any(|s| s.to_lowercase() == idea.to_lowercase())
        })
}

// A quick draft has no subsequent review of individual constraints. Suggest
// changing how to meet, never an arbitrary adjacent day or a different food.
#[cfg(any(target_arch = "wasm32", test))]
pub(crate) fn compromise(options: &[String], zh: bool, notes: &[String]) -> Option<String> {
    let first = options.first()?;
    let text = normalize(&notes.join("\n"));
    if options.iter().all(|o| in_group(&normalize(o), FOODS))
        && !any(
            &text,
            "不能点餐|不能分开|不想分开|不能各自|不要各自|一起做饭|can't order|cannot order|cook together",
        )
    {
        return Some(alternative(first, zh, false));
    }
    if options.iter().all(|o| time::exact(&normalize(o)).is_some())
        && any(&text, "开会|会议|meeting|meetings")
        && !any(
            &text,
            "当面|线下|必须同时|不能异步|不能用文档|in person|face to face|must be live",
        )
    {
        return Some(alternative(first, zh, true));
    }
    None
}

fn alternative(first: &str, zh: bool, meeting: bool) -> String {
    let first = normalize(first);
    if let Some(slot) = time::exact(&first) {
        if meeting {
            say(
                zh,
                "改用共享文档，各自在方便时回复",
                "Reply in a shared document when free",
            )
            .into()
        } else {
            slot.alternative(zh)
        }
    } else if !labels(&first, FOODS, zh).is_empty() {
        say(
            zh,
            "各自点餐，坐在一起吃",
            "Order separately and eat together",
        )
        .into()
    } else if !labels(&first, PLACES, zh).is_empty() {
        say(zh, "找一个双方路程相近的地点", "Meet halfway").into()
    } else {
        String::new()
    }
}

fn attitude(text: &str) -> Option<i64> {
    if any(
        text,
        "不能|不可以|不行|没时间|没法|无法|没空|绝对不|不接受|否决|veto|can't|cannot|can not|never|neither|unavailable|not available|impossible|won't work|doesn't work|absolutely not",
    ) {
        Some(-1)
    } else if any(
        text,
        "不喜欢|不想|不希望|不愿意|不太|勉强|不方便|偶尔|dislike|avoid|hate|rather not|don't like|don't want|not ideal|reluctant|occasionally",
    ) {
        Some(10)
    } else if any(text, "不|没|not|don't|doesn't") {
        None
    } else if any(
        text,
        "我想|想吃|想去|更想|希望|喜欢|首选|最好|更方便|倾向|想要|love|like|want|hope|prefer|favorite|first choice",
    ) {
        Some(90)
    } else if (text.ends_with('行') && !any(text, "出行|旅行|银行|骑行|步行|进行|执行"))
        || any(
            text,
            "可以|也行|接受|能去|有空|愿意|都行|方便|能来|ok|okay|fine|can|available|works|acceptable",
        )
    {
        Some(50)
    } else {
        None
    }
}

fn minimum(clause: &str) -> Option<i64> {
    // Never treat “at least 6 hours” or “最少 3 天” as a score.
    let value = [
        "平均至少",
        "最低分",
        "底线",
        "最低平均分",
        "minimum average",
        "minimum score",
        "floor",
    ]
    .iter()
    .find_map(|marker| clause.split_once(marker).map(|(_, s)| s))?
    .trim_start_matches([' ', ':', '：', '=', '为', '是'])
    .trim_end_matches(['分', ' ']);
    value.parse::<i64>().ok().filter(|n| (0..=100).contains(n))
}

// A third-party statement can introduce a common option, but it is never
// evidence for the speaker's own acceptance or veto.
fn attributed(clause: &str) -> bool {
    any(
        clause,
        "他|她|对方|别人|朋友|室友|大家|你|he|she|they|you|says|said|partner|roommate|friend",
    ) || clause
        .split_once('说')
        .is_some_and(|(p, _)| !p.is_empty() && !p.contains('我'))
}

fn exclusive(clause: &str, accepted: bool) -> bool {
    if any(
        clause,
        "不|没|not|only if|only problem|only issue|只有这样|才行|才可以|才有空",
    ) {
        return false;
    }
    clause.ends_with(" only")
        || ["只能", "只接受", "只有", "only"].iter().any(|cue| {
            mentions(clause, cue)
                && clause.split_once(cue).is_some_and(|(before, after)| {
                    // “Only Friday is busy” does not mean “Friday only”.
                    time::find(before).is_empty()
                        && (if accepted {
                            !time::find(after).is_empty()
                        } else {
                            time::exact(after.trim().trim_end_matches("开会").trim_end()).is_some()
                        })
                })
        })
}

// Dictation can omit the pause in “周三不行只能周五” and “周三最好周五也可以”.
// Split the latter only if both halves independently express a preference.
fn spoken_clauses(clause: &str) -> impl Iterator<Item = &str> {
    let split = ["只能", "只接受", "只有"]
        .iter()
        .filter_map(|cue| clause.find(cue))
        .filter(|&i| attitude(&clause[..i]) == Some(-1))
        .min()
        .or_else(|| {
            let i = clause.match_indices('周').nth(1)?.0;
            let (before, after) = clause.split_at(i);
            (["最好", "不行", "有空", "没空", "方便", "可以", "也行"]
                .iter()
                .any(|s| before.trim_end().ends_with(s))
                && attitude(after).is_some()
                && !any(before, "可能|也许|不确定|不一定|说不清"))
            .then_some(i)
        })
        .unwrap_or(clause.len());
    let (a, b) = clause.split_at(split);
    [a, b].into_iter().filter(|s| !s.is_empty())
}

pub(crate) fn local_hints(note: &str, options: &[String], zh: bool) -> Hints {
    local_interpretation(note, options, zh).0
}

// The second vector records which scores came from a restriction such as
// “only Friday”. An explicit refusal takes priority over an inferred one.
pub(crate) fn local_interpretation(note: &str, options: &[String], zh: bool) -> (Hints, Vec<bool>) {
    let names: Vec<_> = options.iter().map(|s| normalize(s)).collect();
    let calendar: Vec<_> = names.iter().map(|s| time::exact(s)).collect();
    let mut signals = vec![vec![]; names.len()];
    let mut restrictions = vec![vec![]; names.len()];
    let mut floors = vec![];
    let note = normalize(note)
        .replace("但是", ",")
        .replace("不过", ",")
        .replace('但', ",")
        .replace(" but ", ",")
        .replace(" however ", ",");
    for sentence in note.split_inclusive(['。', '.', '\n', '；', ';', '!', '！', '?', '？']) {
        if sentence.ends_with(['?', '？'])
            || listed(sentence).is_some()
            || any(
                sentence,
                "如果|要是|假如|除非|前提|只要|取决于|if|unless|provided that|as long as|depends on",
            )
        {
            continue;
        }
        let sentence = sentence.trim_end_matches(['。', '.', '\n', '；', ';', '!', '！']);
        let mut previous: Option<usize> = None;
        let mut quoting = false;
        for clause in sentence.split([',', '，']).flat_map(spoken_clauses) {
            let clause = clause.trim();
            let prior = previous.take();
            if attributed(clause) {
                quoting = true;
            } else if any(clause, "我|i|me") {
                quoting = false;
            }
            if quoting
                || any(
                    clause,
                    "不一定|说不清|不确定|能不能|行不行|可不可以|是不是|不是不|并非不|说不准|可能|也许|想想|想知道|如果|要是|only if|maybe|not sure|not impossible|not unavailable|cannot decide|can't decide|can't tell|can't wait|might",
                )
            {
                continue;
            }
            if let Some(n) = minimum(clause) {
                floors.push(n);
                continue;
            }
            let value = attitude(clause);
            let slots = time::find(clause);
            let ids: Vec<usize> = names
                .iter()
                .enumerate()
                .filter(|(j, name)| {
                    if let Some(option) = &calendar[*j] {
                        slots
                            .iter()
                            .any(|s| s == option || (value == Some(-1) && s.covers(option)))
                    } else {
                        named(clause, name)
                    }
                })
                .map(|(j, _)| j)
                .collect();
            // "I can only eat sushi" excludes other foods, not locations
            // or a proposal to order separately. Keep the category bounded.
            if let [id] = ids.as_slice()
                && slots.is_empty()
                && let Some(group) = [FOODS, PLACES]
                    .into_iter()
                    .find(|group| in_group(&names[*id], group))
            {
                if let Some(before) = clause.strip_suffix(&names[*id])
                    && ["不吃", "不去", "don't eat", "do not eat"]
                        .iter()
                        .any(|cue| before.trim_end().ends_with(cue))
                {
                    signals[*id].push(-1);
                    continue;
                }
                if !any(clause, "不|没|not|don't")
                    && any(
                        clause,
                        "只能吃|只吃|只能去|只接受|can only eat|can only go to|only accept",
                    )
                {
                    for (i, name) in names.iter().enumerate() {
                        if in_group(name, group) {
                            restrictions[i].push(if i == *id { 50 } else { -1 });
                        }
                    }
                    continue;
                }
            }
            if !slots.is_empty()
                && matches!(value, None | Some(50))
                && exclusive(clause, value.is_some())
            {
                for (i, candidate) in calendar.iter().enumerate() {
                    if let Some(slot) = candidate {
                        if slots.contains(slot) {
                            restrictions[i].push(50);
                        } else if slots.iter().all(|s| s.disjoint(slot)) {
                            restrictions[i].push(-1);
                        }
                    }
                }
                continue;
            }
            if ids.is_empty() {
                // A hard refusal immediately following a single named slot,
                // e.g. “周三我要接孩子，绝对不能开会”.
                if slots.is_empty()
                    && let Some(j) = prior
                    && value == Some(-1)
                {
                    signals[j].push(-1);
                }
                continue;
            }
            if ids.len() == 1 || any(clause, "都|both|neither") {
                for &j in &ids {
                    if let Some(v) = value {
                        signals[j].push(v);
                    } else if ids.len() == 1 {
                        previous = Some(j);
                    }
                }
            }
        }
    }
    // Conflicting evidence requires a decision by the speaker, even if
    // another label can be inferred with confidence.
    let unique = |mut values: Vec<i64>| {
        values.dedup();
        if values.len() == 1 {
            values.pop()
        } else {
            None
        }
    };
    let (values, from_only): (Vec<_>, Vec<_>) = signals
        .into_iter()
        .zip(restrictions)
        .map(|(mut direct, inferred)| {
            let via_only = !inferred.is_empty() && !direct.contains(&-1);
            direct.extend(inferred);
            (unique(direct), via_only)
        })
        .unzip();
    let question = if let Some(i) = values.iter().position(Option::is_none) {
        if zh {
            format!("“{}”对你来说可以吗？", options[i])
        } else {
            format!("Could “{}” work for you?", options[i])
        }
    } else if values.contains(&Some(-1)) {
        say(
            zh,
            "标为“绝对不行”的选项，有没有理解错的地方？",
            "Did we mark any option as impossible by mistake?",
        )
        .into()
    } else {
        say(
            zh,
            "有没有哪种做法是你一次也不能接受的？",
            "Is there anything you could not accept even once?",
        )
        .into()
    };
    (
        Hints {
            values,
            floor: unique(floors),
            question,
            mode: "local".into(),
        },
        from_only,
    )
}

#[cfg(test)]
mod tests;
