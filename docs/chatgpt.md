# Deal 0.3 · 本机试用与 ChatGPT 桌面插件

## 先在浏览器试一轮

解压 `Deal-local.zip`，双击最外层的 **Deal-worksheet.html**。从源码构建后，这个文件在 `target/` 目录。单独复制这一个文件也可以用。无需登录 ChatGPT、安装插件、配置密钥或运行服务器。

1. 默认是「分房租 → 轮流说」。每人依次点「语音输入」，按阳台房、花园房、小房间的顺序报三个数。点「停止」，核对每间房的金额，需要时直接改文字，再确认。也可以依次点「填入示例」和确认按钮，体验全部三轮。
2. 试试 A 说「一千六百，一千一百，九百」，B 说「1300，1400，900」，C 说「1350，1050，1200」。每人的总数都是 3600。分配结果应为 A 住阳台房付 1400，B 住花园房付 1200，C 住小房间付 1000。
3. 点「朗读结果」可使用设备上已有的对应语言语音。点「修改偏好」可以重说一轮。在「填写表格」里可以改名字、房间、人数和租金。改完再回「轮流说」核对。
4. 试试左上角的「自由商量」。两人分别说「我只能周五」和「我周三最好，周五也可以」，逐人确认后会建议周五。本机规则可能漏掉条件，请和每个人核对。这里的建议没有经过公平性核验。

**语音和隐私**　打字、核对和计算可以断网完成。识别优先用浏览器的本机语音包，首次下载可能需要联网。若无法确认本机识别可用，只有点「同意本次在线识别」后，浏览器才可能把这次音频交给它的语音服务商。浏览器不支持麦克风时可以打字或用系统听写，系统听写也可能联网。共用设备的人可以回看彼此的输入，刷新页面会清空本次讨论。

**按需交给 GPT**　结果下方展开「复制给 GPT 的摘要」。核对后可复制，自己粘贴到聊天中。独立文件不会自动联系 GPT。摘要不附逐人评分或整份记录，可能含代号、金额和从发言中提取的选项。

## 在对话中试用

安装本地插件后（步骤见下方），在支持插件的桌面会话中选择 **Deal**。如果当前会话支持[语音和插件](https://help.openai.com/en/articles/20001274-chatgpt-voice)，可以说「帮我们分房租，一次问一个人。复述给我确认，最后再算并念出结果」。说话人先报代号。语音由聊天应用处理，插件本身不打开麦克风。具体功能取决于客户端和账号。也可以用听写或打字。

下面两句话可以分别试算和打开偏好表。

> @Deal 帮我们分配洗碗和拖地。按这个顺序，甲的负担是 80、20，乙是 30、90。

> @Deal 我们三个人合租，月租 3600，房间有阳台房、花园房和小房间。打开偏好表。

第一例会建议甲拖地、乙洗碗。第二例需要先收齐每个人对三个房间的估值，每人一行，每行总和为 3600。计算只依据填报的偏好。聊天中的建议不会代替任何人同意。

## 使用交互表格

支持 [MCP Apps](https://developers.openai.com/plugins/build/chatgpt-ui) 的客户端可以在对话中显示表格。只支持文字的客户端可以按选项顺序在聊天里输入评分。离线文件也可用来试算，与对话互相独立。

1. 点表头修改选项，点第一列修改代号。用加减按钮调整人数和选项数。
2. 分物品时，分数越高表示越想要。分家务时，分数越高表示越费力。共同选择按满意度计分。三者都用 0 到 100 的整数。
3. 在「核对底线」里，点 ⊘ 表示完全不能接受，再点一次撤销。只有允许按整个周期的平均分核对时才选择「允许轮换」。每轮都排除否决项。
4. 点「计算方案」，展开「查看核验依据与限制」阅读结论、条件和英文证明。点「修改偏好」可以保留原值并重算。聊天应用会经由工具调用接收提交的表格。
5. 直接从对话计算时，GPT 可以根据工具结果解释。表格重算后，可展开「预览并请 GPT 解释」，核对后点「发送到当前对话」。客户端没有提供发送功能时，可以复制摘要。此步骤只控制额外发送的摘要，聊天应用已处理之前的输入及工具参数。

## 本地安装

需要 Node.js（已用 22 测试）。如果拿到的是 **Deal-local.zip**，完整解压并保留隐藏的 `.agents` 目录。安装包已经包含计算程序。从源码安装时，先按仓库 README 构建插件，确认 `plugins/deal/` 下的 `deal.wasm` 和 `worksheet.html` 均已生成。

安装时用支持 `codex plugin` 的 CLI 在仓库根目录或解压目录运行以下命令。它们会把本地目录和插件添加到当前用户的 Codex 配置。

```sh
codex plugin marketplace add .
codex plugin add deal@deal-local
```

也可在支持[本地插件目录](https://developers.openai.com/plugins/build/plugins)的桌面应用中打开项目，重启后在插件目录选 **Deal Local → Deal** 安装。安装后新建本地会话，用 `@` 选择 Deal。请保留本地目录。宿主会缓存已安装的副本，重新构建后需更新或重新安装才能使用新版。

## 隐私范围

插件使用标准输入输出（MCP stdio）在本机调用网页同款 WebAssembly 引擎。计算无需 API 密钥，不启动 HTTP 服务，不读取网页历史，不写入 SQLite。聊天内容和工具参数仍由聊天应用处理，建议用甲、乙等代号。插件没有多人私密投票功能。若只想在本机处理，请打开独立文件并使用打字或本机语音。

## Installation and use

For a private trial, open **Deal-worksheet.html** directly in a browser. Try **Use example** and confirm each turn. Typed input and calculations work offline. Speech recognition depends on local language packs or explicit permission for each online attempt. Keyboard dictation may also use a network service. Readback uses a local voice when available. Reload to clear the discussion. Review and copy the summary to share it manually. The standalone page never contacts GPT.

The local plugin uses Node.js and the same Rust solver as the browser. Extract the full archive, including the hidden `.agents` folder. From the extracted directory, run the two Codex CLI commands above. No npm install, API key or Deal server is required. In a new local thread, try “@Deal split chores. In order of dishes and mopping, A reports burdens 80 and 20, B reports 30 and 90.” The expected result assigns mopping to A and dishes to B.

In a compatible chat, use the host's voice or dictation and ask Deal to confirm each person's input before calculating. The host processes chat messages and submitted tool arguments. After recalculating in the worksheet, preview the summary and use **Send to this chat** if supported, or copy it. Summaries can contain names, options and amounts.

This package is for local execution. For ChatGPT on the web, see [Connect and test your plugin](https://developers.openai.com/plugins/deploy/connect-chatgpt) for supported remote connections and secure tunnels. The GitHub Pages URL serves a static site and cannot act as an MCP endpoint.

## 移除本地插件

如需移除，通过插件目录卸载，或用下列命令移除插件和本地目录配置。源代码和网页版讨论记录会保留。

```sh
codex plugin remove deal@deal-local
codex plugin marketplace remove deal-local
```
