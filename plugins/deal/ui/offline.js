// The preview ships as a separate file. No sample scores are sent to chat.
const engine = new WebAssembly.Module(Uint8Array.from(atob('__WASM__'), c => c.charCodeAt(0)))
const examples = {
  rent: [['阳台房','花园房','小房间'], [[1600,1100,900],[1300,1400,900],[1350,1050,1200]]],
  chores: [['洗碗','拖地','倒垃圾'], [[80,20,30],[30,90,40]]],
  goods: [['书桌','台灯','沙发'], [[90,40,20],[30,85,40]]],
  choice: [['海边','山里','市区'], [[100,70,45],[10,80,100],[95,65,55]]],
  research: [['甲团排练','乙团排练'], [[80,0],[0,80]]]
}
const english = {
  rent: ['Balcony','Garden','Small room'], chores: ['Dishes','Mopping','Trash'],
  goods: ['Desk','Lamp','Sofa'], choice: ['Coast','Hills','City'], research: ['Band A','Band B']
}
offline = true
methods.talk = [null, '自由商量', 'Talk it through',
  '每人说一句。试试约时间或选晚餐。本机规则只提供建议。', 'Take turns, for example to find a time or pick a meal. Local rules suggest a next step.']
document.body.classList.add('offline')
calculate = (method, args) => ({structuredContent: runSolver(engine, method, args)})
const sheets = new Map(), samples = new Map()
$('#method').onchange = event => {
  sheets.set(kind, {draft, result})
  const next = event.target.value
  if (!sheets.has(next)) {
    const options = next === 'talk' ? undefined : t(examples[next][0], english[next])
    return start(next, {options}, null, language)
  }
  kind = next
  draft = sheets.get(kind).draft
  result = sheets.get(kind).result
  $('#evidence').open = false
  render()
}
$('#example').onclick = () => {
  if (samples.has(kind)) {
    draft = samples.get(kind)
    samples.delete(kind)
    return render()
  }
  samples.set(kind, draft)
  const [labels, values] = examples[kind]
  const reports = values.map((row, i) => ({name: 'ABCDEF'[i], values: row, floor: [10,70][i]}))
  start(kind, {options: t(labels, english[kind]), reports, total: 3600, one_time: false}, null, language)
  turnState().table = true
  render()
}
start('rent', {people: 3, options: examples.rent[0], total: 3600}, null, 'zh')
