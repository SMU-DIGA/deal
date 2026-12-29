"""Run python3 -B tests/ui_smoke.py [target/pages|target/Deal.html] after building."""
import re

from playwright.sync_api import expect, sync_playwright

from pages_smoke import offline_home, run


# Only Mandarin has a local language pack. English needs explicit consent.
# No microphone, OS permission prompt or remote recognition service is used.
MOCK_SPEECH = """
window.SpeechRecognition = window.webkitSpeechRecognition = class extends EventTarget {
  processLocally = false
  static async available({langs, processLocally}) {
    return processLocally && langs[0] === 'zh-CN' ? 'available' : 'unavailable'
  }
  emit(type, data = {}) {
    const event = Object.assign(new Event(type), data)
    this['on' + type]?.(event)
    this.dispatchEvent(event)
  }
  start() { window.recorder = this; this.emit('start') }
  stop() { this.stopped = true; this.emit('end') }
  abort() { this.aborted = true; this.emit('end') }
  say(text, isFinal = false) {
    const result = Object.assign([{transcript: text}], {isFinal})
    this.emit('result', {results: [result], resultIndex: 0})
  }
}
if (new URLSearchParams(location.search).has('no-speech')) {
  delete window.SpeechRecognition
  delete window.webkitSpeechRecognition
}
"""


def header(page, agreed=False, english=False):
    nav = ["Home", "My events", "Methods"] if english else ["首页", "我的讨论", "方法库"]
    expect(page.locator("nav a")).to_have_text(nav)
    expect(page.locator("nav a:visible")).to_have_count(len(nav))
    expect(page.locator("nav [aria-current=page]")).to_have_count(1)
    expect(page.locator(".logo")).to_have_attribute("data-state", "agreed" if agreed else "open")
    expect(page.locator(".logo .symbol")).to_have_text("!" if agreed else "?")
    expect(page.locator(".logo .punctuation")).to_be_visible()
    expect(page).to_have_title(re.compile(r"^Deal! · .+" if agreed else r"^Deal\? · .+"))
    assert page.evaluate("document.body.scrollWidth <= innerWidth"), page.url


def quick_voice(page, base):
    offline_home(page, base)
    header(page)
    turns = page.locator("#together, #pass, #switch, #confirm-plan, #confirm, .reply, #preferences")
    expect(turns).to_have_count(0)
    notes = page.locator("#quick textarea[name=note]")
    microphones = page.locator("#quick .voice-toggle")
    expect(notes).to_have_count(2)
    expect(microphones).to_have_count(2)
    for index, note in enumerate(("我只能周五。", "周三开会最好，周五也可以。")):
        microphone = microphones.nth(index)
        microphone.click()
        expect(microphone).to_have_attribute("aria-pressed", "true")
        assert page.evaluate("recorder.lang === 'zh-CN' && recorder.processLocally && !recorder.continuous")
        page.evaluate("note => recorder.say(note, true)", note)
        if index == 0:
            page.evaluate("recorder.emit('end')")  # A pause ends a short utterance.
        else:
            microphone.click()
            assert page.evaluate("recorder.stopped")
        expect(microphone).to_have_attribute("aria-pressed", "false")
        expect(notes.nth(index)).to_have_value(note)

    # There is one proposal for everyone and only one group decision.
    page.click("#suggest-now")
    expect(page.locator("#proposal h1")).to_contain_text("周五")
    expect(turns).to_have_count(0)
    header(page)
    page.click("#agree")
    expect(page.locator("#settled h1")).to_contain_text("周五")
    expect(page.locator("#agree")).to_have_count(0)
    expect(turns).to_have_count(0)
    header(page, agreed=True)


def discussion(page, base):
    page.goto(base + "?setup=guided")
    page.wait_for_selector(".guided-start")
    header(page)
    field = page.locator(".composer textarea")
    field.fill("选项：")
    page.click(".composer .voice-toggle")
    expect(page.locator(".voice-toggle")).to_have_attribute("aria-pressed", "true")
    assert page.evaluate("recorder.lang === 'zh-CN' && recorder.processLocally")
    page.evaluate("recorder.say('读')")
    expect(field).to_have_value(re.compile(r"选项：\s*读$"))
    page.evaluate("recorder.say('读书、散步', true); recorder.stop()")
    expect(field).to_have_value(re.compile(r"选项：\s*读书、散步$"))
    expect(field).to_be_editable()
    page.click(".composer button.btn")
    page.click("#together")
    header(page)
    page.click("#story .voice-toggle")
    expect(page.locator("#story .voice-toggle")).to_have_attribute("aria-pressed", "true")
    page.evaluate("recorder.say('不要保存')")
    page.click("#story .voice-cancel")
    assert page.evaluate("recorder.aborted")
    expect(page.locator("#story textarea")).to_have_value("")
    page.click("#story .voice-toggle")
    expect(page.locator("#story .voice-toggle")).to_have_attribute("aria-pressed", "true")
    page.evaluate("recorder.say('我还没想好', true)")
    page.click("#story .voice-toggle")
    expect(page.locator("#story textarea")).to_have_value("我还没想好")
    page.click("#story button.btn")

    # Both respond, but neither option works for everyone. A suggested
    # rotation must not count as agreement until both explicitly confirm it.
    for turn, choices in enumerate((("勉强", "喜欢"), ("喜欢", "勉强"))):
        if turn:
            page.click("#pass")
        for j, choice in enumerate(choices):
            page.locator(".reply").nth(j).get_by_text(choice, exact=True).click()
        page.click("#confirm")
    page.wait_for_selector("#rotation")
    header(page)
    page.click("#rotation button")
    for reduced in (False, True):
        if reduced:
            page.emulate_media(reduced_motion="reduce")
            page.click("#edit-model")
            page.click("#model button.btn")
        page.click("#confirm")
        page.click("#pass")
        header(page)
        # Count distinct SVG paths rather than assuming an animation duration.
        page.locator(".punctuation path").evaluate("""path => {
          const marks = window.marks = new Set([path.getAttribute('d')])
          new MutationObserver(() => marks.add(path.getAttribute('d')))
            .observe(path, {attributes:true, attributeFilter:['d']})
        }""")
        page.click("#confirm")
        expect(page.locator("h2.outcome")).to_contain_text("2 轮")
        header(page, agreed=True)
        shapes = page.locator(".logo").evaluate("""async logo => {
          await Promise.all(logo.getAnimations({subtree:true}).map(a => a.finished))
          await new Promise(requestAnimationFrame)
          const final = logo.querySelector('.punctuation path').getAttribute('d')
          if (final === marks.values().next().value || final.includes('NaN')) return 0
          return marks.size
        }""")
        assert shapes == 2 if reduced else shapes > 2

    for label, target in (("我的讨论", "#list .row"), ("方法库", ".library")):
        page.locator("nav").get_by_text(label, exact=True).click()
        page.wait_for_selector(target)
        header(page)
    page.click("#rent a.textlink")
    page.wait_for_selector(".example")
    header(page)
    page.click("#reuse")
    page.wait_for_selector("#create")
    header(page)
    expect(page.locator("#create .voice-toggle").first).to_be_visible()
    # Rent templates already have a title and a total. Dictation must replace
    # these defaults, not append text or silently parse a mixed amount.
    page.click("#money .voice-toggle")
    page.evaluate("recorder.say('三六零零', true); recorder.stop()")
    expect(page.locator("#money input")).to_have_value("3600")
    page.click("#money .voice-toggle")
    page.evaluate("recorder.say('3200 或 3500', true); recorder.stop()")
    expect(page.locator("#money input")).to_have_value("3600")
    page.click('[aria-label="语音输入 · 讨论标题"]')
    page.evaluate("recorder.say('新家', true); recorder.stop()")
    expect(page.locator('[name=title]')).to_have_value("新家")


def fallbacks(page, base):
    page.goto(base + "?setup=guided&lang=en")
    page.wait_for_selector(".guided-start")
    header(page, english=True)
    page.fill(".composer textarea", "Keep this")
    page.click(".voice-toggle")
    page.wait_for_selector(".voice-allow")
    assert page.evaluate("!window.recorder")
    page.click(".voice-allow")
    assert page.evaluate("recorder.lang === 'en-US' && !recorder.processLocally")
    page.evaluate("recorder.emit('error', {error: 'not-allowed'}); recorder.stop()")
    expect(page.locator(".voice-message")).to_contain_text("keyboard")
    expect(page.locator(".composer textarea")).to_have_value("Keep this")
    page.goto(base + "?setup=guided&lang=zh&no-speech")
    page.click(".voice-toggle")
    expect(page.locator(".voice-message")).to_contain_text("键盘")
    expect(page.locator(".composer textarea")).to_be_focused()


def check(base):
    errors = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        for width, test in ((390, quick_voice), (390, discussion), (1280, fallbacks)):
            page = browser.new_page(viewport=dict(width=width, height=900), offline=base.startswith("file:"))
            page.set_default_timeout(8500)
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.add_init_script(MOCK_SPEECH)
            test(page, base)
            page.close()
        browser.close()
    assert not errors, errors
    print("Navigation, agreement and simulated voice checks passed")


if __name__ == "__main__":
    run(check)
