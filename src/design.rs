//! Local, one-shot mechanism comparison. Nothing here changes the event result.
use crate::Report;
use serde_json::{Value, json};

const RULES: [&str; 3] = [
    "Highest total",
    "Highest minimum margin",
    "Highest product of shifted margins",
];

#[derive(Default)]
struct Evidence {
    violations: [usize; 3],
    gains: [usize; 3],
    below_best: [usize; 3],
    choices: usize,
    comparisons: usize,
    contested: bool,
}

// Vetoes are -1, floors are nonnegative. The product fits easily in i64
// since the server accepts at most six people and each factor is at most 101.
fn choose(rows: &[Vec<i64>], floors: &[i64], evidence: &mut Evidence) -> Option<[usize; 3]> {
    let mut candidates = Vec::new();
    for option in 0..rows[0].len() {
        let margins = rows
            .iter()
            .zip(floors)
            .map(|(row, floor)| row[option] - floor);
        let min = margins.clone().min().unwrap();
        if min < 0 {
            continue;
        }
        let total = rows.iter().map(|r| r[option]).sum::<i64>();
        let product = margins.map(|m| m + 1).product::<i64>();
        candidates.push((option, [total, min, product]));
    }
    let meets_all = |j: usize| {
        rows.iter()
            .zip(floors)
            .all(|(r, &f)| r[j] >= 0 && r[j] >= f)
    };
    if candidates.is_empty() {
        if (0..rows[0].len()).any(meets_all) {
            for v in &mut evidence.violations {
                *v += 1;
            }
        }
        return None;
    }
    evidence.contested |= candidates.len() > 1;
    evidence.choices += 1;
    let best_min = candidates
        .iter()
        .map(|(_, scores)| scores[1])
        .max()
        .unwrap();
    Some(std::array::from_fn(|rule| {
        // First listed wins exact ties. Maximizing total as a second key
        // ensures that a Pareto improvement can never lose a tie.
        let &(selected, scores) = candidates
            .iter()
            .min_by_key(|(_, scores)| (-scores[rule], -scores[0]))
            .unwrap();
        let dominated = (0..rows[0].len()).any(|other| {
            rows.iter().all(|r| r[other] >= r[selected])
                && rows.iter().any(|r| r[other] > r[selected])
        });
        evidence.violations[rule] += usize::from(!meets_all(selected) || dominated);
        evidence.below_best[rule] += usize::from(scores[1] < best_min);
        selected
    }))
}

fn test_profiles(reports: &[Report], m: usize) -> Evidence {
    let mut rows: Vec<_> = reports.iter().map(|r| r.values.clone()).collect();
    let floors: Vec<_> = reports.iter().map(|r| r.floor).collect();
    let mut evidence = Evidence::default();
    for person in 0..rows.len() {
        // Keep a fixed number of probes, even for vetoed or unchanged entries.
        // The public experiment size then depends only on n and m.
        let mut outcomes = Vec::new();
        for probe in 0..=2 * m {
            let j = probe / 2;
            if j < m && rows[person][j] >= 0 {
                rows[person][j] = 100 * (probe % 2) as i64;
            }
            if let Some(winners) = choose(&rows, &floors, &mut evidence) {
                outcomes.push((rows[person].clone(), winners));
            }
            rows[person].clone_from(&reports[person].values);
        }
        // Only compare outcomes with an actual choice. A failed agreement
        // has no defined utility, so treating it as zero would bias the test.
        for (i, (truth, before)) in outcomes.iter().enumerate() {
            for (k, (_, after)) in outcomes.iter().enumerate() {
                if i != k {
                    evidence.comparisons += 1;
                    for rule in 0..3 {
                        evidence.gains[rule] +=
                            usize::from(truth[after[rule]] > truth[before[rule]]);
                    }
                }
            }
        }
    }
    evidence
}

// A separate public search with fictional ballots. It has no access to event data.
fn counterexample() -> String {
    for a in (20..100).step_by(20) {
        for b in (a + 20..=100).step_by(20) {
            for d in (0..a).step_by(20) {
                let mut rows = [vec![a, b], vec![100, d]];
                let mut scratch = Evidence::default();
                let before = choose(&rows, &[0, 0], &mut scratch);
                rows[0][0] = 0;
                let after = choose(&rows, &[0, 0], &mut scratch);
                if before == Some([0; 3]) && after == Some([1; 3]) {
                    return format!(
                        "Two fictional ballots rate A and B at ({a}, {b}) and (100, {d}). Both minimums are zero. All three rules pick A. Reporting (0, {b}) instead makes all three pick B, improving the first person's true score from {a} to {b}."
                    );
                }
            }
        }
    }
    unreachable!("the fixed grid contains a common counterexample")
}

pub fn investigate(options: &[String], reports: &[Report]) -> Value {
    let m = options.len();
    let e = test_profiles(reports, m);
    let probes = reports.len() * (1 + 2 * m);
    let rank = |rule: usize| (e.gains[rule], e.below_best[rule]);
    let best = (0..3).filter(|&i| e.violations[i] == 0).map(rank).min();
    let finalists: Vec<_> = (0..3)
        .filter(|&i| e.violations[i] == 0 && Some(rank(i)) == best)
        .map(|i| RULES[i])
        .collect();
    let result = if finalists.is_empty() {
        "No rule passed the required checks.".to_string()
    } else if !e.contested {
        "Inconclusive. No probe offered two feasible choices.".to_string()
    } else if finalists.len() == 1 {
        format!("Best rule in this sample — {}.", finalists[0])
    } else {
        format!("Tied in this sample — {}.", finalists.join(" / "))
    };
    let mut experiments: Vec<_> = RULES.iter().enumerate().map(|(i, label)| {
        let status = if e.violations[i] == 0 {
            "Passed feasibility and Pareto checks."
        } else {
            "Disqualified by a feasibility or Pareto violation."
        };
        let detail = if e.comparisons == 0 {
            format!("{status} No pair of feasible outcomes was available to test for manipulation.")
        } else {
            format!("{status} A voter gained in {} of {} comparisons. The minimum margin fell short of the best available in {} of {} feasible probes.", e.gains[i], e.comparisons, e.below_best[i], e.choices)
        };
        json!({"label": label, "detail": detail})
    }).collect();
    experiments.push(json!({"label":"Synthetic counterexample", "detail":counterexample()}));
    json!({
        "title": "Can a different rule resist manipulation?",
        "summary": format!("{result} This experiment compares one-time choices and leaves the event result unchanged."),
        "facts": {
            "probes": probes, "comparisons": e.comparisons, "contested": e.contested,
            "gains": e.gains
        },
        "experiments": experiments,
        "proof": format!("We ran {probes} probes per rule. Each rule compares all options meeting every minimum and veto. A margin is a rating minus its minimum. The product rule adds one to each margin before multiplying. Ties favor the higher total, then the first listed option. A Pareto improvement would preserve feasibility, never reduce any objective and strictly raise the total. So every selected option is Pareto efficient under the reported ratings."),
        "limits": [
            "For each person, we tested the original ballot and each possible single rating change to 0 or 100. Vetoes and minimums stayed fixed. Repeated probes count separately.",
            "We compared every ordered pair of distinct probes for the same person. A deviation is profitable if the second choice scores higher on the first ballot. We excluded pairs with a missing choice because the value of no agreement is unknown.",
            "A rule must choose a feasible option whenever possible, abstain otherwise and pass the Pareto check. We then minimize profitable comparisons, breaking ties by how often the lowest margin falls below the best available.",
            "Counts describe this sample only. A separate search over fictional two-person ballots in 20-point steps shows that none of these rules guarantees truthful reporting."
        ]
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn report(values: &[i64], floor: i64) -> Report {
        Report {
            name: "hidden voter".to_string(),
            values: values.to_vec(),
            floor,
        }
    }

    #[test]
    fn three_objectives_can_select_three_different_winners() {
        let mut e = Evidence::default();
        let rows = [vec![100, 60, 72], vec![40, 60, 56]];
        assert_eq!(choose(&rows, &[0, 0], &mut e), Some([0, 1, 2]));
        assert_eq!(e.below_best, [1, 0, 1]);
        assert_eq!(e.violations, [0; 3]);
        assert!(e.contested);
    }

    #[test]
    fn floors_vetoes_and_ties_apply_to_every_rule() {
        let mut e = Evidence::default();
        let rows = [vec![-1, 55, 55, 54], vec![100, 0, 0, 100]];
        assert_eq!(choose(&rows, &[55, 0], &mut e), Some([1; 3]));
        assert_eq!(choose(&rows, &[56, 0], &mut e), None);
        assert_eq!(e.violations, [0; 3]);
    }

    #[test]
    fn fixed_vetoes_survive_all_probes() {
        let options = ["aaa".into(), "bbb".into()];
        let vetoes = [report(&[100, -1], 0), report(&[-1, 100], 0)];
        let result = investigate(&options, &vetoes);
        assert_eq!(
            result["facts"],
            json!({"probes":10,"comparisons":0,"contested":false,"gains":[0,0,0]})
        );
        assert!(
            result["summary"]
                .as_str()
                .unwrap()
                .starts_with("Inconclusive")
        );
        assert_eq!(test_profiles(&vetoes, 2).gains, [0; 3]);
    }

    #[test]
    fn manipulation_is_detected_and_public_example_is_independent() {
        let reports = [report(&[40, 100], 0), report(&[100, 20], 0)];
        let e = test_profiles(&reports, 2);
        assert!(e.gains.iter().all(|&count| count > 0));
        assert_eq!(e.violations, [0; 3]);
        let options = ["private one".into(), "private two".into()];
        let appendix = investigate(&options, &reports);
        assert_eq!(appendix["facts"]["contested"], true);
        assert_eq!(appendix["facts"]["comparisons"], 40);
        assert_eq!(appendix["facts"]["gains"], json!(e.gains));
        let public = appendix.to_string();
        assert!(!public.contains("private") && !public.contains("hidden voter"));
        assert_eq!(appendix["experiments"][3]["detail"], counterexample());
        assert!(counterexample().contains("from 40 to 100"));
        let changed = [report(&[99, -1], 77), report(&[66, 45], 88)];
        let other = investigate(&options, &changed);
        assert_eq!(appendix["experiments"][3], other["experiments"][3]);
        assert_eq!(reports[0].values, [40, 100]);
    }

    #[test]
    fn full_size_case_preserves_pareto_efficiency() {
        let e = test_profiles(
            &(0..6).map(|_| report(&[100; 10], 0)).collect::<Vec<_>>(),
            10,
        );
        assert!(e.contested);
        assert_eq!(e.choices, 6 * 21);
        assert_eq!(e.comparisons, 6 * 21 * 20);
        assert_eq!(e.gains, [0; 3]);
        assert_eq!(e.violations, [0; 3]);
        assert_eq!(e.below_best, [0; 3]);
    }
}
