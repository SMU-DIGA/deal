//! Deterministic small-group mechanisms. Results omit individual scores.
use crate::Report;
use serde_json::{Value, json};

/// Inputs are validated by the event handler (2–6 participants, up to 10 options).
pub fn solve(kind: &str, options: &[String], total: i64, reports: &[Report]) -> Value {
    match kind {
        "rent" => rent(options, total, reports),
        "goods" | "chores" => divide(options, reports, kind == "chores"),
        "choice" => choice(options, reports),
        _ => json!({"error": "Unknown mechanism."}),
    }
}

fn check(label: &str, passed: bool, detail: impl Into<String>) -> Value {
    json!({"label": label, "passed": passed, "detail": detail.into()})
}

// At most 6! = 720 orders. Lexicographic order makes ties reproducible.
fn orders(n: usize) -> Vec<Vec<usize>> {
    fn visit(n: usize, order: &mut Vec<usize>, out: &mut Vec<Vec<usize>>) {
        if order.len() == n {
            out.push(order.clone());
            return;
        }
        for i in 0..n {
            if !order.contains(&i) {
                order.push(i);
                visit(n, order, out);
                order.pop();
            }
        }
    }
    let mut out = Vec::new();
    visit(n, &mut Vec::new(), &mut out);
    out
}

// 300 is divisible by 100 and every possible group size. All price arithmetic
// is exact, including when a dollar must be shared between three or six people.
const DOLLAR: i128 = 300;
const CENT: i128 = DOLLAR / 100;

fn price_text(amount: i128) -> String {
    let dollars = amount / DOLLAR;
    if amount % DOLLAR == 0 {
        format!("${dollars}")
    } else if amount % CENT == 0 {
        format!("${dollars}.{:02}", amount % DOLLAR / CENT)
    } else {
        // With whole-dollar input, fractional cents only arise from thirds or sixths.
        let sixths = amount % DOLLAR / (DOLLAR / 6);
        if sixths % 2 == 0 {
            format!("${dollars} + {}/3 dollar", sixths / 2)
        } else {
            format!("${dollars} + {sixths}/6 dollar")
        }
    }
}

fn prices(reports: &[Report], assignment: &[usize], budget: i128) -> (Vec<i128>, i128, bool) {
    let n = reports.len();
    let rooms = 0..n;
    let mut d = vec![vec![0; n]; n];
    let mut own = vec![0; n];
    // Each edge gives a necessary price difference: p[b] >= p[a] + d[a][b].
    for (r, &a) in reports.iter().zip(assignment) {
        own[a] = i128::from(r.values[a]) * DOLLAR;
        for b in rooms.clone() {
            d[a][b] = i128::from(r.values[b]) * DOLLAR - own[a];
        }
    }
    // A positive cycle would improve the chosen maximum-weight assignment.
    // Longest paths give the tightest implied bound for each pair.
    for k in rooms.clone() {
        for a in rooms.clone() {
            for b in rooms.clone() {
                d[a][b] = d[a][b].max(d[a][k] + d[k][b]);
            }
        }
    }
    // For minimum utility t, each feasible price satisfies p[j] <= upper[j]-t.
    // With no credits allowed, p[j] >= lower[j]. Both envelopes themselves
    // satisfy every price difference by the longest-path triangle inequality.
    let lower: Vec<_> = rooms
        .clone()
        .map(|j| rooms.clone().map(|k| d[k][j]).max().unwrap())
        .collect();
    let upper: Vec<_> = rooms
        .clone()
        .map(|j| rooms.clone().map(|k| own[k] - d[j][k]).min().unwrap())
        .collect();
    let mut left = budget - lower.iter().sum::<i128>();
    let bound = (upper.iter().sum::<i128>() - budget) / n as i128;
    if left < 0 {
        return (upper.iter().map(|u| u - bound).collect(), bound, false);
    }
    let target = bound.min(rooms.clone().map(|j| upper[j] - lower[j]).min().unwrap());
    // Raise all lower prices together, capping at upper - target. The pointwise
    // minimum of two feasible vectors still satisfies all difference bounds.
    let mut order: Vec<_> = rooms.collect();
    order.sort_by_key(|&j| upper[j] - lower[j]);
    let mut p = lower;
    for (i, j) in order.into_iter().enumerate() {
        let increase = (left / (n - i) as i128).min(upper[j] - target - p[j]);
        p[j] += increase;
        left -= increase;
    }
    debug_assert_eq!(left, 0);
    (p, target, true)
}

fn round_cents(prices: &[i128]) -> Vec<i128> {
    let mut rounded: Vec<_> = prices.iter().map(|p| p.div_euclid(CENT) * CENT).collect();
    let extra = (prices.iter().sum::<i128>() - rounded.iter().sum::<i128>()) / CENT;
    let mut order: Vec<_> = (0..prices.len()).collect();
    order.sort_by_key(|&j| -prices[j].rem_euclid(CENT));
    for j in order.into_iter().take(extra as usize) {
        rounded[j] += CENT;
    }
    rounded
}

fn rent(options: &[String], total: i64, reports: &[Report]) -> Value {
    let n = reports.len();
    let budget = i128::from(total) * DOLLAR;
    let assignment = orders(n)
        .into_iter()
        .min_by_key(|a| {
            -reports
                .iter()
                .zip(a)
                .map(|(r, &j)| i128::from(r.values[j]))
                .sum::<i128>()
        })
        .unwrap();
    let (exact, target, nonnegative) = prices(reports, &assignment, budget);
    let payable = round_cents(&exact);
    let balanced = exact.iter().sum::<i128>() == budget && payable.iter().sum::<i128>() == budget;
    // Compare each other room at its own price. Staying put gives zero gain.
    let max_gain = |p: &[i128]| {
        let mut gain = 0;
        for (r, &a) in reports.iter().zip(&assignment) {
            let net = |room: usize| i128::from(r.values[room]) * DOLLAR - p[room];
            for b in 0..n {
                gain = gain.max(net(b) - net(a));
            }
        }
        gain
    };
    let payable_gain = max_gain(&payable);
    let minimum = reports
        .iter()
        .zip(&assignment)
        .map(|(r, &a)| i128::from(r.values[a]) * DOLLAR - exact[a])
        .min()
        .unwrap();
    let allocations: Vec<_> = reports
        .iter()
        .zip(&assignment)
        .map(|(r, &j)| {
            let action = if payable[j] < 0 { "Receive" } else { "Pay" };
            let mut detail = format!("{action} {}", price_text(payable[j].abs()));
            if exact[j] != payable[j] {
                detail.push_str(&format!(" (exact share {})", price_text(exact[j].abs())));
            }
            json!({"name": r.name, "items": [options[j]], "detail": detail})
        })
        .collect();
    let mut limits = vec![
        "Net value equals the reported room value minus rent. This model cannot enforce personal spending caps.",
        "Tied assignments follow participant and room order. Strategic reports can change the result.",
    ];
    if payable != exact {
        limits.insert(0, "We round down to cents, then add a cent to the rents with the largest remainders until the total matches. A swap could improve net value by up to one cent.");
    }
    let summary = if nonnegative {
        format!(
            "The ${total} rent is split without credits. At the exact prices, nobody would prefer another room at its listed price."
        )
    } else {
        limits.insert(0, "A credit is a payment to a housemate. Get everyone's agreement before using this split.");
        format!(
            "Splitting ${total} without envy requires a credit to at least one housemate. The payments shown include that transfer."
        )
    };
    json!({
        "title": "Rooms and rent",
        "summary": summary,
        "method": "Maximin envy-free rent division",
        "allocations": allocations,
        "facts": {
            "comparisons": n * (n - 1), "balanced": balanced,
            "credits": !nonnegative, "rounded": payable != exact,
            "max_gain_cents": payable_gain / CENT
        },
        "checks": [
            check("Total rent", balanced,
                format!("Exact shares and payments both sum to ${total}.")),
            check("Envy-free at exact prices", max_gain(&exact) == 0 && payable_gain <= CENT,
                format!("Checked all {} possible room changes at both exact and payable prices.", n * (n - 1))),
            check("Highest minimum net value", minimum == target && (!nonnegative || exact.iter().all(|&p| p >= 0)),
                if nonnegative { "The lowest net value reaches its upper bound among envy-free splits with nonnegative rents." }
                else { "The lowest net value reaches its upper bound among envy-free splits allowing credits." }),
        ],
        "limits": limits,
        "proof": "Adding everyone's no-swap inequalities shows that any envy-free assignment maximizes total room value. At those prices all maximizing assignments give each person the same net value. For one such assignment, the no-swap inequalities bound each difference in rent. Combining these bounds gives the lowest possible nonnegative rents and the highest rents compatible with a proposed minimum net value. We raise the minimum until a rent bound or the total binds, then verify the resulting prices.",
        "sources": [{"title": "Gal et al. · Which Is the Fairest (Rent Division) of Them All? (2017)", "url": "https://procaccia.info/wp-content/uploads/2017/11/rent.pdf"}]
    })
}

fn choice(options: &[String], reports: &[Report]) -> Value {
    let scores: Vec<_> = (0..options.len())
        .map(|j| {
            let values = reports.iter().map(|r| r.values[j]);
            (values.clone().min().unwrap(), values.sum::<i64>())
        })
        .collect();
    let best = *scores.iter().max().unwrap();
    let winner = scores.iter().position(|s| *s == best).unwrap();
    // Ties include the winner. Only release the difference in total scores,
    // since disclosing the winning minimum can identify an individual rating.
    let ties = scores.iter().filter(|&&s| s == best).count();
    let total_gap = scores.iter().map(|s| s.1).max().unwrap() - best.1;
    let efficient = !(0..options.len()).any(|other| {
        reports.iter().all(|r| r.values[other] >= r.values[winner])
            && reports.iter().any(|r| r.values[other] > r.values[winner])
    });
    let mut limits = vec![
        "Scores must mean similar things to each person. A zero score is a low rating and does not veto an option.",
        "The rule uses reported scores. A participant could influence the outcome by misreporting.",
    ];
    if ties > 1 {
        limits.insert(
            0,
            "Several options tied on both measures. The first listed option wins the tie.",
        );
    }
    json!({
        "title": "Group choice",
        "summary": format!("{} has the highest minimum rating. Among options with that minimum, it also has the highest total score.", options[winner]),
        "method": "Maximin with total score as a tiebreaker",
        "allocations": [{"name": "Everyone", "items": [options[winner]],
            "detail": if ties == 1 { "Recommended choice".to_string() } else { format!("First of {ties} tied options") }}],
        "facts": {"ties": ties, "total_gap": total_gap, "pareto": efficient},
        "checks": [
            check("Highest minimum rating", scores.iter().all(|s| s.0 <= scores[winner].0),
                format!("Checked all {} options against the lowest rating for the selected option.", options.len())),
            check("Best total at that minimum", scores.iter().filter(|s| s.0 == best.0).all(|s| s.1 <= scores[winner].1),
                "No option with the same minimum received a higher total."),
            check("Pareto efficient", efficient,
                "No listed alternative improves someone's rating without lowering another person's rating."),
        ],
        "proof": "The rule compares the lowest score for every option, then compares totals among those tied for first. If an alternative helped anyone without hurting anyone else, its minimum would be at least as high and its total strictly higher. It would have won instead.",
        "limits": limits,
        "sources": [{"title": "Shah · Optimal Social Decision Making (2016), welfare objectives", "url": "https://www.cs.toronto.edu/~nisarg/papers/thesis.pdf"}]
    })
}

type Bundles = Vec<Vec<usize>>;

fn pick(order: &[usize], reports: &[Report], chores: bool) -> Bundles {
    let mut remaining: Vec<_> = (0..reports[0].values.len()).collect();
    let mut result = vec![Vec::new(); reports.len()];
    for &person in order.iter().cycle().take(remaining.len()) {
        let (index, _) = remaining
            .iter()
            .enumerate()
            .min_by_key(|&(_, &j)| {
                let v = reports[person].values[j];
                if chores { v } else { -v }
            })
            .unwrap();
        result[person].push(remaining.remove(index));
    }
    result
}

// For each ordered pair, compare both bundles using only the observer's scores.
fn comparisons(bundles: &Bundles, reports: &[Report], chores: bool) -> (usize, usize) {
    let mut envious = 0;
    let mut violations = 0;
    for (person, r) in reports.iter().enumerate() {
        let score = |bundle: &[usize]| bundle.iter().map(|&j| r.values[j]).sum::<i64>();
        let own = &bundles[person];
        for other in bundles {
            let (high, low) = if chores { (own, other) } else { (other, own) };
            let difference = score(high) - score(low);
            if difference > 0 {
                envious += 1;
                let most = high.iter().map(|&j| r.values[j]).max().unwrap_or(0);
                violations += usize::from(difference > most);
            }
        }
    }
    (envious, violations)
}

fn best_bundles(reports: &[Report], chores: bool) -> (Bundles, usize) {
    let sequences = orders(reports.len());
    let best = sequences
        .iter()
        .map(|order| pick(order, reports, chores))
        .min_by_key(|bundles| {
            let total = reports
                .iter()
                .zip(bundles)
                .map(|(r, items)| items.iter().map(|&j| r.values[j]).sum::<i64>())
                .sum::<i64>();
            (
                comparisons(bundles, reports, chores).0,
                if chores { total } else { -total },
            )
        })
        .unwrap();
    (best, sequences.len())
}

// Stateless two-person worksheet. For these small inputs we can test all
// 2^3 assignments, including those with an empty bundle. The ordinary round
// robin outcome breaks ties only after the fairness and efficiency checks.
#[cfg(any(target_arch = "wasm32", test))]
pub(crate) fn fair_chores(burdens: [[i64; 3]; 2]) -> Option<Value> {
    if burdens.iter().flatten().any(|v| !matches!(v, 1 | 2)) {
        return None;
    }
    let reports = burdens.map(|row| Report {
        name: String::new(),
        values: row.into(),
        floor: 0,
    });
    let (mut baseline, _) = best_bundles(&reports, true);
    for bundle in &mut baseline {
        bundle.sort_unstable();
    }
    let score = |i: usize, tasks: &[usize]| tasks.iter().map(|&k| burdens[i][k]).sum::<i64>();
    let candidates = (0usize..8)
        .map(|mask| {
            let mut bundles = vec![vec![], vec![]];
            for k in 0..3 {
                bundles[(mask >> k) & 1].push(k);
            }
            let costs = [score(0, &bundles[0]), score(1, &bundles[1])];
            let (envy, violations) = comparisons(&bundles, &reports, true);
            (bundles, costs, envy, violations)
        })
        .collect::<Vec<_>>();
    let ef_possible = candidates.iter().any(|(_, _, envy, _)| *envy == 0);
    // A Pareto improvement need not pass the EF1 test. Compare with all
    // allocations, not only with the ones qualified to win.
    let efficient = |costs: &[i64; 2]| {
        !candidates
            .iter()
            .any(|(_, other, _, _)| other[0] <= costs[0] && other[1] <= costs[1] && other != costs)
    };
    let (bundles, costs, envy, violations) = candidates
        .iter()
        .filter(|(_, costs, _, violations)| *violations == 0 && efficient(costs))
        .min_by_key(|(bundles, costs, envy, _)| {
            (*envy, costs[0] + costs[1], bundles != &baseline)
        })?;
    let details = [0, 1].map(|i| {
        // All burdens are positive, so giving all three chores to one
        // person would violate EF1. Both selected bundles are nonempty.
        let remove = *bundles[i].iter().max_by_key(|&&k| burdens[i][k]).unwrap();
        json!({
            "own": costs[i], "other": score(i, &bundles[1 - i]),
            "remove": remove, "after": costs[i] - burdens[i][remove]
        })
    });
    Some(json!({
        "bundles": bundles, "comparisons": details, "partitions": candidates.len(),
        "ef": *envy == 0, "ef1": *violations == 0, "efficient": efficient(costs),
        "efPossible": ef_possible,
    }))
}

fn divide(options: &[String], reports: &[Report], chores: bool) -> Value {
    let n = reports.len();
    let m = options.len();
    let (best, order_count) = best_bundles(reports, chores);
    let (envy, violations) = comparisons(&best, reports, chores);
    let mut assigned: Vec<_> = best.iter().flatten().copied().collect();
    assigned.sort_unstable();
    let complete = assigned.into_iter().eq(0..m);
    let balanced = best
        .iter()
        .all(|b| (m / n..=m.div_ceil(n)).contains(&b.len()));
    let allocations: Vec<_> = reports
        .iter()
        .zip(&best)
        .map(|(r, bundle)| {
            let label = match (chores, bundle.len()) {
                (true, 1) => "task",
                (true, _) => "tasks",
                (false, 1) => "item",
                (false, _) => "items",
            };
            json!({"name": r.name,
            "items": bundle.iter().map(|&j| &options[j]).collect::<Vec<_>>(),
            "detail": format!("{} {label}", bundle.len())})
        })
        .collect();
    let (title, method, reason, proof, objective, source) = if chores {
        (
            "Task assignments",
            "Round robin by lowest burden",
            "Even if someone prefers another workload, setting aside their own most burdensome task removes that envy.",
            "On each turn, you pick the least burdensome task left. Set aside your last task and compare your load to anyone else's. Between each pair of your turns, that person picked exactly once. Their pick was available to you on the earlier turn and cost you at least as much as yours. Add up these comparisons to see why the guarantee holds.",
            "lowest total burden",
            json!({"title": "Aziz et al. · Fair Allocation of Combinations of Indivisible Goods and Chores", "url": "https://www.cse.unsw.edu.au/~haziz/fair-division-chore-goods_report.pdf"}),
        )
    } else {
        (
            "Item assignments",
            "Round robin by highest value",
            "Even if someone prefers another bundle, setting aside its most valuable item in their eyes removes that envy.",
            "On each turn, you pick the most valuable item left. Set aside the other person's first pick. Pair each of their later picks with your pick from the preceding round. Yours was worth at least as much to you, so the same comparison holds for the totals.",
            "highest total value",
            json!({"title": "Amanatidis et al. · Fair Division of Indivisible Goods: A Survey", "url": "https://cgi.cse.unsw.edu.au/~haziz/Fair_Survey.pdf"}),
        )
    };
    let summary = if envy == 0 {
        "Everyone rates their own assignment at least as favorably as everyone else's. This split is envy-free."
    } else {
        reason
    };
    json!({
        "title": title, "summary": summary, "method": method,
        "allocations": allocations,
        "facts": {
            "comparisons": n * (n - 1), "envy": envy,
            "ef1_violations": violations, "orders": order_count
        },
        "checks": [
            check("Complete allocation", complete, format!("Each of the {m} entries is assigned exactly once.")),
            check("Balanced counts", balanced, "The numbers assigned to any two people differ by at most one."),
            check("Envy-free up to one item (EF1)", violations == 0,
                format!("Checked all {} comparisons. {reason} Nothing is actually removed.", n * (n - 1))),
        ],
        "limits": [
            "The guarantee assumes equal claims and additive scores. A combination must be worth the sum of its parts.",
            format!("We compared {order_count} picking orders, preferring fewer envious comparisons, then the {objective}. Remaining ties follow participant and option order."),
            "This rule can leave envy. It does not guarantee efficiency or truthful reporting.",
        ],
        "proof": proof, "sources": [source]
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn profile<const M: usize>(rows: &[[i64; M]]) -> Vec<Report> {
        rows.iter()
            .enumerate()
            .map(|(i, values)| Report {
                name: format!("Person {i}"),
                values: values.to_vec(),
                floor: 0,
            })
            .collect()
    }

    fn run(kind: &str, total: i64, reports: &[Report]) -> Value {
        let options: Vec<_> = (0..reports[0].values.len())
            .map(|j| format!("Option {j}"))
            .collect();
        let result = solve(kind, &options, total, reports);
        let checks = result["checks"].as_array().unwrap();
        assert!(!checks.is_empty());
        assert!(checks.iter().all(|c| c["passed"] == true), "{result}");
        result
    }

    #[test]
    fn rent_restricts_to_nonnegative_prices_whenever_feasible() {
        let reports = profile(&[[3000, 0, 0], [0, 3000, 0], [1500, 1500, 0]]);
        let result = run("rent", 3000, &reports);
        assert_eq!(
            result["facts"],
            json!({"comparisons":6, "balanced":true, "credits":false,
                   "rounded":false, "max_gain_cents":0})
        );
        let a = &result["allocations"];
        assert_eq!(a[0]["detail"], "Pay $1500");
        assert_eq!(a[1]["detail"], "Pay $1500");
        assert_eq!(a[2]["detail"], "Pay $0");
    }

    #[test]
    fn rent_explicitly_labels_unavoidable_credits() {
        let reports = profile(&[[10, 0, 0, 0], [10, 0, 0, 0], [0, 10, 0, 0], [0, 10, 0, 0]]);
        let result = run("rent", 10, &reports);
        assert_eq!(result["facts"]["credits"], true);
        assert!(
            result["summary"]
                .as_str()
                .unwrap()
                .contains("requires a credit")
        );
        let a = result["allocations"].as_array().unwrap();
        assert_eq!(
            a.iter().filter(|v| v["detail"] == "Receive $2.50").count(),
            2
        );
        assert_eq!(a.iter().filter(|v| v["detail"] == "Pay $7.50").count(), 2);
    }

    #[test]
    fn exact_and_rounded_prices_are_distinguished() {
        let reports = profile(&[[2, 1, 0], [2, 1, 0], [1, 1, 1]]);
        let result = run("rent", 3, &reports);
        let a = &result["allocations"];
        assert_eq!(a[0]["detail"], "Pay $1.67 (exact share $1 + 2/3 dollar)");
        assert_eq!(a[1]["detail"], "Pay $0.67 (exact share $0 + 2/3 dollar)");
        assert_eq!(a[2]["detail"], "Pay $0.66 (exact share $0 + 2/3 dollar)");
        assert!(result["limits"][0].as_str().unwrap().contains("one cent"));
        assert_eq!(result["facts"]["rounded"], true);
        assert_eq!(result["facts"]["max_gain_cents"], 0);
        // The same shares in another room order move the cent to a different
        // person. A potential gain now exists at the actual payable prices.
        let other = profile(&[[2, 0, 1], [2, 0, 1], [1, 1, 1]]);
        let result = run("rent", 3, &other);
        assert_eq!(result["facts"]["max_gain_cents"], 1);
        assert_eq!(round_cents(&[-100, -100, 500]), [-99, -99, 498]);
    }

    #[test]
    fn rent_matches_independent_grid_search_on_three_person_profiles() {
        // Every exact optimum on this domain can be represented in sixths.
        // Search all assignments and nonnegative prices summing to two dollars.
        let rows = [
            [2, 0, 0],
            [0, 2, 0],
            [0, 0, 2],
            [1, 1, 0],
            [1, 0, 1],
            [0, 1, 1],
        ];
        let permutations = orders(3);
        let mut verified = 0;
        for mut k in 0..rows.len().pow(3) {
            let values = [(); 3].map(|_| {
                let v = rows[k % rows.len()];
                k /= rows.len();
                v
            });
            let reports = profile(&values);
            let mut best = None;
            for a in &permutations {
                for x in 0..=12 {
                    for y in 0..=12 - x {
                        let p = [x, y, 12 - x - y];
                        let net = |i: usize, j: usize| 6 * values[i][j] - p[j];
                        if (0..3).all(|i| (0..3).all(|j| net(i, a[i]) >= net(i, j))) {
                            let minimum = (0..3).map(|i| net(i, a[i])).min().unwrap();
                            best = best.max(Some(i128::from(minimum) * DOLLAR / 6));
                        }
                    }
                }
            }
            let result = run("rent", 2, &reports);
            let a: Vec<_> = result["allocations"]
                .as_array()
                .unwrap()
                .iter()
                .map(|v| v["items"][0].as_str().unwrap()[7..].parse().unwrap())
                .collect();
            let (p, target, nonnegative) = prices(&reports, &a, 2 * DOLLAR);
            assert_eq!(nonnegative, best.is_some());
            if let Some(bound) = best {
                assert_eq!(target, bound, "{values:?}, {p:?}");
                verified += 1;
            }
        }
        assert!(verified > 100);
    }

    #[test]
    fn choice_prioritizes_minimum_then_total_then_list_order() {
        let reports = profile(&[[100, 60, 60, 75], [30, 60, 75, 60]]);
        let result = run("choice", 0, &reports);
        assert_eq!(result["allocations"][0]["items"][0], "Option 2");
        assert_eq!(
            result["allocations"][0]["detail"],
            "First of 2 tied options"
        );
        assert_eq!(result["facts"]["ties"], 2);
        assert_eq!(result["facts"]["total_gap"], 0);
    }

    #[test]
    fn choice_reports_the_cost_of_prioritizing_the_minimum() {
        let reports = profile(&[[100, 60], [40, 60]]);
        let result = run("choice", 0, &reports);
        assert_eq!(result["allocations"][0]["items"][0], "Option 1");
        assert_eq!(
            result["facts"],
            json!({"ties":1, "total_gap":20, "pareto":true})
        );
    }

    #[test]
    fn passing_ef1_can_leave_envy_in_one_direction() {
        let reports = profile(&[[10; 3]; 2]);
        for kind in ["goods", "chores"] {
            let result = run(kind, 0, &reports);
            assert_eq!(
                result["facts"],
                json!({"comparisons":2, "envy":1, "ef1_violations":0, "orders":2})
            );
        }
    }

    #[test]
    fn worksheet_checks_every_assignment_for_every_burden_profile() {
        assert!(fair_chores([[1, 2, 0], [1, 1, 1]]).is_none());
        assert!(fair_chores([[1, 2, 1], [3, 1, 1]]).is_none());
        let rows = (0..8)
            .map(|n| [0, 1, 2].map(|k| 1 + ((n >> k) & 1)))
            .collect::<Vec<_>>();
        let mut ef_count = 0;
        let mut profitable = 0;
        for a in &rows {
            for b in &rows {
                let burdens = [*a, *b];
                let result = fair_chores(burdens).unwrap();
                let tasks = |v: &Value| {
                    serde_json::from_value::<[Vec<usize>; 2]>(v["bundles"].clone()).unwrap()
                };
                let bundles = tasks(&result);
                let mut all = bundles.iter().flatten().copied().collect::<Vec<_>>();
                all.sort_unstable();
                assert_eq!(all, [0, 1, 2]);
                let own =
                    |i: usize, tasks: &[usize]| tasks.iter().map(|&k| burdens[i][k]).sum::<i64>();
                let costs = [0, 1].map(|i| own(i, &bundles[i]));
                let mut envy_free = true;
                for i in 0..2 {
                    let detail = &result["comparisons"][i];
                    let remove = detail["remove"].as_u64().unwrap() as usize;
                    assert!(bundles[i].contains(&remove));
                    let worst = bundles[i].iter().map(|&k| burdens[i][k]).max().unwrap();
                    assert_eq!(burdens[i][remove], worst);
                    let other = own(i, &bundles[1 - i]);
                    assert_eq!(detail["own"], costs[i]);
                    assert_eq!(detail["other"], other);
                    assert_eq!(detail["after"], costs[i] - worst);
                    assert!(costs[i] - worst <= other);
                    envy_free &= costs[i] <= other;
                    for &row in &rows {
                        if row != burdens[i] {
                            let mut changed = burdens;
                            changed[i] = row;
                            let alternative = tasks(&fair_chores(changed).unwrap());
                            profitable += usize::from(own(i, &alternative[i]) < costs[i]);
                        }
                    }
                }
                // Independently enumerate all subsets for the first person.
                let mut ef_possible = false;
                for subset in [
                    &[][..],
                    &[0],
                    &[1],
                    &[2],
                    &[0, 1],
                    &[0, 2],
                    &[1, 2],
                    &[0, 1, 2],
                ] {
                    let rest = (0..3).filter(|k| !subset.contains(k)).collect::<Vec<_>>();
                    let alt = [own(0, subset), own(1, &rest)];
                    assert!(alt == costs || alt[0] > costs[0] || alt[1] > costs[1]);
                    ef_possible |= alt[0] <= own(0, &rest) && alt[1] <= own(1, subset);
                }
                assert_eq!(envy_free, ef_possible);
                assert_eq!(result["partitions"], 8);
                assert_eq!(result["efPossible"], ef_possible);
                assert_eq!(result["ef"], envy_free);
                assert_eq!(result["ef1"], true);
                assert_eq!(result["efficient"], true);
                ef_count += usize::from(envy_free);
            }
        }
        assert_eq!(ef_count, 39);
        assert_eq!(profitable, 110); // 64 profiles × 2 agents × 7 other reports.
    }

    #[test]
    fn worksheet_is_not_strategyproof() {
        // A participant with three unit burdens can lower the true cost
        // from two to one by exaggerating the cost of chores 2 and 3.
        let honest = fair_chores([[1, 1, 1], [1, 1, 1]]).unwrap();
        let changed = fair_chores([[1, 2, 2], [1, 1, 1]]).unwrap();
        assert_eq!(honest["bundles"], json!([[0, 2], [1]]));
        assert_eq!(changed["bundles"], json!([[0], [1, 2]]));
    }

    #[test]
    fn goods_and_chores_use_opposite_ratings() {
        let reports = profile(&[[100, 0], [0, 100]]);
        for (kind, first) in [("goods", "Option 0"), ("chores", "Option 1")] {
            let result = run(kind, 0, &reports);
            assert_eq!(result["allocations"][0]["items"][0], first);
            assert_eq!(result["facts"]["envy"], 0);
            assert!(result["summary"].as_str().unwrap().contains("is envy-free"));
        }
    }

    #[test]
    fn round_robin_checks_short_rounds_and_empty_bundles() {
        for kind in ["goods", "chores"] {
            for n in 2..=6 {
                for m in [2, 5, 10] {
                    let reports: Vec<_> = (0..n)
                        .map(|i| Report {
                            name: format!("Person {i}"),
                            floor: 0,
                            values: (0..m).map(|j| ((i + 2) * (j + 1) * 13) % 101).collect(),
                        })
                        .collect();
                    let result = run(kind, 0, &reports);
                    let allocations = result["allocations"].as_array().unwrap();
                    let bundles: Vec<Vec<usize>> = allocations
                        .iter()
                        .map(|a| {
                            a["items"]
                                .as_array()
                                .unwrap()
                                .iter()
                                .map(|v| v.as_str().unwrap()[7..].parse().unwrap())
                                .collect()
                        })
                        .collect();
                    for (i, r) in reports.iter().enumerate() {
                        let score = |b: &[usize]| b.iter().map(|&j| r.values[j]).sum::<i64>();
                        for other in &bundles {
                            let own = &bundles[i];
                            let (smaller, larger) = if kind == "goods" {
                                (own, other)
                            } else {
                                (other, own)
                            };
                            assert!(
                                score(smaller) >= score(larger)
                                    || larger
                                        .iter()
                                        .any(|&j| score(smaller) >= score(larger) - r.values[j])
                            );
                        }
                    }
                }
            }
        }
    }
}
