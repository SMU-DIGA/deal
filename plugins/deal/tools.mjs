import { solve } from './solve.mjs'

const methods = [
  {
    kind: 'rent', name: 'deal_split_rent', title: 'Split rent',
    description: 'Assign one room per person and compute rent shares. Each person values all rooms in whole units adding up to the total rent. Checks budget balance and envy at exact prices.',
    scores: 'Room values in the listed order. Each row must sum to total.'
  },
  {
    kind: 'goods', name: 'deal_divide_goods', title: 'Divide goods',
    description: 'Allocate indivisible goods with equal claims and additive values. Checks coverage, balanced item counts and envy up to one good (EF1).',
    scores: 'Value per item in the listed order. Higher is better.'
  },
  {
    kind: 'chores', name: 'deal_split_chores', title: 'Split chores',
    description: 'Assign tasks with equal responsibility and additive burdens. Checks coverage, balanced task counts and envy up to one chore (EF1).',
    scores: 'Burden per chore in the listed order. Higher is harder. All chores must be possible for everyone.'
  },
  {
    kind: 'choice', name: 'deal_choose_option', title: 'Choose a group option',
    description: 'Choose one alternative by highest minimum satisfaction, then highest total. Use deal_check_proposals for vetoes or individual minimums.',
    scores: 'Satisfaction per option in the listed order. Higher is better. Use a common scale.'
  },
  {
    kind: 'research', name: 'deal_check_proposals', title: 'Check proposals or rotations',
    description: 'Test individual minimums and hard vetoes for a single choice or recurring rotation. Check extended for longer cycles if the seven-round search fails.',
    scores: 'Satisfaction per option in the listed order. Use -1 for a hard veto, 0 to 100 otherwise.'
  }
]

function record(properties, required = Object.keys(properties)) {
  return { type: 'object', properties, required, additionalProperties: false }
}

const list = (items, maxItems) => ({ type: 'array', minItems: 2, maxItems, items })
const label = maxLength => ({ type: 'string', minLength: 1, maxLength })
const integer = (minimum, maximum) => ({ type: 'integer', minimum, maximum })

function schema({ kind, scores }) {
  const rent = kind === 'rent'
  const research = kind === 'research'
  const size = rent ? 6 : 10
  const row = {
    name: { ...label(32), description: 'Unique participant label. Prefer initials or aliases.' },
    values: { ...list(integer(research ? -1 : 0, rent ? 1_000_000 : 100), size), description: scores }
  }
  if (research) row.floor = { ...integer(0, 100), description: 'Minimum acceptable score or cycle average.' }
  const input = {
    options: { ...list(label(48), size), description: 'Distinct labels in the same order as every score row.' },
    reports: list(record(row), 6)
  }
  if (rent) input.total = { ...integer(1, 1_000_000), description: 'Total rent in whole currency units.' }
  if (research) input.one_time = {
    type: 'boolean', description: 'True for one choice. False only if averaging across repeated rounds is allowed.'
  }
  return record(input)
}

export const worksheetUri = 'ui://deal/worksheet-v3.html'
const kinds = methods.map(method => method.kind)
const worksheet = {
  name: 'deal_open_worksheet', title: 'Open a Deal worksheet',
  description: 'Open an editable table when people still need to enter ratings. Supply only known setup details. No scores or allocation are generated.',
  inputSchema: record({
    kind: { type: 'string', enum: kinds,
      description: 'Use choice for a group decision or research for individual minimums, vetoes and rotations.' },
    language: { type: 'string', enum: ['zh', 'en'] },
    people: integer(2, 6),
    names: { ...list(label(32), 6), description: 'Optional distinct participant labels, preferably aliases.' },
    options: { ...list(label(48), 10), description: 'Distinct labels. For rent, list one room per person.' },
    total: { ...integer(1, 1_000_000), description: 'Total rent in whole units, for rent only.' },
    one_time: { type: 'boolean', description: 'For research only. False allows averaging over repeated rounds.' }
  }, ['kind'])
}

const calculators = methods.map(method => ({
  name: method.name, title: method.title, description: method.description, inputSchema: schema(method)
}))

export const tools = [...calculators, worksheet].map(tool => ({
  ...tool,
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  _meta: {
    ui: { resourceUri: worksheetUri, visibility: ['model', 'app'] },
    'openai/outputTemplate': worksheetUri, 'openai/widgetAccessible': true
  }
}))

// Validate the shapes above before passing values to WebAssembly. Rust checks
// relationships between fields, including row lengths, uniqueness and rent sums.
function validate(rule, value, path) {
  if (rule.enum) {
    if (!rule.enum.includes(value)) throw new Error(`${path} must be one of ${rule.enum.join(', ')}.`)
    return
  }
  switch (rule.type) {
    case 'object':
      if (!value || typeof value !== 'object' || Array.isArray(value)) break
      if (Object.keys(value).some(key => !Object.hasOwn(rule.properties, key))) {
        throw new Error(`Use only these fields in ${path}: ${Object.keys(rule.properties).join(', ')}.`)
      }
      for (const key of Object.keys(rule.properties)) {
        if (Object.hasOwn(value, key) || rule.required.includes(key)) {
          validate(rule.properties[key], value[key], `${path}.${key}`)
        }
      }
      return
    case 'array':
      if (!Array.isArray(value) || value.length < rule.minItems || value.length > rule.maxItems) {
        throw new Error(`${path} needs ${rule.minItems} to ${rule.maxItems} entries.`)
      }
      value.forEach((item, i) => validate(rule.items, item, `${path}[${i}]`))
      return
    case 'integer':
      if (!Number.isSafeInteger(value) || value < rule.minimum || value > rule.maximum) {
        throw new Error(`${path} needs a whole number from ${rule.minimum} to ${rule.maximum}.`)
      }
      return
    case 'string':
      if (typeof value === 'string' && value.trim() && !/\p{Cc}/u.test(value) && [...value].length <= rule.maxLength) return
      throw new Error(`${path} needs a label of 1 to ${rule.maxLength} characters.`)
    case 'boolean':
      if (typeof value === 'boolean') return
  }
  throw new Error(`${path} must be a ${rule.type}.`)
}

function openWorksheet(setup) {
  const { kind, names, options, people, total, one_time } = setup
  if (names && people && names.length !== people) throw new Error('Provide one label per participant.')
  if (total !== undefined && kind !== 'rent') throw new Error('Only rent has a total.')
  if (one_time !== undefined && kind !== 'research') throw new Error('Only research accepts one_time.')
  const count = people ?? names?.length
  if (kind === 'rent' && options && (options.length > 6 || (count && count !== options.length))) {
    throw new Error('Provide one room per person for 2 to 6 people.')
  }
  for (const labels of [names, options]) {
    if (labels && new Set(labels.map(label => label.trim().toLowerCase())).size !== labels.length) {
      throw new Error('Use distinct participant labels and distinct option labels.')
    }
  }
  const text = setup.language === 'zh'
    ? '请在表格中填写偏好。若看不到表格，可按选项顺序在聊天中逐人填写评分。尚未计算方案。'
    : 'Enter preferences in the worksheet or give each person’s ratings in option order in chat. No proposal has been calculated.'
  return { _meta: { dealKind: kind, setup }, content: [{ type: 'text', text }] }
}

export function callTool(name, args) {
  const tool = tools.find(tool => tool.name === name)
  if (!tool) return null
  const kind = name === worksheet.name
    ? (kinds.includes(args?.kind) ? args.kind : null)
    : methods.find(method => method.name === name).kind
  const _meta = { dealKind: kind }
  try {
    validate(tool.inputSchema, args, 'arguments')
    if (name === worksheet.name) return openWorksheet(args)
    const result = solve(kind, args)
    return { _meta, structuredContent: result, content: [{ type: 'text', text: JSON.stringify(result) }] }
  } catch (error) {
    return { _meta, isError: true, content: [{ type: 'text', text: error.message }] }
  }
}
