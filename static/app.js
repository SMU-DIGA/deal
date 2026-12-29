import {icon as i,drawing} from './icons.js'
import {guidedUI,sharedDevice} from './guided.js'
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
const methods = {
 rent: {name:'Split rent', short:'Rooms & prices', noun:'Room', theory:'Envy-free rent division',
  draft:'We need to assign bedrooms and split the monthly rent.', example:'Roommates in Brooklyn', people:3,
  ask:'Give each room a value in whole dollars. Your values must add up to the total rent. They describe your preferences, not your final payment.',
  why:'Everyone gets one room. At the exact prices, each person values their own room minus its rent at least as highly as any other room minus its rent.',
  limit:'The rule maximizes the lowest net value, keeping payments nonnegative whenever possible. It assumes a dollar has a constant value to each person. It cannot enforce spending caps.',
  source:['Gal et al. (2017) · Which Is the Fairest (Rent Division) of Them All?', 'https://procaccia.info/wp-content/uploads/2017/11/rent.pdf']},
 goods: {name:'Divide items', short:'Belongings & goods', noun:'Item', theory:'Round robin for goods',
  draft:'We want to divide our shared belongings. Each item goes to one person.',example:'Moving out of our flat', people:2,
  ask:'Rate each item from 0 (no value to you) to 100 (very valuable). Each score stands on its own.',
  why:'Imagine taking turns choosing the most valuable item left. If you prefer someone else’s bundle, setting aside their best item in your eyes removes that envy. This property is called EF1.',
  limit:'The rule checks every turn order, favoring fewer envious pairs and then higher total value. It assumes equal claims and additive values. Pairs of items that only work together can break that assumption.',
  source:['Amanatidis et al. · Fair Division of Indivisible Goods', 'https://cgi.cse.unsw.edu.au/~haziz/Fair_Survey.pdf']},
 chores:{name:'Assign chores', short:'Tasks & workload', noun:'Task', theory:'Round robin for chores',
  draft:'We want to divide our weekly chores based on what each person finds difficult.',example:'Weekly house chores',people:4,
  ask:'Rate the burden of each task from 0 (very easy) to 100 (very hard). Higher numbers mean more work for you.',
  why:'Each person takes their easiest remaining task in turn. If you prefer someone else’s load, setting aside your own most burdensome task removes that envy. This is EF1 for chores.',
  limit:'Tasks are assumed to have additive burdens, equal responsibility and no hard restrictions. The rule checks every turn order, prioritizing fewer envious comparisons and then a lower total burden.',
  source:['Aziz et al. · Fair Allocation of Combinations of Indivisible Goods and Chores','https://www.cse.unsw.edu.au/~haziz/fair-division-chore-goods_report.pdf']},
 choice:{name:'Make a choice',short:'One group decision',noun:'Option',theory:'Maximin group choice',
  draft:'We need to agree on one option that works for the whole group.',example:'A weekend away',people:3,
  ask:'Rate your satisfaction with each option from 0 (very unhappy) to 100 (ideal). A zero does not rule an option out.',
  why:'Compare each option’s lowest rating, then pick the option with the highest minimum. A tie goes to the highest total, then the first listed option. No alternative can help someone without hurting someone else.',
  limit:'This assumes people use comparable scales. A zero score is allowed and does not count as a veto.',
  source:['Shah (2016) · Optimal Social Decision Making','https://www.cs.toronto.edu/~nisarg/papers/thesis.pdf']},
 research:{name:'Custom problem',short:'Test new proposals',noun:'Proposal',theory:'Research mode',
  draft:'Can we find a proposal that meets everyone’s minimums and respects their vetoes?',example:'Sharing a studio space',people:2,
  ask:'Rate each proposal from 0 (very unhappy) to 100 (ideal). Veto anything you cannot accept even once. Choose the lowest average score you would accept over a full rotation.',
  why:'Compare every proposal that nobody vetoes. For recurring decisions, test up to seven rounds and, if needed, check whether any longer schedule could work. A separate experiment compares three decision rules and tests whether someone could gain by changing a report.',
  limit:'List concrete options and decide whether repetition makes sense. Rotations assume equally important rounds and scores that add regardless of order. All conclusions apply only to the listed proposals and stated preferences.',
  source:['Stanford · Optimization duality and matrix games','https://web.stanford.edu/class/msande211x/Lecture07LPML.pdf']},
}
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
  modal.innerHTML=`<button class="plain close" aria-label="Close">${i('x',22)}</button>${content}`
  $('.close',modal).onclick=()=>modal.close()
  modal.showModal()
  return modal
}
function help(){
  dialog(`<h2>How Deal works</h2>
    <ol class="steps">
    <li><b>Start with one thought</b><p>Describe what feels difficult. The group can start without a list of options. For rent, goods or tasks you can also choose a template.</p></li>
    <li>${pages?'<b>Pass this device</b><p>Take turns adding your preferences in one browser. Anyone using this browser can see all answers. Discussions do not sync between devices.</p>':'<b>Invite your group</b><p>Everyone opens the link in their own browser. In a guided discussion, Deal suggests options after everyone shares. Check the draft together and confirm your own preferences privately.</p>'}</li>
    <li><b>Check the proposal</b><p>Deal computes a result and checks each claim. Explore the proof and limits. In research mode you can see which rotations failed and compare alternative rules.</p></li></ol>
    <p class="smallprint">${ai?'OpenAI can draft preferences and explain solutions. Only the Rust solver computes and checks them.':'Drafts use local rules. No model is connected.'} Access is saved in this browser.</p>
    <a href="${href('/examples/rent')}" class="btn">Try an example ${i('right')}</a>`)
}
$('#help').innerHTML=i('help',17)+'How it works'
$('#help').onclick=help
$('#new').innerHTML=i('plus',18)+'New event'
const navLinks=$$('nav a')
if(pages){
  for(const link of $$('header a'))link.href=href(link.getAttribute('href'))
  if(!$('#offline-wasm')&&'serviceWorker' in navigator)
    navigator.serviceWorker.register('./sw.js').catch(()=>toast('离线缓存不可用，请保持联网。 Offline caching is unavailable.'))
}
navLinks.find(el=>el.getAttribute('href')===href(path.startsWith('/events/')?'/events':path))?.setAttribute('aria-current','page')

const link=(route,text)=>`<a class="textlink" href="${href(route)}">${esc(text)} ${i('right',17)}</a>`
const back=(url='/',text='Home')=>`<a class="back" href="${href(url)}">${i('left',16)} ${text}</a>`
const source=m=>m.source?`<a class="source" rel="noopener noreferrer" href="${m.source[1]}" target="_blank">${esc(m.source[0])} ${i('diagonal',15)}</a>`:''
function peopleSelect(n){
  return `<select name="people" aria-label="Group size including you">${[2,3,4,5,6].map(p=>`<option value="${p}" ${p===n?'selected':''}>${p} people</option>`).join('')}</select>`
}

// Only compare descriptions in events this browser already has access to.
// A matching question can reuse its setup, never its participants' scores.
const normalize = text => text.toLowerCase().trim().replace(/\s+/g,' ')
function home(manual=false){
  main.innerHTML=`<section class="hero">
    <img alt="" src="${picnic}" fetchpriority="high" class="picnic">
    <div class="hero-copy">${manual?`<h1>Find common ground.</h1>
    <p>${pages?'Describe a decision and take turns rating the options on this device.':'Describe a decision, invite your group, and get a fair<br class="wide"> proposal backed by research.'}</p>
    <form class="composer">
      <textarea name="description" maxlength="1500" aria-label="What do you need to decide?" placeholder="What do you need to decide together?" required></textarea>
      <div class="flex between"><label class="people">${i('people',19)}${peopleSelect(3)}${i('chevron',15)}</label>
      <button class="btn">Get started ${i('right')}</button></div>
    </form>${ai?'<small>Get started sends your description to OpenAI for a draft.</small>':''}
    <button class="plain textlink switch-flow" id="talk">Start with one thought instead</button>` : ''}</div>
  </section>
  ${manual?`<section><div class="section-head"><h2>Start with a template</h2>${link('/methods','View methods')}</div>
  <div class="cards">${kinds.map(k=>`<a class="template" href="${href('/new?kind='+k)}">${drawing(k)}${i('diagonal',19)}<strong>${methods[k].name}</strong><span>${methods[k].short}</span></a>`).join('')}</div></section>
  <div id="recent"></div>${examples()}` : ''}`
  if(!manual)return guided.home($('.hero-copy'),()=>home(true))
  const previous=loadList($('#recent'),true).catch(()=>[])
  $('#talk').onclick=()=>home()
  const form=$('.composer')
  form.onsubmit=e=>{
    e.preventDefault()
    const description=form.description.value.trim()
    if(!description){form.description.focus();toast('Describe the decision to get started.');return}
    const people=Number(form.people.value)
    busy($('button',form),async()=>{
      const matches=await previous
      const prior=matches.find(e=>e.people===people&&e.result&&normalize(e.description)===normalize(description))
      if(prior){
        newEvent({...prior,mode:'prior',reason:'You already used this question with the same group size. Check the previous result or reuse its setup with fresh preferences.'})
        return
      }
      const draft=await api('suggest',{description,people})
      newEvent({description,people,...draft})
    },'Finding a method…')
  }
}
function examples(){
  return `<section><div class="section-head"><h2>Explore examples</h2></div><div class="event-list">${['rent','chores','research','goods','choice'].map((k,n)=>{
    const m=methods[k]
    return `<a class="row" href="${href('/examples/'+k)}"><span class="tiny-art ${k}">${drawing(k,36)}</span><strong>${m.example}</strong><span class="muted">${m.name}</span><span class="avatars">${Array.from({length:m.people},(_,j)=>`<b class="a${(n+j)%5}">${['MLS','AJKT','NS','LA','ZNA'][n][j]}</b>`).join('')}</span><span class="textlink">View example ${i('right',16)}</span></a>`
   }).join('')}</div></section>`
}
function library(){
  main.innerHTML=`${back()}<div class="intro"><h1>Method library</h1><p>Choose a rule your group can agree on before anyone submits a preference. All guarantees depend on the scores people report.</p></div>
  <div class="library">${kinds.map(k=>{
    const m=methods[k]
    return `<article class="panel" id="${k}">${drawing(k,72)}<div><span class="tag">${m.name}</span><h2>${m.theory}</h2><p>${m.why}</p><p class="muted">${m.limit}</p>${source(m)}<div class="flex controls"><a class="btn small" href="${href('/new?kind='+k)}">Use this method</a>${link('/examples/'+k,'Try example')}</div></div></article>`
  }).join('')}</div><p class="smallprint">Inspired by <a class="source" target="_blank" rel="noopener noreferrer" href="https://procaccia.info/wp-content/uploads/2020/03/spliddit.pdf">Goldman and Procaccia’s Spliddit</a>. These methods have different guarantees. None promises that reporting truthfully is always optimal.</p>`
  if(location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView()
}

const nameField=()=>`<label>Your name<input name="name" required maxlength="32" autocomplete="given-name" placeholder="First name or nickname" value="${pages?'':esc(localStorage.getItem('deal.name'))}"></label>`
function methodInfo(kind) {
  const m=methods[kind]
  return `<div class="panel tint">${drawing(kind)}<h3>${m.theory}</h3><p>${m.why}</p><p class="smallprint">${m.limit}</p>${link('/methods#'+kind,'Read about the method')}</div>`
}
function newEvent(draft={}){
  const kind=Object.hasOwn(methods,draft.kind)?draft.kind:'choice'
  if(currentPath()!=='/new'&&location.protocol!=='file:'){
    history.pushState({},'',href('/new'))
    $('nav [aria-current]')?.removeAttribute('aria-current')
    window.addEventListener('popstate',()=>location.reload(),{once:true})
  }
  const m=methods[kind], people=draft.people||m.people
  const description=draft.description??(draft.kind?m.draft:'')
  const options=draft.options?[...draft.options]:[]
  const reason=draft.warning||draft.reason
  const message=reason?`<div class="notice">${i('magic')}<div><strong>${draft.mode==='prior'?'Previous decision':draft.mode==='ai'?'AI suggestion':'Local suggestion'}</strong><p>${esc(reason)}</p>${draft.mode==='prior'?link('/events/'+draft.id,'View previous result'):''}</div></div>`:''
  main.innerHTML=`${back()}<div class="intro"><h1>New event</h1><p>Set the question and the options. Everyone will rate them separately.</p></div>
   <div class="columns"><form id="create" class="panel fields">
    ${message}
    <label>What do you need to decide?<textarea name="description" maxlength="1500" rows="3" required placeholder="We need to split the rent and choose rooms.">${esc(description)}</textarea></label>
    <div class="match"><button type="button" class="plain textlink" id="suggest">${i('magic')} Suggest a method</button><small>${ai?'Sends your description to OpenAI.':'Uses local matching.'}</small></div>
    <label>Event title<input name="title" maxlength="80" required placeholder="e.g. Our new apartment" value="${esc(draft.title??(draft.kind?m.name:''))}"></label>
    <div class="pair"><label>Method<select name="kind">${kinds.map(k=>`<option value="${k}" ${kind===k?'selected':''}>${methods[k].name}</option>`).join('')}</select></label>
    <label>Group size, including you${peopleSelect(people)}</label></div>
    <label id="frequency">Can the decision repeat?
      <select name="frequency"><option value="once">No, choose once</option><option value="repeat">Yes, allow a rotation</option></select>
    </label>
    <div id="money"><label>Monthly rent in dollars<input name="total" type="number" min="1" max="1000000" required placeholder="3600" value="${draft.total||''}"></label></div>
    <div id="options"></div>
    ${nameField()}
    <p class="smallprint">${pages?'Take turns entering preferences on this device. Anyone using this browser can see the discussion and scores.':'Anyone with the invitation link can read the event details and join until it fills up. Your scores are visible only to you in the app.'} Check the group size and options before you create the event.</p>
    <div class="flex between"><a href="${href('/')}" class="plain">Cancel</a><button class="btn">Create event ${i('right')}</button></div>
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
    $('#options').innerHTML=`<div class="label">${noun}s <small>${rent?'One per person':'2 to 10'}</small></div>
      ${Array.from({length:size},(_,j)=>`<div class="option"><input aria-label="${noun} ${j+1}" name="option" maxlength="48" value="${esc(entries[j]??(rent?'Room '+(j+1):''))}" placeholder="${noun} ${j+1}" required>${!rent&&size>2?`<button type="button" aria-label="Remove ${noun} ${j+1}" class="plain remove">${i('x')}</button>`:''}</div>`).join('')}
      ${!rent&&size<10?`<button type="button" class="plain textlink" id="add">${i('plus')} Add ${noun.toLowerCase()}</button>`:''}`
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
      const next=await api('suggest',{description,people})
      const name=fields.namedItem('name').value
      const old=changed()
      const keep=fields.kind.value===next.kind&&old.some((v,j)=>v.trim()&&v!=='Room '+(j+1))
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
  const t=recent?((cn,en)=>en):guided.t
  if(!entries.length){
    container.innerHTML=recent?'':`<div class="panel empty">${drawing('rent',82)}<h2>${t('还没有讨论','No discussions yet')}</h2><p>${t('在此浏览器创建或加入的讨论会出现在这里。','Discussions you start or join in this browser will appear here.')}</p><a class="btn" href="${href('/?lang='+t('zh','en'))}">${i('plus')} ${t('新讨论','New discussion')}</a></div>`
    return []
  }
  const all=entries
  if(recent)entries=entries.slice(0,3)
  container.innerHTML=`${recent?`<div class="section-head"><h2>Recent events</h2>${link('/events','My events')}</div>`:''}
  <div class="event-list">${entries.map(e=>{
    const g=e.guided
    const names=g?e.options.join(t('、',' · ')):''
    const title=names?Array.from(names).slice(0,60).join('')+(Array.from(names).length>60?'…':''):e.title
    const subtitle=g?new Date(e.created).toLocaleString(t('zh-CN','en-GB'),{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):methods[e.kind].name
    const status=e.result?t('已有结果','Results ready'):g?.stage==='collecting'?t('等大家发言','Collecting thoughts'):g?.stage==='clarify'?t('需要补充','One more detail'):g?t('待确认','Review answers'):`${e.submitted}/${e.people} ${t('已提交','submitted')}`
    return `<a href="${href('/events/'+e.id)}" class="row"><span class="tiny-art ${e.kind}">${drawing(e.kind,36)}</span><strong>${esc(title)}</strong><span class="muted">${esc(subtitle)}</span><span class="status ${e.result?'done':''}">${status}</span><span class="textlink">${t('打开','Open')} ${i('right',16)}</span></a>`
  }).join('')}</div>`
  return all
}
function intro(e,demo=false){
  return `<div class="intro"><div class="flex"><span class="tag">${demo?'Example · ':''}${methods[e.kind].name}</span>
  <span class="muted flex">${i('people',16)} ${e.people} people</span>${e.kind==='research'?`<span class="muted">${e.one_time?'Single decision':'Rotations allowed'}</span>`:''}${e.total?`<span class="muted">${fmt(e.total)} / month</span>`:''}</div>
  <h1>${esc(e.title)}</h1><p>${esc(e.description)}</p></div>`
}
function invitation(e){
  main.innerHTML=`${back()}${intro(e)}<div class="columns"><div class="panel fields"><h2>${e.joined>=e.people?'This event is full':'Join this event'}</h2>
    <p>${e.joined>=e.people?'If you joined earlier, return using the same browser.':`${e.joined} of ${e.people} people have joined. Only members see everyone’s names. Your scores stay private in the app.`}</p>
    <div class="tags">${e.options.map(o=>`<span class="tag">${esc(o)}</span>`).join('')}</div>
    ${e.joined<e.people?`<form class="fields">${nameField()}<button class="btn">Join event ${i('right')}</button><small>Use this browser to return to your event. Anyone using this browser profile can access your saved events.</small></form>`:''}</div><aside>${methodInfo(e.kind)}</aside></div>`
  const form=$('form',main)
  if(form)form.onsubmit=ev=>{
    ev.preventDefault()
    const name=form.elements.namedItem('name').value
    busy(ev.submitter,async()=>storeAccess(await eventApi(e.id,'/join',{name}),name),'Joining…')
  }
}
function progress(e){
  return `<h3>Participants <span class="muted">${e.submitted}/${e.people} submitted</span></h3>
    <progress aria-label="Preferences submitted" max="${e.people}" value="${e.submitted}"></progress>
    ${Array.from({length:e.people},(_,j)=>{
      const person=e.members[j]
      return `<div class="member"><b class="a${person?j%5:5}">${person?esc(Array.from(person.name)[0].toUpperCase()):i('people',15)}</b>
      <span>${person?esc(person.name)+(e.me.name===person.name?' (you)':''):'Open spot'}</span>${person?.submitted?i('circle'):i('clock',16)}</div>`
    }).join('')}`
}
function sidebar(e){
  const invite=location.origin+'/events/'+e.id
  return `<aside>
    ${pages?`<div class="panel tint fields">
      <label>Current participant<select id="active-member">${e.members.map((m,j)=>`<option value="${j}" ${j===currentMember(e.id)?'selected':''}>${esc(m.name)}${j===0?' (organizer)':''}</option>`).join('')}</select></label>
      <small>Everyone using this browser can switch participants and see saved answers.</small></div>`:
      e.joined<e.people?`<div class="panel tint"><h3>Invite your group</h3><p>Share this link with the other ${e.people-e.joined===1?'person':(e.people-e.joined)+' people'}.</p><input readonly aria-label="Invitation link" id="join-url" value="${esc(invite)}"><button class="btn block" id="copy">${i('link')} Copy invite link</button>
    ${['localhost','127.0.0.1','[::1]'].includes(location.hostname)?'<small>This local link works on this device. Try another browser or private window to join separately.</small>':''}</div>`:''}
    <div class="panel" id="progress">${progress(e)}</div>
    <div class="extras">${e.result?`<button class="plain" id="print">${i('print')} Print result</button>`:''}
    <button class="plain" id="duplicate">${i('copy')} Reuse event setup</button>
    ${e.me.owner?`<button class="plain danger" id="delete">${i('bin')} Delete event</button>`:''}</div></aside>`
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
      ${research?`<label class="veto"><input type="checkbox" ${v===-1?'checked':''}>Veto</label>`:''}
    </div>`
  }).join('')}
  ${research?`<label class="minimum">${e.one_time?'Minimum score':'Minimum average'} <input name="floor" type="number" required min="0" max="100" value="${row?.floor??50}"></label>`:''}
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
    return `<div class="panel fields"><div class="ready">${i('circle',26)}<h2>${esc(e.me.name)}’s scores are in</h2></div>
      ${next<0?`<form id="local-join" class="fields"><p>Pass this device to the next person.</p>
        ${nameField()}<button class="btn">Enter my preferences ${i('right')}</button></form>`:
        `<button class="btn" data-next="${next}">Continue as ${esc(e.members[next].name)} ${i('right')}</button>`}
      <button class="plain" id="edit">${i('edit')} Edit ${esc(e.me.name)}’s preferences</button></div>`
  }
  if(report&&!edit)return `<div class="panel fields">
    <div class="ready">${i('circle',26)}<h2>Your preferences are in</h2></div>
    <p>The proposal will appear here automatically when everyone submits. You can edit your scores until then.</p>
    <div>${e.options.map((opt,n)=>`<div class="line between"><span>${esc(opt)}</span><strong>${report.values[n]===-1?'Veto':e.total?fmt(report.values[n]):report.values[n]+'/100'}</strong></div>`).join('')}
    ${e.kind==='research'?`<div class="line between">${e.one_time?'Minimum score':'Minimum average'} <strong>${report.floor}</strong></div>`:''}</div>
    <button class="btn secondary" id="edit">${i('edit')} Edit preferences</button></div>`
  return `<form class="panel fields" id="preferences"><div class="flex between"><h2>${pages?esc(e.me.name)+'’s preferences':'Your preferences'}</h2>${pages?'':`<span class="flex muted">${i('lock',15)} Private</span>`}</div>
  <p>${e.one_time?'Rate each proposal from 0 to 100 and set your lowest acceptable score. A veto rules out a proposal for everyone. This decision will be made once.':methods[e.kind].ask}</p>
  <div class="draft"><label>In your own words <small>Optional</small><textarea maxlength="1500" name="note" rows="2" placeholder="${esc(e.total?e.options[0]+' is worth '+fmt(Math.round(e.total*.55))+' to me.':e.kind==='chores'?'I find '+e.options[0]+' easy.':e.options[0]+' is my first choice.')}"></textarea></label>
  <div class="flex between"><small>${ai?'Sends your note and options to OpenAI.':'Local drafts recognize option names and scores.'}</small><button class="plain textlink" id="fill" type="button">${i('magic')} Draft scores</button></div><div id="draft-reason" role="status"></div></div>
  <div id="inputs">${scores(e,report)}</div>
  <small>Check the numbers before submitting. Deal only saves the scores and any vetoes or minimums. ${pages?'Everyone using this browser can view these scores.':'Other members can see the outcome and checks, which may reveal something about your ratings.'}</small>
  <div class="flex between">${report?'<button class="plain" id="cancel" type="button">Cancel</button>':'<span></span>'}<button class="btn">${report?'Save changes':'Submit preferences'} ${i('check')}</button></div></form>`
}
function details(title,inner,open=false){
  return `<details ${open?'open':''}><summary>${esc(title)} ${i('chevron',19)}</summary><div class="detail-body">${inner}</div></details>`
}
function experiments(rows){
  return rows.map(row=>`<div class="trial"><strong>${esc(row.label)}</strong><p>${esc(row.detail)}</p></div>`).join('')
}
const limits=r=>`<ul>${r.limits.map(l=>`<li>${esc(l)}</li>`).join('')}</ul>`
function result(e){
  const r=e.result,d=r.design,x=r.extended
  const ok=x?x.feasible:r.feasible!==false&&r.checks.every(c=>c.passed)
  const finding=x||r
  return `<section class="panel result">
    <span class="tag ${ok?'':'amber'}">${i(ok?'circle':'warn',16)}${x?.feasible?'Longer cycle found':ok?'Proposal ready':'Needs discussion'}</span>
    <h2>${esc(finding.title)}</h2><p>${esc(finding.summary)}</p>
    ${x?`<div class="extension">${details('Check the result for any cycle length',experiments(x.experiments)+`<p>${esc(x.proof)}</p>`+limits(x)+source(methods.research),true)}</div>`:`<div class="outcome">${r.allocations.map(a=>`<div class="allocation"><strong>${esc(a.name)}</strong><span>${a.items.length?a.items.map(esc).join(e.kind==='research'?' → ':' · '):'—'}</span><b>${esc(a.detail)}</b></div>`).join('')}</div>
    <div class="subtle">${esc(r.method)}</div>`}
    ${r.explanation?`<div class="draft"><strong>AI explanation</strong><p>${esc(r.explanation)}</p><small>Only the checks below are verified by the solver.</small></div>`:ai&&e.id?`<div class="draft"><button class="plain textlink" id="explain">${i('magic')} Explain with AI</button><p class="smallprint">Sends the event description, options and outcome, including names in allocations, to OpenAI. Everyone in this event can see the explanation.</p></div>`:''}
    ${ai&&e.id&&d?`<div class="draft"><button class="plain textlink" id="propose">${i('magic')} Suggest new proposals</button><p class="smallprint">Send the question, tested options and public findings to OpenAI. Review fresh alternatives in a new event. The group would rate them again.</p></div>`:''}
    ${details(x?'Why seven rounds were not enough':'Fairness checks',r.checks.map(c=>`<div class="check ${c.passed?'':'failed'}">${i(c.passed?'circle':'warn',20)}<div><strong>${esc(c.label)}</strong><p>${esc(c.detail)}</p></div></div>`).join(''),!x)}
    ${r.experiments?details(e.one_time?'Search over proposals':'Search by number of rounds',experiments(r.experiments)):''}
    ${details(x?'Proof for one to seven rounds':'Proof and assumptions',`<p>${esc(r.proof)}</p>${limits(r)}${r.sources.map(s=>source({source:[s.title,s.url]})).join('')}`)}
    ${d?details('Research · Compare decision rules',`<h3>${esc(d.title)}</h3><p>${esc(d.summary)}</p>${experiments(d.experiments)}<p>${esc(d.proof)}</p>${limits(d)}`):''}
  </section>`
}
let polling
function viewEvent(e,edit=false){
  clearTimeout(polling)
  if(e.guided)return guided.event(e)
  if(!e.me)return invitation(e)
  main.innerHTML=`${back('/events','My events')}${intro(e)}<div class="columns"><div>${e.result?result(e):preferences(e,edit)}
    ${e.result?'':`<div class="under">${details(methods[e.kind].theory,`<p>${methods[e.kind].why}</p><p>${methods[e.kind].limit}</p>`)}</div>`}</div>${sidebar(e)}</div>`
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
    const box=dialog(`<h2>Delete this event?</h2><p>This permanently deletes the event, its preferences and its result for everyone.</p><div class="flex"><button id="keep" class="btn secondary">Keep event</button><button class="btn red" id="confirm">Delete event</button></div><small id="failure"></small>`)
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
  main.innerHTML=`${back()}${intro(e,true)}<div class="columns example"><div>${result(e)}</div><aside><div class="panel tint fields">
  <h3>Try different ratings</h3><p>These are fictional preferences. Change them to see how the proposal responds.</p>
  <button id="change" class="btn secondary">${i('edit')} Edit example</button>
  ${e.kind==='research'?`<div class="variations"><small>More scenarios</small>${link('/examples/research?case=long','A longer rotation')}${link('/examples/research?case=infeasible','Incompatible minimums')}</div>`:''}
  ${changed?'<button class="plain textlink" id="reset">Reset example</button>':''}</div>
  <button id="reuse" class="btn block">${i('plus')} Use this setup</button></aside></div>`
  if($('#reset'))$('#reset').onclick=()=>location.assign(href(path))
  $('#reuse').onclick=()=>newEvent(e)
  $('#change').onclick=()=>{
    const modal=dialog(`<h2>Example preferences</h2><p>${methods[e.kind].ask}</p>
      <form id="example" class="fields">${e.reports.map(r=>`<div><h3>${esc(r.name)}</h3>${scores(e,r)}</div>`).join('')}
      <small class="danger" id="failure" role="alert"></small>
      <button class="btn">Run example ${i('right')}</button></form>`)
    const form=$('#example')
    wireScores(e,form)
    form.onsubmit=ev=>{
      ev.preventDefault()
      busy(ev.submitter,async()=>{
        const rows=$$('.scores',form).map((el,j)=>({...readScores(el),name:e.reports[j].name}))
        try{
          const updated=await api('examples/'+e.kind,rows)
          modal.close();demo(updated,true);toast('Proposal recalculated.')
        }catch(err){$('#failure').textContent=err.message}
      })
    }
  }
}
function failed(err){
  main.innerHTML=`${back()}<div class="panel empty"><h2>${err.status===404?'We couldn’t find that event':'Something went wrong'}</h2><p>${esc(err.message)}</p><a class="btn" href="${href('/')}">Back to home</a></div>`
}
let guided
async function init(){
  if(pages){
    try{localStorage.getItem('deal.lang');sessionStorage.getItem('deal.lang')}
    catch{throw new Error('请允许本网站使用浏览器存储，然后刷新页面。 Enable browser storage and refresh to continue.')}
  }
  guided=guidedUI({main,esc,i,api,eventApi,storeAccess,busy,toast,back,dialog,details,result,failed,hasAI:()=>ai})
  ai=(await api('config')).ai
  if(path==='/')return home(params.get('setup')==='manual')
  if(path==='/new')return newEvent({kind:params.get('kind')})
  if(path==='/methods')return library()
  if(path==='/events'){
    guided.navigation()
    const t=guided.t
    main.innerHTML=`${back('/?lang='+t('zh','en'),t('首页','Home'))}<div class="intro"><h1>${t('我的讨论','My events')}</h1></div><div id="list"></div>`
    return loadList($('#list'))
  }
  const id=path.split('/').at(-1)
  if(path.startsWith('/examples/')&&Object.hasOwn(methods,id))return examplePage(id)
  if(path.startsWith('/events/')&&/^[a-f0-9-]{36}$/.test(id))return viewEvent(await eventApi(id))
  failed({status:404,message:'Check the link and try again.'})
}
init().catch(failed)
