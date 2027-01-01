"""Run python3 -B tests/plugin_ui.py [path/to/plugins/deal] after building."""
import json
import sys
from itertools import count
from pathlib import Path
from subprocess import PIPE, Popen

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
TOOLS = dict(rent="deal_split_rent", goods="deal_divide_goods", chores="deal_split_chores",
             choice="deal_choose_option", research="deal_check_proposals")

# Only the host bridge is simulated. The iframe and all solver replies come from MCP.
HOST = """({html, tool, args, result}) => {
  window.deliveries = []
  const frame = document.createElement('iframe')
  frame.sandbox = 'allow-scripts'
  frame.style = 'width:100%; height:850px; border:0'
  const send = data => frame.contentWindow.postMessage({jsonrpc:'2.0', ...data}, '*')
  window.onmessage = async event => {
    if (event.source !== frame.contentWindow) return
    const {id, method, params} = event.data
    if (method === 'ui/initialize') {
      send({id, result: {
        protocolVersion:params.protocolVersion,
        hostInfo:{name:'deal-test', version:'1.0'}, hostCapabilities:{serverTools:{},message:{text:{}}},
        hostContext:{theme:'light', locale:'en-US', displayMode:'inline', toolInfo:{id:1, tool}}
      }})
    } else if (method === 'ui/notifications/initialized') {
      send({method:'ui/notifications/tool-input', params:{arguments:args}})
      send({method:'ui/notifications/tool-result', params:result})
    } else if (method === 'tools/call') {
      send({id, result:await window.forwardTool(params)})
    } else if (method === 'ui/message') {
      window.deliveries.push(params)
      send({id, result:{}})
    }
  }
  frame.srcdoc = html
  document.body.replaceChildren(frame)
}"""


def exercise(page, rpc):
    errors, calls = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda request: errors.append(request.url))
    page.set_content("<style>body{margin:0}</style>")
    tools = {tool["name"]: tool for tool in rpc("tools/list")["tools"]}
    uri = tools["deal_open_worksheet"]["_meta"]["ui"]["resourceUri"]
    html = rpc("resources/read", {"uri": uri})["contents"][0]["text"]
    assert "SpeechRecognition" not in html

    def forward(params):
        calls.append(params)
        return rpc("tools/call", params)

    page.expose_function("forwardTool", forward)
    ui = page.frame_locator("iframe")
    result = ui.locator("#result")

    def open_tool(name, args):
        initial = rpc("tools/call", {"name": name, "arguments": args})
        assert not initial.get("isError"), initial
        page.evaluate(HOST, dict(html=html, tool=tools[name], args=args, result=initial))
        return initial.get("structuredContent")

    def check_width():
        assert ui.locator("html").evaluate("el => el.scrollWidth <= innerWidth")

    def edit():
        button = ui.locator("#edit")
        if button.is_visible():
            button.click()

    examples = json.loads((ROOT / "src/examples.json").read_text())
    for kind, name in TOOLS.items():
        sample = examples[kind]
        args = dict(options=sample["options"], reports=sample["reports"])
        if kind == "rent":
            args["total"] = sample["total"]
        if kind == "research":
            args["one_time"] = False
        if kind == "goods":
            args["options"][0] = "<i id=bad-label>Desk</i>"
        output = open_tool(name, args)
        expect(result).to_contain_text(output["allocations"][0]["items"][0])
        assert not page.evaluate("window.deliveries.length")
        expect(ui.locator("#bad-label")).to_have_count(0)
        evidence = ui.locator("#evidence")
        if not evidence.evaluate("el => el.open"):
            evidence.locator("summary").first.click()
        assert len(evidence.inner_text()) > len(evidence.locator("summary").first.inner_text())
        check_width()
        edit()
        expect(ui.locator('[data-score="0-1"]')).to_have_value(str(sample["reports"][0]["values"][1]))
        check_width()

    open_tool("deal_open_worksheet", dict(kind="chores", language="zh", people=2, options=["洗碗", "拖地"]))
    expect(ui.locator("input[data-score]")).to_have_count(4)
    for field in ui.locator("input[data-score]").all():
        expect(field).to_have_value("")
    assert not calls
    previous = ""
    for i, values in enumerate(([80, 20, 30, 90], [20, 80, 90, 30])):
        if i:
            edit()
        for index, value in enumerate(values):
            ui.locator(f'[data-score="{index // 2}-{index % 2}"]').fill(str(value))
        expect(result).to_be_hidden()
        ui.locator("#calculate").click()
        expect(result).to_be_visible()
        expect(result).to_contain_text("洗碗")
        assert len(calls) == i + 1 and calls[i]["name"] == TOOLS["chores"]
        rows = calls[i]["arguments"]["reports"]
        assert [row["values"] for row in rows] == [values[:2], values[2:]]
        assert previous != result.inner_text()
        previous = result.inner_text()
        assert page.evaluate("window.deliveries.length") == i
        ui.locator("#handoff summary").click()
        preview = ui.locator("#handoff-preview").input_value()
        assert "洗碗" in preview and all(str(v) not in preview for v in values)
        send = ui.locator("#handoff-send")
        expect(send).to_be_enabled()
        if not i:
            send.click()
            expect(ui.locator("#handoff-status")).to_contain_text("已提交")
            expect(send).to_be_disabled()
            ui.locator("#language").click()
            expect(send).to_be_disabled()
            ui.locator("#language").click()
            assert page.evaluate("window.deliveries") == [
                dict(role="user", content=[dict(type="text", text=preview)])]
        else:
            assert preview != page.evaluate("window.deliveries[0].content[0].text")
        check_width()

    open_tool("deal_open_worksheet", dict(kind="rent", language="zh", total=1000, options=["大房", "小房"]))
    for i, value in enumerate([600, 350, 450, 550]):
        ui.locator("input[data-score]").nth(i).fill(str(value))
    ui.locator("#calculate").click()
    expect(ui.locator("#error")).to_contain_text("少 50")
    assert len(calls) == 2
    ui.locator('[data-score="0-1"]').fill("400")
    ui.locator("#calculate").click()
    expect(result).to_contain_text("1000")
    assert calls[-1]["arguments"]["total"] == 1000

    open_tool("deal_open_worksheet", dict(kind="research", language="zh", options=["甲团", "乙团"]))
    for i, value in enumerate([80, 0, 0, 80]):
        ui.locator("input[data-score]").nth(i).fill(str(value))
    ui.locator('[data-floor="0"]').fill("10")
    ui.locator('[data-floor="1"]').fill("70")
    ui.locator("#calculate").click()
    expect(result).to_contain_text("没有一项能让大家都达标")
    edit()
    ui.locator("#frequency").select_option("repeat")
    ui.locator("#calculate").click()
    expect(result).to_contain_text("每 8 轮")
    expect(result).to_contain_text("乙团 × 7")
    edit()
    ui.locator(".veto button").nth(1).click()
    ui.locator(".veto button").nth(2).click()
    ui.locator("#calculate").click()
    expect(result).to_contain_text("每个方案都有人否决")
    assert calls[-1]["arguments"]["reports"][0]["values"] == [80, -1]
    ui.locator("#language").click()
    expect(result).to_contain_text("Every option has a veto")
    check_width()
    assert not errors, errors


def run(plugin):
    ids = count()
    with Popen(["node", plugin / "server.mjs"], stdin=PIPE, stdout=PIPE, text=True) as server:
        def rpc(method, params=None):
            message = dict(jsonrpc="2.0", method=method, params=params or {})
            if method != "notifications/initialized":
                message["id"] = next(ids)
            print(json.dumps(message), file=server.stdin, flush=True)
            if "id" in message:
                reply = json.loads(server.stdout.readline())
                assert reply["id"] == message["id"] and "result" in reply, reply
                return reply["result"]

        ui = {"io.modelcontextprotocol/ui": {"mimeTypes": ["text/html;profile=mcp-app"]}}
        rpc("initialize", dict(protocolVersion="2025-11-25", capabilities=dict(extensions=ui),
                               clientInfo=dict(name="deal-ui-test", version="1.0")))
        rpc("notifications/initialized")
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch()
            exercise(browser.new_page(viewport=dict(width=360, height=900), offline=True), rpc)
            browser.close()
    print("Deal worksheet passed all five methods and editing in a sandboxed iframe")


if __name__ == "__main__":
    run(Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "plugins/deal")
