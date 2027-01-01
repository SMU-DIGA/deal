// Only included in the standalone page. No identity inference, storage or host.
const sessions = new WeakMap()
function turnState() {
  if (!sessions.has(draft)) {
    sessions.set(draft, {rows: [], index: 0, table: false})
  }
  return sessions.get(draft)
}

let reading
function stopReading() {
  if (!reading) return
  reading = null
  window.speechSynthesis.cancel()
  $('#listen').textContent = t('朗读结果', 'Read aloud')
}
function readback(answer) {
  const control = $('#listen')
  const status = $('#speech-status')
  const idle = t('朗读结果', 'Read aloud')
  control.hidden = false
  control.textContent = idle
  control.onclick = () => {
    if (reading) {
      stopReading()
      return
    }
    const synth = window.speechSynthesis
    const voice = synth?.getVoices().find(v => v.localService && v.lang.toLowerCase().startsWith(language))
    if (!voice || !window.SpeechSynthesisUtterance) {
      status.textContent = t('找不到当前语言的本机语音，请查看上方文字。', 'No local voice for this language. Read the result above.')
      status.hidden = false
      return
    }
    const speech = new SpeechSynthesisUtterance([answer.label, answer.plan, answer.property, answer.limit].join('。 '))
    speech.voice = voice
    speech.lang = voice.lang
    speech.onend = speech.onerror = event => {
      if (speech !== reading) return
      reading = null
      control.textContent = idle
      if (event.type === 'error') {
        status.textContent = t('本机朗读失败，请查看文字。', 'Speech failed. Read the result above.')
        status.hidden = false
      }
    }
    status.hidden = true
    reading = speech
    control.textContent = t('停止朗读', 'Stop reading')
    synth.speak(speech)
  }
}
window.addEventListener('pagehide', stopReading)
document.addEventListener('visibilitychange', () => { if (document.hidden) stopReading() })

// Only suggest a specific option with support from every speaker. Keep
// transcripts and follow-up questions out of the handoff.
function discussionResult() {
  const notes = turnState().rows.slice(0, draft.people).map(row => row.text)
  const info = discuss(engine, notes, language === 'zh')
  const outline = info.frame && outlineFor(info.frame, t)
  const evidence = info.evidence.find(x => x.kind === 'candidate' && x.support === notes.length && !x.unknown)
  const plan = outline?.plan || evidence?.option ||
    t('先核对各自的限制，再各说一个能接受的选项。', 'Check constraints and ask each person for one acceptable option.')
  const property = outline?.property || (evidence
    ? t('本机规则在 ' + notes.length + ' 条发言中识别到 ' + evidence.support + ' 条支持这项选择。',
        'Local rules found support in ' + evidence.support + ' of ' + notes.length + ' statements.')
    : t('暂时没有识别到大家都支持的选项。', 'No option with support from every speaker was identified.'))
  const limit = t('只用本机规则整理，可能听错或漏掉条件。没有核验公平性，也没有记录同意。',
    'Local rules can miss constraints. Fairness is unverified. No agreement is recorded.')
  const answer = {label: t('建议先试试', 'A suggestion'), plan, property, limit}
  $('#outcome').classList.remove('infeasible')
  $('#outcome').replaceChildren(element('h2', answer.label), element('strong', plan, 'plan'), element('p', property))
  $('#evidence summary').textContent = t('这条建议有什么限制？', 'What are the limits?')
  $('#checks').replaceChildren(element('p', limit))
  $('#edit').textContent = t('继续商量', 'Keep talking')
  renderHandoff(answer)
  readback(answer)
}

function renderTrial() {
  stopReading()
  $('#listen').hidden = $('#speech-status').hidden = true
  const group = $('#turns')
  group.replaceChildren()
  group.hidden = !!result
  const talk = kind === 'talk'
  if (result) {
    if (talk) {
      $('#instruction').textContent = t('先听建议，再核对大家是否接受。', 'Check the suggestion with everyone.')
      discussionResult()
    }
    return talk
  }
  const state = turnState()
  state.rows.length = draft.people
  const tabs = element('div', null, 'switchbar')
  if (!talk) {
    for (const [i, label] of [t('轮流说', 'Take turns'), t('填写表格', 'Worksheet')].entries()) {
      const tab = button(label, label, () => { state.table = !!i; render() })
      tab.id = i ? 'table-mode' : 'voice-mode'
      tab.setAttribute('aria-pressed', String(state.table === !!i))
      tabs.append(tab)
    }
    group.append(tabs)
    if (state.table) return false
    if (kind === 'rent') $('#instruction').textContent = t('每人给每间房估价。人数、房间和月租可以在表格里改。',
      'Value each room. Change people, rooms or total rent in Worksheet.')
    if (kind === 'research') $('#instruction').textContent = t('满意度和底线用 0–100 分。可以在表格里设置是否允许轮换。',
      'Use 0–100 for scores and minimums. Set rotation rules in Worksheet.')
  }
  $('#editor').hidden = true
  const options = draft.options.slice(0, draft.count).map(s => s.trim())
  const names = draft.rows.slice(0, draft.people).map(row => row.name.trim())
  const invalid = (list, max) => list.some(x => !x || [...x].length > max) || new Set(list.map(x => x.toLowerCase())).size !== list.length
  if (!talk && (invalid(options, 48) || invalid(names, 32) || kind === 'rent' && !(/^[0-9]+$/.test(draft.total) && +draft.total >= 1 && +draft.total <= 1000000))) {
    group.append(element('p', t('请先在「填写表格」里检查名称和总额。', 'Check labels and totals in Worksheet first.')))
    return true
  }

  // A change to the meaning of a row invalidates its previous confirmation.
  const key = i => JSON.stringify([options, draft.total, draft.single, draft.rows[i]])
  const entries = names.map((_, i) => {
    if (state.rows[i]?.key !== key(i)) state.rows[i] = {key: key(i), text: '', confirmed: false}
    return state.rows[i]
  })
  state.index = Math.min(state.index, draft.people - 1)
  const i = state.index, entry = entries[i]
  const bar = element('div', null, 'speakers')
  entries.forEach((r, j) => {
    const seat = button(names[j] + (r.confirmed ? ' ✓' : ''), names[j], () => { state.index = j; render() })
    seat.dataset.seat = j
    seat.setAttribute('aria-pressed', String(j === i))
    bar.append(seat)
  })
  if (talk) bar.append(stepper('people', t('人', 'people'), 6))
  group.append(bar)
  const panel = element('div', null, 'composer')
  const who = element('h2', names[i] + t('，轮到你了', ', your turn'))
  const order = options.join(t('、', ', '))
  let ask = t('按顺序报分，或说出每项名称和分数。', 'Say the scores in order or name each option and score.')
  if (talk) ask = t('说说你想要什么，有什么条件。', 'What do you want? What would rule something out?')
  if (kind === 'rent') ask = t('按顺序报出估价，合计应为 ' + draft.total + '。', 'Give room values in order, adding up to ' + draft.total + '.')
  if (kind === 'research') ask = t('按顺序报分或说「否决」，最后说「底线」和分数。', 'Say scores or “veto” in order, then “minimum” and a score.')
  panel.append(who, element('p', ask))
  if (!talk) panel.append(element('strong', order, 'order'))
  const note = element('textarea')
  note.id = 'turn-note'
  note.maxLength = 1500
  note.rows = 2
  note.autocomplete = 'off'
  note.spellcheck = false
  note.setAttribute('aria-label', names[i] + t(' 的发言', ' statement'))
  note.value = entry.text
  const example = talk ? t(i ? '我周三最好，周五也可以。' : '我只能周五。', i ? 'Wednesday is best, Friday also works.' : 'I can only do Friday.')
    : examples[kind][1][i]?.join(t('，', ', '))
  const sample = !talk && example && draft.count === examples[kind][0].length && (kind !== 'rent' || +draft.total === 3600)
    ? example + (kind === 'research' ? t('，底线 ', ', minimum ') + [10,70][i] : '') : talk ? example : ''
  note.placeholder = sample ? t('例如，', 'Example: ') + sample : t('点麦克风，或在这里输入', 'Use the microphone or type here')
  panel.append(note)
  wireVoice(panel, language === 'zh')
  const review = element('div', null, 'interpretation')
  review.setAttribute('aria-live', 'polite')
  const clear = button(t('清空重说', 'Clear'), t('清空这次输入', 'Clear this entry'), () => {
    note.value = ''
    note.dispatchEvent(new Event('input'))
    note.focus()
  })
  const fill = button(t('填入示例', 'Use example'), t('填入这句示例', 'Use this example'), () => {
    note.value = sample
    note.dispatchEvent(new Event('input'))
  })
  fill.id = 'sample-turn'
  const actions = element('div', null, 'actions')
  const confirm = element('button', '', 'primary')
  confirm.id = 'confirm-turn'
  confirm.type = 'button'
  const next = entries.findIndex((r, n) => n !== i && !r.confirmed)
  confirm.textContent = next === -1 ? (talk ? t('确认，看看建议', 'Confirm and suggest') : t('确认并计算', 'Confirm and calculate')) :
    t('确认，下一位', 'Confirm and continue') + ' →'
  const status = element('p', null, 'turn-error')
  status.setAttribute('role','alert')
  // Speech engines can revise a complete-looking row until recording stops.
  let recording = false
  note.addEventListener('voice-state', event => {
    recording = ['listening', 'stopping'].includes(event.detail)
    preview()
  })
  function preview() {
    const text = note.value.trim()
    clear.hidden = !text
    fill.hidden = recording || !!text || !sample
    confirm.disabled = true
    status.textContent = ''
    review.replaceChildren()
    if (recording || !text) return
    if (talk) {
      confirm.disabled = false
      return text
    }
    const parsed = parseSpokenRow(text, {kind, options, total: Number(draft.total)})
    if (!parsed) {
      status.textContent = t('还没听全。请按上面的顺序，每项报一个整数，用逗号隔开。', 'Give one whole number per option, in order, separated by commas.')
      return
    }
    parsed.values.forEach((n, j) => review.append(element('span', options[j] + ' ' + (n === -1 ? t('否决', 'Veto') : n))))
    if (kind === 'research') review.append(element('span', t('底线 ', 'Minimum ') + parsed.floor))
    if (kind === 'rent') {
      const diff = parsed.values.reduce((sum, n) => sum + n, 0) - Number(draft.total)
      if (diff) {
        status.textContent = t('合计比月租' + (diff > 0 ? '多 ' : '少 ') + Math.abs(diff) + '，请修改后确认。',
          Math.abs(diff) + (diff > 0 ? ' over' : ' under') + ' total rent. Please correct it.')
        return
      }
    }
    confirm.disabled = false
    return parsed
  }
  note.oninput = () => {
    if (entry.confirmed && !talk) {
      // A new utterance supersedes the confirmed row, even in table mode.
      const row = draft.rows[i]
      row.scores.fill('')
      row.veto.fill(false)
      row.floor = ''
      entry.key = key(i)
    }
    entry.text = note.value
    entry.confirmed = false
    bar.querySelector('[aria-pressed=true]').textContent = names[i]
    preview()
  }
  confirm.onclick = () => {
    const value = preview()
    if (!value) return
    if (!talk) {
      const row = draft.rows[i]
      value.values.forEach((v, j) => { row.scores[j] = v === -1 ? '' : v; row.veto[j] = v === -1 })
      if (kind === 'research') row.floor = value.floor
      entry.key = key(i)
    }
    entry.confirmed = true
    if (next !== -1) {
      state.index = next
      return render()
    }
    try {
      if (talk) {
        result = {discussion: true}
      } else {
        const reports = draft.rows.slice(0, draft.people).map((r, j) => ({
          name: names[j], values: r.scores.slice(0, draft.count).map((v, k) => r.veto[k] ? -1 : v),
          floor: kind === 'research' ? r.floor : 0
        }))
        result = runSolver(engine, kind, {options, reports, total: kind === 'rent' ? Number(draft.total) : 0, one_time: draft.single})
        draft.options.splice(0, options.length, ...options)
      }
      $('#evidence').open = false
      render()
    } catch (error) {
      result = null
      render()
      $('.turn-error').textContent = error.message
    }
  }
  actions.append(fill, clear, confirm)
  panel.append(review, status, actions)
  group.append(panel)
  preview()
  return true
}
