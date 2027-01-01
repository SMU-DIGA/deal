import { readFileSync } from 'node:fs'
import { runSolver } from './engine.mjs'

const engine = new WebAssembly.Module(readFileSync(new URL('./deal.wasm', import.meta.url)))

export function solve(kind, args) {
  return runSolver(engine, kind, args)
}
