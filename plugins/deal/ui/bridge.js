// MCP Apps JSON-RPC. Keep draft ratings in the frame until an explicit submit.
let ready = false, sequence = 0, initialInput, initialReply, hostMethod, origin = '*'
let locale = navigator.language
const pending = new Map()
const send = message => parent.postMessage({jsonrpc: '2.0', ...message}, origin)
const notify = (method, params) => send({method, params})
function request(method, params, ms = 30000) {
  return new Promise((resolve, reject) => {
    const id = ++sequence
    const timer = setTimeout(() => {
      pending.delete(id)
      reject(new Error(t('连接超时，请重试。', 'Connection timed out. Try again.')))
    }, ms)
    pending.set(id, reply => {
      clearTimeout(timer)
      if (reply.error) reject(new Error(reply.error.message))
      else resolve(reply.result)
    })
    send({id, method, params})
  })
}
function context(ctx) {
  if (ctx?.locale) locale = ctx.locale
  if (ctx?.theme) document.documentElement.dataset.theme = ctx.theme
  const name = ctx?.toolInfo?.tool?.name
  if (name) hostMethod = Object.keys(methods).find(k => methods[k][0] === name)
}
function initializeSheet() {
  if (draft || !initialReply) return
  const meta = initialReply._meta
  const args = meta?.setup ?? initialInput
  const method = meta?.dealKind ?? args?.kind ?? hostMethod
  if (initialReply.isError) {
    $('#waiting').textContent = initialReply.content?.[0]?.text || '请检查输入。 · Check your input.'
    return
  }
  if (!Object.hasOwn(methods, method) || !args) {
    $('#waiting').textContent = initialReply.structuredContent?.summary || '等待表格数据… · Waiting for inputs…'
    return
  }
  const languageHint = args.language ?? (/[\u3400-\u9fff]/u.test(JSON.stringify(args)) ? 'zh' : locale)
  start(method, args, initialReply.structuredContent, languageHint)
}
function resize() {
  const height = Math.ceil($('main').getBoundingClientRect().height)
  if (ready) notify('ui/notifications/size-changed', {height})
  else window.openai?.notifyIntrinsicHeight?.(height)
}
window.addEventListener('message', event => {
  const msg = event.data
  if (event.source !== parent || msg?.jsonrpc !== '2.0') return
  if (origin !== '*' && event.origin !== origin) return
  if (msg.method === undefined && pending.has(msg.id)) {
    if (event.origin.startsWith('https://')) origin = event.origin
    pending.get(msg.id)(msg)
    pending.delete(msg.id)
    return
  }
  switch (msg.method) {
    case 'ui/notifications/tool-input':
      initialInput = msg.params?.arguments
      break
    case 'ui/notifications/tool-result':
      initialReply = msg.params
      break
    case 'ui/notifications/host-context-changed':
      context(msg.params)
      return
    case 'ui/notifications/tool-cancelled':
      $('#waiting').textContent = '已取消 · Cancelled'
      return
    case 'ui/resource-teardown':
      send({id: msg.id, result: {}})
      return
    default:
      return
  }
  initializeSheet()
})

function compatibility() {
  const api = window.openai
  if (ready || !api) return
  if (typeof api.sendFollowUpMessage === 'function') {
    sendSummary = prompt => api.sendFollowUpMessage({prompt})
  }
  const meta = api.toolResponseMetadata
  const full = meta?.mcp_tool_result ?? meta?.call_tool_result
  context(api)
  initialInput = api.toolInput
  initialReply = full ?? {structuredContent: api.toolOutput, _meta: meta}
  if (api.toolOutput || meta?.setup || full || api.toolInput?.kind) initializeSheet()
}
calculate = (method, args) => {
  const name = methods[method][0]
  if (!ready && window.openai?.callTool) return window.openai.callTool(name, args)
  return request('tools/call', {name, arguments: args})
}
const observer = new ResizeObserver(resize)
observer.observe($('main'))
request('ui/initialize', {
  protocolVersion: '2026-01-26',
  appInfo: {name: 'Deal', version: '__VERSION__'},
  appCapabilities: {}
}, 4000).then(info => {
  ready = true
  if (info.hostCapabilities?.message?.text) {
    sendSummary = text => request('ui/message', {role: 'user', content: [{type: 'text', text}]})
  } else if (!info.hostCapabilities?.message && typeof window.openai?.sendFollowUpMessage === 'function') {
    sendSummary = prompt => window.openai.sendFollowUpMessage({prompt})
  }
  context(info.hostContext)
  notify('ui/notifications/initialized', {})
  resize()
}).catch(() => {
  if (!draft) $('#waiting').textContent = '未连接到界面，请在对话中填写偏好。 · Use the chat to enter preferences.'
  window.addEventListener('openai:set_globals', compatibility)
  compatibility()
})
