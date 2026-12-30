"""Exercise speech routing without a microphone, downloads or a remote service."""
from playwright.sync_api import expect, sync_playwright

from pages_smoke import offline_home, run
from ui_smoke import MOCK_SPEECH


SPEECH_PACK = MOCK_SPEECH + """
window.pack = {status:'downloadable', checks:[], installs:[], starts:[]}
SpeechRecognition.available = async options => {
  pack.checks.push(options)
  if (pack.status === 'blocked') throw new DOMException('Policy blocked')
  return pack.status
}
SpeechRecognition.install = async options => {
  pack.installs.push(options)
  return new Promise(resolve => { pack.finishInstall = resolve })
}
const start = SpeechRecognition.prototype.start
SpeechRecognition.prototype.start = function () {
  pack.starts.push(this.processLocally)
  start.call(this)
}
"""


def check(base):
    errors = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        page = browser.new_page(viewport=dict(width=360, height=800), offline=base.startswith("file:"))
        page.set_default_timeout(8500)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.add_init_script(SPEECH_PACK)
        offline_home(page, base)
        note = page.locator("#quick [name=note]").first
        actions = page.locator("#quick .voice-field").first
        mic = actions.locator(".voice-toggle")
        allow = actions.locator(".voice-allow")
        install = actions.locator(".voice-install")
        cancel = actions.locator(".voice-cancel")
        message = actions.locator(".voice-message")
        private = page.locator("#private-session")
        assert page.evaluate("!pack.checks.length && !pack.installs.length && !pack.starts.length")
        note.fill("原话")
        mic.click()
        expect(install).to_be_visible()
        expect(allow).to_be_visible()
        expect(message).to_contain_text("语音服务商")
        assert page.evaluate("!pack.installs.length && !pack.starts.length")
        cancel.click()
        expect(note).to_have_value("原话")

        # An unavailable local route needs a new opt-in for every normal turn.
        page.evaluate("pack.status = 'unavailable'")
        mic.click()
        expect(allow).to_be_visible()
        assert page.evaluate("!pack.starts.length")
        allow.click()
        assert page.evaluate("pack.starts") == [False]
        page.evaluate("recorder.say('别保存');")
        cancel.click()
        expect(note).to_have_value("原话")
        mic.click()
        expect(allow).to_be_visible()
        assert page.evaluate("pack.starts") == [False]
        private.check()
        expect(page.locator("#main[data-private]")).to_be_visible()
        expect(allow).to_be_hidden()

        # Private sessions fail closed on browser policy blocks and missing packs.
        for status in ("blocked", "unavailable", "downloading"):
            page.evaluate("value => pack.status = value", status)
            mic.click()
            expect(message).to_contain_text("键盘")
            expect(allow).to_be_hidden()
            expect(install).to_be_hidden()
            assert page.evaluate("!pack.installs.length && pack.starts.length === 1")
        note.fill("保留文字")
        page.evaluate("pack.status = 'downloadable'")
        mic.click()
        expect(allow).to_be_hidden()
        assert page.evaluate("document.body.scrollWidth <= innerWidth")
        install.click()
        expect(message).to_contain_text("麦克风未开启")
        assert page.evaluate("pack.installs") == [{"langs": ["zh-CN"], "processLocally": True}]
        page.evaluate("pack.finishInstall(false)")
        expect(message).to_contain_text("未启用")
        expect(allow).to_be_hidden()
        expect(note).to_have_value("保留文字")
        assert page.evaluate("pack.starts") == [False]

        # Finishing a dismissed prompt has no effect on the field.
        mic.click()
        install.click()
        cancel.click()
        page.evaluate("pack.finishInstall(true)")
        expect(actions.locator(".voice-feedback")).to_be_hidden()
        expect(note).to_have_value("保留文字")
        # A completed download never opens the microphone without a fresh click.
        mic.click()
        install.click()
        page.evaluate("pack.status='available'; pack.finishInstall(true)")
        expect(message).to_contain_text("已就绪")
        assert page.evaluate("pack.starts") == [False]
        mic.click()
        expect(message).to_contain_text("本机识别")
        assert page.evaluate("pack.starts") == [False, True]
        page.evaluate("recorder.say('周五', true); recorder.stop()")
        expect(note).to_have_value("保留文字周五")
        mic.click()
        page.evaluate("recorder.emit('error', {error:'service-not-allowed'})")
        expect(message).to_contain_text("键盘")
        expect(allow).to_be_hidden()
        assert page.evaluate("pack.starts") == [False, True, True]
        assert page.evaluate("pack.checks.every(o=>o.processLocally && o.langs[0]==='zh-CN')")
        assert page.evaluate("document.body.scrollWidth <= innerWidth")
        browser.close()
    assert not errors, errors
    print("Speech privacy and language pack checks passed")


if __name__ == "__main__":
    run(check)
