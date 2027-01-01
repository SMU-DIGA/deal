"""Exercise the standalone HTML with a simulated microphone, speaker and clipboard."""
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from ui_smoke import MOCK_SPEECH

ROOT = Path(__file__).resolve().parents[1]
MOCK_OUTPUT = """
Object.defineProperty(navigator, 'clipboard', {value:{writeText: async text => window.copied = text}})
window.SpeechSynthesisUtterance = class {constructor(text) {this.text = text}}
Object.defineProperty(window, 'speechSynthesis', {value:{
  getVoices() {return [{lang:'en-US',localService:false},{lang:'zh-CN',localService:true}]},
  speak(msg) {window.spoken = msg.text},
  cancel() {window.cancelled = true}
}})
"""


def exercise(page, file):
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.on('request', lambda req: errors.append(req.url[:100]) if not req.url.startswith('file:') else None)
    page.set_default_timeout(3500)
    page.add_init_script(MOCK_SPEECH + MOCK_OUTPUT)
    page.goto(file.resolve().as_uri())
    page.locator('#app').wait_for()
    assert not page.evaluate('window.recorder || window.spoken || window.copied')
    note = page.locator('#turn-note')
    mic = page.locator('.voice-toggle')
    confirm = page.locator('#confirm-turn')
    result = page.locator('#outcome')
    method = page.locator('#method')

    def check_width():
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')

    def say(text):
        mic.click()
        expect(mic).to_have_attribute('aria-pressed', 'true')
        assert page.evaluate("recorder.lang === 'zh-CN' && recorder.processLocally")
        page.evaluate('text => recorder.say(text)', text)
        expect(confirm).to_be_disabled()
        page.evaluate('text => recorder.say(text, true)', text)
        mic.click()
        expect(note).to_have_value(text)
        expect(result).to_be_hidden()

    check_width()
    page.screenshot(path=ROOT / 'target/voice-trial.png', full_page=True)
    note.fill('1600,1000,900')
    expect(confirm).to_be_disabled()
    expect(page.locator('.turn-error')).to_contain_text('少 100')
    note.fill('')
    say('一千六百，一千一百，九百')
    expect(page.locator('.interpretation span')).to_have_text(['阳台房 1600', '花园房 1100', '小房间 900'])
    confirm.click()
    expect(note).to_have_value('')
    mic.click()
    page.evaluate("recorder.say('一千三百')")
    page.locator('[data-seat="2"]').click()
    assert page.evaluate('recorder.aborted')
    page.evaluate("recorder.say('过期输入', true)")
    expect(note).to_have_value('')
    page.locator('[data-seat="1"]').click()
    note.fill('')
    say('1300，1400，900')
    confirm.click()
    page.locator('#sample-turn').click()
    expect(note).to_have_value('1350，1050，1200')
    confirm.click()
    expect(result).to_contain_text('推荐方案')
    for price in ['1400', '1200', '1000']:
        expect(result).to_contain_text(price)
    page.locator('#listen').click()
    assert page.evaluate("spoken.includes('阳台房') && !spoken.includes('1600')")
    page.locator('#listen').click()
    assert page.evaluate('cancelled')
    page.locator('#handoff summary').click()
    expect(page.locator('#handoff-send')).to_have_count(0)
    preview = page.locator('#handoff-preview').input_value()
    assert '1400' in preview and not any(s in preview for s in ('1600', '1100', '1350', '一千六百'))
    assert not page.evaluate('window.copied')
    page.locator('#handoff-copy').click()
    assert page.evaluate('window.copied') == preview
    check_width()
    page.screenshot(path=ROOT / 'target/voice-result.png', full_page=True)
    page.locator('#edit').click()
    expect(page.locator('#handoff-preview')).to_have_count(0)
    note.fill('新发言')
    page.locator('#table-mode').click()
    expect(page.locator('[data-score="2-0"]')).to_have_value('')
    expect(page.locator('[data-score="0-0"]')).to_have_value('1600')
    page.locator('#total').fill('3400')
    page.locator('#voice-mode').click()
    expect(page.locator('[data-seat="0"]')).to_have_text('A')

    page.set_viewport_size(dict(width=390, height=840))
    method.select_option('talk')
    page.locator('#turns .stepper button').last.click()
    page.locator('[data-seat="2"]').click()
    note.fill('不保留这条')
    confirm.click()
    page.locator('#turns .stepper button').first.click()
    page.locator('#turns .stepper button').last.click()
    expect(page.locator('[data-seat="2"]')).to_have_text('C')
    page.locator('#turns .stepper button').first.click()
    say('我只能周五。')
    confirm.click()
    say('我周三最好，周五也可以。')
    check_width()
    page.screenshot(path=ROOT / 'target/voice-mobile.png', full_page=True)
    confirm.click()
    expect(result).to_contain_text('周五')
    summary = page.locator('#handoff-preview').input_value()
    assert '周五' in summary and '我只能' not in summary and '周三' not in summary and '没有核验' in summary
    page.locator('#edit').click()
    note.fill('我不同意周五')
    confirm.click()
    expect(result).to_contain_text('核对各自的限制')
    assert '周五' not in page.locator('#handoff-preview').input_value()

    method.select_option('research')
    page.locator('#table-mode').click()
    page.locator('#frequency').select_option('repeat')
    page.locator('#voice-mode').click()
    for text in ['八十，零，底线十', '零，八十，底线七十']:
        say(text)
        confirm.click()
    expect(result).to_contain_text('每 8 轮')
    check_width()
    method.select_option('chores')
    say('拖地二十，洗碗八十，倒垃圾三十')
    confirm.click()
    page.locator('#language').click()
    mic.click()
    expect(page.locator('.voice-allow')).to_be_visible()
    assert page.evaluate('recorder.aborted')
    page.locator('.voice-allow').click()
    assert page.evaluate("!recorder.processLocally && recorder.lang === 'en-US'")
    page.evaluate("recorder.emit('error',{error:'not-allowed'})")
    expect(page.locator('.voice-message')).to_contain_text('Allow microphone')
    mic.click()
    expect(page.locator('.voice-allow')).to_be_visible()
    page.locator('.voice-cancel').click()
    note.fill('thirty, ninety, forty')
    confirm.click()
    expect(result).to_contain_text('Recommendation')
    page.locator('#listen').click()
    expect(page.locator('#speech-status')).to_contain_text('No local voice')
    check_width()
    for key in ['goods', 'choice']:
        method.select_option(key)
        for _ in range(2):
            page.locator('#sample-turn').click()
            confirm.click()
        expect(result).to_contain_text('Recommendation')
        page.locator('#edit').click()
        page.locator('#table-mode').click()
        page.locator('#example').click()
        page.locator('#calculate').click()
        expect(result).to_contain_text('Recommendation')
        check_width()
    page.reload()
    expect(note).to_have_value('')
    expect(page.locator('[data-seat="0"]')).to_have_text('A')
    assert not errors, errors


if __name__ == '__main__':
    trial = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'target/Deal-worksheet.html'
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        exercise(browser.new_page(viewport=dict(width=960, height=800), offline=True), trial)
        browser.close()
    print('Standalone voice trial passed with simulated speech, local readback and summary preview')
