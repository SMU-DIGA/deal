//! Stateless, shared ideas for a conversation. Counts describe text hints.
//! No event, report, or agreement is created.
use crate::{events, framing, intake};
use serde::{Deserialize, Serialize};
use std::cmp::Reverse;

#[derive(Deserialize)]
pub(crate) struct Discussion {
    notes: Vec<String>,
    zh: bool,
    clarification: Option<String>,
}

#[derive(Serialize)]
pub(crate) struct Draft {
    suggestions: Vec<String>,
    question: &'static str,
    considered: usize,
    evidence: Vec<Evidence>,
    excluded: Vec<Exclusion>,
    model: Problem,
    #[serde(skip_serializing_if = "Option::is_none")]
    frame: Option<framing::Frame>,
}

#[derive(Serialize)]
struct Problem {
    topic: &'static str,
    options: Vec<String>,
    people: Vec<Statement>,
    one_time: Option<bool>,
}

// The original options, including those we ruled out, are partitioned for
// each person. Never project support onto a newly suggested compromise.
#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
struct Statement {
    only: Vec<String>,
    veto: Vec<String>,
    excluded_by_only: Vec<String>,
    prefer: Vec<String>,
    accept: Vec<String>,
    avoid: Vec<String>,
    unclear: Vec<String>,
}

fn statement(options: &[String], hints: &intake::Hints, from_only: &[bool]) -> Statement {
    let mut row = Statement::default();
    for ((option, value), only) in options.iter().zip(&hints.values).zip(from_only) {
        let group = match (value, only) {
            (Some(50), true) => &mut row.only,
            (Some(-1), true) => &mut row.excluded_by_only,
            (Some(-1), false) => &mut row.veto,
            (Some(10), _) => &mut row.avoid,
            (Some(50), false) => &mut row.accept,
            (Some(90), _) => &mut row.prefer,
            _ => &mut row.unclear,
        };
        group.push(option.clone());
    }
    row
}

#[derive(Serialize)]
#[serde(rename_all = "lowercase")]
enum Kind {
    Candidate,
    Compromise,
}

#[derive(Serialize)]
struct Evidence {
    option: String,
    kind: Kind,
    support: usize,
    unknown: usize,
    // A preference is a subset of support, never a second vote.
    preferred: usize,
}

#[derive(Serialize)]
struct Exclusion {
    option: String,
    veto: usize,
    reluctant: usize,
}

// If everyone independently names a short activity with the same explicit
// lead-in, use just those labels. Never reuse an entire note as an option.
fn named_activities(notes: &[String]) -> Option<Vec<String>> {
    let marker = [
        "我想去",
        "我想吃",
        "我想玩",
        "我想看",
        "I prefer ",
        "I want to ",
    ]
    .into_iter()
    .find(|marker| notes.first().is_some_and(|s| s.trim().starts_with(marker)))?;
    let mut options = vec![];
    for note in notes {
        let label = note
            .trim()
            .strip_prefix(marker)?
            .trim_end_matches(['。', '.', '!', '！'])
            .trim();
        let plain = if marker.is_ascii() {
            label.len() <= 20
                && label.split_whitespace().count() <= 2
                && label.chars().all(|c| c.is_ascii_alphabetic() || c == ' ')
                && !label.split_whitespace().any(|w| {
                    matches!(
                        w.to_ascii_lowercase().as_str(),
                        "if" | "not" | "or" | "but" | "and"
                    )
                })
        } else {
            label.chars().count() <= 8
                && label
                    .chars()
                    .all(|c| ('\u{4e00}'..='\u{9fff}').contains(&c))
                && !label.contains([
                    '但', '和', '或', '不', '没', '要', '等', '也', '再', '你', '我', '他', '她',
                    '的', '吗', '能',
                ])
        };
        if !plain || label.chars().count() < 2 {
            return None;
        }
        if !options
            .iter()
            .any(|o: &String| o.eq_ignore_ascii_case(label))
        {
            options.push(label.to_owned());
        }
    }
    Some(options)
}

pub(crate) fn suggest(
    Discussion {
        notes,
        zh,
        clarification,
    }: Discussion,
) -> events::Api<Draft> {
    if !(1..=6).contains(&notes.len())
        || notes
            .iter()
            .any(|s| s.trim().is_empty() || s.chars().count() > 1500)
    {
        return Err(events::bad(if zh {
            "请提供 1 至 6 段想法，每段 1 至 1500 字。"
        } else {
            "Add 1 to 6 notes, up to 1,500 characters each."
        }));
    }
    let supplied = clarification
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let options = if let Some(text) = supplied {
        intake::clarification_options(text).ok_or_else(|| {
            events::bad(if zh {
                "请说出 2 至 6 个不同选项，每项最多 48 字。比如“滑雪还是游泳”。"
            } else {
                "Name 2 to 6 distinct options of up to 48 characters each. Try “skiing or swimming”."
            })
        })?
    } else {
        let inferred = intake::local_model(&notes, zh).options;
        if inferred.is_empty() {
            named_activities(&notes).unwrap_or_default()
        } else {
            inferred
        }
    };
    let (topic, one_time) = intake::problem_context(&notes, &options, supplied.is_some());
    // A deadline mentioned in a disagreement is not an option to vote on.
    // Only explicit choices take precedence over the open discussion.
    if supplied.is_none()
        && intake::explicit_list(&notes).is_empty()
        && let Some(frame) = framing::extract(&notes, &options, topic)
    {
        return Ok(Draft {
            suggestions: vec![],
            question: "",
            considered: 0,
            evidence: vec![],
            excluded: vec![],
            model: Problem {
                topic: "open",
                options: vec![],
                people: notes.iter().map(|_| Statement::default()).collect(),
                one_time,
            },
            frame: Some(frame),
        });
    }
    if notes.len() == 1 {
        return Err(events::bad(if zh {
            "再说说另一方的难处，或补上第二个人的想法。"
        } else {
            "Tell us what the other side is concerned about, or add a second person's thoughts."
        }));
    }
    let (hints, people): (Vec<_>, Vec<_>) = notes
        .iter()
        .map(|note| {
            let (hints, from_only) = intake::local_interpretation(note, &options, zh);
            let person = statement(&options, &hints, &from_only);
            (hints, person)
        })
        .unzip();
    let mut evidence = Vec::new();
    let mut excluded = Vec::new();
    let mut supported = 0;
    let mut common = false;
    for (i, option) in options.iter().enumerate() {
        let known: Vec<_> = hints.iter().filter_map(|h| h.values[i]).collect();
        // Without individual review, don't assume a reluctant answer
        // ("I don't like it", "不方便") means someone would agree.
        let veto = known.iter().filter(|&&v| v < 0).count();
        let reluctant = known.iter().filter(|&&v| (0..50).contains(&v)).count();
        if veto + reluctant > 0 {
            excluded.push(Exclusion {
                option: option.clone(),
                veto,
                reluctant,
            });
            continue;
        }
        // Prefer explicit common ground over enthusiasm from just one person.
        // Missing hints stay unknown.
        let willing = known.len();
        let preferred = known.iter().filter(|&&v| v == 90).count();
        // A bare answer like “寿司” can suggest a topic for compromise
        // without being counted as a positive preference.
        let named = notes.iter().any(|s| {
            s.trim()
                .trim_end_matches(['。', '.', '！', '!'])
                .eq_ignore_ascii_case(option)
        });
        supported += usize::from(willing > 0 || named);
        common |= willing == notes.len();
        evidence.push(Evidence {
            option: option.clone(),
            kind: Kind::Candidate,
            support: willing,
            unknown: notes.len() - willing,
            preferred,
        });
    }
    evidence.sort_by_key(|item| Reverse((item.support, item.preferred)));
    if options.len() > 1
        && (evidence.is_empty() || supported > 1)
        && !common
        && let Some(idea) = intake::compromise(&options, zh, &notes)
        && !options.contains(&idea)
    {
        // Nobody was assessed on this new idea. Never transfer support for
        // the original options to a generated compromise.
        evidence.insert(
            0,
            Evidence {
                option: idea,
                kind: Kind::Compromise,
                support: 0,
                unknown: notes.len(),
                preferred: 0,
            },
        );
    }
    evidence.truncate(3);
    let suggestions = evidence.iter().map(|item| item.option.clone()).collect();
    let question = if !evidence.is_empty() {
        ""
    } else if zh {
        "你们想一起试试哪个具体办法？"
    } else {
        "What specific plan would you like to try together?"
    };
    Ok(Draft {
        suggestions,
        question,
        considered: options.len(),
        evidence,
        excluded,
        frame: None,
        model: Problem {
            topic,
            options,
            people,
            one_time,
        },
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn draft(notes: &[&str], zh: bool) -> Draft {
        suggest(Discussion {
            notes: notes.iter().map(|s| s.to_string()).collect(),
            zh,
            clarification: None,
        })
        .unwrap()
    }

    #[test]
    fn two_observations_need_no_known_vocabulary_or_options() {
        for notes in [
            vec!["总部催得急，仓库还没到货"],
            vec!["总部催得急", "仓库还没到货"],
        ] {
            let d = draft(&notes, true);
            let frame = serde_json::to_value(d.frame).unwrap();
            assert_eq!(frame["points"][0]["kind"], "statement");
            assert_eq!(frame["points"][1]["kind"], "statement");
            assert!(d.model.options.is_empty() && d.evidence.is_empty());
        }
    }

    #[test]
    fn a_single_account_can_describe_a_tradeoff_without_casting_votes() {
        let d = draft(&["团队想赶紧发布产品，工程师担心质量和返工"], true);
        let spoken = draft(&["团队想赶紧发布产品工程师担心质量和返工"], true);
        assert_eq!(
            serde_json::to_value(&d.frame).unwrap(),
            serde_json::to_value(&spoken.frame).unwrap()
        );
        assert_eq!(d.model.topic, "open");
        assert_eq!(d.considered, 0);
        assert!(d.model.options.is_empty() && d.suggestions.is_empty());
        assert!(d.evidence.is_empty() && d.excluded.is_empty() && d.question.is_empty());
        assert_eq!(d.model.people.len(), 1);
        assert!(d.model.people[0].veto.is_empty());
        assert_eq!(
            serde_json::to_value(d.frame).unwrap(),
            serde_json::json!({"points":[
                {"person":0,"kind":"goal","text":"团队想赶紧发布产品"},
                {"person":0,"kind":"concern","text":"工程师担心质量和返工"},
            ],"urgent":true})
        );
    }

    #[test]
    fn open_points_keep_speaker_order_and_do_not_turn_deadlines_into_options() {
        let d = draft(
            &[
                "I’m worried we can't finish on time.",
                "The team wants to ship by Friday.",
                "We must not skip testing.",
                "If the tests fail, we must wait.",
                "Can't decide yet.",
                "We have to stay below $2,500.50.",
            ],
            false,
        );
        assert_eq!(d.model.people.len(), 6);
        assert!(d.suggestions.is_empty());
        assert_eq!(
            serde_json::to_value(d.frame).unwrap()["points"],
            serde_json::json!([
                {"person":0,"kind":"concern","text":"I’m worried we can't finish on time"},
                {"person":1,"kind":"goal","text":"The team wants to ship by Friday"},
                {"person":2,"kind":"constraint","text":"We must not skip testing"},
                {"person":3,"kind":"condition","text":"If the tests fail, we must wait"},
                {"person":4,"kind":"statement","text":"Can't decide yet"},
                {"person":5,"kind":"constraint","text":"We have to stay below $2,500.50"},
            ])
        );
        for (note, concern, limit) in [
            (
                "我想周六请朋友来家里，室友怕吵醒孩子，晚上八点后不能在家聚会",
                "室友怕吵醒孩子",
                "晚上八点后不能在家聚会",
            ),
            (
                "我想转行但是家人担心收入，不能动用应急金",
                "家人担心收入",
                "不能动用应急金",
            ),
            (
                "I want to move but she fears losing touch. We must keep the car.",
                "she fears losing touch",
                "We must keep the car",
            ),
        ] {
            let d = draft(&[note], true);
            let frame = serde_json::to_value(d.frame).unwrap();
            let p = &frame["points"];
            assert_eq!(p[0]["kind"], "goal");
            assert_eq!(p[1]["kind"], "concern");
            assert_eq!(p[1]["text"], concern);
            assert_eq!(p[2]["kind"], "constraint");
            assert_eq!(p[2]["text"], limit);
        }
    }

    #[test]
    fn negations_and_questions_do_not_create_positive_claims_or_urgency() {
        for (note, concern) in [
            ("团队不急着发布，工程师不担心质量，只担心返工", "只担心返工"),
            (
                "我不想赶紧搬家，你怕搬家吗？我在意的是通勤",
                "我在意的是通勤",
            ),
            (
                "We don't want to move quickly. I'm not worried about cost. I fear isolation.",
                "I fear isolation",
            ),
        ] {
            let frame = serde_json::to_value(draft(&[note], false).frame).unwrap();
            assert_eq!(frame["urgent"], false);
            assert_eq!(frame["points"][0]["kind"], "statement");
            assert_eq!(frame["points"][1]["kind"], "statement");
            assert_eq!(frame["points"][2]["kind"], "concern");
            assert_eq!(frame["points"][2]["text"], concern);
        }
    }

    #[test]
    fn different_goals_can_be_discussed_before_options_are_named() {
        for notes in [
            vec!["我想把空房改成书房，家人希望保留客房"],
            vec![
                "I hope to stay closer to family",
                "We want to live near work",
            ],
        ] {
            let d = draft(&notes, true);
            assert_eq!(d.model.topic, "open");
            assert!(d.suggestions.is_empty());
            let f = serde_json::to_value(d.frame).unwrap();
            assert_eq!(f["points"][0]["kind"], "goal");
            assert_eq!(f["points"][1]["kind"], "goal");
        }
        let d = draft(&["我想换工作", "家人主要是担心收入"], true);
        let f = serde_json::to_value(d.frame).unwrap();
        assert_eq!(f["points"][1]["kind"], "concern");
        assert!(draft(&["我想搬家", "我想搬家"], true).frame.is_none());
    }

    #[test]
    fn explicit_choices_and_existing_simple_discussions_stay_on_the_choice_path() {
        for notes in [
            ["选项：周三、周五。我想周三", "担心周五下雨"],
            ["今天我更想滑雪", "要我选的话我喜欢游泳"],
            ["总预算不超过 600 元。", "总预算至少 400 元。"],
            ["我不喜欢吃火锅", "我想吃火锅"],
            ["我不能吃火锅", "我想吃火锅"],
        ] {
            assert!(draft(&notes, true).frame.is_none());
        }
        let d = suggest(Discussion {
            notes: vec!["我想周五上线".into(), "担心质量".into()],
            zh: true,
            clarification: Some("试用还是延期".into()),
        })
        .unwrap();
        assert!(d.frame.is_none());
        assert_eq!(d.model.options, ["试用", "延期"]);
        let d = draft(&["我希望周五上线", "不能跳过验收"], true);
        assert!(d.frame.is_some() && d.model.options.is_empty());
    }

    #[test]
    fn only_and_direct_veto_are_distinct_from_preference_and_unresolved_notes() {
        let p = draft(
            &[
                "我只能周五。",
                "周三开会最好，周五也可以。",
                "如果能早点结束，我周五可以。",
                "周三没空，周五不太方便。",
            ],
            true,
        )
        .model;
        assert_eq!(p.topic, "time");
        assert_eq!(p.options, ["周三", "周五"]);
        assert_eq!(p.people[0].only, ["周五"]);
        assert_eq!(p.people[0].excluded_by_only, ["周三"]);
        assert!(p.people[0].veto.is_empty());
        assert_eq!(p.people[1].prefer, ["周三"]);
        assert_eq!(p.people[1].accept, ["周五"]);
        assert_eq!(p.people[2].unclear, ["周三", "周五"]);
        assert_eq!(p.people[3].veto, ["周三"]);
        assert_eq!(p.people[3].avoid, ["周五"]);
        assert_eq!(p.one_time, None);
        let spoken = draft(&["我只能星期五", "星期三开会最好星期五也可以"], true);
        assert_eq!(spoken.suggestions, ["周五"]);
        assert_eq!(spoken.model.people[1].prefer, ["周三"]);
        assert_eq!(spoken.model.people[1].accept, ["周五"]);
        assert_eq!(spoken.evidence[0].support, 2);
    }

    #[test]
    fn topic_and_frequency_are_inferred_without_assuming_default_frequency() {
        for (a, b, topic, once) in [
            ("每周我想吃火锅", "我想吃寿司", "meal", Some(false)),
            ("这次只选一次，去公园", "我想去咖啡馆", "place", Some(true)),
            ("我想轮流洗碗", "我不轮流", "chores", None),
            ("我需要安静", "每周都要这样吗？", "quiet", None),
            ("怎么安排开会时间", "还不清楚", "time", None),
            ("选项：滑雪、游泳", "我想游泳", "choice", None),
            ("我想去滑雪", "我想去游泳", "choice", None),
            ("我想去滑雪", "我不确定", "unknown", None),
        ] {
            let model = draft(&[a, b], true).model;
            assert_eq!((model.topic, model.one_time), (topic, once));
        }
    }

    #[test]
    fn only_unambiguous_parallel_activity_requests_supply_options() {
        let d = draft(&["我想去滑雪", "我想去游泳。"], true);
        assert_eq!(d.model.options, ["滑雪", "游泳"]);
        assert_eq!(d.model.people[1].prefer, ["游泳"]);
        assert!(
            draft(&["我想去滑雪", "我想去游泳或者爬山"], true)
                .model
                .options
                .is_empty()
        );
        assert_eq!(
            draft(&["I prefer skiing.", "I prefer swimming."], false)
                .model
                .options,
            ["skiing", "swimming"]
        );
    }

    #[test]
    fn clarification_creates_candidates_only_and_reruns_the_original_notes() {
        for clarification in [
            "滑雪还是游泳？",
            "滑雪、游泳",
            "选项：滑雪、游泳。",
            "选项是滑雪或者游泳",
        ] {
            let req = serde_json::from_value(serde_json::json!({
                "notes":["我想去滑雪","我想去游泳","我不能游泳","还没想好"],
                "zh":true, "clarification":clarification
            }))
            .unwrap();
            let d = suggest(req).unwrap();
            assert_eq!(d.model.topic, "choice");
            assert_eq!(d.model.options, ["滑雪", "游泳"]);
            assert_eq!(d.model.people[0].prefer, ["滑雪"]);
            assert_eq!(d.model.people[1].prefer, ["游泳"]);
            assert_eq!(d.model.people[2].veto, ["游泳"]);
            assert_eq!(d.model.people[3].unclear, ["滑雪", "游泳"]);
            assert_eq!(d.suggestions, ["滑雪"]);
            assert_eq!(d.evidence[0].support, 1);
            assert_eq!(d.evidence[0].unknown, 3);
        }
        let req = serde_json::from_value(serde_json::json!({
            "notes":["I'm not sure", "I prefer swimming."],
            "zh":false, "clarification":"Skiing or swimming?"
        }))
        .unwrap();
        let d = suggest(req).unwrap();
        assert_eq!(d.suggestions, ["swimming", "Skiing"]);
        assert_eq!(d.evidence[0].support, 1);
        assert_eq!(d.evidence[1].support, 0);
    }

    #[test]
    fn malformed_clarifications_are_not_silently_truncated() {
        for list in [
            "A",
            "A, a",
            "A,,B",
            "A,B,C,D,E,F,G",
            &format!("A,{}", "字".repeat(49)),
        ] {
            let req = serde_json::from_value(serde_json::json!({
                "notes":["a","b"],"zh":true,"clarification":list
            }))
            .unwrap();
            assert!(suggest(req).is_err());
        }
    }

    #[test]
    fn vetoes_are_removed_and_only_the_draft_leaves_the_engine() {
        let d = draft(
            &[
                "周三我要接孩子，绝对不能开会，只能周五。",
                "周三开会最好，周五也可以。",
            ],
            true,
        );
        assert_eq!(
            serde_json::to_value(d).unwrap(),
            serde_json::json!({
                "suggestions": ["周五"], "question": "", "considered": 2,
                "evidence": [{
                    "option": "周五", "kind": "candidate",
                    "support": 2, "preferred": 0, "unknown": 0,
                }],
                "excluded": [{"option": "周三", "veto": 1, "reluctant": 0}],
                "model": {
                    "topic":"time", "options":["周三","周五"], "one_time":null,
                    "people":[
                        {"only":["周五"],"veto":["周三"],"excludedByOnly":[],"prefer":[],"accept":[],"avoid":[],"unclear":[]},
                        {"only":[],"veto":[],"excludedByOnly":[],"prefer":["周三"],"accept":["周五"],"avoid":[],"unclear":[]}
                    ]
                },
            })
        );
        assert_eq!(
            draft(
                &[
                    "I can only do Friday",
                    "I prefer Wednesday but Friday works"
                ],
                false
            )
            .suggestions,
            ["Friday"]
        );
    }

    #[test]
    fn evidence_counts_only_the_hints_extracted_for_that_option() {
        let d = draft(&["周三最好，周五也可以", "我只能周五", "说不清"], true);
        assert_eq!(d.considered, 2);
        assert_eq!(d.suggestions, ["周五"]);
        let item = &d.evidence[0];
        assert_eq!(item.option, "周五");
        assert_eq!((item.support, item.preferred, item.unknown), (2, 0, 1));
        let rejected = &d.excluded[0];
        assert_eq!(rejected.option, "周三");
        assert_eq!((rejected.veto, rejected.reluctant), (1, 0));

        let d = draft(&["我不吃火锅", "我不太喜欢火锅", "我想吃火锅"], true);
        assert!(d.evidence.is_empty());
        assert_eq!(d.considered, 1);
        let rejected = &d.excluded[0];
        assert_eq!(rejected.option, "火锅");
        assert_eq!((rejected.veto, rejected.reluctant), (1, 1));

        let d = draft(&["说不清", "我也不知道"], true);
        assert_eq!(d.considered, 0);
        assert!(d.evidence.is_empty() && d.excluded.is_empty());
    }

    #[test]
    fn ranking_and_display_limit_keep_evidence_attached_to_each_suggestion() {
        let d = draft(
            &["Options: Bus, Train, Taxi, Walk.", "I prefer Train."],
            false,
        );
        assert_eq!(d.considered, 4);
        assert_eq!(d.suggestions, ["Train", "Bus", "Taxi"]);
        assert_eq!(d.evidence.len(), 3);
        for (item, option) in d.evidence.iter().zip(&d.suggestions) {
            assert_eq!(&item.option, option);
            let count = usize::from(option == "Train");
            assert_eq!(item.support, count);
            assert_eq!(item.preferred, count);
            assert_eq!(item.unknown, 2 - count);
        }
    }

    #[test]
    fn mutual_acceptability_beats_a_private_favorite() {
        let d = draft(&["我想吃火锅，寿司也行", "寿司可以", "我喜欢寿司"], true);
        assert_eq!(d.suggestions, ["寿司", "火锅"]);
        assert_eq!(
            draft(&["周五晚上可以", "我也喜欢周五晚上"], true).suggestions,
            ["周五晚上"]
        );
    }

    #[test]
    fn spoken_requirements_rule_out_conflicting_favorites() {
        let d = draft(&["我只能周五开会", "我更希望周三开会"], true);
        assert_eq!(d.suggestions, ["周五"]);
        let d = draft(&["我不吃火锅", "我想吃火锅，寿司也行"], true);
        assert_eq!(d.suggestions, ["寿司"]);
        let d = draft(&["我不太喜欢火锅", "我想吃火锅，寿司也行"], true);
        assert_eq!(d.suggestions, ["寿司"]);
        let d = draft(&["I can only eat sushi.", "I prefer pizza."], false);
        assert_eq!(d.suggestions, ["Sushi"]);
        let d = draft(&["周三不行只能周五", "周三最好"], true);
        assert_eq!(d.suggestions, ["周五"]);
    }

    #[test]
    fn conflicting_requirements_can_change_the_plan() {
        let d = draft(&["我只能吃火锅", "我只能吃寿司"], true);
        assert_eq!(d.suggestions, ["各自点餐，坐在一起吃"]);
        assert_eq!(d.considered, 2);
        assert_eq!(d.excluded.len(), 2);
        assert_eq!(
            serde_json::to_value(d.evidence).unwrap(),
            serde_json::json!([{
                "option": "各自点餐，坐在一起吃", "kind": "compromise",
                "support": 0, "preferred": 0, "unknown": 2,
            }])
        );
        let d = draft(&["I want sushi", "I prefer pizza"], false);
        assert_eq!(d.suggestions[0], "Order separately and eat together");
        for notes in [
            ["我喜欢火锅，不喜欢寿司", "我喜欢寿司，不喜欢火锅"],
            ["火锅", "寿司"],
        ] {
            assert_eq!(draft(&notes, true).suggestions[0], "各自点餐，坐在一起吃");
        }
        let d = draft(&["我只能周三", "我只能周五。要开会"], true);
        assert_eq!(d.suggestions, ["改用共享文档，各自在方便时回复"]);
    }

    #[test]
    fn no_guess_when_the_topic_is_unknown_or_every_option_is_excluded() {
        for notes in [
            ["说不清", "我也不知道"],
            ["我只能周三", "我只能周五。必须线下开会"],
            ["我不能吃火锅", "我喜欢火锅"],
            ["我不喜欢吃火锅", "我想吃火锅"],
        ] {
            let d = draft(&notes, true);
            assert!(d.suggestions.is_empty());
            assert!(!d.question.is_empty());
        }
    }

    #[test]
    fn checks_number_and_length_of_statements() {
        for notes in [
            vec!["a".into()],
            vec!["a".into(); 7],
            vec!["a".into(), "  ".into()],
            vec!["a".into(), "字".repeat(1501)],
        ] {
            assert!(
                suggest(Discussion {
                    notes,
                    zh: true,
                    clarification: None
                })
                .is_err()
            );
        }
        assert_eq!(draft(&["周五"; 6], true).suggestions, ["周五"]);
    }
}
