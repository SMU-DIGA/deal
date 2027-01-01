// Local MCP over standard input/output. Only JSON-RPC replies go to stdout.
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { tools, callTool, worksheetUri } from './tools.mjs'

const { name, version } = JSON.parse(readFileSync(new URL('./plugin.json', import.meta.url)))
const serverInfo = { name, version }
const capabilities = { tools: {}, resources: {} }
const instructions = 'For voice, collect and confirm one person’s input at a time. Never infer identity from a voice. Open deal_open_worksheet on request or for missing ratings in text chat. Calculate only with supplied ratings. Report the proposal, checks and limits in the user’s language. A calculation does not record consent.'
const legacy = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']
const current = '2026-07-28'
const catalog = { ttlMs: 300_000, cacheScope: 'public' }
const worksheet = {
  uri: worksheetUri, name: 'Deal worksheet', mimeType: 'text/html;profile=mcp-app',
  _meta: {
    ui: { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [] } },
    'openai/widgetDescription': 'Edit group preferences, recalculate and inspect the proposal, fairness checks and limitations.',
    'openai/widgetCSP': { connect_domains: [], resource_domains: [] }
  }
}

function error(id, code, message, data) {
  return { jsonrpc: '2.0', id, error: { code, message, data } }
}

function handle(message) {
  const { id, method, params } = message ?? {}
  const validId = typeof id === 'string' || Number.isSafeInteger(id)
  if (message?.jsonrpc !== '2.0' || typeof method !== 'string' || (id !== undefined && !validId)) {
    return error(validId ? id : null, -32600, 'Invalid request')
  }
  if (id === undefined) return // Notifications never receive a reply.

  // Desktop clients can initialize once or send version metadata per request.
  const requested = params?._meta?.['io.modelcontextprotocol/protocolVersion']
  const modern = method === 'server/discover' || requested !== undefined
  if (requested !== undefined && requested !== current) {
    return error(id, -32022, 'Unsupported protocol version', { requested, supported: [current, ...legacy] })
  }
  const reply = result => ({
    jsonrpc: '2.0', id, result: modern ? { resultType: 'complete', ...result } : result
  })
  switch (method) {
    case 'server/discover':
      return reply({
        ...catalog, supportedVersions: [current, ...legacy], capabilities, instructions,
        _meta: { 'io.modelcontextprotocol/serverInfo': serverInfo }
      })
    case 'initialize': {
      const protocolVersion = legacy.includes(params?.protocolVersion) ? params.protocolVersion : legacy[0]
      return reply({ protocolVersion, capabilities, serverInfo, instructions })
    }
    case 'ping':
      return reply({})
    case 'resources/list':
      return reply({ ...(modern && catalog), resources: [worksheet] })
    case 'resources/read': {
      if (params?.uri !== worksheet.uri) return error(id, modern ? -32602 : -32002, 'Resource not found')
      // Only the static template is cacheable. Each call's data arrives via the host bridge.
      const text = readFileSync(new URL('./worksheet.html', import.meta.url), 'utf8')
      return reply({ ...(modern && catalog), contents: [{ ...worksheet, text }] })
    }
    case 'resources/templates/list':
      return reply({ ...(modern && catalog), resourceTemplates: [] })
    case 'tools/list':
      return reply({ ...(modern && catalog), tools })
    case 'tools/call': {
      const result = callTool(params?.name, params?.arguments)
      return result ? reply(result) : error(id, -32602, 'Unknown Deal tool')
    }
    default:
      return error(id, -32601, 'Method not found')
  }
}

for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  let message
  let response
  try {
    message = JSON.parse(line)
    response = handle(message)
  } catch {
    response = message === undefined
      ? error(null, -32700, 'Parse error') : error(message.id, -32603, 'Internal error')
  }
  if (response) process.stdout.write(JSON.stringify(response) + '\n')
}
