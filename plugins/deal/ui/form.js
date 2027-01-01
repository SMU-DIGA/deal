const $ = selector => document.querySelector(selector)
const t = (zh, en) => language === 'zh' ? zh : en
const methods = {
  rent: ['deal_split_rent', '分房租', 'Split rent', '每人给每间房估价，一行的总和等于月租。', 'Value every room. Each person’s row must add up to the total rent.'],
  goods: ['deal_divide_goods', '分物品', 'Divide goods', '每件物品打 0–100 分。越想要，分数越高。', 'Rate each item from 0 to 100. Higher means more valuable to you.'],
  chores: ['deal_split_chores', '分家务', 'Share chores', '每项家务打 0–100 分。越费力，分数越高。', 'Score each chore from 0 to 100. Higher means more effort.'],
  choice: ['deal_choose_option', '共同选择', 'Choose together', '按满意度打 0–100 分。优先照顾得分最低的人。', 'Rate satisfaction from 0 to 100. The lowest rating counts first.'],
  research: ['deal_check_proposals', '核对底线', 'Check proposals', '满意度和底线填 0–100。完全不能接受的选项，请点 ⊘ 否决。', 'Enter scores and minimums from 0 to 100. Use ⊘ to veto an option.']
}

let language, kind, draft, result, busy = false, offline = false
let calculate
const element = (tag, text, css) => {
  const node = document.createElement(tag)
  if (text != null) node.textContent = text
  if (css) node.className = css
  return node
}
function button(text, label, action) {
  const node = element('button', text)
  node.type = 'button'
  node.title = label
  node.setAttribute('aria-label', label)
  node.onclick = action
  return node
}
function field(label, value, save, numeric = false) {
  const input = element('input')
  input.value = value ?? ''
  input.autocomplete = 'off'
  input.setAttribute('aria-label', label)
  input.placeholder = numeric ? '–' : label
  if (numeric) input.inputMode = 'numeric'
  input.oninput = () => {
    save(input.value)
    input.removeAttribute('aria-invalid')
    $('#error').hidden = true
    progress()
  }
  return input
}

function start(method, args, output, locale) {
  kind = method
  language = locale?.startsWith('zh') ? 'zh' : 'en'
  const people = args.reports?.length ?? args.people ?? args.names?.length ??
    (kind === 'rent' ? args.options?.length : null) ?? 2
  const count = kind === 'rent' ? people : args.options?.length ?? 2
  draft = {
    people, count, total: args.total ?? '', single: args.one_time ?? true,
    options: Array.from({length: 10}, (_, j) => args.options?.[j]?.trim() ?? ''),
    rows: Array.from({length: 6}, (_, i) => {
      const r = args.reports?.[i]
      return {
        name: r?.name ?? args.names?.[i] ?? 'ABCDEF'[i], floor: r?.floor ?? '',
        scores: Array.from({length: 10}, (_, j) => r?.values?.[j] === -1 ? '' : r?.values?.[j] ?? ''),
        veto: Array.from({length: 10}, (_, j) => r?.values?.[j] === -1)
      }
    })
  }
  result = output
  $('#app').hidden = $('#language').hidden = false
  $('#waiting').hidden = true
  $('#evidence').open = false
  render()
}

const optionLabel = j => (kind === 'rent' ? t('房间 ', 'Room ') : t('选项 ', 'Option ')) + (j+1)
function drawTable() {
  const table = $('#sheet')
  table.replaceChildren()
  table.setAttribute('aria-label', t('偏好表', 'Preferences'))
  const top = table.createTHead().insertRow()
  top.append(element('th', t('参与者', 'Person')))
  for (let j = 0; j < draft.count; j++) {
    const cell = element('th')
    const label = field(optionLabel(j), draft.options[j], v => draft.options[j] = v)
    label.dataset.option = j
    cell.append(label)
    top.append(cell)
  }
  if (kind === 'research') top.append(element('th', t('底线', 'Min.'), 'last'))
  if (kind === 'rent') top.append(element('th', t('合计', 'Sum'), 'last'))
  const body = table.createTBody()
  draft.rows.slice(0, draft.people).forEach((row, i) => {
    const line = body.insertRow()
    const name = element('th')
    name.scope = 'row'
    const input = field(t('参与者 ', 'Person ') + (i+1), row.name, v => row.name = v)
    input.dataset.person = i
    name.append(input)
    line.append(name)
    for (let j = 0; j < draft.count; j++) {
      const label = row.name + ' · ' + (draft.options[j] || optionLabel(j))
      const value = field(label, row.scores[j], v => row.scores[j] = v, true)
      value.dataset.score = i + '-' + j
      const cell = line.insertCell()
      cell.append(value)
      if (kind === 'research') {
        cell.className = 'veto'
        const toggle = button('⊘', t('否决 ', 'Veto ') + label, () => {
          row.veto[j] = !row.veto[j]
          update()
          $('#error').hidden = true
          value.removeAttribute('aria-invalid')
          progress()
        })
        function update() {
          toggle.setAttribute('aria-pressed', String(row.veto[j]))
          value.disabled = row.veto[j]
          value.value = row.veto[j] ? t('否决', 'Veto') : row.scores[j]
        }
        update()
        cell.append(toggle)
      }
    }
    if (kind === 'research') {
      const floor = field(row.name + t(' 的底线', ' minimum'), row.floor, v => row.floor = v, true)
      floor.dataset.floor = i
      line.insertCell().append(floor)
    }
    if (kind === 'rent') line.insertCell().className = 'sum'
  })
  $('#scrollHint').textContent = t('左右滑动查看所有列 ↔', 'Scroll sideways for all columns ↔')
  updateHint()
}

function updateHint() {
  const box = $('.scroll')
  $('#scrollHint').hidden = box.scrollWidth <= box.clientWidth + 1
}
new ResizeObserver(updateHint).observe($('.scroll'))

function stepper(key, title, max) {
  const wrap = element('div', null, 'stepper')
  const count = draft[key]
  function adjust(step) {
    draft[key] += step
    if (kind === 'rent') draft.count = draft.people
    render()
    if (key === 'count') $('.scroll').scrollLeft = $('.scroll').scrollWidth
  }
  const minus = button('−', t('减少', 'Decrease ') + title, () => adjust(-1))
  const plus = button('+', t('增加', 'Increase ') + title, () => adjust(1))
  minus.disabled = count === 2
  plus.disabled = count === max
  wrap.append(minus, element('span', count + ' ' + title), plus)
  return wrap
}

function editor() {
  $('#error').hidden = true
  const settings = $('#settings')
  settings.replaceChildren()
  if (kind === 'rent') {
    const text = t('每月总租金', 'Monthly rent')
    const label = element('label', text)
    const amount = field(text, draft.total, v => draft.total = v, true)
    amount.id = 'total'
    label.append(amount)
    settings.append(label)
  }
  if (kind === 'research') {
    const label = element('label', t('安排方式', 'Frequency'))
    const frequency = element('select')
    frequency.id = 'frequency'
    frequency.add(new Option(t('只选一次', 'One choice'), 'once'))
    frequency.add(new Option(t('允许轮换，按平均分核对', 'Allow rotations and average scores'), 'repeat'))
    frequency.value = draft.single ? 'once' : 'repeat'
    frequency.onchange = () => draft.single = frequency.value === 'once'
    label.append(frequency)
    settings.append(label)
  }
  drawTable()
  const sizing = $('#sizing')
  sizing.replaceChildren(stepper('people', kind === 'rent' ? t('人，' + draft.people + ' 间房', 'people & rooms') : t('人', 'people'), 6))
  if (kind !== 'rent') sizing.append(stepper('count', t('项', 'options'), 10))
  $('#calculate').textContent = t('计算方案', 'Calculate') + '  →'
  progress()
}

function progress() {
  let completed = 0
  const needed = draft.people * (draft.count + Number(kind === 'research'))
  draft.rows.slice(0, draft.people).forEach((row, i) => {
    const entries = row.scores.slice(0, draft.count)
    const filled = entries.filter((s, j) => row.veto[j] || String(s).trim()).length
    completed += filled + Number(kind === 'research' && String(row.floor).trim() !== '')
    if (kind === 'rent') {
      const sum = entries.reduce((n, v) => n + Number(v), 0)
      const cell = $('#sheet tbody').rows[i].lastElementChild
      const correct = filled === draft.count && sum === Number(draft.total) && sum > 0
      cell.textContent = Number.isFinite(sum) ? String(sum) + (correct ? ' ✓' : '') : '–'
      cell.classList.toggle('ok', correct)
    }
  })
  $('#progress').textContent = t('已填 ', 'Filled ') + completed + ' / ' + needed
}

function readInput() {
  function fail(selector, message) {
    const field = $(selector)
    field.setAttribute('aria-invalid', 'true')
    field.focus()
    throw new Error(message)
  }
  function number(v, selector, max = 100, min = 0) {
    if (!/^\d+$/.test(String(v).trim()) || +v < min || +v > max) {
      fail(selector, t('请在标记处填写 ' + min + ' 到 ' + max + ' 的整数。', 'Enter a whole number between ' + min + ' and ' + max + '.'))
    }
    return +v
  }
  function labels(values, key, max) {
    const used = new Set()
    return values.map((v, i) => {
      const text = v.trim(), selector = '[data-' + key + '="' + i + '"]'
      if (!text || [...text].length > max) fail(selector, t('请填名称，最多 ' + max + ' 个字。', 'Enter a label of up to ' + max + ' characters.'))
      if (used.has(text.toLowerCase())) fail(selector, t('名称重复了，请换一个。', 'Use a distinct label.'))
      used.add(text.toLowerCase())
      return text
    })
  }
  const args = {}
  if (kind === 'rent') args.total = number(draft.total, '#total', 1000000, 1)
  if (kind === 'research') args.one_time = draft.single
  args.options = labels(draft.options.slice(0, draft.count), 'option', 48)
  const names = labels(draft.rows.slice(0, draft.people).map(row => row.name), 'person', 32)
  args.reports = names.map((name, i) => {
    const row = draft.rows[i]
    const values = row.scores.slice(0, draft.count).map((v, j) =>
      row.veto[j] ? -1 : number(v, '[data-score="' + i + '-' + j + '"]', args.total))
    const record = {name, values}
    if (kind === 'research') record.floor = number(row.floor, '[data-floor="' + i + '"]')
    if (kind === 'rent') {
      const delta = values.reduce((sum, v) => sum + v, 0) - args.total
      if (delta) fail('[data-score="' + i + '-0"]', name + t(' 的估价合计比总租金' +
        (delta > 0 ? '多 ' : '少 ') + Math.abs(delta) + '。', ' is ' + Math.abs(delta) + (delta > 0 ? ' over' : ' under') + ' the total rent.'))
    }
    return record
  })
  return args
}

function render() {
  document.documentElement.lang = t('zh-Hans', 'en')
  const [, zh, en, note, hint] = methods[kind]
  $('#title').textContent = t(zh, en)
  $('#instruction').textContent = result ? t('按本次填报计算，供大家商量。', 'A proposal based on these ratings.') : t(note, hint)
  $('#language').textContent = t('English', '中文')
  $('#method').hidden = !offline
  if (offline) {
    $('#method').replaceChildren(...Object.entries(methods).map(([key, [, a, b]]) => new Option(t(a, b), key)))
    $('#method').value = kind
    $('#example').hidden = false
    $('#example').textContent = samples.has(kind) ? t('恢复原表', 'Restore draft') : t('试填示例', 'Try example')
  }
  $('#mode').textContent = offline ? (samples.has(kind) ? t('示例', 'Example') : t('本机试用', 'Local')) : ''
  $('footer').textContent = offline ? t('本页不保存讨论，刷新后清空。使用在线语音前会单独询问。', 'Reload to clear this discussion. Online recognition requires separate permission.') :
    t('点击计算后将通过聊天应用提交表格。建议使用代号。', 'Calculations send the table through the chat host. Use aliases.')
  $('#editor').hidden = !!result
  $('#result').hidden = !result
  if (!result) $('#handoff').replaceChildren()
  if (offline && renderTrial()) return
  if (result) showResult()
  else editor()
}

$('#language').onclick = () => {
  language = t('en', 'zh')
  render()
}
$('#edit').onclick = () => {
  result = null
  $('#evidence').open = false
  render()
  $('#sheet input[data-score]:enabled')?.focus({preventScroll: true})
}
// The host may explicitly sandbox native form submissions.
$('#editor').onkeydown = event => {
  if (event.key === 'Enter' && !event.isComposing && event.target.tagName === 'INPUT') $('#calculate').click()
}
$('#calculate').onclick = async () => {
  if (busy) return
  $('#error').hidden = true
  const controls = ['#fields','#calculate','#language','#method','#example'].map($)
  try {
    const args = readInput()
    busy = true
    controls.forEach(node => node.disabled = true)
    $('#calculate').textContent = t('正在计算…', 'Calculating…')
    const reply = await calculate(kind, args)
    if (reply?.isError) throw new Error(reply.content?.[0]?.text || t('请检查表格。', 'Check your inputs.'))
    const output = reply?.structuredContent
    if (!Array.isArray(output?.checks)) throw new Error(t('未收到计算结果，请重试。', 'Missing result. Try again.'))
    if (offline) {
      draft.options.splice(0, args.options.length, ...args.options)
      result = output
      render()
    } else start(kind, args, output, language)
    $('#evidence summary').focus({preventScroll: true})
  } catch (error) {
    $('#error').textContent = error.message
    $('#error').hidden = false
  } finally {
    busy = false
    controls.forEach(node => node.disabled = false)
    $('#calculate').textContent = t('计算方案', 'Calculate') + '  →'
  }
}
