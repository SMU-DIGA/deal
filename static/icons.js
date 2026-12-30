const paths = {
  mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 10v2a7 7 0 0 0 14 0v-2M12 19v3M9 22h6',
  plus:'M12 5v14M5 12h14', right:'M4 12h16m-6-6 6 6-6 6', left:'M20 12H4m6 6-6-6 6-6',
  diagonal:'M6 18 18 6M7 6h11v11', chevron:'m6 9 6 6 6-6', x:'m6 6 12 12M6 18 18 6',
  check:'m4 12 5 5L20 6', circle:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM8 12l3 3 5-6',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 4.4 2.65c-1.28.71-1.4 1.27-1.4 2.35m0 3h.01',
  people:'M14 20v-1a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v1M8 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM16 4a3.5 3.5 0 0 1 0 7m1 3a5.5 5.5 0 0 1 5 5v1',
  lock:'M5 10h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1ZM7 10V7a5 5 0 1 1 10 0v3m-5 5v2',
  book:'M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1Zm0 0v14',
  link:'M10 13a5 5 0 0 0 7 .5l3-3a5 5 0 1 0-7-7l-1.5 1.4M14 11a5 5 0 0 0-7-.5l-3 3a5 5 0 1 0 7 7l1.5-1.4',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 6v6l4 2',
  magic:'m10 4 1.5 5L17 11l-5.5 2L10 19l-2-6-5-2 5-2ZM19 2v5m-2.5-2.5h5M19 16v5m-2.5-2.5h5',
  copy:'M9 9h12v12H9ZM5 15H3V3h12v2', print:'M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6Zm11-2h1',
  edit:'m4 16 13-13 4 4-13 13-5 1Zm10-10 4 4',
  bin:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  warn:'M12 3 1 21h22ZM12 10v4m0 3h.01',
  play:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM10 8v8l6-4Z',
}
export function icon(id,size=18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="${paths[id]}"/></svg>`
}

const art = {
 meal:`<path d="M14 20c-6-5 4-7 0-13m9 11c-5-4 4-6 0-12"/>
 <path fill="#f5b96e" d="M29 30 48 6q2-2 4 1L31 31Zm8 0L57 12q3-1 2 3L39 32Z"/>
 <path fill="#ffdc83" d="M10 32c1-7 8-10 15-8 7-6 16-3 19 4l4 4Z"/><path d="M17 31q6-11 15-1m-4-6q7-1 10 6"/>
 <path fill="#80c591" d="M39 31q-2-10 5-8c4-6 11-1 8 3q5 3 0 6Z"/>
 <path fill="#fff0da" d="M22 48h19l2 7q-10 3-23 0Z"/><path fill="#ff987d" d="M6 31h52q-3 21-26 21T6 31Z"/>
 <path fill="#fff4e1" d="M6 30q24 1 52 0v5q-24 2-52 0Z"/><path d="m24 41 4 4 4-4 4 4 4-4"/>`,
 time:`<g transform="rotate(-5 32 32)"><rect x="11" y="15" width="45" height="42" rx="6" fill="#94b5df"/>
 <rect x="8" y="12" width="45" height="41" rx="6" fill="#fffdf2"/><path fill="#f58e76" d="M8 25v-7q0-6 6-6h33q6 0 6 6v7Z"/>
 <path fill="#fff6d7" d="M17 9a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0Zm21 0a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0Z"/>
 <path fill="#76c3a5" d="m19 39 4-4 6 5 10-11 4 4-14 15Z"/></g>`,
 money:`<g transform="rotate(8 34 32)"><path fill="#a0d4b4" d="M18 9h30q6 0 6 7v6H19Z"/>
 <path fill="#fcfce9" d="M12 55V15q0-6 6-6h30q-4 2-4 7v39l-5-4-6 4-5-4-5 4-6-4Z"/>
 <path stroke="#358260" stroke-width="4" d="M20 18h13"/><path d="M19 27h9m7 0h2m-18 7h7m-7 8h5"/></g>
 <circle cx="44" cy="43" r="15" fill="#ffc65a"/><circle cx="44" cy="43" r="10.5" fill="#ffe59b"/>
 <path d="M44 37v12m3-10c-7-2-8 4-3 4s4 6-3 4"/>`,
 quiet:`<path fill="#afaaea" d="M32 7c-15 17 2 41 24 32C45 67 4 57 7 29 8 17 18 8 32 7Z"/>
 <path stroke="#f8f7ff" stroke-width="3" d="M13 31q0-8 7-13"/><path d="M16 37q2 4 6 1m5 5q3 1 5-2"/>
 <path fill="#ffcb59" d="m46 8 3 8 9 1-7 6 2 8-8-4-7 4 1-9-6-6 9-1Z"/>
 <path fill="#fff2aa" d="m13 5 1 4 5 2-5 1-1 5-2-5-4-1 4-2Zm38 41 2 5 5 1-5 2-2 5-2-5-4-2 4-1Z"/>`,
 plans:`<path fill="#ffe2a0" d="m6 24 17-6 17 6 17-6 2 32-17 6-19-6-18 6Z"/>
 <path fill="#a5d7b4" d="m6 24 17-6v32L5 56Zm34 0 17-6 2 32-17 6Z"/>
 <path fill="#b1d9f6" d="m6 33 17 6 18-6 17 7v7l-17-7-18 6-17-6Z"/><path d="M23 39v7m18-13v7"/>
 <path fill="#fa8e71" d="M36 40Q21 28 21 19C21 1 49 1 49 19q0 8-13 21Z"/><circle cx="35" cy="19" r="6" fill="#fff6d6"/>`,
 tradeoff:`<path fill="#a6c9f4" d="M21 40q0-14 19-14t19 14q0 7-7 11l2 8-11-5q-22 1-22-14Z"/>
 <path d="M32 42h17m-13 5h9"/>
 <path fill="#ffcf83" d="M5 24Q5 8 26 8q20 0 20 15 0 16-23 16l-13 6 3-9q-8-4-8-12Z"/>
 <path d="M17 24h.1m8 0h.1m8 0h.1" stroke-width="4"/>`,
 rent:`<path fill="#f4b66a" d="M13 27 32 12l18 15v24l-37 1z"/><path fill="#fff7e2" d="M11 27 30 12l12 14v25l-31 1z"/>
 <path fill="#ed9369" d="m6 29 22-19 13 1 16 16-6 1-12-2-10-10L10 32z"/><path d="M30 11l15 16" />
 <path fill="#79ac8f" d="M18 51V37h10v14"/><path d="M25 44h.2"/>
 <path fill="#a4ccec" d="M32 32h6v9h-6zM22 26a3 3 0 1 0 6 0 3 3 0 0 0-6 0"/>
 <path fill="#7ab980" d="M45 50q-2-9 4-8c1-8 10-5 8 1q8 4 0 8Z"/><path d="M6 52h51"/>`,
 goods:`<path fill="#f5cb83" d="m12 28 20-9 20 6-1 21-18 10-20-9Z"/><path fill="#e6a867" d="m33 34 19-9-1 21-18 10z"/>
 <path fill="#fff0be" d="m12 28 21 6-6 8-22-8Zm21 6 19-9 8 6-19 10ZM12 28l-6-7 16-7 10 5 13-7 13 5-6 8-20-6z"/>
 <path fill="#fa9379" d="M17 25c-1-11 9-17 15-8l3 5-8 6Z"/><path fill="#84bba9" d="M31 24 36 9l12 5-5 14-10 5-5-3z"/><path fill="#a9c1ee" d="M24 30c-1-11 15-14 15 1l-6 3z"/><path d="m39 48 7-4m-6 0 5-3"/>`,
 chores:`<g transform="rotate(12 34 30)"><path fill="#98bcde" d="M34 13q-3 5-2 13-9 5-9 23 0 4 4 4h19q4 0 3-5l-6-16-5-6v-7l-1-6z"/><path fill="#fffef5" d="M25 34h18l4 13H24Z"/>
 <path fill="#69aeb2" d="M27 10h16v7H32l-5-4z"/><path d="m30 15-5 8m8-2h5"/><path fill="#7da2d9" d="M34 37q-5 5-2 7 7 2 2-7Z"/></g>
 <path fill="#ffe394" d="M5 47h21q4 0 4 9H6q-2-2-1-9Z"/><path d="M10 51h.1m6 2h.2m7-3h.1M24 12h-4m4 4-5 3"/>
 <path fill="#fff3af" d="M13 21q1 7 7 7-6 1-7 8-1-7-7-8 6-1 7-7Zm40 6 1 4 4 1-4 2-1 4-2-4-4-2 4-1Z"/>`,
 choice:`<path fill="#aa9adc" d="M9 33 16 23h32l7 10v21H9z"/><path fill="#dfd6f9" d="M9 33h46v21H9z"/><path fill="#f3ebff" d="m9 33 7-10h32l7 10z"/><path d="M18 29h28"/>
 <path fill="#fdfcf8" d="M22 29 18 14 40 7l6 22Z"/><path stroke="#328262" stroke-width="3" d="m26 20 5 3 6-9"/>
 <path fill="#b0a2e0" d="M24 40h16v7H24z"/><path d="m9 14 4 3m38 0 4-4"/>`,
 research:`<g transform="rotate(-8 32 32)"><path fill="#fbfcf5" d="M24 8h16q4 1 1 5h-3v12l15 22q3 7-5 8H16q-9 0-5-8l15-22V13h-2q-4-3 0-5z"/>
 <path fill="#80c6ac" d="M16 44 22 34q9-6 19 2l8 12q2 4-3 4H17q-6 0-1-8z"/><path d="M26 13h12m-11 6h5m-5 5h4"/>
 <circle fill="#fff" cx="25" cy="43" r="3"/><circle fill="#fff" cx="36" cy="47" r="2"/><circle fill="#c8edcf" cx="32" cy="29" r="2"/></g>
 <path fill="#ffcf62" d="M49 6q1 9 7 9-6 1-7 8-1-7-8-8 7 0 8-9ZM12 18l2 5 4 1-4 1-2 5-1-5-5-1 5-1Z"/>`,
}
export function drawing(kind,size=60){
  return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true" stroke="#243f35" fill="none" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${art[kind]}</svg>`
}
