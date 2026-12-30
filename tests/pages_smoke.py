"""Exercise a Pages build or standalone file with Python Playwright and Chromium.

Run python3 tests/pages_smoke.py [target/pages|target/Deal.html] after building.
"""
import argparse
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from urllib.parse import unquote, urlsplit

from playwright.sync_api import expect, sync_playwright


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@contextmanager
def serve(site):
    # No API or SPA fallback. Root-relative asset paths must fail here.
    if not (site / "index.html").is_file():
        raise FileNotFoundError(f"Build the Pages site first. Missing {site / 'index.html'}")
    with TemporaryDirectory() as root:
        (Path(root) / "deal").symlink_to(site.resolve(), target_is_directory=True)
        handler = partial(StaticFiles, directory=root)
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            worker = Thread(target=server.serve_forever, daemon=True)
            worker.start()
            try:
                yield f"http://127.0.0.1:{server.server_port}/deal/"
            finally:
                server.shutdown()
                worker.join()


def offline_home(page, base, guided=False, picker=False):
    page.goto(base + ("?setup=guided" if guided else "" if picker else "?setup=talk"))
    form = ".guided-start" if guided else "#everyday [data-topic]" if picker else "form#quick"
    page.wait_for_selector(form)
    assert page.evaluate("document.body.scrollWidth <= innerWidth")
    if not base.startswith("file:"):
        # Only the first load should need a connection, even for a new discussion.
        # Poll from Python. The production CSP prohibits eval in a page timer.
        for _ in range(250):
            if page.evaluate("navigator.serviceWorker.controller?.state === 'activated'"):
                break
            page.wait_for_timeout(100)
        else:
            raise AssertionError("The offline cache never became available")
        page.context.set_offline(True)
    page.reload()
    page.wait_for_selector(form)


def quick_discussion(page, base):
    offline_home(page, base)
    notes = page.locator("#quick textarea[name=note]")
    expect(notes).to_have_count(2)
    first, second = "我只能周五。", "周三开会最好，周五也可以。"
    notes.first.fill(first)
    notes.last.fill(second)
    page.click("#suggest-now")
    expect(page.locator("#proposal h1")).to_contain_text("周五")
    expect(page.locator(".logo")).to_have_attribute("data-state", "open")

    # A proposal is editable. Adding someone should keep both original notes.
    page.click("#edit-notes")
    page.click("#add-person")
    expect(notes).to_have_count(3)
    expect(notes.nth(0)).to_have_value(first)
    expect(notes.nth(1)).to_have_value(second)
    expect(page.locator("#quick .voice-toggle")).to_have_count(3)
    notes.first.fill("我只能周三。")
    notes.last.fill("我也只能周三。")
    page.click("#suggest-now")
    expect(page.locator("#proposal h1")).to_contain_text("周三")
    expect(page.locator(".logo")).to_have_attribute("data-state", "open")
    page.click("#agree")
    result = page.locator("#settled h1")
    expect(result).to_contain_text("周三")
    expect(page.locator(".logo")).to_have_attribute("data-state", "agreed")
    url = page.url
    assert url.startswith(base + "?page=events/")
    page.reload()
    expect(result).to_contain_text("周三")
    expect(page.locator(".logo")).to_have_attribute("data-state", "agreed")
    page.get_by_role("link", name="我的讨论").click()
    expect(page.locator("#list .row")).to_have_count(1)
    page.click("#list .row")
    expect(result).to_contain_text("周三")
    expect(page).to_have_url(url)

    # Revisit the same discussion and resolve a conflict on the spot.
    page.click("#edit-notes")
    page.click("[data-remove='2']")
    notes.first.fill("我不喜欢吃火锅")
    notes.last.fill("我想吃火锅")
    page.click("#suggest-now")
    expect(page.locator("#proposal [name=plan]")).to_be_visible()
    expect(page.locator(".logo")).to_have_attribute("data-state", "open")
    page.reload()
    page.click("#agree")
    expect(page.locator("#settled")).to_have_count(0)
    plan = "去 <街角小馆> 点两份不同的菜"
    page.fill("#proposal [name=plan]", plan)
    page.click("#agree")
    expect(result).to_have_text(plan)
    expect(page).to_have_url(url)
    page.click("#settled summary")
    page.click("#delete-quick")
    page.click("#delete-final")
    expect(page.locator("#list .empty")).to_be_visible()


def discussion(page, base):
    offline_home(page, base, guided=True)
    assert page.locator(".picnic").evaluate("image => image.decode().then(() => image.naturalWidth > 0)")
    page.select_option(".composer select", "3")
    page.fill(".composer textarea", "周三我要接孩子，绝对不能开会，只能周五。")
    page.click(".composer button.btn")
    for _ in range(2):
        page.wait_for_selector("#together")
        expect(page.locator("#join-url")).to_have_count(0)
        page.click("#together")
        page.fill("#story textarea", "我希望周三开会，周五也可以。")
        page.click("#story button.btn")
    page.wait_for_selector("#confirm-plan")
    url = page.url
    assert url.startswith(base)
    page.reload()
    # The last person reviews first, then the organizer, then member two.
    for index, wednesday in enumerate(("90", "-1", "90")):
        if index:
            page.click("#pass")
        expect(page.locator('#confirm-plan [name="choice-0"]:checked')).to_have_value(wednesday)
        page.click("#confirm")
    result = page.locator("#guided h2.outcome")
    expect(result).to_have_text("周五")
    assert page.evaluate("document.body.scrollWidth <= innerWidth")
    page.reload()
    expect(result).to_have_text("周五")
    page.click("#switch")
    page.click('[data-member="0"]')
    expect(page.locator(".speaker")).to_contain_text("成员 1")
    page.click("aside summary")
    expect(page.locator("aside .personal")).to_contain_text("接孩子")
    page.get_by_role("link", name="我的讨论").click()
    expect(page.locator("#list .done")).to_have_text("已有结果")
    page.click("#list .row")
    expect(result).to_have_text("周五")
    return url


def examples(page, base):
    page.goto(base + "?setup=guided&lang=en")
    page.click("#manual")
    page.get_by_role("link", name="View methods").click()
    for kind in ("rent", "goods", "chores", "choice", "research"):
        page.click(f"#{kind} a.textlink")
        expect(page.locator(".example .check").first).to_be_visible()
        expect(page.locator(".check.failed")).to_have_count(0)
        if kind == "research":
            page.get_by_text("A longer rotation").click()
            expect(page.locator(".example h2")).to_contain_text("8-round")
            page.click("#reset")
            expect(page.locator("#reset")).to_have_count(0)
        else:
            page.go_back()


def manual(page, base):
    page.goto(base + "?setup=guided&lang=en")
    page.fill(".composer textarea", "We split $3,000 in rent. Rooms: Loft and Garden.")
    page.click("#manual")
    page.select_option(".composer select", "2")
    page.click(".composer button.btn")
    expect(page.locator("#create [name=total]")).to_have_value("3000")
    page.fill("#create [name=name]", "Sara")
    page.click("#create button.btn")
    for index, scores in enumerate(("2000,1000", "1000,2000")):
        if index:
            page.fill("#local-join [name=name]", "Sara")
            page.click("#local-join button.btn")
            expect(page.locator("#toast")).to_contain_text("already in use")
            page.fill("#local-join [name=name]", "Kai")
            page.click("#local-join button.btn")
        page.fill("#preferences textarea", scores)
        page.click("#fill")
        expect(page.locator(".numeric input").first).to_have_value(scores.split(",")[0])
        page.click("#preferences button.btn")
    expect(page.locator(".allocation strong")).to_have_text(["Sara", "Kai"])
    expect(page.locator(".allocation span")).to_have_text(["Loft", "Garden"])
    expect(page.locator(".check.failed")).to_have_count(0)
    expect(page.locator("#active-member")).to_have_value("1")
    page.select_option("#active-member", "0")
    page.wait_for_selector("#delete")
    expect(page.locator(".allocation strong")).to_have_text(["Sara", "Kai"])


def check(base):
    errors = []
    standalone = base.startswith("file:")

    def request(req):
        if standalone and req.url.startswith("data:"):
            return
        url = unquote(req.url)
        if req.method != "GET" or not req.url.startswith(base) or "/api/" in urlsplit(url).path:
            errors.append(f"Unexpected request {req.method} {req.url}")
        if any(word in url for word in ("接孩子", "周三", "周五", "Sara", "Kai")):
            errors.append(f"Discussion data in URL {req.url}")

    def response(res):
        if res.status >= 400:
            errors.append(f"{res.status} {res.url}")

    def viewer(width):
        page = browser.new_page(viewport=dict(width=width, height=920), offline=standalone)
        page.set_default_timeout(8500)
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.context.on("request", request)
        page.context.on("response", response)
        return page

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        quick = viewer(390)
        quick_discussion(quick, base)
        quick.close()
        phone = viewer(390)
        url = discussion(phone, base)
        desktop = viewer(1280)
        # A URL alone cannot transfer the original browser's local data.
        desktop.goto(url)
        desktop.wait_for_selector("main .empty")
        assert "周五" not in desktop.inner_text("main")
        phone.click("aside summary")
        phone.click("#delete")
        phone.click("#erase")
        phone.wait_for_selector("#everyday [data-topic]")
        phone.get_by_role("link", name="我的讨论").click()
        phone.wait_for_selector("#list .empty")
        phone.reload()
        phone.wait_for_selector("#list .empty")
        examples(desktop, base)
        manual(desktop, base)
        browser.close()
    assert not errors, errors
    print("Standalone browser checks passed" if standalone else "Pages browser checks passed")


def run(test):
    parser = argparse.ArgumentParser(description="Run browser checks against a Pages build or standalone file.")
    parser.add_argument("site", type=Path, nargs="?", default=Path("target/pages"))
    site = parser.parse_args().site
    if site.is_file():
        test(site.resolve().as_uri())
    else:
        with serve(site) as base:
            test(base)


if __name__ == "__main__":
    run(check)
