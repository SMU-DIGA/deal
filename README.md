# Deal

[打开 Deal 中文版](https://smu-diga.github.io/deal/?lang=zh) · [Open in English](https://smu-diga.github.io/deal/?lang=en) · [ChatGPT 桌面插件](#chatgpt-desktop-plugin)

打开网页，选一件事，再选最像你们的情况，就能看到一条可以试试的建议。比如点「分家务」和「总是同一个人在做」，两人在同一屏点出各自觉得更费力的活，就能核对怎么分。无需安装、注册、打字或轮流打分。

首页有 7 个主题、21 种情况。每种情况提供两个办法。点「复制这句」可以把商量的话带走。点「换个办法」看看另一种做法。点方案下方的结论，查看性质、适用条件和依据。要算人均费用、找共同空闲的晚上或抽签决定谁先做家务，可以直接用建议下方的小工具。

选择过程中不写入讨论记录。大家都接受时，点一次「都同意」，**Deal?** 就会变成 **Deal!**。只选定规则时，按钮会写「同意用这条规则」。默认在当前浏览器保存约定、结论和适用条件，省略逐人填写的内容和逐人比较。取消勾选「同意后保存在此浏览器」就不保存。点「我的讨论」可以查看或删除已存的约定。

### 哪些结论有保证

普通沟通建议会标明未核验公平性。核验只覆盖所选规则、列出的选项和填报数据。下面两个链接都打开空白的临时讨论，选完即可看到结果。

- [两人分三件家务](https://smu-diga.github.io/deal/?example=fair-chores&private=1&lang=zh)。假定两人责任相同，三件都能做，每人按自己的判断把负担相加。每件普通的算 1 份，费力的算 2 份。根据 [Aziz 等人的定理 8](https://cgi.cse.unsw.edu.au/~haziz/fair_mixed_journal.pdf#page=10)，存在同时满足 EF1 和帕累托效率的分配。网页穷举 8 种分法，核对有没有人想和对方整份交换，以及能否减轻一人的负担而不加重另一人的。两行都选「一样累」时，完全无嫉妒做不到，但比较时每人至多扣去自己最累的一件就能消除嫉妒（EF1）。两行都只选「倒垃圾」时，可以各做 2 份。这个规则可能让虚报者获利。例如双方都认为每件只算 1 份时，第一位原本分两件，若把后两件报成 2 份，就只分到洗碗。
- [定出游时长](https://smu-diga.github.io/deal/?example=duration&private=1&lang=zh)。在五个时长中各选一个理想值，和事先固定的 90 分钟一起取中位数。只比较时长、每人只有一个理想值且同一侧越远越不喜欢时，任何一方都无法单靠虚报获得更喜欢的结果。两人都如实报时结果帕累托有效。参见 [Moulin 的广义中位数机制](https://doi.org/10.1007/BF00128122)。网页能检查所有 25 组填报和 200 种单方改报，无法凭一次选择判断现实偏好是否单峰。
- 在带有「核对两个人都接受哪种」的情境中，双方分别勾选可以接受的办法。只从交集中选，两个都可行时优先 A，没有交集时不自动达成约定。若所有能接受的结果价值相同，其他结果与不选都计 0，单方虚报无法获利。若偏爱 B，隐瞒对 A 的支持可能改变结果。

### 如果情况比较特别

点[自己说](https://smu-diga.github.io/deal/?setup=talk&lang=zh)，可以用文字或语音把双方的难处一起讲完，也可以每人一栏，最多六人。普通模式下，点「看看建议」会把这场讨论保存在本浏览器。

[试试产品发布的例子](https://smu-diga.github.io/deal/?example=release&private=1&lang=zh)。只说「团队想赶紧发布产品，工程师担心质量和返工」，第二栏留空。页面会标出目标和顾虑。点「看看建议」，先商量怎样验证核心流程。还可以说一句「支付流程没测通就不能发」，把这个条件写进方案。点「都同意这一步」只记录对验证办法的约定，正式发布仍需另议。

还没想好选项时，先讲目标、顾虑或必须满足的条件。网页按原话分句，用本机规则和模板提出下一步。比如「总部催得急，仓库还没到货」这类描述会保留原话，请大家补充怎样才算有进展。规则可能漏掉转折或误读语气。点摘要中的一行就能改原话。一段转述只记作一条发言，系统不会据此推断双方已经同意。

两栏都空着时，点第一个麦克风，一口气说「第一位只能周五，第二位周三最好，周五也可以」。转写结束后，网页按照“第一位”和“第二位”分栏，保留可修改的文字。它不会根据声音猜测身份。

「我的理解」会在本机列出选项，区分只能选、不能选、偏好、可接受和态度不明。点复述中的某一行可回到对应原话修改。如果网页听不出选项，可以补一句「滑雪还是游泳」。也可以点「指定选项」换成自己想比较的 2 至 6 项。补充选项不会代替任何人表态。

点「看看建议」。比如，一人说「只能周五」，另一人说「周三最好，周五也可以」，网页会建议周五。大家口头同意后，点一次「都同意」，左上角的 **Deal?** 就会变成 **Deal!**。这一步记录共同决定，没有单独投票。建议不合适时，可以修改原话或说出自己的方案。

点「我的讨论」可继续上次的讨论。需要分别核对选项和底线时，可以从「其他方式与示例」进入[逐人确认](https://smu-diga.github.io/deal/?setup=guided&lang=zh)。

每份答案都写明**推荐方案、方案性质、适用范围**。点「复制答案」可以把三部分一起带走。复制的内容包含方案中的名称、分配和主动补充的约定，省略原始发言、个人评分和讨论链接。找不到可行方案时，会说明已排除哪些可能性，以及还有什么没检查。

例如，[两支乐队共用排练室](https://smu-diga.github.io/deal/?page=examples/research&lang=zh)时，双方轮流用周五，整个周期内的平均分都达标，单独一轮可能低于底线。换一组条件后，可以看到[七轮不够，八轮可行](https://smu-diga.github.io/deal/?page=examples/research&case=long&lang=zh)，或[换任何周期也达不到底线](https://smu-diga.github.io/deal/?page=examples/research&case=infeasible&lang=zh)。

「自己说」的建议只依据本地规则能识别的发言。对于自拟方案，可以核对写成独立整句的总预算、总费用（元）或总时长（分钟）。例如两人分别说「总预算至少 400 元」「总预算不超过 600 元」，方案写「总预算 500 元」，页面会说明上下限和余量。只核对同名、同单位的非负整数，不会从人均金额或复杂条件推算总额。没有核对过的性质会标明未知。

**涉及敏感内容时，请先勾选「临时讨论」或[从这里直接进入临时模式](https://smu-diga.github.io/deal/?private=1&lang=zh)。** 该次快捷讨论只保留在当前网页的内存中，不写入讨论历史。刷新或离开页面后清空。网页只允许浏览器确认可在本机处理的语音识别。若不支持本机识别，可直接输入文字。系统键盘听写可能联网，主动复制的内容仍会进入剪贴板。

普通模式也优先使用本机识别。支持语音包的浏览器可能提示「启用本机语音」，需要用户主动点击，可能联网下载。启用本身不会打开麦克风。点「同意本次在线识别」才允许浏览器将本次语音发给语音服务商处理。Deal 不保存录音。不同设备支持的语言和识别效果可能不同。

网页版在当前浏览器里计算和保存。共用这个浏览器的人都能查看回答。分享首页可以让别人独立使用，讨论记录不会随链接同步。首次联网加载并完成缓存后，支持离线缓存的浏览器可以断网使用。也可以在「怎样使用」里下载不含讨论记录的离线网页，用桌面浏览器打开。

Pick a topic and a situation to get a suggestion without typing. Tap the claim below a plan for its conditions, supporting calculations and limitations. The [three-chore worksheet](https://smu-diga.github.io/deal/?example=fair-chores&private=1&lang=en) checks all eight assignments for envy and Pareto improvements under additive reported burdens. The [trip duration rule](https://smu-diga.github.io/deal/?example=duration&private=1&lang=en) takes the median of two peaks and a preset 90 minutes. Truthful reporting is weakly dominant for single-peaked preferences. Other tools check mutual acceptance, split a bill, compare free evenings or draw lots. With saving enabled, the picker keeps the agreement and its reasoning, omitting individual reports.

For other cases, choose [In your words](https://smu-diga.github.io/deal/?setup=talk&lang=en). Describe both sides in the first field or enter one thought per person. Tap **See suggestion**. In the [release example](https://smu-diga.github.io/deal/?example=release&private=1&lang=en), local rules identify the goal and concern. You can add a condition to the proposed next step. This line is included in the copied answer. Agreement on a test plan leaves the launch decision open. Deal records agreement with a single button and collects no individual votes in this flow.

This project is inspired by [Goldman and Procaccia’s Spliddit](https://procaccia.info/wp-content/uploads/2020/03/spliddit.pdf). Navigation, guided discussions and the method library support Chinese and English. Some examples, manual flows and solver details remain in English.

## Browser edition

The [GitHub Pages site](https://smu-diga.github.io/deal/) runs the Rust solver and local drafting rules in WebAssembly. Open discussions use short excerpts to highlight goals, concerns and conditions. The rules can miss nuance. Tap a line to fix the original text. When comparing specific choices, you can supply a short list such as “skiing or swimming.” You can find saved discussions under **My events** and delete a shared decision under **Summary and notes**. There are no OpenAI calls or shared database. Links to external sources open separately.

Every answer includes a proposal or finding, what the evidence supports, and its limits. **Copy answer** includes all three, including any names in the plan. Free-form suggestions count recognizable statements. Worksheets and scored methods check properties against the reported inputs. For a custom plan, single statements such as “Total duration at most 60 minutes” and “Total duration is 45 minutes” support a local check of the stated limit. The templates require no model service. A missing result says nothing about the state of academic research.

For separate reviews, select **Methods and examples** and [Review individually](https://smu-diga.github.io/deal/?setup=guided&lang=en). In that flow, each person checks their preferences. The solver tests the proposal against the reports and shows the checks. Switch to the organizer to delete a discussion.

Tap **Voice input** and review the transcript. With both fields empty, one speaker can use “Person one … person two …” in the first microphone to fill both. Deal uses [browser speech recognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition) when available. An optional [language pack](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/install_static) may need a download. Online speech requires explicit permission for each recording. Deal does not keep recordings.

Select **Temporary** before sharing sensitive information. The quick discussion stays in page memory and clears on navigation or reload. The page will only start speech recognition when on-device processing is confirmed. Type if that route is unavailable. Keyboard dictation may use its own online service. Anything copied explicitly stays on the clipboard.

Anyone with access to the browser profile can read saved answers. Data is unencrypted and accessible to pages on the same origin. Avoid sensitive information. Clearing site data or closing a private session can erase the records. The optional standalone HTML file contains the app only. Its browser storage is separate from the hosted site and support for local file storage varies by browser.

### Build and publish

The Pages workflow builds and deploys the public files on pushes to `main`. The repository's Pages source is GitHub Actions. To reproduce the build locally with stable Rust and Python 3, run

```sh
rustup target add wasm32-unknown-unknown
python3 scripts/build_pages.py
```

Open `target/Deal.html` directly or serve `target/pages/` on localhost. The browser tests need Python Playwright and Chromium. They cover shared decisions, simulated speech input, offline creation and reload, individual reviews, examples, rent division and deletion.

```sh
cargo test --locked
node tests/median.mjs
node tests/accept.mjs
python3 -B tests/guarantees_smoke.py
python3 -B tests/guarantees_smoke.py target/Deal.html
python3 -B tests/everyday_smoke.py
python3 -B tests/everyday_smoke.py target/Deal.html
python3 -B tests/pages_smoke.py
python3 -B tests/pages_smoke.py target/Deal.html
python3 -B tests/ui_smoke.py
python3 -B tests/ui_smoke.py target/Deal.html
node tests/bounds.mjs
python3 -B tests/answer_smoke.py
python3 -B tests/answer_smoke.py target/Deal.html
python3 -B tests/conversation_smoke.py
python3 -B tests/conversation_smoke.py target/Deal.html
python3 -B tests/open_smoke.py
python3 -B tests/open_smoke.py target/Deal.html
python3 -B tests/private_voice_smoke.py
python3 -B tests/private_voice_smoke.py target/Deal.html
```

## ChatGPT desktop plugin

**本机试用**　用浏览器打开 `target/Deal-worksheet.html`，无需登录或安装插件。点「语音输入」轮流报数，或每人点「填入示例」并确认。试着切到「自由商量」约个时间。计算在本机完成，在线语音需要每次单独同意。可朗读结果，也可自行复制摘要交给 GPT。

在支持本地插件和 MCP Apps 的桌面会话里，选择 **Deal** 后试试「三个人合租，月租 3600，打开偏好表」。填好每个人的估值，点「计算方案」，再展开「查看核验依据与限制」。五种方法都能修改后重算。纯文字客户端可直接在聊天中给出评分。

插件在本机计算，无需 API 密钥。聊天内容和工具参数仍由宿主处理。安装、隐私和移除步骤见[桌面插件指南](docs/chatgpt.md)。

Build from source with stable Rust, Python 3 and Node.js (tested with Node 22). The plugin uses the same WebAssembly engine as the website. The following commands build and test it without changing your personal plugin settings.

```sh
rustup target add wasm32-unknown-unknown
python3 scripts/build_plugin.py
node tests/spoken.mjs
node tests/plugin.mjs
```

Open `target/Deal-worksheet.html` directly to try all five worksheets offline. The build also prepares `plugins/deal/` for the repo marketplace and writes `target/Deal-local.zip`. To install, follow the [desktop plugin guide](docs/chatgpt.md) from the repo root or the extracted archive. Web connections require a separate setup.

With Python Playwright and Chromium installed, run `python3 -B tests/voice_trial.py` to test the standalone page with simulated speech and `python3 -B tests/plugin_ui.py` to test the MCP resource, solver and message preview through a simulated host bridge in a sandboxed frame.

## Optional server edition

The rest of this guide covers running a server for separate browsers, invitation links, SQLite storage and optional model assistance. The Pages edition works independently.

Use a current stable Rust toolchain with Cargo. The server embeds the browser assets. SQLite is built with the application.

```sh
cargo run --locked
```

Open [Deal on this computer](http://127.0.0.1:3030). The five examples use fictional, editable preferences. They do not create records in your event database.

- [Split rent](http://127.0.0.1:3030/examples/rent) assigns three rooms and checks whether anyone would prefer to swap at the quoted rents.
- [Share a studio](http://127.0.0.1:3030/examples/research) demonstrates a veto and a two-week rotation. Compare a [case that takes eight weeks](http://127.0.0.1:3030/examples/research?case=long) with [incompatible minimums](http://127.0.0.1:3030/examples/research?case=infeasible).
- For a [manual event](http://127.0.0.1:3030/?setup=manual), try “Three of us need to split $3,600 rent. Rooms are Balcony, Garden and Loft.” Choose three people, check the draft and enter your name.

### Talk it through

1. Open the [Chinese](http://127.0.0.1:3030/?lang=zh) or [English](http://127.0.0.1:3030/?lang=en) home page. Tap a topic, type a few words or continue with “Not sure yet”. The default group size is two. Names are assigned automatically.
2. **Together on one device**, choose “Pass this device”. The second person enters their thought and joins. You can switch between participants in that browser. **Both people can see both sets of answers on a shared device.** For privacy, use separate browser profiles or devices and copy the invitation link instead.
3. Each person can start with a difficulty. Try “周三我要接孩子，绝对不能开会，只能周五。” and “我希望周三开会，周五也可以。” The first person should see a Wednesday veto. Confirming these drafts yields Friday.
4. Deal asks about one missing preference at a time. Tap a summarized answer to correct it. Prefer, Works and If needed correspond to 90, 50 and 10 points. Never rules out an option in every round. The default minimum is 50. Expand the minimum to change it. Only your explicit confirmation submits a ballot.
5. Open “Why this result?” for the reasoning and limits. If a single choice fails, Deal can preview a feasible rotation under the same reported requirements or suggest a new idea for review. Neither changes the original conclusion. For example, if one person wants hot pot and the other wants sushi, each vetoing the other’s choice, try ordering separately and eating together.
6. Add a detail or change the options without starting over. The group must confirm each revision. Unchanged answers can be reused as private drafts. The previous outcome is in Discussion details.

Local rules recognize some common times, places, meals, chores, quiet hours and explicit lists such as “选项：读书、散步”. For an unfamiliar decision you can enter your own options. The manual wizard, specialized methods and examples are available under **Methods and examples**.

Guided discussions use the **custom problem** model below with two to six concrete options. Numeric limits, dependencies, dates and other constraints expressed only in prose are not enforced automatically. Ensure each option describes a complete action, rule out options that break a hard constraint and correct any mistaken interpretation. The model does not verify that it understood the original notes. For room prices or individual item assignments, choose the corresponding manual method.

### Configuration

| Environment variable | Default | Effect |
| --- | --- | --- |
| `DEAL_ADDR` | `127.0.0.1:3030` | Host and port for the HTTP listener |
| `DEAL_DB` | `var/deal.sqlite` | SQLite file relative to the working directory. Use `:memory:` for disposable runs |
| `OPENAI_API_KEY` | Unset | Enables optional language assistance on the server |
| `OPENAI_MODEL` | `gpt-5.4-mini` | Model for structured responses |

By default, invitation links work on the host computer. For a trusted local network, bind to the host’s LAN address, for example `DEAL_ADDR=192.168.1.20:3030 cargo run --locked` using an address actually assigned to that machine. Open Deal through that address before copying links. Everyone must be able to reach the same server.

This prototype serves plain HTTP and has no user accounts, rate limits or billing controls. Keep it off the public internet. A shared deployment needs an access boundary, HTTPS, usage limits for model calls and a retention policy.

### Optional language assistance

Export `OPENAI_API_KEY` in the server environment before starting Deal. The [OpenAI API quickstart](https://developers.openai.com/api/docs/quickstart) covers key setup. When the key is missing or the service fails, local rules can match a description and parse notes. For example, use “I hate dishes and like laundry” or a comma-separated list of scores in the displayed order. Review all draft numbers before submitting.

When enabled, the following actions call the [Responses API with structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs) and `store: false`. Calls can incur provider charges.

| Action | Input sent to OpenAI |
| --- | --- |
| Guided draft, only if everyone opts in | All participants’ notes together to propose options and a question. Each individual’s note and the shared options separately to draft private responses. Revisions can repeat these calls and include the last question, options, frequency and whether the requirements were met |
| Get started or Suggest a method | Description and group size, unless a prior setup is reused |
| Draft scores | The current participant’s note, options, method and rent total |
| Explain with AI | Description, group size, options and public outcome fields, including any names in the allocation |
| Suggest new proposals | The question, options, frequency and public findings from a custom event |

Scores entered directly into the form go to the Rust app. Guided discussions store notes and hints in the local SQLite file for revision. The API returns a member’s original note and hints only with that member’s token. Shared-device mode saves both tokens in that browser profile. Shared proposals, questions and outcomes may reveal details. Avoid sensitive information. Delete the discussion to remove its record. In manual events, free-text preference notes are transient, an AI explanation is shared within the event, and follow-up proposals require a new event. An AI response cannot create a verification result.

## Decisions and guarantees

Events accept two to six people. Guided events compare two to six options and manual events accept up to ten. Each result is conditional on the reported data and the assumptions of the selected model. No method here guarantees truthful reporting.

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
5. Reuse a setup or ask for new proposals to test. Manual setup recalls the latest completed event with the same question and group size in the current browser, ignoring case and extra whitespace. A new event always requires new preferences.

This is a bounded experiment on a stated model. It cannot discover every relevant paper, infer constraints the group never entered, or prove arbitrary new mechanism-design theorems. The [automated mechanism design literature](https://www.cs.cmu.edu/~sandholm/amd_overview.cp03.pdf) motivates the separation between searching for a rule and verifying its properties.

## Access and privacy

Anyone with an invitation can read the title, description and participation counts and can claim an open spot. Guided options are visible to members only. Manual options are visible on the invitation. A per-event bearer token in local browser storage identifies each participant. Clearing site data loses that access. Anyone using the same browser profile can access its events.

Members see names, submission status, their own report and the group result. The last submission freezes all reports for that revision atomically. Joined participants never receive other people’s raw reports through the API. Public outcomes and aggregate checks may still reveal information, especially in small groups. The SQLite file contains the reports in plaintext and stores only digests of tokens. The organizer can delete the event.

## Development

```sh
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
```

- `src/events.rs` manages SQLite transactions, validation and participant views. `src/api_tests.rs` exercises the HTTP router.
- `src/events/guided.rs` manages revisions and confirmations. `src/intake.rs` drafts options and individual hints. After `cargo build --locked`, run `python3 tests/guided_smoke.py` with Python Playwright and Chromium installed to test shared-device and separate-browser sessions on a disposable local database.
- `src/mechanisms.rs`, `src/research.rs`, `src/lottery.rs` and `src/design.rs` implement the solvers and the separate rule experiment.
- `src/language.rs` contains model requests, validation and local drafting. Tests run without an API key.
- `src/examples.json` holds fictional reports. `src/examples.rs` runs the same decision engine on them.
- `static/` contains the interface, browser interactions and [illustration](docs/illustration.md). Rebuild the binary after editing these assets.
