"""Run python3 -B tests/conversation_smoke.py [target/pages|target/Deal.html] after building."""
import re
from urllib.parse import unquote, urlsplit

from playwright.sync_api import expect, sync_playwright

from pages_smoke import offline_home, run
from ui_smoke import MOCK_SPEECH


FRIDAY = ("我只能周五。", "周三开会最好，周五也可以。")


def live_notes(page):
    notes = page.locator("#quick textarea[name=note]")
    expect(notes).to_have_count(2)
    # A labelled utterance may fill two empty seats. Wait for the final
    # transcript, and never overwrite an existing second note.
    mic = page.locator("#quick .voice-toggle").first
    mic.click()
    page.evaluate("recorder.say('第一位只能周五，第二位周三最好周五也可以')")
    expect(notes.last).to_have_value("")
    page.evaluate("recorder.stop()")
    expect(notes.first).to_have_value("只能周五")
    expect(notes.last).to_have_value("周三最好周五也可以")
    expect(page.locator("#understood")).to_contain_text("周五")
    notes.first.fill("")
    mic.click()
    page.evaluate("recorder.say('第一位只能周二，第二位只能周一',true); recorder.stop()")
    expect(notes.last).to_have_value("周三最好周五也可以")
    notes.first.fill(FRIDAY[0])
    notes.last.fill(FRIDAY[1])
    summary = page.locator("#understood")
    expect(summary).to_be_visible()
    first = summary.locator('[data-note="0"]')
    second = summary.locator('[data-note="1"]')
    expect(first).to_contain_text(re.compile("只能.*周五"))
    expect(second).to_contain_text(re.compile("更喜欢.*周三.*可以.*周五"))
    first.click()
    expect(notes.first).to_be_focused()
    notes.first.fill("我只能周四。")
    expect(summary).to_contain_text("周四")
    notes.first.fill(FRIDAY[0])
    expect(summary).not_to_contain_text("周四")
    for size in range(3, 7):
        page.click("#add-person")
        expect(notes).to_have_count(size)
        notes.last.fill("周五可以。")
    expect(page.locator("#add-person")).to_be_hidden()
    expect(summary.locator("[data-note]")).to_have_count(6)
    expect(notes.first).to_have_value(FRIDAY[0])
    assert page.evaluate("document.body.scrollWidth <= innerWidth")
    for index in range(5, 1, -1):
        page.click(f'[data-remove="{index}"]')

    notes.first.fill("我想去滑雪")
    notes.last.fill("我想去游泳")
    expect(summary).to_contain_text("滑雪")
    expect(summary).to_contain_text("游泳")
    expect(page.locator("[name=clarification]")).to_have_count(0)

    # A clarification supplies candidates without adding another participant.
    notes.first.fill("今天我更想滑雪")
    notes.last.fill("要我选的话我喜欢游泳")
    clarification = page.locator("[name=clarification]")
    expect(clarification).to_be_visible()
    microphone = page.locator(".voice-field:has([name=clarification]) .voice-toggle")
    expect(microphone).to_be_visible()
    expect(microphone).to_be_enabled()
    clarification.fill("滑雪还是游泳")
    expect(first).to_contain_text(re.compile("更喜欢.*滑雪"))
    expect(second).to_contain_text(re.compile("更喜欢.*游泳"))
    expect(summary).not_to_contain_text("周五")
    page.click("#suggest-now")
    expect(page.locator("#proposal h1")).to_have_text(re.compile("^(滑雪|游泳)$"))
    saved_url = page.url
    page.reload()
    page.click("#edit-notes")
    expect(notes).to_have_count(2)
    expect(clarification).to_have_value("滑雪还是游泳")
    expect(summary.locator("[data-note]")).to_have_count(2)
    return saved_url


def temporary(page, base, saved_url):
    # Protect the existing discussion as well as the new private conversation.
    page.goto(base + "?setup=talk")
    page.wait_for_selector("#quick")
    snapshot = "() => [location.href, history.length, history.state, {...localStorage}, {...sessionStorage}]"
    original = page.evaluate(snapshot)
    page.check("#private-session")
    expect(page.locator("#main[data-private]")).to_be_visible()
    notes = page.locator("#quick textarea[name=note]")
    notes.first.fill(FRIDAY[0])
    notes.last.fill(FRIDAY[1])
    expect(page.locator("#understood")).to_contain_text("周五")
    assert page.evaluate(snapshot) == original
    for button, result, state in (("#suggest-now", "#proposal", "open"), ("#agree", "#settled", "agreed")):
        page.click(button)
        expect(page.locator(result + " h1")).to_have_text("周五")
        expect(page.locator(".logo")).to_have_attribute("data-state", state)
        assert page.evaluate(snapshot) == original
    page.reload()
    expect(page.locator("#settled")).to_have_count(0)
    expect(notes.first).to_have_value("")
    expect(notes.last).to_have_value("")
    page.get_by_role("link", name="我的讨论").click()
    expect(page.locator("#list .row")).to_have_count(1)
    page.click("#list .row")
    expect(page).to_have_url(saved_url)
    page.goto(base + "?setup=talk&private=1&lang=zh")
    expect(page.locator("#private-session")).to_be_checked()
    expect(page.locator("#main[data-private]")).to_be_visible()
    expect(page.locator("#new")).to_have_attribute("href", re.compile("private=1"))


def check(base):
    errors = []

    def request(req):
        if req.url.startswith("data:"):
            return
        url = unquote(req.url)
        if req.method != "GET" or not req.url.startswith(base) or "/api/" in urlsplit(url).path:
            errors.append(f"Unexpected request {req.method} {req.url}")
        if any(word in url for word in ("周三", "周四", "周五", "滑雪", "游泳")):
            errors.append("Conversation text in request URL")

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        page = browser.new_page(viewport={"width": 390, "height": 850}, offline=base.startswith("file:"))
        page.set_default_timeout(8500)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.context.on("request", request)
        page.add_init_script(MOCK_SPEECH)
        offline_home(page, base)
        saved_url = live_notes(page)
        temporary(page, base, saved_url)
        browser.close()
    assert not errors, errors
    print("Live conversation and temporary session checks passed")


if __name__ == "__main__":
    run(check)
