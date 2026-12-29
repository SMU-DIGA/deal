"""Run after cargo build --locked with Python Playwright and Chromium installed."""
import os
import subprocess
from pathlib import Path

from playwright.sync_api import sync_playwright, expect


def check(base):
    errors = []
    captures = Path("test-results")
    captures.mkdir(exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()

        def viewer(width):
            page = browser.new_page(viewport=dict(width=width, height=920))
            page.set_default_timeout(8500)
            page.on("pageerror", lambda err: errors.append(str(err)))
            return page

        def shot(page, name):
            assert page.evaluate("document.body.scrollWidth <= innerWidth"), name
            page.screenshot(path=captures / f"guided-{name}.png", full_page=True)

        def answer(page, index, choice):
            page.locator(".reply").nth(index).get_by_text(choice, exact=True).click()

        def confirm(page):
            page.click("#confirm-plan button.btn")

        a, b = viewer(1320), viewer(390)
        a.goto(base+"?lang=zh")
        a.wait_for_selector(".guided-start")
        shot(a, "home")
        a.fill(".composer textarea", "周三我要接孩子，绝对不能开会，只能周五。")
        a.click(".composer button.btn")
        url = a.input_value("#join-url")
        assert a.url == url
        b.goto(url)
        b.wait_for_selector("#story")
        assert "接孩子" not in b.inner_text("body")
        shot(b, "invite")
        b.fill("#story textarea", "我希望周三开会，周五也可以。")
        b.click("#story button.btn")
        a.wait_for_selector("#confirm-plan")
        b.wait_for_selector("#confirm-plan")
        assert a.input_value('[name="choice-0"]:checked') == "-1"
        assert b.input_value('[name="choice-0"]:checked') == "90"
        shot(a, "review")
        shot(b, "phone-review")
        confirm(a)
        a.wait_for_selector("#edit-report")
        assert not a.locator(".result").count()
        confirm(b)
        for page in (a, b):
            expect(page.locator(".result > .outcome").first).to_contain_text("周五", timeout=8000)
        a.locator(".result > details > summary").first.click()
        shot(a, "outcome")
        shot(b, "phone-outcome")

        # Replace the shared model. A previous ballot must have no effect.
        b.click("#edit-model")
        b.select_option("[name=frequency]", "repeat")
        b.fill('[aria-label="方案 1"]', "读书")
        b.fill('[aria-label="方案 2"]', "散步")
        b.click("#model button.btn")
        for page in (a, b):
            page.wait_for_selector("#confirm-plan")
            assert not page.locator(".reply input:checked").count()
            assert page.locator("#confirm").is_hidden()
            assert page.locator(".reply:visible").count() == 1
        for page, choices in [(a, ["喜欢", "勉强"]), (b, ["勉强", "喜欢"])]:
            for j, choice in enumerate(choices):
                answer(page, j, choice)
            confirm(page)
        for page in (a, b):
            expect(page.locator(".result > h2").first).to_contain_text("2 轮", timeout=8000)
            assert "上一轮" in page.text_content("aside")
        shot(b, "rotation")

        # Keep previous choices as private hints. Stricter minimums should
        # trigger an impossibility certificate covering every cycle length.
        a.click("#edit-model")
        a.click("#model button.btn")
        for page in (a, b):
            page.wait_for_selector("#confirm-plan")
            assert page.locator(".reply input:checked").count() == 2
            page.click(".rule-note summary")
            page.fill("#confirm-plan input[name=floor]", "60")
            confirm(page)
        for page in (a, b):
            expect(page.locator(".result > h2").first).to_contain_text("增加轮数", timeout=8000)
            expect(page.locator(".result > p").first).to_contain_text("10 分")
        b.locator(".result > details > summary").first.click()
        shot(b, "impossible")

        # A vague English opening should lead to a manageable follow-up.
        b.goto(base+"?lang=en")
        b.wait_for_selector(".guided-start")
        shot(b, "phone-home")
        b.get_by_text("Not sure yet", exact=True).click()
        b.click(".composer button.btn")
        a.goto(b.input_value("#join-url"))
        a.fill("#story textarea", "I'm not sure either.")
        a.click("#story button.btn")
        a.wait_for_selector("#story #edit-model")
        a.get_by_text("Split chores", exact=True).click()
        a.click("#story button.btn")
        a.wait_for_selector("#confirm-plan")
        assert a.locator("fieldset.reply").count() == 3
        for width in [320, 375, 768, 880, 1024, 1280]:
            a.set_viewport_size(dict(width=width, height=920))
            assert a.evaluate("document.body.scrollWidth <= innerWidth"), width

        # Two invitees open the same link before either claims a seat.
        a.goto(base+"?lang=zh")
        a.select_option(".composer select", "3")
        a.get_by_text("约时间", exact=True).click()
        a.click(".composer button.btn")
        url = a.input_value("#join-url")
        c = viewer(820)
        for page in (b, c):
            page.goto(url)
            page.get_by_text("还说不清", exact=True).click()
        for page in (b, c):
            page.click("#story button.btn")
        for page in (a, b, c):
            page.wait_for_selector("#story #edit-model")
            assert "成员 3" in page.text_content("aside")
        c.get_by_text("上午", exact=True).click()
        c.click("#story button.btn")
        c.wait_for_selector("#story p b")
        c.get_by_text("下午", exact=True).click()
        c.click("#story button.btn")
        for page in (a, b, c):
            page.wait_for_selector("#confirm-plan")
            assert page.locator(".reply legend").all_inner_texts() == ["上午", "下午"]
        c.close()

        # One device, two separate ballots. They can explicitly switch sides,
        # verify a proposed rotation, and keep the original infeasibility result
        # until a change is requested.
        a.goto(base+"?lang=zh")
        a.fill(".composer textarea", "选项：读书、散步")
        a.click(".composer button.btn")
        a.click("#together")
        assert "双方都能" in a.inner_text("#story")
        assert "读书" not in a.inner_text("main")
        a.fill("#story textarea", "我还没想好")
        a.click("#story button.btn")
        a.wait_for_selector("#confirm-plan")
        shot(a, "one-question")
        answer(a, 0, "勉强")
        answer(a, 1, "喜欢")
        confirm(a)
        a.click("#pass")
        a.wait_for_selector("#confirm-plan")
        assert a.locator(".reply input:checked").count() == 0
        answer(a, 0, "喜欢")
        answer(a, 1, "勉强")
        confirm(a)
        a.wait_for_selector("#rotation")
        expect(a.locator(".result > h2").first).to_contain_text("没有一项")
        shot(a, "preview")
        a.click("#rotation button")
        a.wait_for_selector("#confirm-plan")
        assert a.locator(".reply:visible").count() == 0
        confirm(a)
        a.click("#pass")
        a.wait_for_selector("#confirm-plan")
        confirm(a)
        expect(a.locator(".result > h2").first).to_contain_text("2 轮")
        a.click("#another-thought")
        a.fill("#story textarea", "想试试图书馆")
        a.click("#story button.btn")
        a.wait_for_selector("#confirm-plan")
        assert not a.locator(".result").count()
        a.locator("aside summary").click()
        assert "我还没想好" in a.inner_text(".personal")
        assert "想试试图书馆" in a.inner_text(".personal")

        # A pair of vetoes can be resolved with one new idea and no typing.
        a.goto(base+"?lang=zh")
        a.fill(".composer textarea", "我想吃火锅")
        a.click(".composer button.btn")
        a.click("#together")
        a.fill("#story textarea", "我想吃寿司")
        a.click("#story button.btn")
        answer(a, 0, "绝对不行")
        confirm(a)
        a.click("#pass")
        answer(a, 1, "绝对不行")
        confirm(a)
        expect(a.locator("#next-idea")).to_contain_text("各自点餐")
        shot(a, "another-idea")
        a.click("#next-idea button")
        for turn in range(2):
            a.wait_for_selector("#confirm-plan")
            assert a.locator(".reply:visible").count() == 1
            answer(a, 2, "可以")
            confirm(a)
            if turn == 0:
                a.click("#pass")
        expect(a.locator(".result > h2").first).to_contain_text("各自点餐")
        a.click('nav a[href^="/events"]')
        a.wait_for_selector(".event-list")
        assert "已有结果" in a.inner_text("#list")

        # The existing manual wizard remains accessible.
        a.goto(base+"?lang=en")
        a.fill(".composer textarea", "We split $3,000 in rent. Rooms: Loft and Garden.")
        a.click("#manual")
        a.click(".composer button.btn")
        assert a.input_value("input[name=total]") == "3000"
        browser.close()
        assert not errors, errors
        print("Guided browser checks passed")


if __name__ == "__main__":
    env = dict(os.environ, DEAL_ADDR="127.0.0.1:0", DEAL_DB=":memory:", OPENAI_API_KEY="")
    with subprocess.Popen(["./target/debug/deal"], stdout=subprocess.PIPE, text=True, env=env) as server:
        try:
            line = server.stdout.readline()
            assert "http://" in line, line
            check(line.split()[-1])
        finally:
            server.terminate()
