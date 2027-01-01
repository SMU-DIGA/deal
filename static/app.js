import {agreed,verified} from './header.js'
import {methodsFor,libraryMarkup} from './methods.js'
import {wireVoice} from './voice.js'
import {icon as i,drawing} from './icons.js'
import {guidedUI,sharedDevice} from './guided.js'
import {quickUI} from './quick.js'
import {answerView} from './answer.js'
import {allocationDetail,solverAnswer} from './solver-answer.js'
import {currentPath,href,pages,picnic} from './route.js'
import {currentMember,localApi,localIds,selectMember} from './local.js'

const $ = (q,el=document) => el.querySelector(q)
const $$ = (q,el=document) => [...el.querySelectorAll(q)]
const esc = v => String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const main = $('#main')
const path = currentPath()
let ai = false
const fmt = n => '$'+n.toLocaleString('en-US')
const params = new URLSearchParams(location.search)
const t=(cn,en)=>guided?guided.t(cn,en):en
let methods=methodsFor(false)
const kinds = Object.keys(methods)
const key = 'deal.access.'
const saved = () => pages?localIds():Object.keys(localStorage).filter(k=>k.startsWith(key)).map(k=>k.slice(key.length)).filter(k=>/^[a-f0-9-]{36}$/.test(k))
const access = id => sharedDevice.active(id)||localStorage.getItem(key+id)
function storeAccess({id,token},name) {
  if(!pages){
    localStorage.setItem(key+id,token)
    if(name?.trim())localStorage.setItem('deal.name', name.trim())
  }
  location.href=href('/events/'+id)
}
async function api(url,body,method=body?'POST':'GET',id=null) {
  if(pages)return localApi(url,body,method,id)
  const headers = {}
  if (body) headers['Content-Type']='application/json'
  if (id && access(id)) headers.Authorization='Bearer '+access(id)
  const r=await fetch('/api/'+url,{method,headers,body:body?JSON.stringify(body):undefined,cache:'no-store'})
  const out=await r.json().catch(()=>({}))
  if(!r.ok)throw Object.assign(new Error(out.error||'We could not process that request. Check the inputs and try again.'),{status:r.status})
  return out
}
const eventApi=(id,action='',data=null,method=data?'POST':'GET')=>api('events/'+id+action,data,method,id)
let timer
function toast(text) {
  const box=$('#toast')
  box.textContent=text;box.hidden=false
  clearTimeout(timer);timer=setTimeout(()=>box.hidden=true,4200)
}
async function busy(button,run,label='Please wait…'){
  if(button.disabled)return
  const before=button.innerHTML
  button.disabled=true;button.textContent=label
  try { await run() } catch(e) { toast(e.message) }
  finally { button.disabled=false;button.innerHTML=before }
}
function dialog(content){
  const modal=$('#dialog')
  modal.innerHTML=`<button class="plain close" aria-label="${t('关闭','Close')}">${i('x',22)}</button>${content}`
  $('.close',modal).onclick=()=>modal.close()
  modal.showModal()
  return modal
}
main.addEventListener('click',async ev=>{
  const button=ev.target.closest('.copy-answer')
  if(!button)return
  const answer=button.dataset.answer
  const line=button.classList.contains('copy-line')
  try{
    await navigator.clipboard.writeText(answer)
    toast(line?t('已复制这句话','Message copied'):t('已复制答案和适用范围','Answer and limits copied'))
  }catch{
    const label=line?t('请手动复制这句话','Copy this message'):t('请手动复制答案','Copy the answer manually')
    const modal=dialog(`<h2>${label}</h2><textarea aria-label="${label}" readonly rows="10">${esc(answer)}</textarea>`)
    $('textarea',modal).select()
  }
})
if(pages&&!$('#offline-wasm')&&'serviceWorker' in navigator)
  navigator.serviceWorker.register('./sw.js').catch(()=>toast('离线缓存不可用，请保持联网。 Offline caching is unavailable.'))

const link=(route,text)=>`<a class="textlink" href="${href(route)}">${esc(text)} ${i('right',17)}</a>`
const back=(url='/',text=t('首页','Home'))=>`<a class="back" href="${href(url)}">${i('left',16)} ${text}</a>`
const source=m=>m.source?`<a class="source" rel="noopener noreferrer" href="${m.source[1]}" target="_blank">${esc(m.source[0])} ${i('diagonal',15)}</a>`:''
function peopleSelect(n){
  return `<select name="people" aria-label="${t('总人数','Group size including you')}">${[2,3,4,5,6].map(p=>`<option value="${p}" ${p===n?'selected':''}>${p} ${t('人','people')}</option>`).join('')}</select>`
}

// Only compare descriptions in events this browser already has access to.
// A matching question can reuse its setup, never its participants' scores.
const normalize = text => text.toLowerCase().trim().replace(/\s+/g,' ')
async function suggest(description,people){
  const draft=await api('suggest',{description,people})
  if(t(true,false)&&draft.mode==='local'){
    const method=methods[draft.kind]
    draft.title=method.name
    draft.reason=method.ask
  }
  return draft
}
function home(manual=false){
  if(pages&&!manual&&params.get('setup')!=='guided')return quick.home()
  if(manual){
    guided.navigation('manual')
    methods=methodsFor(t(true,false))
  }
  main.innerHTML=`<section class="hero">
    <img alt="" src="${picnic}" fetchpriority="high" class="picnic">
    <div class="hero-copy">${manual?`<h1>${t('选择讨论方式。','Find common ground.')}</h1>
    <p>${pages?t('选一个模板，或说说你们要决定的事。大家在这台设备上轮流打分。','Describe a decision and take turns rating the options on this device.'):t('说说你们要决定的事，邀请大家一起打分。','Describe a decision, invite your group, and get a fair<br class="wide"> proposal backed by research.')}</p>
    <form class="composer">
      <textarea name="description" maxlength="1500" aria-label="${t('你们想决定什么？','What do you need to decide?')}" placeholder="${t('说说你们想决定什么','What do you need to decide together?')}" required></textarea>
      <div class="flex between"><label class="people">${i('people',19)}${peopleSelect(3)}${i('chevron',15)}</label>
      <button class="btn">${t('下一步','Get started')} ${i('right')}</button></div>
    </form>${ai?t('<small>点下一步会将描述发给 OpenAI 生成草稿。</small>','<small>Get started sends your description to OpenAI for a draft.</small>'):''}
    ${pages?`<div class="flex between switch-flow"><a class="textlink" href="${href('/')}">${t('回到首页','Home')}</a><a class="textlink" href="${href('/?setup=guided')}">${t('逐人确认','Review individually')}</a></div>`:
      `<button class="plain textlink switch-flow" id="talk">${t('返回引导模式','Start with one thought instead')}</button>`}` : ''}</div>
  </section>
  ${manual?`<section><div class="section-head"><h2>${t('从模板开始','Start with a template')}</h2>${link('/methods',t('查看方法库','View methods'))}</div>
  <div class="cards">${kinds.map(k=>`<a class="template" href="${href('/new?kind='+k)}">${drawing(k)}${i('diagonal',19)}<strong>${methods[k].name}</strong><span>${methods[k].short}</span></a>`).join('')}</div></section>
  <div id="recent"></div>${examples()}` : ''}`
  if(!manual)return guided.home($('.hero-copy'),()=>home(true))
  const previous=loadList($('#recent'),true).catch(()=>[])
  if(!pages)$('#talk').onclick=()=>home()
  const form=$('.composer')
  wireVoice(form,t(true,false))
  form.onsubmit=e=>{
    e.preventDefault()
    const description=form.description.value.trim()
    if(!description){form.description.focus();toast('Describe the decision to get started.');return}
    const people=Number(form.people.value)
    busy(e.submitter,async()=>{
      const matches=await previous
      const prior=matches.find(e=>e.people===people&&e.result&&normalize(e.description)===normalize(description))
      if(prior){
        newEvent({...prior,mode:'prior',reason:'You already used this question with the same group size. Check the previous result or reuse its setup with fresh preferences.'})
        return
      }
      const draft=await suggest(description,people)
      newEvent({description,people,...draft})
    },'Finding a method…')
  }
}
function examples(){
  return `<section><div class="section-head"><h2>${t('看看示例','Explore examples')}</h2></div><div class="event-list">${['rent','chores','research','goods','choice'].map((k,n)=>{
    const m=methods[k]
    return `<a class="row" href="${href('/examples/'+k)}"><span class="tiny-art ${k}">${drawing(k,36)}</span><strong>${m.example}</strong><span class="muted">${m.name}</span><span class="avatars">${Array.from({length:m.people},(_,j)=>`<b class="a${(n+j)%5}">${['MLS','AJKT','NS','LA','ZNA'][n][j]}</b>`).join('')}</span><span class="textlink">${t('查看示例','View example')} ${i('right',16)}</span></a>`
   }).join('')}</div></section>`
}
function library(){
  guided.navigation('methods')
  main.innerHTML=libraryMarkup({methods,t,back,link,href,source,drawing,pages})
  if(location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView()
}

const nameField=()=>`<label>${t('你的名字','Your name')}<input name="name" required maxlength="32" autocomplete="given-name" placeholder="${t('名字或昵称','First name or nickname')}" value="${pages?'':esc(localStorage.getItem('deal.name'))}"></label>`
function methodInfo(kind) {
  const m=methods[kind]
  return `<div class="panel tint">${drawing(kind)}<h3>${m.theory}</h3><p>${m.why}</p><p class="smallprint">${m.limit}</p>${link('/methods#'+kind,t('查看方法介绍','Read about the method'))}</div>`
}
function newEvent(draft={}){
  guided.navigation('create')
  const kind=Object.hasOwn(methods,draft.kind)?draft.kind:'choice'
  if(currentPath()!=='/new'&&location.protocol!=='file:'){
    history.pushState({},'',href('/new'))
    window.addEventListener('popstate',()=>location.reload(),{once:true})
  }
  const m=methods[kind], people=draft.people||m.people
  const description=draft.description??(draft.kind?m.draft:'')
  const options=draft.options?[...draft.options]:[]
  const reason=draft.warning||draft.reason
  const message=reason?`<div class="notice">${i('magic')}<div><strong>${draft.mode==='prior'?t('上次讨论','Previous decision'):draft.mode==='ai'?t('AI 建议','AI suggestion'):t('本地建议','Local suggestion')}</strong><p>${esc(reason)}</p>${draft.mode==='prior'?link('/events/'+draft.id,t('查看上次结果','View previous result')):''}</div></div>`:''
  main.innerHTML=`${back()}<div class="intro"><h1>${t('新讨论','New event')}</h1><p>${t('列出要决定的事和可选方案，大家再分别打分。','Set the question and the options. Everyone will rate them separately.')}</p></div>
   <div class="columns"><form id="create" class="panel fields">
    ${message}
    <label>${t('你们想决定什么？','What do you need to decide?')}<textarea name="description" maxlength="1500" rows="3" required placeholder="${t('例如，我们要选房间、分房租。','We need to split the rent and choose rooms.')}">${esc(description)}</textarea></label>
    <div class="match"><button type="button" class="plain textlink" id="suggest">${i('magic')} ${t('推荐方法','Suggest a method')}</button><small>${ai?t('会把描述发给 OpenAI。','Sends your description to OpenAI.'):t('在本机匹配。','Uses local matching.')}</small></div>
    <label>${t('讨论标题','Event title')}<input name="title" maxlength="80" required placeholder="${t('例如，新家怎么分房','e.g. Our new apartment')}" value="${esc(draft.title??(draft.kind?m.name:''))}"></label>
    <div class="pair"><label>${t("方法","Method")}<select name="kind">${kinds.map(k=>`<option value="${k}" ${kind===k?'selected':''}>${methods[k].name}</option>`).join('')}</select></label>
    <label>${t('总人数（包括你）','Group size, including you')}${peopleSelect(people)}</label></div>
    <label id="frequency">${t('这件事可以轮换吗？','Can the decision repeat?')}
      <select name="frequency"><option value="once">${t('只选一次','No, choose once')}</option><option value="repeat">${t('可以轮换','Yes, allow a rotation')}</option></select>
    </label>
    <div id="money"><label>${t('每月总房租（美元）','Monthly rent in dollars')}<input name="total" type="number" min="1" max="1000000" required placeholder="3600" value="${draft.total||''}"></label></div>
    <div id="options"></div>
    ${nameField()}
    <p class="smallprint">${pages?t('大家在这台设备上轮流填写。共用浏览器的人能查看讨论和评分。','Take turns entering preferences on this device. Anyone using this browser can see the discussion and scores.'):'Anyone with the invitation link can read the event details and join until it fills up. Your scores are visible only to you in the app.'} ${t('请先核对人数和选项。','Check the group size and options before you create the event.')}</p>
    <div class="flex between"><a href="${href('/')}" class="plain">${t('取消','Cancel')}</a><button class="btn">${t('创建讨论','Create event')} ${i('right')}</button></div>
   </form><aside id="info"></aside></div>`
  const form=$('#create'), fields=form.elements, changed=()=>Array.from($$('[name=option]',form),e=>e.value)
  const once=draft.one_time??(description!==methods.research.draft&&!/rotat|recurring|repeat|take turns|every week|weekly|alternate/i.test(description))
  fields.frequency.value=once?'once':'repeat'
  const refresh=(entries=changed())=>{
    const k=fields.kind.value
    const rent=k==='rent',count=Number(fields.people.value),noun=methods[k].noun
    $('#info').innerHTML=methodInfo(k)
    $('#money').hidden=fields.total.disabled=!rent
    $('#frequency').hidden=fields.frequency.disabled=k!=='research'
    const size=rent?count:Math.max(entries.length,2)
    $('#options').innerHTML=`<div class="label">${noun}${t('','s')} <small>${rent?t('每人一间','One per person'):t('2 至 10 项','2 to 10')}</small></div>
      ${Array.from({length:size},(_,j)=>`<div class="option"><input aria-label="${noun} ${j+1}" name="option" maxlength="48" value="${esc(entries[j]??(rent?methods.rent.noun+' '+(j+1):''))}" placeholder="${noun} ${j+1}" required>${!rent&&size>2?`<button type="button" aria-label="${t('移除','Remove ')}${noun} ${j+1}" class="plain remove">${i('x')}</button>`:''}</div>`).join('')}
      ${!rent&&size<10?`<button type="button" class="plain textlink" id="add">${i('plus')} ${t('添加','Add ')}${noun.toLowerCase()}</button>`:''}`
    wireVoice(form,t(true,false))
    if($('#add')) $('#add').onclick=()=>{refresh([...changed(),'']);$$('[name=option]',form).at(-1).focus()}
    $$('.remove').forEach((b,j)=>b.onclick=()=>refresh(changed().filter((_,n)=>j!==n)))
  }
  refresh(options)
  fields.kind.onchange=()=>{
    $('.notice',form)?.remove()
    const title=fields.namedItem('title')
    if(kinds.some(k=>methods[k].name===title.value))title.value=methods[fields.kind.value].name
    if(kinds.some(k=>methods[k].draft===fields.description.value))fields.description.value=methods[fields.kind.value].draft
    refresh()
  }
  fields.people.onchange=()=>{if(fields.kind.value==='rent')refresh()}
  $('#suggest').onclick=()=>{
    if(!fields.description.reportValidity())return
    busy($('#suggest'),async()=>{
      const description=fields.description.value,people=Number(fields.people.value)
      const next=await suggest(description,people)
      const name=fields.namedItem('name').value
      const old=changed()
      const keep=fields.kind.value===next.kind&&old.some((v,j)=>v.trim()&&v!==methods.rent.noun+' '+(j+1))
      newEvent({...next,description,people,title:fields.namedItem('title').value||next.title,
        options:keep?old:next.options,total:next.total||Number(fields.total.value)})
      $('#create').elements.namedItem('name').value=name
    },'Matching…')
  }
  form.onsubmit=e=>{
    e.preventDefault()
    const body=Object.fromEntries(new FormData(form))
    body.one_time=body.frequency==='once'
    delete body.frequency
    delete body.option
    body.options=changed()
    body.people=Number(body.people)
    body.total=Number(body.total||0)
    busy(e.submitter,async()=>storeAccess(await api('events',body),body.name),'Creating…')
  }
  scrollTo(0,0)
}
async function loadList(container, recent=false){
  const ids=saved()
  const rows=await Promise.all(ids.map(async id=>{
    try{return await eventApi(id)}
    catch(e){
      if(e.status===404){if(!pages){localStorage.removeItem(key+id);sharedDevice.clear(id)}return null}
      if(e.status===401)return null
      throw e
    }
  }))
  let entries=rows.filter(Boolean).sort((a,b)=>b.created-a.created)
  if(!entries.length){
    container.innerHTML=recent?'':`<div class="panel empty">${drawing('rent',82)}<h2>${t('还没有讨论','No discussions yet')}</h2><p>${t('在此浏览器创建或加入的讨论会出现在这里。','Discussions you start or join in this browser will appear here.')}</p><a class="btn" href="${href('/?lang='+t('zh','en'))}">${i('plus')} ${t('新讨论','New discussion')}</a></div>`
    return []
  }
  const all=entries
  if(recent)entries=entries.slice(0,3)
  container.innerHTML=`${recent?`<div class="section-head"><h2>${t('最近的讨论','Recent events')}</h2>${link('/events',t('我的讨论','My events'))}</div>`:''}
  <div class="event-list">${entries.map(e=>{
    const g=e.guided
    const names=g?e.options.join(t('、',' · ')):''
    const title=names?Array.from(names).slice(0,60).join('')+(Array.from(names).length>60?'…':''):e.title
    const subtitle=g||e.quick?new Date(e.created).toLocaleString(t('zh-CN','en-GB'),{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):methods[e.kind].name
    const done=agreed(e)
    const status=e.quick?(done?t('已达成一致','Agreed'):t('还在商量','Discussing')):
      e.result?(done?t('已有结果','Results ready'):t('仍有分歧','Needs discussion')):g?.stage==='collecting'?t('等大家发言','Collecting thoughts'):g?.stage==='clarify'?t('需要补充','One more detail'):g?t('待确认','Review answers'):`${e.submitted}/${e.people} ${t('已提交','submitted')}`
    return `<a href="${href('/events/'+e.id)}" class="row"><span class="tiny-art ${e.kind}">${drawing(e.kind,36)}</span><strong>${esc(title)}</strong><span class="muted">${esc(subtitle)}</span><span class="status ${done?'done':''}">${status}</span><span class="textlink">${t('打开','Open')} ${i('right',16)}</span></a>`
  }).join('')}</div>`
  return all
}
function intro(e,demo=false){
  return `<div class="intro"><div class="flex"><span class="tag">${demo?t('示例 · ','Example · '):''}${methods[e.kind].name}</span>
  <span class="muted flex">${i('people',16)} ${e.people} ${t('人','people')}</span>${e.kind==='research'?`<span class="muted">${e.one_time?t('只选一次','Single decision'):t('可以轮换','Rotations allowed')}</span>`:''}${e.total?`<span class="muted">${fmt(e.total)} / ${t('月','month')}</span>`:''}</div>
  <h1>${esc(demo?t(methods[e.kind].example,e.title):e.title)}</h1><p>${esc(demo?t(methods[e.kind].draft,e.description):e.description)}</p></div>`
}
function invitation(e){
  main.innerHTML=`${back()}${intro(e)}<div class="columns"><div class="panel fields"><h2>${e.joined>=e.people?'This event is full':'Join this event'}</h2>
    <p>${e.joined>=e.people?'If you joined earlier, return using the same browser.':`${e.joined} of ${e.people} people have joined. Only members see everyone’s names. Your scores stay private in the app.`}</p>
    <div class="tags">${e.options.map(o=>`<span class="tag">${esc(o)}</span>`).join('')}</div>
    ${e.joined<e.people?`<form class="fields">${nameField()}<button class="btn">Join event ${i('right')}</button><small>Use this browser to return to your event. Anyone using this browser profile can access your saved events.</small></form>`:''}</div><aside>${methodInfo(e.kind)}</aside></div>`
  wireVoice(main,t(true,false))
  const form=$('form',main)
  if(form)form.onsubmit=ev=>{
    ev.preventDefault()
    const name=form.elements.namedItem('name').value
    busy(ev.submitter,async()=>storeAccess(await eventApi(e.id,'/join',{name}),name),'Joining…')
  }
}
function progress(e){
  return `<h3>${t('参与者','Participants')} <span class="muted">${e.submitted}/${e.people} ${t('已提交','submitted')}</span></h3>
    <progress aria-label="Preferences submitted" max="${e.people}" value="${e.submitted}"></progress>
    ${Array.from({length:e.people},(_,j)=>{
      const person=e.members[j]
      return `<div class="member"><b class="a${person?j%5:5}">${person?esc(Array.from(person.name)[0].toUpperCase()):i('people',15)}</b>
      <span>${person?esc(person.name)+(e.me.name===person.name?t('（你）',' (you)'):''):t('待加入','Open spot')}</span>${person?.submitted?i('circle'):i('clock',16)}</div>`
    }).join('')}`
}
function sidebar(e){
  const invite=location.origin+'/events/'+e.id
  return `<aside>
    ${pages?`<div class="panel tint fields">
      <label>${t('当前成员','Current participant')}<select id="active-member">${e.members.map((m,j)=>`<option value="${j}" ${j===currentMember(e.id)?'selected':''}>${esc(m.name)}${j===0?t('（发起人）',' (organizer)'):''}</option>`).join('')}</select></label>
      <small>${t('共用这个浏览器的人可切换成员，查看已保存的回答。','Everyone using this browser can switch participants and see saved answers.')}</small></div>`:
      e.joined<e.people?`<div class="panel tint"><h3>Invite your group</h3><p>Share this link with the other ${e.people-e.joined===1?'person':(e.people-e.joined)+' people'}.</p><input readonly aria-label="Invitation link" id="join-url" value="${esc(invite)}"><button class="btn block" id="copy">${i('link')} Copy invite link</button>
    ${['localhost','127.0.0.1','[::1]'].includes(location.hostname)?'<small>This local link works on this device. Try another browser or private window to join separately.</small>':''}</div>`:''}
    <div class="panel" id="progress">${progress(e)}</div>
    <div class="extras">${e.result?`<button class="plain" id="print">${i('print')} ${t('打印结果','Print result')}</button>`:''}
    <button class="plain" id="duplicate">${i('copy')} ${t('沿用设置','Reuse event setup')}</button>
    ${e.me.owner?`<button class="plain danger" id="delete">${i('bin')} ${t('删除讨论','Delete event')}</button>`:''}</div></aside>`
}

function scores(e,row) {
  const rent=e.kind==='rent', research=e.kind==='research'
  return `<div class="scores">${e.options.map((option,j)=>{
    const v=row?.values[j]??(rent?Math.floor(e.total/e.people)+(j<e.total%e.people?1:0):50)
    const name=esc(option)
    return `<div class="score">
      <span>${name}</span>
      ${rent?'':`<input type="range" min="0" max="100" aria-label="Adjust ${name}" value="${Math.max(0,v)}" ${v===-1?'disabled':''}>`}
      <label class="numeric">${rent?'$':''}<input aria-label="${name}" type="number" min="0" max="${rent?e.total:100}" required value="${Math.max(v,0)}" ${v===-1?'disabled':''}></label>
      ${research?`<label class="veto"><input type="checkbox" ${v===-1?'checked':''}>${t('否决','Veto')}</label>`:''}
    </div>`
  }).join('')}
  ${research?`<label class="minimum">${e.one_time?t('最低分','Minimum score'):t('最低平均分','Minimum average')} <input name="floor" type="number" required min="0" max="100" value="${row?.floor??50}"></label>`:''}
  ${rent?'<div class="balance"></div>':''}</div>`
}
function readScores(el) {
  return {values:$$('.score',el).map(line=>$('.veto input',line)?.checked?-1:Number($('.numeric input',line).value)),floor:Number($('[name=floor]',el)?.value||0)}
}
function wireScores(e,root){
  $$('.scores',root).forEach(el=>{
    const balance=()=>{
      const sum=readScores(el).values.reduce((a,b)=>a+b,0)
      if(e.kind==='rent'){
        const delta=e.total-sum, summary=$('.balance',el)
        summary.textContent=delta?`Total ${fmt(sum)} · ${delta>0?'Add':'Remove'} ${fmt(Math.abs(delta))}`:`Total ${fmt(sum)} · Matches rent`
        summary.classList.toggle('danger',!!delta)
      }
    }
    $$('.score',el).forEach(line=>{
      const slider=$('[type=range]',line),num=$('.numeric input',line),veto=$('.veto input',line)
      if(slider)slider.oninput=()=>num.value=slider.value
      num.oninput=()=>{if(slider)slider.value=num.value;balance()}
      if(veto)veto.onchange=()=>num.disabled=slider.disabled=veto.checked
    })
    balance()
  })
}
function preferences(e,edit) {
  const report=e.me.report
  if(pages&&report&&!edit){
    const next=e.members.findIndex(m=>!m.submitted)
    return `<div class="panel fields"><div class="ready">${i('circle',26)}<h2>${esc(e.me.name)}${t(' 已提交评分','’s scores are in')}</h2></div>
      ${next<0?`<form id="local-join" class="fields"><p>${t('请把设备交给下一位。','Pass this device to the next person.')}</p>
        ${nameField()}<button class="btn">${t('填写我的偏好','Enter my preferences')} ${i('right')}</button></form>`:
        `<button class="btn" data-next="${next}">${t('切换到','Continue as ')}${esc(e.members[next].name)} ${i('right')}</button>`}
      <button class="plain" id="edit">${i('edit')} ${t('修改','Edit ')}${esc(e.me.name)}${t('的评分','’s preferences')}</button></div>`
  }
  if(report&&!edit)return `<div class="panel fields">
    <div class="ready">${i('circle',26)}<h2>Your preferences are in</h2></div>
    <p>The proposal will appear here automatically when everyone submits. You can edit your scores until then.</p>
    <div>${e.options.map((opt,n)=>`<div class="line between"><span>${esc(opt)}</span><strong>${report.values[n]===-1?'Veto':e.total?fmt(report.values[n]):report.values[n]+'/100'}</strong></div>`).join('')}
    ${e.kind==='research'?`<div class="line between">${e.one_time?t('最低分','Minimum score'):t('最低平均分','Minimum average')} <strong>${report.floor}</strong></div>`:''}</div>
    <button class="btn secondary" id="edit">${i('edit')} Edit preferences</button></div>`
  return `<form class="panel fields" id="preferences"><div class="flex between"><h2>${pages?esc(e.me.name)+t('的评分','’s preferences'):t('你的偏好','Your preferences')}</h2>${pages?'':`<span class="flex muted">${i('lock',15)} Private</span>`}</div>
  <p>${e.one_time?t('逐项打 0 到 100 分，设置最低要求。只选一次，有人否决的方案会排除。','Rate each proposal from 0 to 100 and set your lowest acceptable score. A veto rules out a proposal for everyone. This decision will be made once.'):methods[e.kind].ask}</p>
  <div class="draft"><label>${t('说说你的想法','In your own words')} <small>${t('选填','Optional')}</small><textarea maxlength="1500" name="note" rows="2" placeholder="${esc(e.total?e.options[0]+' is worth '+fmt(Math.round(e.total*.55))+' to me.':e.kind==='chores'?'I find '+e.options[0]+' easy.':e.options[0]+' is my first choice.')}"></textarea></label>
  <div class="flex between"><small>${ai?t('会把你的想法和选项发给 OpenAI。','Sends your note and options to OpenAI.'):t('本地规则可识别选项名称和数字。','Local drafts recognize option names and scores.')}</small><button class="plain textlink" id="fill" type="button">${i('magic')} ${t('生成评分草稿','Draft scores')}</button></div><div id="draft-reason" role="status"></div></div>
  <div id="inputs">${scores(e,report)}</div>
  <small>${t('请核对后再提交。只保存分数、否决项和底线。','Check the numbers before submitting. Deal only saves the scores and any vetoes or minimums.')} ${pages?t('共用浏览器的人能看到评分。','Everyone using this browser can view these scores.'):'Other members can see the outcome and checks, which may reveal something about your ratings.'}</small>
  <div class="flex between">${report?`<button class="plain" id="cancel" type="button">${t('取消','Cancel')}</button>`:'<span></span>'}<button class="btn">${report?t('保存修改','Save changes'):t('提交评分','Submit preferences')} ${i('check')}</button></div></form>`
}
function details(title,inner,open=false){
  return `<details ${open?'open':''}><summary>${esc(title)} ${i('chevron',19)}</summary><div class="detail-body">${inner}</div></details>`
}
function experiments(rows){
  return rows.map(row=>`<div class="trial"><strong>${esc(row.label)}</strong><p>${esc(row.detail)}</p></div>`).join('')
}
const limits=r=>`<ul>${r.limits.map(l=>`<li>${esc(l)}</li>`).join('')}</ul>`
function ruleComparison(d){
  const f=d.facts
  let sample=''
  if(f){
    const observation=f.contested&&f.comparisons?
      t(`在 ${f.comparisons} 次比较中，按最低余量选方案时，有 ${f.gains[1]} 次改报让改报者按原来的评分获益。`,
        `In ${f.comparisons} comparisons, ${f.gains[1]} changes improved the outcome for the person changing their report under the maximum minimum margin rule.`):
      t('可行选项太少，无法比较不同报分策略。','Too few feasible choices were available to compare reporting strategies.')
    sample=`<p>${esc(observation)} ${t('这项实验只测试了部分单次选择，无法证明诚实打分一定最有利。','This sample of single choices cannot establish that honest reporting is always best.')}</p>`
  }
  return details(t('改变评分能让自己获益吗？','Can changing a rating help?'),sample+
    `<h3>${esc(d.title)}</h3><p>${esc(d.summary)}</p>${experiments(d.experiments)}<p>${esc(d.proof)}</p>${limits(d)}`)
}
function result(e,raw=false){
  const r=e.result,d=r.design,x=r.extended
  const ok=verified(r)
  const finding=x||r
  const answer=!raw&&solverAnswer(e,t)
  const view=answer&&answerView(answer,t,esc)
  const divided=['rent','goods','chores'].includes(e.kind)
  const title=divided?methods[e.kind].name:answer?.plan
  const showAllocation=raw||!answer||divided||!ok
  return `<section class="panel result">
    ${view?`${view.heading}<h2>${esc(title)}</h2>`:
      `<h2>${esc(finding.title)}</h2><p>${esc(finding.summary)}</p>`}
    ${showAllocation&&!x&&r.allocations.length?`<div class="outcome">${r.allocations.map(a=>`<div class="allocation"><strong>${esc(a.name)}</strong><span>${a.items.length?a.items.map(esc).join(e.kind==='research'?' → ':' · '):'—'}</span><b>${esc(allocationDetail(e.kind,a,t))}</b></div>`).join('')}</div>`:''}
    ${view?view.body:`<div class="subtle">${esc(r.method)}</div>`}
    ${x?`<div class="extension">${details(t('任意轮数的核验依据（英文）','Check the result for any cycle length'),experiments(x.experiments)+`<p>${esc(x.proof)}</p>`+limits(x)+source(methods.research),raw)}</div>`:''}
    ${r.explanation?`<div class="draft"><strong>AI explanation</strong><p>${esc(r.explanation)}</p><small>Only the checks below are verified by the solver.</small></div>`:ai&&e.id?`<div class="draft"><button class="plain textlink" id="explain">${i('magic')} Explain with AI</button><p class="smallprint">Sends the event description, options and outcome, including names in allocations, to OpenAI. Everyone in this event can see the explanation.</p></div>`:''}
    ${ai&&e.id&&d?`<div class="draft"><button class="plain textlink" id="propose">${i('magic')} Suggest new proposals</button><p class="smallprint">Send the question, tested options and public findings to OpenAI. Review fresh alternatives in a new event. The group would rate them again.</p></div>`:''}
    ${details(x?t('为什么七轮不够（英文）','Why seven rounds were not enough'):t('逐项核验（英文）','Fairness checks'),r.checks.map(c=>`<div class="check ${c.passed?'':'failed'}">${i(c.passed?'circle':'warn',20)}<div><strong>${esc(c.label)}</strong><p>${esc(c.detail)}</p></div></div>`).join(''),!x&&t(false,true))}
    ${r.experiments?details(e.one_time?t('逐项比较（英文）','Search over proposals'):t('按轮数比较（英文）','Search by number of rounds'),experiments(r.experiments)):''}
    ${details(x?t('一至七轮的证明（英文）','Proof for one to seven rounds'):t('证明与假设（英文）','Proof and assumptions'),`<p>${esc(r.proof)}</p>${limits(r)}${r.sources.map(s=>source({source:[s.title,s.url]})).join('')}`)}
    ${d?ruleComparison(d):''}
  </section>`
}
let polling
function viewEvent(e,edit=false){
  clearTimeout(polling)
  if(e.quick)return quick.event(e)
  if(e.guided)return guided.event(e)
  guided.navigation('discussion',e,edit)
  if(!e.me)return invitation(e)
  main.innerHTML=`${back('/events',t('我的讨论','My events'))}${intro(e)}<div class="columns"><div>${e.result?result(e):preferences(e,edit)}
    ${e.result?'':`<div class="under">${details(methods[e.kind].theory,`<p>${methods[e.kind].why}</p><p>${methods[e.kind].limit}</p>`)}</div>`}</div>${sidebar(e)}</div>`
  wireVoice(main,t(true,false))
  const bind=(id,f)=>{const el=$('#'+id);if(el)el.onclick=f}
  if(pages){
    const join=$('#local-join')
    if(join)join.onsubmit=ev=>{
      ev.preventDefault()
      busy(ev.submitter,async()=>{
        await eventApi(e.id,'/join',{name:join.elements.namedItem('name').value})
        viewEvent(await eventApi(e.id))
        scrollTo(0,0)
      })
    }
    const changeMember=index=>{
      selectMember(e.id,Number(index))
      location.reload()
    }
    $('#active-member').onchange=ev=>changeMember(ev.target.value)
    const next=$('[data-next]')
    if(next)next.onclick=()=>changeMember(next.dataset.next)
  }
  bind('copy',async()=>{
    const input=$('#join-url')
    try {await navigator.clipboard.writeText(input.value);toast('Invitation link copied.')}
    catch {input.select();toast(document.execCommand('copy')?'Invitation link copied.':'Copy the selected link.')}
  })
  bind('edit',()=>viewEvent(e,true))
  bind('cancel',()=>viewEvent(e))
  bind('duplicate',()=>{clearTimeout(polling);newEvent(e)})
  bind('delete',()=>{
    const box=dialog(`<h2>${t('删除这场讨论？','Delete this event?')}</h2><p>${t('讨论、所有人的选择和结果都将永久删除。','This permanently deletes the event, its preferences and its result for everyone.')}</p><div class="flex"><button id="keep" class="btn secondary">${t('保留讨论','Keep event')}</button><button class="btn red" id="confirm">${t('删除讨论','Delete event')}</button></div><small id="failure"></small>`)
    $('#keep').onclick=()=>box.close()
    $('#confirm').onclick=()=>busy($('#confirm'),async()=>{
      try{await eventApi(e.id,'',null,'DELETE');if(!pages)localStorage.removeItem(key+e.id);location.href=href('/events')}
      catch(err){$('#failure').textContent=err.message}
    })
  })
  bind('explain',()=>busy($('#explain'),async()=>viewEvent(await eventApi(e.id,'/explain',{})),'Writing explanation…'))
  bind('propose',()=>busy($('#propose'),async()=>{
    const next=await eventApi(e.id,'/proposals',{})
    newEvent({...e,...next})
  },'Drafting new proposals…'))
  bind('print',()=>{
    const closed=$$('details:not([open])')
    closed.forEach(el=>el.open=true)
    window.print()
    closed.forEach(el=>el.open=false)
  })
  const form=$('#preferences')
  if(form){
    wireScores(e,form)
    bind('fill',()=>{
      const note=form.note.value.trim()
      if(!note){form.note.focus();toast('Write a preference first.');return}
      busy($('#fill'),async()=>{
        const draft=await eventApi(e.id,'/extract',{note})
        if(!form.isConnected)return
        $('#inputs').innerHTML=scores(e,draft)
        wireScores(e,form)
        $('#draft-reason').textContent=[draft.warning,draft.mode==='ai'?'AI draft.':'Local draft.',draft.reason].filter(Boolean).join(' ')
      },'Drafting…')
    })
    form.onsubmit=ev=>{
      ev.preventDefault()
      busy(ev.submitter,async()=>{
        const updated=await eventApi(e.id,'/report',readScores(form),'PUT')
        viewEvent(updated);scrollTo(0,0)
      },'Submitting…')
    }
  }
  if(pages||e.result)return
  const panel=$('#progress')
  async function check(){
    if(!panel.isConnected)return
    try{
      const update=await eventApi(e.id)
      if(!panel.isConnected)return
      if(update.result||JSON.stringify(e.me.report)!==JSON.stringify(update.me.report))return viewEvent(update)
      panel.innerHTML=progress(update)
      if(update.joined===e.people)$('#join-url')?.parentElement.remove()
    }catch(err){if([401,404].includes(err.status))return failed(err)}
    if(panel.isConnected)polling=setTimeout(check,3500)
  }
  polling=setTimeout(check,3500)
}

// Demos only supply fictional ballots. All findings come back from Rust.
async function examplePage(kind){
  const e=await api('examples/'+kind)
  const variant=params.get('case')
  if(kind!=='research'||!['long','infeasible'].includes(variant))return demo(e)
  const [a,b]=e.reports
  const long=variant==='long'
  const reports=[
    {...a,values:[80,0,-1],floor:long?10:50},
    {...b,values:[0,80,40],floor:long?70:50}
  ]
  demo(await api('examples/research',reports),true)
}
function demo(e,changed=false){
  guided.navigation('example')
  const names=methods[e.kind].exampleOptions
  if(names){
    const localized=new Map(e.options.map((o,j)=>[o,names[j]]))
    const allocations=e.result.allocations.map(a=>({...a,items:a.items.map(o=>localized.get(o)??o)}))
    e={...e,options:names,result:{...e.result,allocations}}
  }
  main.innerHTML=`${back()}${intro(e,true)}<div class="columns example"><div>${result(e)}</div><aside><div class="panel tint fields">
  <h3>${t('换一组评分试试','Try different ratings')}</h3><p>${t('示例使用虚构数据。修改评分，看看结果会怎样变化。','These are fictional preferences. Change them to see how the proposal responds.')}</p>
  <button id="change" class="btn secondary">${i('edit')} ${t('修改示例','Edit example')}</button>
  ${e.kind==='research'?`<div class="variations"><small>${t('其他情况','More scenarios')}</small>${link('/examples/research?case=long',t('更长的轮换','A longer rotation'))}${link('/examples/research?case=infeasible',t('底线冲突','Incompatible minimums'))}</div>`:''}
  ${changed?`<button class="plain textlink" id="reset">${t('重置示例','Reset example')}</button>`:''}</div>
  <button id="reuse" class="btn block">${i('plus')} ${t('沿用设置','Use this setup')}</button></aside></div>`
  if($('#reset'))$('#reset').onclick=()=>location.assign(href(path))
  $('#reuse').onclick=()=>newEvent(e)
  $('#change').onclick=()=>{
    const modal=dialog(`<h2>${t('示例评分','Example preferences')}</h2><p>${methods[e.kind].ask}</p>
      <form id="example" class="fields">${e.reports.map(r=>`<div><h3>${esc(r.name)}</h3>${scores(e,r)}</div>`).join('')}
      <small class="danger" id="failure" role="alert"></small>
      <button class="btn">${t('重新计算','Run example')} ${i('right')}</button></form>`)
    const form=$('#example')
    wireScores(e,form)
    form.onsubmit=ev=>{
      ev.preventDefault()
      busy(ev.submitter,async()=>{
        const rows=$$('.scores',form).map((el,j)=>({...readScores(el),name:e.reports[j].name}))
        try{
          const updated=await api('examples/'+e.kind,rows)
          modal.close();demo(updated,true);toast(t('已重新计算','Proposal recalculated.'))
        }catch(err){$('#failure').textContent=err.message}
      })
    }
  }
}
function failed(err){
  guided?.navigation('error')
  main.innerHTML=`${back()}<div class="panel empty"><h2>${err.status===404?t('找不到这场讨论','We couldn’t find that event'):t('无法打开','Something went wrong')}</h2><p>${esc(err.message)}</p><a class="btn" href="${href('/')}">${t('返回首页','Back to home')}</a></div>`
}
let guided,quick
async function init(){
  if(pages){
    try{localStorage.getItem('deal.lang');sessionStorage.getItem('deal.lang')}
    catch{throw new Error('请允许本网站使用浏览器存储，然后刷新页面。 Enable browser storage and refresh to continue.')}
  }
  guided=guidedUI({main,esc,i,api,eventApi,storeAccess,busy,toast,back,dialog,details,result,failed,hasAI:()=>ai})
  if(pages)quick=quickUI({main,esc,i,api,eventApi,busy,toast,dialog,guided})
  methods=methodsFor(t(true,false))
  ai=(await api('config')).ai
  if(path==='/')return home(params.get('setup')==='manual')
  if(path==='/new')return newEvent({kind:params.get('kind')})
  if(path==='/methods')return library()
  if(path==='/events'){
    guided.navigation('events')
    main.innerHTML=`${back('/?lang='+t('zh','en'),t('首页','Home'))}<div class="intro"><h1>${t('我的讨论','My events')}</h1></div><div id="list"></div>`
    return loadList($('#list'))
  }
  const id=path.split('/').at(-1)
  if(path.startsWith('/examples/')&&Object.hasOwn(methods,id))return examplePage(id)
  if(path.startsWith('/events/')&&/^[a-f0-9-]{36}$/.test(id))return viewEvent(await eventApi(id))
  failed({status:404,message:'Check the link and try again.'})
}
init().catch(failed)
