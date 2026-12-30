import {checkBounds} from './bounds.js'
import {wireVoice} from './voice.js'
import {describeOpen} from './open.js'

// A single account may already include multiple points of view. Keep it as
// one source. Never use the empty second field as a statement of support.
export function draftNotes(values){
  const notes=values.map(s=>s.trim())
  if(notes.length===2&&notes[0]&&!notes[1])notes.pop()
  return notes
}

// Only split an explicitly labelled pair, after dictation ends. A reference
// to a third person or text in the second box leaves the transcript intact.
function spokenPair(text){
  const markers=[...text.matchAll(/第\s*([一二三四五六1-6])\s*位|\bperson\s+(one|two|three|four|five|six|[1-6])\b/gi)]
  if(markers.length!==2||markers[0].index!==0)return
  const [a,b]=markers
  if(!/^(一|1|one)$/i.test(a[1]||a[2])||!/^(二|2|two)$/i.test(b[1]||b[2]))return
  const entry=(tag,end)=>text.slice(tag.index+tag[0].length,end)
    .replace(/^\s*(?:说|says\b)?[\s，,：:]*/i,'').replace(/[\s，,；;]+$/,'')
  const pair=[entry(a,b.index),entry(b)]
  if(pair.every(s=>s.length>=2&&!s.startsWith('的')))return pair
}

// Each phrase reflects one part of the locally inferred preference model.
function interpretation(row,t){
  const bits=[]
  function add(items,zh,en){
    if(items.length)bits.push(t(zh,en)+items.join(t('、',', ')))
  }
  add(row.only,'只能选','Only ')
  add(row.veto,'不能选','Ruled out ')
  add(row.prefer,'更喜欢','Prefers ')
  add(row.accept,'可以选','Accepts ')
  add(row.avoid,'有顾虑的选项是','Hesitant about ')
  if(!row.only.length)add(row.excludedByOnly,'条件排除了','Constraints rule out ')
  if(bits.length&&row.unclear.length>1)bits.push(t(`另有 ${row.unclear.length} 项未表态`,`Unclear on ${row.unclear.length} other options`))
  else if(bits.length)add(row.unclear,'还没表态的有','Unclear about ')
  return bits.join(t('，', ' · '))||t('还没听出明确的偏好','No clear preference yet')
}

export function describeModel(draft,notes,t,esc,editable=false){
  if(draft.frame)return describeOpen(draft.frame,t,esc,editable)
  const model=draft.model
  if(!model)return ''
  const limits=checkBounds(notes,'',t(true,false))
  const title={
    time:t('选个时间','Find a time'),meal:t('商量吃什么','Choose a meal'),
    place:t('选个地点','Find a place'),chores:t('分配家务','Divide chores'),
    quiet:t('安排安静时段','Plan quiet hours'),choice:t('共同选择','Choose together'),
    unknown:t('待补充','More detail needed')
  }[model.topic]
  const frequency=model.one_time==null?'':model.one_time?t('只选一次','One time'):t('可重复安排','Can repeat')
  const hasOptions=model.options.length>0
  if(!hasOptions&&!limits.length)return ''
  const heading=[hasOptions?title:t('核对数值条件','Check limits'),frequency].filter(Boolean).join(' · ')
  const list=model.options.join(t('、',', '))
  const people=hasOptions?model.people.map((row,n)=>{
    const words=`<b>${t(`第 ${n+1} 位`,`Person ${n+1}`)}</b><span>${esc(interpretation(row,t))}</span>`
    return editable?`<button type="button" data-note="${n}" class="understanding-row">${words}</button>`:
      `<div class="understanding-row">${words}</div>`
  }).join(''):''
  return `<div class="understanding">
    <div class="understanding-title">${t('我的理解','My reading')} · ${esc(heading)}</div>
    ${list?`<div class="candidates">${t('可选','Options include ')}${esc(list)}</div>`:''}
    ${people}
    ${limits.map(line=>`<div>${esc(line)}</div>`).join('')}
    ${editable?`<div class="understanding-tools"><span>${t('改原话就能纠正','Edit notes to correct me')}</span>
        <button type="button" id="set-options" class="plain textlink">${t('指定选项','Set options')}</button></div>`:''}
  </div>`
}

// A preview never saves a record or casts a vote. It uses the same local
// operation as submission and ignores stale results after edits or navigation.
export function conversation({form,t,esc,api,read,initial}){
  const box=form.querySelector('#understood')
  const follow=form.querySelector('#follow-up')
  const field=()=>follow.querySelector('[name=clarification]')
  const clarification=()=>field()?.value.trim()||''
  let generation=0,timer
  function ask(value='',editing=false){
    if(!field()){
      const label=t('你们在考虑哪几个选项？','Which options are you considering?')
      follow.innerHTML=`<div class="flex between"><label for="clarification">${label}</label>
        <button class="plain" id="clear-options" type="button">${t('收起','Close')}</button></div>
        <textarea id="clarification" aria-label="${label}" name="clarification" rows="2" maxlength="400"
          placeholder="${t('比如，滑雪还是游泳','For example, skiing or swimming')}"></textarea>`
      field().value=value
      wireVoice(follow,t(true,false))
      follow.querySelector('#clear-options').onclick=()=>{
        follow.replaceChildren()
        preview(true)
      }
    }
    if(editing)field().focus()
  }
  function preview(skipQuestion=false){
    const revision=++generation
    clearTimeout(timer)
    const notes=draftNotes(read())
    if(notes.includes('')){
      box.replaceChildren()
      if(!clarification()&&!follow.contains(document.activeElement))follow.replaceChildren()
      return
    }
    timer=setTimeout(async()=>{
      if(!form.isConnected||generation!==revision)return
      try{
        const draft=await api('quick',{notes,zh:t(true,false),clarification:clarification()})
        if(!form.isConnected||generation!==revision)return
        const description=describeModel(draft,notes,t,esc,true)
        box.innerHTML=description
        if(!description&&!skipQuestion&&!field())ask()
        if(description&&field()&&!clarification()&&!follow.contains(document.activeElement))follow.replaceChildren()
        if(field())box.querySelector('#set-options')?.remove()
      }catch(err){
        if(!form.isConnected||generation!==revision)return
        // A lone preference is ordinary while people are still speaking.
        box.textContent=notes.length===1&&!clarification()?'':err.message
        if(!clarification()&&!follow.contains(document.activeElement))follow.replaceChildren()
      }
    },220)
  }
  box.onclick=ev=>{
    const button=ev.target.closest('[data-note]')
    if(button){
      const note=form.querySelector('#note-'+button.dataset.note)
      note.focus()
      note.select()
    }
    if(ev.target.closest('#set-options')){
      ask('',true)
      box.querySelector('#set-options')?.remove()
    }
  }
  if(initial)ask(initial)
  form.addEventListener('dictated',ev=>{
    const fields=form.querySelectorAll('[name=note]')
    if(fields.length!==2||ev.target!==fields[0]||fields[1].value.trim())return
    const pair=spokenPair(fields[0].value.trim())
    if(!pair)return
    pair.forEach((value,j)=>fields[j].value=value)
    preview()
  })
  form.addEventListener('input',()=>preview())
  preview()
  return {preview,clarification}
}
