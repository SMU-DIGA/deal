const paths = {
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
