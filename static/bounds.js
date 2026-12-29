// A whole note must express a single limit. An exact proposed total must
// use the same label and unit. Do not infer totals from conditional clauses.
const chinese=/^(总预算|总费用|总时长) *(至少|不低于|至多|不超过|为|是)? *(0|[1-9]\d*) *(元|分钟)[。.]?$/
const english=/^(total budget|total cost|total duration) (at least |at most |is )?(0|[1-9]\d*) (yuan|minutes?)\.?$/i

function read(text,zh){
  if(typeof text!=='string')return null
  const match=(zh?chinese:english).exec(text.trim().replace(/[ \t]+/g,' '))
  if(!match)return null
  const [,label,phrase='',digits,unit]=match
  const time=/^(总时长|total duration)$/i.test(label)
  if(time!==/^(分钟|minutes?)$/i.test(unit)||!Number.isSafeInteger(+digits))return null
  const op=phrase.trim().toLowerCase()
  const bound=['至少','不低于','at least'].includes(op)?'min':
    ['至多','不超过','at most'].includes(op)?'max':null
  return {label:label.toLowerCase(),time,bound,value:+digits}
}

function describe({label,time,min,max},value,zh){
  const name=label[0].toUpperCase()+label.slice(1)
  const amount=n=>zh?`${n} ${time?'分钟':'元'}`:`${n} ${time?(n===1?'minute':'minutes'):'yuan'}`
  if(min>max)return zh?`${name}的下限 ${amount(min)} 高于上限 ${amount(max)}，无法同时满足。`:
    `${name} cannot meet both bounds. The minimum of ${amount(min)} exceeds the maximum of ${amount(max)}.`
  const range=min===undefined?(zh?'不超过 ':'at most ')+amount(max):
    max===undefined?(zh?'至少 ':'at least ')+amount(min):
    min===max?amount(min):amount(`${min}–${max}`)
  if(value===undefined)return zh?`${name}的要求是 ${range}。`:`${name} must be ${range}.`
  if(value<min)return zh?`${name} ${amount(value)}低于下限 ${amount(min)}，还差 ${amount(min-value)}。`:
    `${name} of ${amount(value)} falls short of the minimum by ${amount(min-value)}.`
  if(value>max)return zh?`${name} ${amount(value)}超出上限 ${amount(max)}，多了 ${amount(value-max)}。`:
    `${name} of ${amount(value)} exceeds the maximum by ${amount(value-max)}.`
  const gap=Math.min(value-(min??-Infinity),(max??Infinity)-value)
  return zh?`${name} ${amount(value)}符合条件（${range}），距最近的界限 ${amount(gap)}。`:
    `${name} of ${amount(value)} meets the stated limit (${range}). The nearest bound is ${amount(gap)} away.`
}

export function checkBounds(notes,plan,zh){
  const limits=new Map()
  for(const note of notes){
    const entry=read(note,zh)
    if(!entry?.bound)continue
    const {label,time,bound,value}=entry
    const row=limits.get(label)||{label,time}
    const tighter=bound==='min'?Math.max:Math.min
    row[bound]=tighter(value,row[bound]??value)
    limits.set(label,row)
  }
  const total=read(plan,zh)
  const rows=[...limits.values()]
  // Always show the matching total even if three quantities were bounded.
  if(total&&!total.bound)rows.sort((a,b)=>(b.label===total.label)-(a.label===total.label))
  return rows.slice(0,2).map(row=>describe(row,
    total?.label===row.label&&!total.bound?total.value:undefined,zh))
}
