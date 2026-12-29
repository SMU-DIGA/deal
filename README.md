# Deal

Deal helps small groups make decisions. Describe the disagreement, pick a method, invite participants and submit private preferences. When everyone has submitted, the Rust solver produces a proposal, checks it against the reports and shows its reasoning. A failed check or an infeasible request stays visible.

This is a local English-language prototype inspired by [Goldman and Procaccia’s Spliddit](https://procaccia.info/wp-content/uploads/2020/03/spliddit.pdf). It implements four familiar decision methods and an experimental mode for finite sets of proposals.

## Run

Use a current stable Rust toolchain with Cargo. The server embeds the browser assets. SQLite is built with the application.

```sh
cargo run --locked
```

Open [Deal on this computer](http://127.0.0.1:3030). The five examples use fictional, editable preferences. They do not create records in your event database.

- [Split rent](http://127.0.0.1:3030/examples/rent) assigns three rooms and checks whether anyone would prefer to swap at the quoted rents.
- [Share a studio](http://127.0.0.1:3030/examples/research) demonstrates a veto and a two-week rotation. Compare a [case that takes eight weeks](http://127.0.0.1:3030/examples/research?case=long) with [incompatible minimums](http://127.0.0.1:3030/examples/research?case=infeasible).
- For an actual event, try “Three of us need to split $3,600 rent. Rooms are Balcony, Garden and Loft.” Choose three people, check the draft and enter your name. To test all roles on one machine, open the invitation in separate browser profiles. Private windows in a single browser can share a profile.

### Configuration

| Environment variable | Default | Effect |
| --- | --- | --- |
| `DEAL_ADDR` | `127.0.0.1:3030` | Host and port for the HTTP listener |
| `DEAL_DB` | `var/deal.sqlite` | SQLite file relative to the working directory. Use `:memory:` for disposable runs |
| `OPENAI_API_KEY` | Unset | Enables optional English language assistance on the server |
| `OPENAI_MODEL` | `gpt-5.4-mini` | Model for structured responses |

By default, invitation links work on the host computer. For a trusted local network, bind to the host’s LAN address, for example `DEAL_ADDR=192.168.1.20:3030 cargo run --locked` using an address actually assigned to that machine. Open Deal through that address before copying links. Everyone must be able to reach the same server.

This prototype serves plain HTTP and has no user accounts, rate limits or billing controls. Keep it off the public internet. A shared deployment needs an access boundary, HTTPS, usage limits for model calls and a retention policy.

### Optional language assistance

Export `OPENAI_API_KEY` in the server environment before starting Deal. The [OpenAI API quickstart](https://developers.openai.com/api/docs/quickstart) covers key setup. When the key is missing or the service fails, local rules can match a description and parse notes. For example, use “I hate dishes and like laundry” or a comma-separated list of scores in the displayed order. Review all draft numbers before submitting.

When enabled, the following actions call the [Responses API with structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs) and `store: false`. Calls can incur provider charges.

| Action | Input sent to OpenAI |
| --- | --- |
| Get started or Suggest a method | Description and group size, unless a prior setup is reused |
| Draft scores | The current participant’s note, options, method and rent total |
| Explain with AI | Description, group size, options and public outcome fields, including any names in the allocation |
| Suggest new proposals | The question, options, frequency and public findings from a custom event |

Scores entered directly into the form go to the Rust app. Deal does not persist free-text preference notes. A model explanation is shared within the event. Follow-up proposals require a new event and fresh reports. An AI response cannot create a verification result.

## Decisions and guarantees

Events accept two to six people and two to ten options. Each result is conditional on the reported data and the assumptions of the selected model. No method here guarantees truthful reporting.

| Method | Input | What the solver checks |
| --- | --- | --- |
| [Rent division](https://procaccia.info/wp-content/uploads/2017/11/rent.pdf) | One room per person. Whole-dollar valuations summing to rent | Exact budget balance and envy-free prices maximizing the lowest reported net value, favoring nonnegative rents. Payments rounded to cents sum to the rent and can admit a swap gain of at most one cent |
| [Goods](https://cgi.cse.unsw.edu.au/~haziz/Fair_Survey.pdf) | Nonnegative additive values from 0 to 100 | Each item is assigned once, counts differ by at most one and removing at most one good from the other bundle eliminates any envy (EF1) |
| [Chores](https://www.cse.unsw.edu.au/~haziz/fair-division-chore-goods_report.pdf) | Additive burden scores from 0 to 100 | The same count and coverage checks. Removing at most one task from the observer’s own workload eliminates any envy |
| [Group choice](https://www.cs.toronto.edu/~nisarg/papers/thesis.pdf) | Comparable satisfaction scores from 0 to 100 | Highest minimum score, then highest total. No listed alternative improves one score without decreasing another |
| Custom problem | Concrete proposals, minimums, hard vetoes and decision frequency | Feasibility for one choice or a recurring rotation. A separate comparison tests three rules against possible changes in individual reports |

The references explain the underlying ideas. Implementation choices such as the order search and tiebreaks are described alongside the results.

### How an unfamiliar problem is investigated

1. State the alternatives and decide whether repetition is acceptable. Remove every vetoed option. For single decisions, test every remaining alternative against each minimum.
2. If repetition is allowed and no single option works, enumerate all count vectors for up to seven equally weighted rounds. Maximize the smallest surplus over each person’s own minimum, then the total score, then prefer a shorter schedule.
3. If those rounds all fail, solve the corresponding [matrix game using linear programming duality](https://web.stanford.edu/class/msande211x/Lecture07LPML.pdf). An exact mixture gives a lower bound. A weighting of participants supplies an upper bound for every possible cycle length. Deal reports the stronger conclusion only when the two agree. A resulting cycle can be very long and need not be the shortest feasible one.
4. Independently compare three one-time selection rules. Stress tests change individual ratings to 0 or 100 while keeping vetoes and minimums fixed. A fictional counterexample illustrates why a good sample result cannot establish a universal incentive guarantee. The comparison never changes the announced rule after voting.
5. Reuse a setup or ask for new proposals to test. The home page recalls the latest completed event with the same question and group size in the current browser, ignoring case and extra whitespace. A new event always requires new preferences.

This is a bounded experiment on a stated model. It cannot discover every relevant paper, infer constraints the group never entered, or prove arbitrary new mechanism-design theorems. The [automated mechanism design literature](https://www.cs.cmu.edu/~sandholm/amd_overview.cp03.pdf) motivates the separation between searching for a rule and verifying its properties.

## Access and privacy

Anyone with an invitation can read the title, description, options and participation counts and can claim an open spot. A per-event bearer token in local browser storage identifies each participant. Clearing site data loses that access. Anyone using the same browser profile can access its events.

Members see names, submission status, their own report and the group result. The last submission freezes all reports atomically. Joined participants never receive other people’s raw reports through the API. Public outcomes and aggregate checks may still reveal information, especially in small groups. The SQLite file contains the reports in plaintext and stores only digests of tokens. The organizer can delete the event.

## Development

```sh
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
```

- `src/events.rs` manages SQLite transactions, validation and participant views. `src/api_tests.rs` exercises the HTTP router.
- `src/mechanisms.rs`, `src/research.rs`, `src/lottery.rs` and `src/design.rs` implement the solvers and the separate rule experiment.
- `src/language.rs` contains model requests, validation and local drafting. Tests run without an API key.
- `src/examples.json` holds fictional reports. `src/examples.rs` runs the same decision engine on them.
- `static/` contains the English interface, browser interactions and [illustration](docs/illustration.md). Rebuild the binary after editing these assets.
