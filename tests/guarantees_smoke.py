"""Run python3 -B tests/guarantees_smoke.py [target/pages|target/Deal.html]."""
import json
import re
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from everyday_smoke import STORAGE, topic
from pages_smoke import offline_home, run
from ui_smoke import header


def open_details(page, selector):
    if not page.locator(selector).evaluate("el => el.open"):
        page.click(selector + " summary")


def select(page, row, value):
    btn = page.locator(f'button[data-row="{row}"][data-value="{value}"]')
    btn.click()
    expect(btn).to_have_attribute("aria-pressed", "true")


def claim(page, status, pattern=r"\S"):
    expect(page.locator(".explain")).to_have_attribute("data-status", status)
    expect(page.locator("#claim")).to_have_text(re.compile(pattern))
    assert page.evaluate("document.body.scrollWidth <= innerWidth")


def evidence(page, author):
    open_details(page, ".explain")
    source = page.locator("#reason .proof-link")
    expect(source).to_be_visible()
    expect(source).to_contain_text(author)
    expect(source).to_have_attribute("href", re.compile("^https://"))
    assert page.evaluate("document.body.scrollWidth <= innerWidth")
    return page.locator("#reason .witness")


def chores(page):
    original = page.evaluate(STORAGE)
    topic(page, "chores")
    page.click('[data-situation="0"]')
    claim(page, "conditional")
    open_details(page, ".check-tool")
    select(page, 0, 3)
    expect(page.locator("#agree")).to_be_disabled()
    select(page, 1, 3)
    claim(page, "checked", "EF1")
    lines = evidence(page, "Aziz")
    expect(lines).to_have_count(2)
    expect(page.locator(".answer-property")).to_contain_text("8")
    # Only the third task is hard for both. Now a 2 vs 2 split is possible.
    select(page, 0, 2)
    select(page, 1, 2)
    claim(page, "checked", r"EF(?!1)")
    expect(page.locator("#claim")).not_to_contain_text("EF1")
    expect(page.locator("#agree")).to_be_enabled()
    header(page)
    label = page.inner_text("#claim")
    plan = page.inner_text("#proposal h1")
    copy = page.locator("#reason .copy-answer").get_attribute("data-answer")
    assert label in copy and plan in copy
    assert all(line not in copy for line in lines.all_inner_texts())
    assert page.evaluate(STORAGE) == original
    page.click("#agree")
    expect(page.locator("#settled h1")).to_have_text(plan)
    storage, session = page.evaluate(STORAGE)
    assert session == original[1]
    key, = storage.keys() - original[0].keys()
    record = json.loads(storage[key])
    assert record["quick"]["everyday"]["certificate"]["headline"] == label
    assert not record["quick"]["notes"]
    assert not re.search(r'"(lines|reports|burdens|comparisons|rows)"\s*:', storage[key])
    page.reload()
    expect(page.locator("#settled h1")).to_have_text(plan)
    header(page, agreed=True)
    claim(page, "checked")
    expect(page.locator("#claim")).to_have_text(label)
    expect(evidence(page, "Aziz")).to_have_count(0)
    expect(page.locator("#reason .copy-answer")).to_have_attribute("data-answer", re.compile("EF"))


def duration(page, base):
    page.goto(base + "?private=1&lang=en")
    topic(page, "plans", english=True)
    original = page.evaluate(STORAGE)
    page.click('[data-situation="2"]')
    claim(page, "conditional")
    open_details(page, ".check-tool")
    select(page, 0, 0)
    select(page, 1, 3)
    claim(page, "checked")
    expect(page.locator("#proposal h1")).to_contain_text("90")
    expect(evidence(page, "Moulin").first).to_contain_text("120")
    expect(page.locator("#reason")).to_contain_text("200")
    select(page, 1, 1)
    expect(page.locator("#proposal h1")).to_contain_text("60")
    header(page, english=True)
    page.click("#agree")
    expect(page.locator("#settled h1")).to_contain_text("60")
    header(page, agreed=True, english=True)
    assert page.evaluate(STORAGE) == original
    page.reload()
    expect(page.locator("#everyday [data-topic]")).to_have_count(7)
    expect(page.locator("#settled")).to_have_count(0)


def veto(page, base):
    page.goto(base + "?private=1&lang=zh")
    topic(page, "meal")
    page.click('[data-situation="0"]')
    claim(page, "guide")
    page.click("#another")
    second = page.inner_text("#proposal h1")
    page.click("#another")
    open_details(page, ".check-tool")
    select(page, 0, 0)
    expect(page.locator("#agree")).to_be_disabled()
    select(page, 1, 0)
    claim(page, "conflict")
    expect(page.locator("#agree")).to_be_disabled()
    header(page)
    select(page, 0, 2)
    select(page, 1, 3)
    claim(page, "checked", "B")
    expect(page.locator("#proposal h1")).to_have_text(second)
    expect(page.locator("#agree")).to_be_enabled()
    page.click("#clear-check")
    claim(page, "guide")
    expect(page.locator('[aria-pressed="true"]')).to_have_count(0)


def examples(page, base):
    for name, kind, a, b, expected in (
        ("fair-chores", "chores", 3, 3, "EF1"),
        ("duration", "median", 0, 3, "单峰"),
    ):
        page.goto(base + "?page=methods&lang=zh")
        link = page.locator(f'.method-worksheets a[href*="example={name}"]')
        link.click()
        expect(page).to_have_url(base + f"?example={name}&private=1&lang=zh")
        expect(page.locator(f'.check-tool[data-kind="{kind}"][open]')).to_be_visible()
        claim(page, "conditional")
        expect(page.locator('[aria-pressed="true"]')).to_have_count(0)
        initial = page.evaluate(STORAGE)
        select(page, 0, a)
        select(page, 1, b)
        claim(page, "checked", expected)
        page.click("#agree")
        expect(page.locator("#settled")).to_be_visible()
        assert page.evaluate(STORAGE) == initial
        page.reload()
        claim(page, "conditional")
        expect(page.locator('[aria-pressed="true"]')).to_have_count(0)


def check(base):
    errors = []

    def request(req):
        if not req.url.startswith("data:") and (
            req.method != "GET" or not req.url.startswith(base) or "/api/" in urlsplit(req.url).path
        ):
            errors.append(f"Unexpected request {req.method} {req.url}")

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        page = browser.new_page(viewport={"width": 320, "height": 740}, offline=base.startswith("file:"))
        page.set_default_timeout(8500)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.context.on("request", request)
        offline_home(page, base, picker=True)
        chores(page)
        duration(page, base)
        veto(page, base)
        examples(page, base)
        browser.close()
    assert not errors, errors
    print("Guarantee, evidence and privacy checks passed")


if __name__ == "__main__":
    run(check)
