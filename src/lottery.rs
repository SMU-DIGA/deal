//! Exact LP check for cycles of any finite length. The primal mixes options
//! to maximize the lowest surplus. The dual mixes people to upper-bound it.
//! Only a verified pair of witnesses produces a public conclusion.
use crate::Report;
use serde_json::{Value, json};

const MAX_PEOPLE: usize = 6;
type Square = [[i128; MAX_PEOPLE]; MAX_PEOPLE];

// Fraction-free Bareiss elimination. With |entry| <= 100, every minor has
// magnitude <= 6! * 100^6. Even the undivided difference of two products
// fits in i128. All pivots and divisions are exact.
fn determinant(mut a: Square, k: usize) -> i128 {
    let (mut sign, mut previous) = (1, 1);
    for j in 0..k - 1 {
        let Some(pivot) = (j..k).find(|&i| a[i][j] != 0) else {
            return 0;
        };
        if pivot != j {
            a.swap(j, pivot);
            sign = -sign;
        }
        let top = a[j];
        for row in &mut a[j + 1..k] {
            for col in j + 1..k {
                let numerator = row[col] * top[j] - row[j] * top[col];
                debug_assert_eq!(numerator % previous, 0);
                row[col] = numerator / previous;
            }
        }
        previous = top[j];
    }
    sign * a[k - 1][k - 1]
}

fn subsets(n: usize, k: usize) -> Vec<Vec<usize>> {
    (1usize..1 << n)
        .filter(|mask| mask.count_ones() as usize == k)
        .map(|mask| (0..n).filter(|i| mask & (1 << i) != 0).collect())
        .collect()
}

fn gcd(mut a: i128, mut b: i128) -> i128 {
    while b != 0 {
        (a, b) = (b, a % b);
    }
    a
}

struct Cycle {
    counts: Vec<i128>,
    period: i128,
    // The exact optimal surplus per round is surplus / period.
    surplus: i128,
}

/// Check all rows and columns independently of the candidate's basis.
/// Both distributions have the same integer denominator. Equality of the
/// bounds proves optimality without trusting the enumeration order.
fn certify(a: &[Vec<i128>], mut counts: Vec<i128>, weights: &[i128]) -> Option<Cycle> {
    let total = counts.iter().sum::<i128>();
    if total <= 0
        || weights.len() != a.len()
        || a.iter().any(|row| row.len() != counts.len())
        || weights.iter().sum::<i128>() != total
        || counts.iter().chain(weights).any(|&v| v < 0)
    {
        return None;
    }
    let lower = a
        .iter()
        .map(|row| row.iter().zip(&counts).map(|(x, q)| x * q).sum::<i128>())
        .min()?;
    let upper = (0..counts.len())
        .map(|j| {
            a.iter()
                .zip(weights)
                .map(|(row, p)| row[j] * p)
                .sum::<i128>()
        })
        .max()?;
    if lower != upper {
        return None;
    }
    let factor = counts.iter().copied().fold(0, gcd);
    for count in &mut counts {
        *count /= factor;
    }
    Some(Cycle {
        counts,
        period: total / factor,
        surplus: lower / factor,
    })
}

fn basis(a: &[Vec<i128>], rows: &[usize], cols: &[usize]) -> Option<Cycle> {
    let k = rows.len();
    let mut block = [[0; MAX_PEOPLE]; MAX_PEOPLE];
    for (i, &r) in rows.iter().enumerate() {
        for (j, &c) in cols.iter().enumerate() {
            block[i][j] = a[r][c];
        }
    }
    // Cramer's rule on [block, -1; 1^T, 0]. Column replacements
    // produce the primal numerators, row replacements the dual ones.
    // Their common denominator is the sum of all cofactors of block,
    // even when the optimum is zero and block itself is singular.
    let mut counts = vec![0; a[0].len()];
    for (j, &c) in cols.iter().enumerate() {
        let mut replaced = block;
        for row in &mut replaced[..k] {
            row[j] = 1;
        }
        counts[c] = determinant(replaced, k);
    }
    let sign = counts.iter().sum::<i128>().signum();
    if sign == 0 {
        return None;
    }
    for q in &mut counts {
        *q *= sign;
        if *q < 0 {
            return None;
        }
    }
    let mut weights = vec![0; a.len()];
    for (i, &r) in rows.iter().enumerate() {
        let mut replaced = block;
        replaced[i] = [1; MAX_PEOPLE];
        weights[r] = sign * determinant(replaced, k);
    }
    certify(a, counts, &weights)
}

fn optimum(a: &[Vec<i128>]) -> Option<Cycle> {
    // A basis with k columns has k tight participant constraints plus
    // normalization. Zero weights are allowed for degenerate vertices.
    // At the maximum input size there are C(16,6) - 1 = 8,007 bases.
    for k in 1..=a.len().min(a[0].len()) {
        let columns = subsets(a[0].len(), k);
        for rows in subsets(a.len(), k) {
            for cols in &columns {
                if let Some(cycle) = basis(a, &rows, cols) {
                    return Some(cycle);
                }
            }
        }
    }
    None
}

fn points(n: i128, d: i128) -> String {
    let divisor = gcd(n.abs(), d);
    let (n, d) = (n / divisor, d / divisor);
    if d == 1 {
        if n.abs() == 1 {
            format!("{n} point")
        } else {
            format!("{n} points")
        }
    } else if n.abs() < d {
        format!("{n}/{d} of a point")
    } else {
        format!("{n}/{d} points")
    }
}

pub fn investigate(options: &[String], reports: &[Report]) -> Value {
    if !(2..=MAX_PEOPLE).contains(&reports.len())
        || !(2..=10).contains(&options.len())
        || reports.iter().any(|r| {
            r.values.len() != options.len()
                || !(0..=100).contains(&r.floor)
                || r.values.iter().any(|v| !(-1..=100).contains(v))
        })
    {
        return Value::Null;
    }
    let allowed: Vec<_> = (0..options.len())
        .filter(|&j| reports.iter().all(|r| r.values[j] >= 0))
        .collect();
    if allowed.is_empty() {
        return Value::Null;
    }
    let a: Vec<Vec<i128>> = reports
        .iter()
        .map(|r| {
            allowed
                .iter()
                .map(|&j| i128::from(r.values[j] - r.floor))
                .collect()
        })
        .collect();
    let Some(Cycle {
        counts,
        period,
        surplus,
    }) = optimum(&a)
    else {
        return Value::Null;
    };
    let schedule = allowed
        .iter()
        .zip(counts.iter().copied())
        .filter(|(_, count)| *count > 0)
        .map(|(&j, count)| format!("{count} × “{}”", options[j]))
        .collect::<Vec<_>>()
        .join(", ");
    let bound = points(surplus, period);
    // String integers keep all certificate arithmetic exact in the browser.
    let mut by_option = vec!["0".to_owned(); options.len()];
    for (&j, count) in allowed.iter().zip(&counts) {
        by_option[j] = count.to_string();
    }
    let feasible = surplus >= 0;
    let (title, summary) = if feasible {
        (
            format!("This {period}-round cycle works"),
            format!("Use {schedule}. Over the full cycle, everyone reaches their minimum."),
        )
    } else {
        (
            "No rotation can meet every minimum".to_string(),
            format!(
                "At any cycle length, at least one person falls short by {} or more on average. The group would need to change the options or requirements.",
                points(-surplus, period)
            ),
        )
    };
    let proof = format!(
        "A person's surplus is their average score minus their minimum. The solver found nonnegative weights on people that sum to one. With these weights, no eligible option exceeds {bound} in weighted surplus. Any cycle averages those options, so the same bound holds. Someone's surplus must be at most the weighted average. The checked cycle attains this bound, proving it is optimal."
    );
    let eligible = if allowed.len() == 1 {
        "the only eligible option".to_string()
    } else {
        format!("all {} eligible options", allowed.len())
    };
    json!({
        "title": title, "summary": summary, "proof": proof, "feasible": feasible,
        "counts": by_option, "period": period.to_string(), "surplus": surplus.to_string(),
        "limits": [
            "This check assumes equally weighted rounds in any order. Every veto applies in every round.",
            "The cycle maximizes the lowest average surplus. Its length is not necessarily minimal.",
            "Independent verification requires the private reports. Individual weights and scores are omitted."
        ],
        "experiments": [
            {"label": if feasible { "Cycle check" } else { "Best possible shortfall" },
             "detail": format!("{schedule}. This {period}-round cycle has a lowest average surplus of {bound}.")},
            {"label": "Bound for every cycle length",
             "detail": format!("Checked {eligible}. The exact weighted upper bound is {bound}, matching the cycle check.")}
        ]
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn person(values: &[i64], floor: i64) -> Report {
        Report {
            name: "Private participant".into(),
            values: values.to_vec(),
            floor,
        }
    }

    #[test]
    fn eight_rounds_meet_both_minimums_exactly() {
        let result = investigate(
            &["A".into(), "B".into()],
            &[person(&[80, 0], 10), person(&[0, 80], 70)],
        );
        assert_eq!(result["feasible"], true);
        assert!(result["title"].as_str().unwrap().contains("8-round"));
        assert!(
            result["summary"]
                .as_str()
                .unwrap()
                .contains("1 × “A”, 7 × “B”")
        );
        assert!(result["proof"].as_str().unwrap().contains("0 points"));
        assert!(!result.to_string().contains("Private participant"));
    }

    #[test]
    fn impossible_even_after_adding_more_rounds() {
        let result = investigate(
            &["A".into(), "B".into()],
            &[person(&[99, 0], 50), person(&[0, 99], 50)],
        );
        assert_eq!(result["feasible"], false);
        assert!(
            result["summary"]
                .as_str()
                .unwrap()
                .contains("1/2 of a point")
        );
        assert!(
            result["proof"]
                .as_str()
                .unwrap()
                .contains("-1/2 of a point")
        );
    }

    #[test]
    fn vetoes_are_absolute_and_invalid_data_gives_no_certificate() {
        let names = ["Blocked".into(), "Available".into()];
        let result = investigate(&names, &[person(&[-1, 0], 0), person(&[100, 0], 50)]);
        assert_eq!(result["feasible"], false);
        assert!(!result.to_string().contains("Blocked"));
        let veto = person(&[-1, 0], 0);
        for other in [
            person(&[20, -1], 0),
            person(&[10], 0),
            person(&[0, i64::MAX], 0),
        ] {
            assert!(investigate(&names, &[veto.clone(), other]).is_null());
        }
    }

    #[test]
    fn reject_invalid_distributions_and_unmatched_bounds() {
        let scores = [vec![90, 0], vec![0, 90]];
        assert!(certify(&scores, vec![1, 1], &[1, 1]).is_some());
        assert!(certify(&scores, vec![1, 1], &[1, 2]).is_none());
        assert!(certify(&scores, vec![1, 1], &[2, 0]).is_none());
        assert!(certify(&scores, vec![1, 1], &[3, -1]).is_none());
        assert!(certify(&scores, vec![0, 0], &[0, 0]).is_none());
    }

    #[test]
    fn two_by_two_matches_all_line_intersections() {
        // Each participant's surplus is linear in the fraction of option A.
        // The lower envelope peaks at an endpoint or the intersection.
        for mut code in 0..625 {
            let [a, b, c, d]: [i128; 4] = std::array::from_fn(|_| {
                let x = [-100, -20, 0, 5, 100][code % 5];
                code /= 5;
                x
            });
            let result = optimum(&[vec![a, b], vec![c, d]]).unwrap();
            let mut targets = vec![(a.min(c), 1), (b.min(d), 1)];
            let divisor = a - b - c + d;
            let share = (d - b) * divisor.signum();
            if divisor != 0 && (0..=divisor.abs()).contains(&share) {
                targets.push((share * a + (divisor.abs() - share) * b, divisor.abs()));
            }
            let margins: Vec<_> = targets
                .iter()
                .map(|(num, den)| result.surplus * den - num * result.period)
                .collect();
            assert_eq!(*margins.iter().min().unwrap(), 0);
        }
    }

    #[test]
    fn maximum_size_last_basis_is_exact_and_bounded() {
        // The only optimal support is the final six columns. Their coprime
        // scores require a cycle too long to enumerate or represent in u32.
        let scores = [97i128, 89, 83, 79, 73, 71];
        let mut matrix = vec![vec![-15; 10]; 6];
        for (i, score) in scores.iter().enumerate() {
            matrix[i][4 + i] += score;
        }
        let start = std::time::Instant::now();
        let result = optimum(&matrix).unwrap();
        eprintln!("All 8,007 bases took {:?}", start.elapsed());
        let product = scores.iter().product::<i128>();
        let expected = scores.map(|score| product / score);
        assert_eq!(&result.counts[4..], &expected);
        assert_eq!(result.period, expected.iter().sum::<i128>());
        assert!(result.period > i128::from(u32::MAX));
        assert_eq!(result.surplus, product - 15 * result.period);
        let mut reverse = [[0; MAX_PEOPLE]; MAX_PEOPLE];
        for (i, row) in reverse.iter_mut().enumerate() {
            row[5 - i] = 100;
        }
        assert_eq!(determinant(reverse, 6), -100i128.pow(6));
    }
}
