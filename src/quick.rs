//! Stateless, shared ideas for a conversation. Counts describe text hints.
//! No event, report, or agreement is created.
use crate::{events, intake};
use serde::{Deserialize, Serialize};
use std::cmp::Reverse;

#[derive(Deserialize)]
pub(crate) struct Discussion {
    notes: Vec<String>,
    zh: bool,
}

#[derive(Serialize)]
pub(crate) struct Draft {
    suggestions: Vec<String>,
    question: &'static str,
    considered: usize,
    evidence: Vec<Evidence>,
    excluded: Vec<Exclusion>,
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

pub(crate) fn suggest(Discussion { notes, zh }: Discussion) -> events::Api<Draft> {
    if !(2..=6).contains(&notes.len())
        || notes
            .iter()
            .any(|s| s.trim().is_empty() || s.chars().count() > 1500)
    {
        return Err(events::bad(if zh {
            "请提供 2 至 6 人的想法，每人 1 至 1500 字。"
        } else {
            "Add a thought from each of 2 to 6 people, up to 1,500 characters each."
        }));
    }
    let options = intake::local_model(&notes, zh).options;
    let hints: Vec<_> = notes
        .iter()
        .map(|note| intake::local_hints(note, &options, zh))
        .collect();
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
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn draft(notes: &[&str], zh: bool) -> Draft {
        suggest(Discussion {
            notes: notes.iter().map(|s| s.to_string()).collect(),
            zh,
        })
        .unwrap()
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
            assert!(suggest(Discussion { notes, zh: true }).is_err());
        }
        assert_eq!(draft(&["周五"; 6], true).suggestions, ["周五"]);
    }
}
