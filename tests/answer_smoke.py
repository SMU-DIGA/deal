"""Run python3 -B tests/answer_smoke.py [target/pages|target/Deal.html] after building."""
import re

from playwright.sync_api import expect, sync_playwright

from pages_smoke import offline_home, run


def answer(page, selector, label=None):
    card = page.locator(selector).first
    for part in (".answer-heading", ".answer-property", ".answer-limit"):
        field = card.locator(part).first
        expect(field).to_be_visible()
        expect(field).to_have_text(re.compile(r"\S"))
    if label:
        expect(card.locator(".answer-heading").first).to_contain_text(label)
    assert page.evaluate("document.body.scrollWidth <= innerWidth")
    return card


def shared(page):
    def propose(first, second):
        notes = page.locator("#quick textarea[name=note]")
        notes.first.fill(first)
        notes.last.fill(second)
        page.click("#suggest-now")
        page.wait_for_selector("#proposal")

    # Capture only what the page would share, without touching the system clipboard.
    page.evaluate("""Object.defineProperty(navigator, 'clipboard', {
        value: {writeText: async text => { window.copied = text }}
    })""")
    first, second = "我只能周五。", "周三开会最好，周五也可以。"
    propose(first, second)
    proposal = answer(page, "#proposal", "推荐方案")
    expect(proposal.locator("h1")).to_have_text("周五")
    expect(proposal.locator(".answer-property")).to_contain_text("2")
    proposal.locator("button.copy-answer").click()
    copied = page.evaluate("window.copied")
    assert "周五" in copied and "2" in copied and first not in copied and second not in copied
    for part in (".answer-property", ".answer-limit"):
        assert "".join(proposal.locator(part).text_content().split()) in "".join(copied.split())
    assert page.url not in copied
    expect(page.locator(".logo")).to_have_attribute("data-state", "open")
    page.click("#agree")
    settled = answer(page, "#settled", "共同决定")
    original = settled.locator(".answer-property").inner_text()

    # Reopen a record saved before the text evidence fields existed.
    page.evaluate("""() => {
        const id = new URLSearchParams(location.search).get("page").split("/").pop()
        const key = Object.keys(localStorage).find(k => k.endsWith(':' + id))
        const record = JSON.parse(localStorage[key])
        const {notes, suggestions, question, decision} = record.quick
        record.quick = {notes, suggestions, question, decision}
        localStorage[key] = JSON.stringify(record)
    }""")
    page.reload()
    answer(page, "#settled", "共同决定")
    expect(settled.locator("h1")).to_have_text("周五")
    expect(settled.locator(".answer-property")).not_to_have_text(original)

    page.click("#edit-notes")
    propose("我想吃火锅，寿司也行", "寿司可以")
    prop = proposal.locator(".answer-property")
    expect(proposal.locator("h1")).to_have_text("寿司")
    both = prop.inner_text()
    page.click("#next-option")
    expect(proposal.locator("h1")).to_have_text("火锅")
    expect(prop).not_to_have_text(both)
    one = prop.inner_text()
    page.click("#custom-plan")
    page.fill("[name=plan]", "各自带饭")
    page.click("#agree")
    answer(page, "#settled", "共同决定")
    assert settled.locator(".answer-property").inner_text() not in (both, one)

    page.click("#edit-notes")
    propose("总预算不超过 600 元。", "总预算至少 400 元。")
    page.fill("[name=plan]", "总预算 500 元。")
    expect(prop).to_contain_text("500")
    page.fill("[name=plan]", "总预算 700 元。")
    expect(prop).to_contain_text("超出")


def check(base):
    errors = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        page = browser.new_page(viewport={"width": 390, "height": 850}, offline=base.startswith("file:"))
        page.set_default_timeout(8500)
        page.on("pageerror", lambda error: errors.append(str(error)))
        offline_home(page, base)
        shared(page)
        page.goto(base + "?setup=guided")
        page.fill(".guided-start textarea", "周三不行，只能周五。")
        page.click(".guided-start button.btn")
        page.click("#together")
        page.fill("#story textarea", "周三最好，周五也可以。")
        page.click("#story button.btn")
        page.click("#confirm")
        page.click("#pass")
        page.click("#confirm")
        guided = answer(page, "#guided .result")
        expect(guided.locator("h2.outcome")).to_have_text("周五")
        for kind in ("rent", "goods", "chores", "choice", "research", "research&case=long"):
            page.goto(base + "?page=examples/" + kind)
            card = answer(page, ".example .result")
            if kind.startswith("research"):
                expect(card.locator("h2")).to_contain_text(re.compile(r"8\s*轮" if "long" in kind else r"2\s*轮"))
        page.goto(base + "?page=examples/research&case=infeasible")
        failure = answer(page, ".example .result", "当前结论")
        expect(failure.locator(".answer-property")).to_contain_text(re.compile(r"10\s*分"))
        browser.close()
    assert not errors, errors
    print("Answer template checks passed")


if __name__ == "__main__":
    run(check)
