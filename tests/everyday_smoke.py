"""Run python3 -B tests/everyday_smoke.py [target/pages|target/Deal.html] after building."""
import re
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from pages_smoke import offline_home, run
from ui_smoke import header


TOPICS = ("meal", "time", "chores", "money", "quiet", "plans", "tradeoff")
STORAGE = "() => [{...localStorage}, {...sessionStorage}]"


def topic(page, name, english=False):
    expect(page.locator("#everyday [data-topic]")).to_have_count(len(TOPICS))
    header(page, english=english)
    page.click(f'#everyday [data-topic="{name}"]')
    expect(page.locator("[data-situation]")).to_have_count(3)
    header(page, english=english)


def proposal(page, english=False):
    heading = page.locator("#proposal h1")
    say = page.locator(".say-line")
    for field in (heading, say, page.locator("#agree"), page.locator("#another")):
        expect(field).to_be_visible()
        expect(field).to_have_text(re.compile(r"\S"))
    header(page, english=english)
    return heading.inner_text(), say.inner_text()


def explore(page):
    original = page.evaluate(STORAGE)
    for name in TOPICS:
        topic(page, name)
        for index in range(3):
            # Selecting a situation should be enough, even without a keyboard or microphone.
            page.click(f'[data-situation="{index}"]')
            first, line = proposal(page)
            page.click("#another")
            second, other_line = proposal(page)
            assert first != second and line != other_line, (name, index)
            page.click("#back-choice")
            expect(page.locator("[data-situation]")).to_have_count(3)
        page.click("#back-choice")
    assert page.evaluate(STORAGE) == original


def agreement(page):
    topic(page, "chores")
    page.click('[data-situation="0"]')
    page.click("#another")
    chosen, _ = proposal(page)
    page.click("#agree")
    settled = page.locator("#settled h1")
    expect(settled).to_have_text(chosen)
    header(page, agreed=True)
    page.reload()
    expect(settled).to_have_text(chosen)
    header(page, agreed=True)
    page.get_by_role("link", name="我的讨论").click()
    expect(page.locator("#list .row")).to_have_count(1)
    page.click("#list .row")
    expect(settled).to_have_text(chosen)
    return chosen


def refinements(page, base):
    original = page.evaluate(STORAGE)
    page.evaluate("""Object.defineProperty(navigator, 'clipboard', {
        value: {writeText: async text => { window.copied = text }}
    })""")
    topic(page, "money")
    page.click('[data-situation="0"]')
    page.click('.tool-split summary')
    page.fill('[name=amount]', '0.005')
    expect(page.locator('[name=amount]')).to_have_attribute("aria-invalid", "true")
    page.fill('[name=amount]', '10')
    page.select_option('[name=count]', "3")
    heading, line = proposal(page)
    assert "3.34" in heading and "3.33" in heading
    page.click('.copy-line')
    assert page.evaluate("window.copied") == line
    page.click('.explain summary')
    page.click('.explain .copy-answer')
    answer = page.evaluate("window.copied")
    assert heading in answer and "方案性质" in answer and "适用范围" in answer
    page.uncheck("#keep-choice")
    page.click("#another")
    page.click("#another")
    expect(page.locator("[name=amount]")).to_have_value("10")
    expect(page.locator("#keep-choice")).not_to_be_checked()
    page.click("#agree")
    expect(page.locator("#settled h1")).to_have_text(heading)
    assert page.evaluate(STORAGE) == original

    page.goto(base)
    topic(page, "time")
    page.click('[data-situation="0"]')
    page.click('.tool-time summary')
    cells = page.locator(".tool-time td label")
    cells.nth(0).click()
    cells.nth(4).click()
    expect(page.locator("#proposal h1")).to_contain_text("没找到共同时间")
    cells.nth(3).click()
    expect(page.locator("#proposal h1")).to_contain_text("晚上")
    expect(page.locator("#proposal h1")).not_to_contain_text("午休")
    page.go_back()
    expect(page.locator("[data-situation]")).to_have_count(3)
    page.go_back()
    topic(page, "chores")
    page.click('[data-situation="1"]')
    page.click(".tool-draw")
    drawn, _ = proposal(page)
    page.click("#another")
    page.click("#another")
    expect(page.locator(".tool-draw")).to_be_disabled()
    expect(page.locator("#proposal h1")).to_have_text(drawn)
    assert page.evaluate(STORAGE) == original
    page.goto(base)


def temporary(page, base, saved):
    page.goto(base + "?private=1&lang=zh")
    page.wait_for_selector("#everyday [data-topic]")
    original = page.evaluate(STORAGE)
    topic(page, "tradeoff")
    page.click('[data-situation="0"]')
    chosen, _ = proposal(page)
    page.click("#agree")
    expect(page.locator("#settled h1")).to_have_text(chosen)
    header(page, agreed=True)
    assert page.evaluate(STORAGE) == original
    page.reload()
    expect(page.locator("#everyday [data-topic]")).to_have_count(len(TOPICS))
    expect(page.locator("#settled")).to_have_count(0)
    header(page)
    page.get_by_role("link", name="我的讨论").click()
    expect(page.locator("#list .row")).to_have_count(1)
    page.click("#list .row")
    expect(page.locator("#settled h1")).to_have_text(saved)


def check(base):
    errors = []

    def request(req):
        if req.url.startswith("data:"):
            return
        if req.method != "GET" or not req.url.startswith(base) or "/api/" in urlsplit(req.url).path:
            errors.append(f"Unexpected request {req.method} {req.url}")

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        page = browser.new_page(viewport={"width": 320, "height": 740}, offline=base.startswith("file:"))
        page.set_default_timeout(8500)
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.context.on("request", request)
        offline_home(page, base, picker=True)
        explore(page)
        refinements(page, base)
        saved = agreement(page)
        temporary(page, base, saved)
        page.goto(base)
        page.click("#lang")
        topic(page, "plans", english=True)
        page.click('[data-situation="0"]')
        proposal(page, english=True)
        page.goto(base)
        page.click("#talk")
        expect(page.locator("#quick")).to_be_visible()
        browser.close()
    assert not errors, errors
    print("Everyday topics, alternatives, agreement and privacy checks passed")


if __name__ == "__main__":
    run(check)
