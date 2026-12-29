//! Exhaustive finite search for a repeatable decision. Evidence concerns
//! the reported instance only. No private ballots or model calls are needed
//! outside this module to display the result.

use crate::Report;
use serde_json::{Value, json};
use std::cmp::Reverse;

const MAX_ROUNDS: usize = 7;
// lcm(1..=7). All averages in the search are exact integer multiples of 1/420.
const SCALE: i64 = 420;

struct Plan {
    rounds: Vec<usize>,
    margin: i64,
    total: i64,
}

impl Plan {
    fn rank(&self) -> (i64, i64, Reverse<usize>) {
        (self.margin, self.total, Reverse(self.rounds.len()))
    }
}

struct Trial {
    best: Plan,
    checked: usize,
    feasible: usize,
}

/// Enumerate nondecreasing lists of indices. Each multiset appears exactly
/// once. Keeping the first exact tie makes the final tiebreak deterministic.
fn search(allowed: &[usize], reports: &[Report], period: usize) -> Trial {
    let mut slots = vec![0; period];
    let mut checked = 0;
    let mut feasible = 0;
    let mut best = Plan {
        rounds: vec![],
        margin: i64::MIN,
        total: 0,
    };
    let weight = SCALE / period as i64;
    loop {
        let mut margin = i64::MAX;
        let mut total = 0;
        for person in reports {
            let score = slots
                .iter()
                .map(|&i| person.values[allowed[i]])
                .sum::<i64>()
                * weight;
            // Normalizing all margins by the same 100 points leaves their
            // ordering unchanged, so retain point units throughout.
            margin = margin.min(score - person.floor * SCALE);
            total += score;
        }
        checked += 1;
        feasible += usize::from(margin >= 0);
        if (margin, total) > (best.margin, best.total) {
            best = Plan {
                rounds: slots.iter().map(|&i| allowed[i]).collect(),
                margin,
                total,
            };
        }
        let Some(i) = slots.iter().rposition(|&x| x + 1 < allowed.len()) else {
            break;
        };
        let next = slots[i] + 1;
        slots[i..].fill(next);
    }
    Trial {
        best,
        checked,
        feasible,
    }
}

fn count_combinations(options: usize, period: usize) -> usize {
    // C(options + period - 1, period) by the stars-and-bars formula.
    (1..=period).fold(1, |n, k| n * (options + k - 1) / k)
}

fn points(scaled: i64) -> String {
    let whole = scaled / SCALE;
    let remainder = scaled % SCALE;
    if remainder == 0 {
        return if whole == 1 {
            "1 point".into()
        } else {
            format!("{whole} points")
        };
    }
    let (mut divisor, mut b) = (SCALE, remainder);
    while b != 0 {
        (divisor, b) = (b, divisor % b);
    }
    let fraction = format!("{}/{}", remainder / divisor, SCALE / divisor);
    if whole == 0 {
        format!("{fraction} of a point")
    } else {
        format!("{whole} {fraction} points")
    }
}

fn describe(margin: i64) -> String {
    if margin < 0 {
        format!(
            "Even the best result leaves a shortfall of {}.",
            points(-margin)
        )
    } else if margin == 0 {
        "At least one person just meets their minimum in the best result.".into()
    } else {
        format!(
            "Everyone clears their minimum by at least {} in the best result.",
            points(margin)
        )
    }
}

pub fn solve(options: &[String], reports: &[Report], one_time: bool) -> Value {
    let method = if one_time {
        "Maximin margin over single proposals"
    } else {
        "Maximin search over repeated choices"
    };
    if !(2..=10).contains(&options.len())
        || !(2..=6).contains(&reports.len())
        || reports.iter().any(|r| {
            r.values.len() != options.len()
                || !(0..=100).contains(&r.floor)
                || r.values.iter().any(|v| !(-1..=100).contains(v))
        })
    {
        return json!({
            "title": "Check the ratings", "feasible": false, "method": method,
            "summary": "Use 2–10 options and 2–6 participants. Each person needs a minimum and a score for every option.",
            "checks": [{"label": "Valid ratings", "passed": false, "detail": "Use whole numbers from 0 to 100, or −1 to veto an option."}],
            "allocations": [], "limits": [], "experiments": [], "sources": [],
            "proof": "The search could not run on these inputs."
        });
    }
    let allowed: Vec<_> = (0..options.len())
        .filter(|&i| reports.iter().all(|r| r.values[i] >= 0))
        .collect();
    if allowed.is_empty() {
        return json!({
            "title": "Every option has a veto", "feasible": false, "method": method,
            "eligible": 0, "checked": 0,
            "summary": "Add an option nobody vetoes. Lowering minimum scores alone cannot help.",
            "allocations": [], "sources": [],
            "checks": [{"label": "An option clears all vetoes", "passed": false, "detail": "No option remains for even one round."}],
            "experiments": [{"label": "Veto check", "detail": format!("All {} options were ruled out.", options.len())}],
            "limits": ["This conclusion covers only the listed options and submitted vetoes."],
            "proof": "Each option has at least one veto. Every nonempty schedule must include an option, so every schedule violates a veto."
        });
    }

    // Prefer a one-time choice when it works. Otherwise compare *all* lengths,
    // including the best single option as a possible negotiation reference.
    let mut trials = vec![search(&allowed, reports, 1)];
    let single = trials[0].feasible > 0;
    if !single && !one_time {
        trials.extend((2..=MAX_ROUNDS).map(|k| search(&allowed, reports, k)));
    }
    let best = trials
        .iter()
        .map(|t| &t.best)
        .max_by_key(|p| p.rank())
        .unwrap();
    let feasible = best.margin >= 0;
    let rounds = best.rounds.len();
    let items: Vec<_> = best.rounds.iter().map(|&i| &options[i]).collect();
    let checked: usize = trials.iter().map(|t| t.checked).sum();
    let expected: usize = (1..=trials.len())
        .map(|k| count_combinations(allowed.len(), k))
        .sum();
    let experiments: Vec<_> = trials.iter().enumerate().map(|(i, trial)| {
        let label = if i == 0 { "Single choice".into() } else { format!("{} rounds", i + 1) };
        json!({
            "label": label,
            "detail": format!("{} of {} combinations met every minimum. {}", trial.feasible, trial.checked, describe(trial.best.margin))
        })
    }).collect();

    let (title, summary) = if single {
        (
            "A single choice works for everyone".to_string(),
            format!(
                "Choosing “{}” meets every minimum and respects all vetoes.",
                items[0]
            ),
        )
    } else if one_time {
        (
            "No single proposal works".to_owned(),
            format!(
                "The closest option still misses at least one minimum by {}. Use it for discussion only. No minimum has changed.",
                points(-best.margin)
            ),
        )
    } else if feasible {
        (format!("A {rounds}-round rotation works"),
         "No single option works for everyone. Over this full rotation, each person reaches their minimum average.".to_string())
    } else {
        let gap = -best.margin;
        let rounding = if gap % SCALE == 0 {
            String::new()
        } else {
            format!(
                " With whole-number minimums, the smallest adjustment that works is {}.",
                points(((gap + SCALE - 1) / SCALE) * SCALE)
            )
        };
        (
            format!("No agreement within {MAX_ROUNDS} rounds"),
            format!(
                "For discussion only. This schedule would require lowering individual minimums by up to {}.{} No minimum has been changed.",
                points(gap),
                rounding
            ),
        )
    };

    let scope = if one_time {
        format!(
            "We checked all {checked} proposals left after vetoes. This event permits a single choice only."
        )
    } else if single {
        "A single option works, so the rule stops after comparing all eligible single options."
            .to_string()
    } else {
        format!(
            "No single option works. Each rotation is a list of counts adding up to its length. We checked all {checked} such lists for 1 to {MAX_ROUNDS} rounds."
        )
    };
    let conclusion = if feasible {
        "The lowest margin is nonnegative, so everyone meets their minimum.".to_string()
    } else {
        format!(
            "The best plan still leaves someone short by {}. Allowing a smaller adjustment would leave at least one minimum unmet in every plan we tested.",
            points(-best.margin)
        )
    };
    let proof = format!(
        "{scope} Each person's margin is their average score minus their minimum. We maximize the lowest margin, then the sum of average scores, then prefer fewer rounds. All comparisons use exact fractions. {conclusion}"
    );
    let mut limits = vec![
        "Only submitted options and ratings are covered. Truthful reporting is not guaranteed.",
        "Adding scores assumes comparable scales. Exact ties favor earlier options in the original list.",
    ];
    if !single && !one_time {
        limits.push("The search covers up to seven equally weighted rounds. An individual round may fall below a minimum, but every veto applies in every round.");
    }
    json!({
        "title": title, "summary": summary, "feasible": feasible, "method": method,
        "surplus": (best.margin * rounds as i64 / SCALE).to_string(),
        "checked": checked, "eligible": allowed.len(),
        "allocations": [{
            "name": if feasible { "Shared decision" } else { "For discussion only" },
            "items": items,
            "detail": if rounds == 1 { "One round.".to_string() } else { format!("One item per round for {rounds} rounds. The order can change if the counts stay the same.") }
        }],
        "checks": [
            {"label": "Vetoes respected", "passed": best.rounds.iter().all(|i| allowed.contains(i)),
             "detail": format!("{} of {} options remained after checking vetoes.", allowed.len(), options.len())},
            {"label": "All minimums met", "passed": feasible, "detail": describe(best.margin)},
            {"label": "Search complete", "passed": checked == expected,
             "detail": format!("Checked {checked} of {expected} combinations under this rule.")}
        ],
        "proof": proof, "limits": limits, "experiments": experiments, "sources": []
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn report(values: &[i64], floor: i64) -> Report {
        Report {
            name: "Private name".into(),
            values: values.to_vec(),
            floor,
        }
    }

    fn run(reports: &[Report]) -> Value {
        let options = (0..reports[0].values.len())
            .map(|i| i.to_string())
            .collect::<Vec<_>>();
        let output = solve(&options, reports, false);
        assert!(!output.to_string().contains("Private name"));
        output
    }

    #[test]
    fn one_feasible_choice_takes_priority_over_a_better_rotation() {
        let out = run(&[report(&[100, 0, 40], 40), report(&[0, 100, 40], 40)]);
        assert_eq!(out["feasible"], true);
        assert_eq!(out["allocations"][0]["items"], json!(["2"]));
        assert_eq!(out["experiments"].as_array().unwrap().len(), 1);
    }

    #[test]
    fn rank_by_lowest_margin_then_sum_then_input_order() {
        let out = run(&[report(&[50, 51, 51, 51], 50), report(&[90, 51, 52, 52], 50)]);
        assert_eq!(out["allocations"][0]["items"], json!(["2"]));
    }

    #[test]
    fn vetoes_survive_rotation_and_equal_scores_favor_short_cycles() {
        let out = run(&[report(&[100, -1, 0], 50), report(&[0, 100, 100], 50)]);
        assert_eq!(out["allocations"][0]["items"], json!(["0", "2"]));
        assert_eq!(out["experiments"].as_array().unwrap().len(), 7);
        assert!(
            out["checks"]
                .as_array()
                .unwrap()
                .iter()
                .all(|c| c["passed"] == true)
        );
    }

    #[test]
    fn seven_rounds_can_be_necessary_to_meet_personal_minimums() {
        let out = run(&[report(&[70, 0], 10), report(&[0, 70], 60)]);
        assert_eq!(out["feasible"], true);
        assert_eq!(
            out["allocations"][0]["items"],
            json!(["0", "1", "1", "1", "1", "1", "1"])
        );
    }

    #[test]
    fn eight_round_solution_is_never_claimed_as_feasible() {
        let out = run(&[report(&[80, 0], 10), report(&[0, 80], 70)]);
        assert_eq!(out["feasible"], false);
        assert_eq!(out["checks"][1]["passed"], false);
        assert_eq!(out["allocations"][0]["name"], "For discussion only");
        let summary = out["summary"].as_str().unwrap();
        assert!(summary.contains("1 3/7 points"));
        assert!(summary.contains("2 points"));
    }

    #[test]
    fn never_relax_vetoes_even_if_no_candidate_survives() {
        let out = run(&[report(&[100, -1], 0), report(&[-1, 100], 0)]);
        assert_eq!(out["feasible"], false);
        assert_eq!(out["eligible"], 0);
        assert_eq!(out["checked"], 0);
        assert_eq!(out["allocations"], json!([]));
    }

    #[test]
    fn malformed_scores_are_rejected_before_enumerating() {
        for bad in [report(&[1], 0), report(&[-2, 1], 0), report(&[0, 0], 101)] {
            let out = run(&[report(&[1, 2], 0), bad]);
            assert_eq!(out["feasible"], false);
            assert_eq!(out["experiments"], json!([]));
        }
    }

    #[test]
    fn full_size_search_checks_every_count_vector() {
        let reports = (0..6).map(|_| report(&[0; 10], 100)).collect::<Vec<_>>();
        let out = run(&reports);
        assert_eq!(out["feasible"], false);
        assert_eq!(out["checks"][2]["passed"], true);
        assert!(
            out["checks"][2]["detail"]
                .as_str()
                .unwrap()
                .contains("19447")
        );
    }

    #[test]
    fn small_instances_match_independent_ordered_schedule_search() {
        let allowed = [0, 1, 2];
        for n in 0..5 {
            let people = [
                report(&[100, 0, 71], 20 + n * 11),
                report(&[20, 83, 12 + n * 7], 40),
                report(&[8 + 3 * n, 14, 90], 37),
            ];
            for k in 1..=MAX_ROUNDS {
                let trial = search(&allowed, &people, k);
                assert_eq!(trial.checked, count_combinations(allowed.len(), k));
                let mut optimum = (i64::MIN, 0);
                for mut code in 0..3usize.pow(k as u32) {
                    let mut totals = [0; 3];
                    for _ in 0..k {
                        for (person, sum) in people.iter().zip(&mut totals) {
                            *sum += person.values[code % 3];
                        }
                        code /= 3;
                    }
                    let lowest = people
                        .iter()
                        .zip(totals)
                        .map(|(p, sum)| sum - p.floor * k as i64)
                        .min()
                        .unwrap();
                    optimum = optimum.max((lowest, totals.iter().sum::<i64>()));
                }
                assert_eq!(trial.best.margin * k as i64, optimum.0 * SCALE);
                assert_eq!(trial.best.total * k as i64, optimum.1 * SCALE);
            }
        }
    }
}
