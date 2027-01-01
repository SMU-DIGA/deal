// The browser ABI reuses its input buffer for the response and can grow memory.
function request(wasm, message, key = 'event') {
  const input = new TextEncoder().encode(JSON.stringify(message))
  const ptr = wasm.alloc(input.length)
  new Uint8Array(wasm.memory.buffer, ptr, input.length).set(input)
  const out = wasm.run(ptr, input.length)
  const length = wasm.result_len()
  try {
    const response = JSON.parse(new TextDecoder().decode(new Uint8Array(wasm.memory.buffer, out, length)))
    if (response.error) throw new Error(response.error)
    return response[key]
  } finally {
    wasm.free(out, length)
  }
}

export function discuss(engine, notes, zh) {
  return request(new WebAssembly.Instance(engine).exports,
    { method: 'POST', url: 'quick', body: { notes, zh } }, 'data')
}

export function runSolver(engine, kind, { options, reports, total, one_time }) {
  // Each call has its own memory. Seat numbers only identify reports within
  // this calculation. No event or credentials leave the adapter.
  const wasm = new WebAssembly.Instance(engine).exports
  const id = 'local'
  let event = request(wasm, {
    method: 'POST', url: 'events', id, newToken: '0',
    body: {
      title: 'Deal', description: 'Local calculation', kind, options, total, one_time,
      people: reports.length, name: reports[0]?.name ?? ''
    }
  })
  for (const [index, { name, values, floor }] of reports.entries()) {
    const token = String(index)
    if (index > 0) {
      event = request(wasm, {
        method: 'POST', url: `events/${id}/join`, id, event, newToken: token, body: { name }
      })
    }
    event = request(wasm, {
      method: 'PUT', url: `events/${id}/report`, id, event, token, body: { values, floor }
    })
  }
  return event.result
}
