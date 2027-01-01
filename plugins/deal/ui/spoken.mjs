// Parse one speaker's draft. Consume every word so a correction, a range or
// an unknown option cannot silently become a different ballot.
function spokenChinese(text) {
  const digits = text.replace(/[零〇一二三四五六七八九两]/g, c =>
    c === '两' ? '2' : '零一二三四五六七八九'.indexOf(c === '〇' ? '零' : c))
  if (/^\d+$/.test(digits)) return Number(digits)
  const units = {十: 10, 百: 100, 千: 1000}
  function group(s) {
    let previous = 10000, sum = 0
    while (s) {
      const [, zero, digit, unit] = /^(0?)([1-9]?)([十百千]?)/.exec(s)
      const scale = units[unit] ?? 1
      if (!digit && !(unit === '十' && !sum)) return NaN
      // 一千六 is ambiguous. Accept 一千六百 or 一千零六.
      if (scale >= previous || !!zero !== (sum > 0 && previous > scale * 10)) return NaN
      sum += (Number(digit) || 1) * scale
      previous = scale
      s = s.slice(zero.length + digit.length + unit.length)
    }
    return sum
  }
  const parts = digits.split('万')
  if (parts.length === 1) return group(digits)
  if (parts.length !== 2 || !parts[0]) return NaN
  const low = group(parts[1].replace(/^0/, ''))
  if (parts[1] && (!low || (low < 1000) !== parts[1].startsWith('0'))) return NaN
  return group(parts[0]) * 10000 + low
}

const spokenSmall = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const spokenTens = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')

function spokenEnglish(text) {
  const phrase = /^[a-z]+(?:[ -][a-z]+)*/.exec(text)
  if (!phrase) return null
  const words = phrase[0].split(/[ -]/)
  let i = 0
  function pair() {
    const n = spokenSmall.indexOf(words[i])
    if (n >= 0) {
      i++
      return n
    }
    const tens = spokenTens.indexOf(words[i])
    if (tens < 0) return null
    i++
    const ones = spokenSmall.indexOf(words[i])
    if (ones > 0 && ones < 10) i++
    return (tens + 2) * 10 + (ones > 0 && ones < 10 ? ones : 0)
  }
  function hundreds() {
    const n = pair()
    if (!n || words[i] !== 'hundred') return n
    i++
    const before = i
    if (words[i] === 'and') i++
    const tail = pair()
    if (!tail || words[i] === 'hundred') {
      i = before
      return n * 100
    }
    return n * 100 + tail
  }
  let value = hundreds()
  if (value && words[i] === 'thousand') {
    i++
    value = value * 1000 + (hundreds() ?? 0)
  }
  if (value === null) return null
  const length = words.slice(0, i).join(' ').length
  return [text.slice(0, length), value]
}

function spokenValue(text) {
  const veto = /^(否决|否決|veto\b)/.exec(text)
  if (veto) return [veto[0], -1]
  const number = /^(\d+|[零〇一二三四五六七八九两十百千万]+)/.exec(text)
  if (!number) return spokenEnglish(text)
  return [number[0], /^\d/.test(number[0]) ? Number(number[0]) : spokenChinese(number[0])]
}

export function parseSpokenRow(text, {options, kind, total}) {
  if (typeof text !== 'string' || !Array.isArray(options) || text.length > 1500) return null
  const normalize = s => s.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ')
  if (!options.every(o => typeof o === 'string' && o.trim())) return null
  const labels = options.map(normalize)
  if (labels.length < 2 || labels.length > 10 || new Set(labels).size !== labels.length) return null
  const ordered = [...labels].sort((a, b) => b.length - a.length)
  const research = kind === 'research'
  const rent = kind === 'rent'
  const raw = normalize(text.replace(/，/g, ', ')).replace(/[。.!]$/, '').trimEnd()
  if (/(?:和|以及|\band)$/.test(raw)) return null

  function parse(rest) {
    const values = []
    let floor, labelled
    rest = rest.replace(/^(?:我的(?:评分|分数|估价)(?:分别)?是|依次是|分别是|my (?:ratings|scores|values) are) *:? */, '')
    while (rest) {
      const minimum = research && /^(?:我的)?(?:底线|底線|最低分|(?:my )?(?:minimum|floor)\b)/.exec(rest)
      if (!minimum) rest = rest.replace(/^(?:我觉得|我给|i give\b|i rate\b) */, '')
      const option = ordered.find(label => rest.startsWith(label) && !(/[a-z]$/.test(label) && /^[a-z]/.test(rest.slice(label.length))))
      if (minimum && option) return null
      if (minimum || option) {
        rest = rest.slice((minimum ? minimum[0] : option).length).trimStart()
          .replace(/^(?:[:=]|我给|我打|打|给|值|是|为|is\b|worth\b) */, '')
      }
      if (rent) rest = rest.replace(/^[¥$] */, '')
      const token = spokenValue(rest)
      if (!token) return null
      const [word, value] = token
      if (!Number.isSafeInteger(value) || (!rent && value > 100) || (value < 0 && !research)) return null
      if (minimum) {
        if (floor !== undefined || value < 0) return null
        floor = value
      } else {
        labelled ??= !!option
        if (labelled !== !!option) return null
        const index = option ? labels.indexOf(option) : values.length
        if (values[index] !== undefined || index >= options.length) return null
        values[index] = value
      }
      rest = rest.slice(word.length)
      // Avoid treating a mixed-script numeral like 一千6 as two scores.
      if (/^[\d零〇一二三四五六七八九两十百千万]/.test(rest)) return null
      rest = rest.trimStart().replace(rent ? /^(?:美元|元|块钱|块|dollars?\b) */ : /^(?:分|points?\b) */, '')
      rest = rest.replace(/^(?:[,、;] *)?(?:(?:和|以及|and\b) *)?/, '')
    }
    if (!labels.every((_, i) => values[i] !== undefined)) return null
    if (!research) return {values}
    return floor === undefined ? null : {values, floor}
  }

  // Keep comma lists intact. Only try thousands separators for rent when
  // grouping is plausible and doesn't turn extra scores into a huge amount.
  const row = parse(raw)
  if (row || !rent) return row
  const grouped = raw.replace(/\b([1-9]\d{0,2}),(\d{3})\b/g, (match, left, right) =>
    Number(left + right) <= total ? left + right : match)
  return grouped === raw ? null : parse(grouped)
}
