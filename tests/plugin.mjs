// node tests/plugin.mjs [path/to/installed/plugin]
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'
import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'

const examples = JSON.parse(readFileSync(new URL('../src/examples.json', import.meta.url)))
const names = {
  rent: 'deal_split_rent', goods: 'deal_divide_goods', chores: 'deal_split_chores',
  choice: 'deal_choose_option', research: 'deal_check_proposals'
}
function sample(kind) {
  const {options, reports, total} = examples[kind]
  const args = {options, reports}
  if (kind === 'rent') args.total = total
  if (kind === 'research') args.one_time = false
  return args
}

// An installed plugin must find its files independently of the user's project.
const root = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL('../plugins/deal/', import.meta.url))
const manifest = JSON.parse(readFileSync(join(root, 'plugin.json')))
const server = JSON.parse(readFileSync(join(root, 'mcp.json'))).mcpServers.deal
assert.equal(server.type, 'stdio')
assert.equal(server.command, 'node')
const child = spawn(process.execPath, server.args.map(arg => arg.replace('${PLUGIN_ROOT}', root)), {
  cwd: tmpdir(), stdio: ['pipe', 'pipe', 'inherit'], timeout: 15000
})
const lines = createInterface({input: child.stdout})[Symbol.asyncIterator]()
let sequence = 0
function send(message) {
  child.stdin.write(JSON.stringify({jsonrpc: '2.0', ...message}) + '\n')
}
async function request(method, params = {}, errorCode) {
  const id = sequence++
  send({id, method, params})
  const {value, done} = await lines.next()
  assert.ok(!done, `MCP server stopped during ${method}`)
  const reply = JSON.parse(value)
  assert.equal(reply.jsonrpc, '2.0')
  assert.equal(reply.id, id)
  assert.equal(reply.error?.code, errorCode, reply.error?.message)
  return reply.result
}
async function call(kind, args, invalid = false) {
  const result = await request('tools/call', {name: names[kind], arguments: args})
  assert.deepEqual(result._meta, {dealKind: kind})
  assert.equal(result.isError ?? false, invalid, JSON.stringify(result.content))
  assert.ok(result.content.some(item => item.type === 'text' && item.text.length))
  assert.doesNotMatch(JSON.stringify(result).replaceAll('\\', ''), /"(reports?|values|token(_digest)?|event|members)"\s*:/)
  return result.structuredContent
}

try {
  const protocolVersion = '2025-06-18'
  const init = await request('initialize', {
    protocolVersion, capabilities: {}, clientInfo: {name: 'deal-test', version: '1.0'}
  })
  assert.equal(init.protocolVersion, protocolVersion)
  assert.equal(init.serverInfo.name, manifest.name)
  assert.equal(init.serverInfo.version, manifest.version)
  assert.ok(init.capabilities.tools)
  send({method: 'notifications/initialized'})
  assert.ok(init.capabilities.resources)
  const {resources} = await request('resources/list')
  assert.equal(resources.length, 1)
  const [{uri, mimeType}] = resources
  assert.equal(uri, 'ui://deal/worksheet-v3.html')
  assert.equal(mimeType, 'text/html;profile=mcp-app')
  const {contents: [page]} = await request('resources/read', {uri})
  assert.equal(page.uri, uri)
  assert.equal(page.mimeType, mimeType)
  assert.equal(page.text, readFileSync(join(root, 'worksheet.html'), 'utf8'))
  assert.deepEqual(page._meta.ui.csp, {connectDomains: [], resourceDomains: []})
  await request('resources/read', {uri: 'file:///deal.wasm'}, -32002)
  assert.deepEqual((await request('resources/templates/list')).resourceTemplates, [])
  const {tools} = await request('tools/list')
  const opener = 'deal_open_worksheet'
  assert.deepEqual(tools.map(tool => tool.name).sort(), [...Object.values(names), opener].sort())
  for (const tool of tools) {
    assert.equal(tool.annotations.readOnlyHint, true)
    assert.equal(tool._meta.ui.resourceUri, uri)
    assert.deepEqual(tool._meta.ui.visibility, ['model', 'app'])
    assert.equal(tool._meta['openai/outputTemplate'], uri)
    assert.equal(tool._meta['openai/widgetAccessible'], true)
  }

  const open = args => request('tools/call', {name: opener, arguments: args})
  const setup = {kind: 'rent', people: 2, names: ['甲', '乙'], total: 3600, language: 'zh'}
  const blank = await open(setup)
  assert.deepEqual(blank._meta, {dealKind: 'rent', setup})
  assert.equal(blank.structuredContent, undefined)
  assert.match(blank.content[0].text, /填写/)
  assert.doesNotMatch(blank.content[0].text, /甲|乙|3600/)
  for (const kind of Object.keys(names)) {
    assert.deepEqual((await open({kind}))._meta, {dealKind: kind, setup: {kind}})
  }
  for (const invalid of [
    {}, {kind: 'other'}, {...setup, people: 3}, {...setup, options: ['A', ' a ']},
    {...setup, one_time: true}, {...setup, reports: []}, {...setup, options: ['A', 'B', 'C']},
    {kind: 'choice', total: 123}, {kind: 'goods', people: 7}
  ]) {
    const rejected = await open(invalid)
    assert.equal(rejected.isError, true)
    assert.equal(rejected._meta.setup, undefined)
  }

  const output = {}
  for (const kind of Object.keys(names)) {
    const result = await call(kind, sample(kind))
    assert.ok(result.checks.length && result.checks.every(check => check.passed))
    assert.ok(result.limits.length)
    output[kind] = result
  }
  assert.deepEqual(output.rent.allocations.map(a => a.detail), ['Pay $1400', 'Pay $1200', 'Pay $1000'])
  assert.deepEqual(output.choice.allocations[0].items, ['Mountain cabin'])
  assert.equal(output.research.feasible, true)
  assert.deepEqual(output.research.allocations[0].items, examples.research.options.slice(0, 2))
  const single = await call('research', {...sample('research'), one_time: true})
  assert.equal(single.feasible, false)
  assert.equal(single.eligible, 2)

  // Errors must not leave partial input behind for the next call.
  await call('rent', {...sample('rent'), total: 3599}, true)
  await call('choice', {...sample('choice'), options: ['A', ' a ', 'B']}, true)
  await call('research', {...sample('research'), one_time: undefined}, true)
  const pair = {options: ['甲', '乙'], reports: [{name: 'A', values: [99, 1]}, {name: 'B', values: [1, 99]}]}
  await call('research', {...pair, one_time: false}, true)
  await call('choice', {...pair, one_time: false}, true)
  await call('chores', {...pair, reports: [pair.reports[0], {name: 'B', values: [1, -1]}]}, true)
  await call('goods', {...pair, options: ['甲', '乙', '丙']}, true)
  assert.deepEqual((await call('goods', pair)).allocations[0].items, ['甲'])
  assert.deepEqual((await call('chores', pair)).allocations[0].items, ['乙'])
  const vetoes = pair.reports.map(({name, values}) => ({name, floor: 0, values: values.map(v => v === 1 ? -1 : v)}))
  const blocked = await call('research', {...pair, reports: vetoes, one_time: false})
  assert.equal(blocked.feasible, false)
  assert.deepEqual(blocked.allocations, [])
  const longer = await call('research', {one_time: false, options: ['甲团', '乙团'], reports: [
    {name: '甲', values: [80, 0], floor: 10}, {name: '乙', values: [0, 80], floor: 70}
  ]})
  assert.equal(longer.feasible, false)
  assert.equal(longer.extended.feasible, true)
  assert.deepEqual(longer.extended.counts, ['1', '7'])

  const _meta = {
    'io.modelcontextprotocol/protocolVersion': '2026-07-28',
    'io.modelcontextprotocol/clientInfo': {name: 'deal-test', version: '1.0'},
    'io.modelcontextprotocol/clientCapabilities': {}
  }
  const info = await request('server/discover', {_meta})
  assert.ok(info.supportedVersions.includes('2026-07-28'))
  assert.ok(info.capabilities.resources)
  const resource = await request('resources/read', {uri, _meta})
  assert.equal(resource.resultType, 'complete')
  assert.equal(resource.cacheScope, 'public')
  assert.deepEqual(resource.contents, [page])
  await request('resources/read', {uri: uri + '?query', _meta}, -32602)
  const catalog = await request('tools/list', {_meta})
  assert.equal(catalog.resultType, 'complete')
  assert.deepEqual(catalog.tools, tools)
  const response = await request('tools/call', {_meta, name: names.rent, arguments: sample('rent')})
  assert.equal(response.resultType, 'complete')
  assert.deepEqual(response.structuredContent, output.rent)
  console.log('Deal MCP checks passed for five solvers, interactive worksheet, validation, vetoes and rotation')
} finally {
  child.stdin.end()
}
