"""Run python3 -B tests/open_smoke.py [target/pages|target/Deal.html] after building."""
from urllib.parse import unquote, urlsplit

from playwright.sync_api import expect, sync_playwright

from answer_smoke import answer
from pages_smoke import offline_home, run
from ui_smoke import MOCK_SPEECH


RELEASE = ("团队想赶紧发布产品", "工程师担心质量和返工")
DETAIL = "支付流程没测通就不能发"


def dictate(page, selector, text):
    microphone = page.locator(f".voice-field:has({selector}) .voice-toggle").first
    microphone.click()
    expect(microphone).to_have_attribute("aria-pressed", "true")
    assert page.evaluate("recorder.processLocally")
    page.evaluate("s => { recorder.say(s, true); recorder.stop() }", text)
    expect(page.locator(selector).first).to_have_value(text)


def release_proposal(page):
    summary = page.locator("#understood")
    for text in ("目标", "顾虑", *RELEASE):
        expect(summary).to_contain_text(text)
    expect(page.locator("[name=clarification]")).to_have_count(0)
    page.click("#suggest-now")
    proposal = answer(page, "#proposal")
    expect(proposal.locator("h1")).to_contain_text("发布")
    expect(proposal.locator("[name=detail]")).to_be_editable()
    expect(page.locator(".logo")).to_have_attribute("data-state", "open")
    return proposal


def single_account(page):
    page.check("#private-session")
    snapshot = "() => [location.href, history.state, history.length, {...localStorage}, {...sessionStorage}]"
    original = page.evaluate(snapshot)
    dictate(page, "[name=note]", "，".join(RELEASE))
    expect(page.locator("#quick [name=note]").last).to_have_value("")
    proposal = release_proposal(page)
    dictate(page, "[name=detail]", DETAIL)
    expect(page.locator(".logo")).to_have_attribute("data-state", "open")

    # A supplementary condition belongs to the proposal. Raw accounts stay private.
    page.evaluate("""Object.defineProperty(navigator, 'clipboard', {
        value: {writeText: async text => { window.copied = text }}
    })""")
    proposal.locator(".copy-answer").click()
    copied = page.evaluate("window.copied")
    assert DETAIL in copied and "发布" in copied
    assert all(note not in copied for note in RELEASE) and page.url not in copied
    assert page.evaluate(snapshot) == original
    page.click("#agree")
    expect(answer(page, "#settled")).to_contain_text(DETAIL)
    expect(page.locator(".logo")).to_have_attribute("data-state", "agreed")
    assert page.evaluate(snapshot) == original
    page.reload()
    expect(page.locator("#quick [name=note]").first).to_have_value("")
    expect(page.locator("#settled")).to_have_count(0)


def separate_accounts(page):
    notes = page.locator("#quick [name=note]")
    for index, note in enumerate(RELEASE):
        notes.nth(index).fill(note)
    release_proposal(page)
    page.click("#agree")  # The supplementary condition is optional.
    expect(answer(page, "#settled").locator("h1")).to_contain_text("发布")
    page.reload()
    expect(page.locator(".logo")).to_have_attribute("data-state", "agreed")
    page.click("#edit-notes")
    for index, note in enumerate(RELEASE):
        expect(notes.nth(index)).to_have_value(note)

    # An incidental weekday should not turn a constraint into a scheduling choice.
    notes.last.fill("")
    notes.first.fill("我想周六请朋友来家里，室友怕吵醒孩子，晚上八点后不能在家聚会")
    summary = page.locator("#understood")
    expect(summary).to_contain_text("室友怕吵醒孩子")
    expect(summary).to_contain_text("晚上八点后不能在家聚会")
    expect(page.locator("[name=clarification]")).to_have_count(0)
    page.click("#suggest-now")
    proposal = answer(page, "#proposal")
    expect(proposal.locator("h1")).not_to_have_text("周六")
    expect(proposal.locator("h1")).not_to_contain_text("发布")
    expect(proposal.locator("label[for=detail]")).to_contain_text("晚上八点后不能在家聚会")
    page.click("#edit-notes")
    expect(notes).to_have_count(2)
    notes.first.fill("我只能周五。")
    notes.last.fill("周三开会最好，周五也可以。")
    expect(summary).to_contain_text("周五")
    page.click("#suggest-now")
    expect(page.locator("#proposal h1")).to_have_text("周五")
    expect(page.locator("[name=detail]")).to_have_count(0)


def other_contexts(page, base):
    page.goto(base + "?lang=zh&private=1&example=release")
    expect(page.locator("#private-session")).to_be_checked()
    release_proposal(page)
    page.fill("#detail", DETAIL)
    page.click("#custom-plan")
    page.click("#custom-plan")
    expect(page.locator("#detail")).to_have_value(DETAIL)

    for text, expected, excluded in (
        ("团队想赶紧发布产品，工程师担心返工，禁止让任何人试用", "核对发布条件", "小范围发布"),
        ("团队不急着发布，工程师不担心质量，只担心返工", "改善", "小范围发布"),
        ("总部催得急，仓库还没到货", "改善", "发布"),
        ("我想把空房改成书房，家人希望保留客房", "目标", "发布"),
    ):
        page.click("#edit-notes")
        page.locator("[name=note]").first.fill(text)
        page.click("#suggest-now")
        proposal = answer(page, "#proposal")
        expect(proposal.locator("h1")).to_contain_text(expected)
        expect(proposal.locator("h1")).not_to_contain_text(excluded)
        expect(proposal.locator("[name=detail]")).to_have_value("")
        expect(page.locator(".logo")).to_have_attribute("data-state", "open")

    page.goto(base + "?lang=en&private=1&example=release")
    expect(page.locator("#understood")).to_contain_text("Concern")
    page.click("#suggest-now")
    expect(answer(page, "#proposal").locator("h1")).to_contain_text("limited release")


def check(base):
    errors = []

    def request(req):
        if req.url.startswith("data:"):
            return
        url = unquote(req.url)
        if req.method != "GET" or not req.url.startswith(base) or "/api/" in urlsplit(url).path:
            errors.append(f"Unexpected request {req.method} {req.url}")
        if any(word in url for word in ("返工", "支付流程", "室友", "周五")):
            errors.append("Conversation text in request URL")

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        page = browser.new_page(viewport={"width": 390, "height": 850}, offline=base.startswith("file:"))
        page.set_default_timeout(8500)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.context.on("request", request)
        page.add_init_script(MOCK_SPEECH)
        offline_home(page, base)
        single_account(page)
        separate_accounts(page)
        other_contexts(page, base)
        browser.close()
    assert not errors, errors
    print("Open discussion, spoken conditions and privacy checks passed")


if __name__ == "__main__":
    run(check)
