import {href} from './route.js'
import {saveQuick} from './local.js'
import {drawing} from './icons.js'
import {everyday} from './everyday.js'
import {smallTool} from './small-tools.js'
import {answerView} from './answer.js'
import {checkTogether,scopeOf,sources} from './guarantees.js'

// The first two taps only explore. Save a snapshot of the actual wording
// and calculation when the group agrees, never the form fields or votes.
export function pickerUI({main,shell,mode,guided,esc,i,busy,wireDelete,privateHome,api}){
  const {t}=guided
  const $=selector=>main.querySelector(selector)
  let temporary=false,keep=true,topic,scenario
  const talk=()=>href('/?setup=talk&lang='+t('zh','en')+(temporary?'&private=1':''))
  const back=label=>`<button id="back-choice" class="plain">${i('left',16)} ${esc(label)}</button>`
  function page(content,e){
    guided.navigation(e?'discussion':'home',e,'',true)
    mode(temporary)
    shell(`<div id="everyday">${content}</div>`)
    window.scrollTo(0,0)
    const heading=$('h1')
    heading.tabIndex=-1
    heading.focus({preventScroll:true})
  }

  function topics(){
    const items=everyday(t)
    page(`<h1>${t('哪件事没谈拢？','What’s up for debate?')}</h1>
      <p>${t('点两下，找个今天就能试的办法。','Pick a topic and a situation to get a suggestion.')}</p>
      <div class="topic-grid">
        ${items.map(item=>`<button data-topic="${item.id}">${drawing(item.id,44)}${esc(item.label)}</button>`).join('')}
        <a id="talk" href="${talk()}">${i('mic',23)}${t('自己说','In your words')}</a>
      </div>
      <div class="flex between picker-foot">
        <a id="manual" class="textlink" href="${href('/?setup=manual')}">${t('其他方式与示例','Methods and examples')}</a>
        <button class="textlink" id="lang">${t('English','中文')}</button>
      </div>
      <small class="local-note">${temporary?t('临时讨论 · 不保存记录。','Temporary · No history.'):t('选择在本机处理，同意后可保存。','Choices stay on this device. Saving is optional.')}</small>`)
    for(const button of main.querySelectorAll('[data-topic]')){
      button.onclick=()=>{
        topic=items.find(item=>item.id===button.dataset.topic)
        advance(1)
      }
    }
    $('#lang').onclick=()=>{guided.toggleLanguage();topics()}
  }

  function situations(){
    page(`${back(t('换件事','All topics'))}
      <div class="topic-name">${drawing(topic.id,42)} ${esc(topic.label)}</div>
      <h1 class="case-question">${esc(topic.question)}</h1>
      <div class="situation-list">
        ${topic.cases.map((entry,n)=>`<button data-situation="${n}">${esc(entry.label)} ${i('right',19)}</button>`).join('')}
      </div>
      <a id="talk" class="textlink" href="${talk()}">${i('mic',17)} ${t('都不太像，自己说说','Something else? Tell us about it')}</a>`)
    $('#back-choice').onclick=()=>goBack(0)
    for(const button of main.querySelectorAll('[data-situation]')){
      button.onclick=()=>{
        scenario=topic.cases[Number(button.dataset.situation)]
        advance(2)
      }
    }
  }

  function result(e){
    const saved=e?.quick.everyday
    const title=saved?.title||scenario.label
    const initial=saved||scenario.plans[0]
    let chosen=initial
    const kind=initial.tool||'common'
    page(`<div class="every-result" id="${e?'settled':'proposal'}">
      ${e?'':back(topic.label)}
      <div class="case-label">${e?i('circle',19):''}${esc(title)}</div>
      <h1 aria-live="polite">${esc(initial.plan)}</h1>
      <details class="explain">
        <summary><span id="claim"></span>${i('chevron',17)}</summary>
        <div id="reason"></div>
      </details>
      <div id="refine"></div>
      <div class="say-card">
        <div class="flex between"><strong>${t('可以这样说','Try saying')}</strong>
          <button class="plain copy-answer copy-line">${i('copy',16)}${t('复制这句','Copy')}</button>
        </div>
        <p class="say-line"></p>
      </div>
      ${e?`<div class="flex decision-actions">
        <a class="btn" href="${temporary?privateHome():href('/')}">${i('plus',17)} ${t('新讨论','New discussion')}</a>
        ${temporary?'':`<button class="plain" id="delete-quick">${i('bin',16)} ${t('删除记录','Delete')}</button>`}
      </div>`:`<div class="flex decision-actions">
        <button class="btn" id="agree">${i('check',18)}${t('都同意','We agree')}</button>
        <button class="btn secondary" id="another">${t('换个办法','Another idea')}</button>
      </div>`}
      ${temporary?`<small>${t('临时讨论 · 离开或刷新即清空','Temporary · Cleared on leaving or reloading')}</small>`:
        e?`<small>${t('已达成一致，记录保存在此浏览器。','Agreed and saved in this browser.')}</small>`:
        `<label class="keep-choice"><input type="checkbox" id="keep-choice" autocomplete="off" ${keep?'checked':''}>
            ${t('同意后保存在此浏览器','Save here when we agree')}</label>`}
      ${e?'':`<a class="textlink" id="talk" href="${talk()}">${i('mic',17)}${t('都不合适，自己说说','Need another approach? Tell us more')}</a>`}
    </div>`,e)
    function update(value,pending=false){
      chosen=value||initial
      const certificate=scopeOf(chosen,t)
      const {headline,status,why,source}=certificate
      const reference=Object.hasOwn(sources,source)?sources[source]:null
      const answer=answerView({...chosen,certificate,label:e?t('共同决定','Group decision'):
        chosen.blocked?t('未达成共识','No joint choice'):t('推荐方案','Recommendation')},t,esc)
      $('.every-result h1').textContent=chosen.plan
      $('.explain').dataset.status=status
      $('#claim').textContent=headline
      $('.say-line').textContent=chosen.say
      $('.copy-line').dataset.answer=chosen.say
      const lines=(chosen.lines||[]).map(line=>`<p class="witness">${esc(line)}</p>`).join('')
      $('#reason').innerHTML=answer.body+lines+
        `<p><strong>${t('依据与边界','Reasoning and scope')}</strong>${esc(why)}</p>`+
        (reference?`<a href="${reference[1]}" target="_blank" rel="noopener noreferrer" class="proof-link">${esc(reference[0])} ${i('diagonal',15)}</a>`:'')+answer.heading
      if(!e){
        $('#agree').disabled=pending||!!chosen.blocked
        $('#another').hidden=pending||(kind==='common'&&!!chosen.certificate)
        $('#agree').innerHTML=i('check',18)+(status==='conditional'?t('同意用这条规则','Agree on the rule'):t('都同意','We agree'))
      }
    }
    update(initial)
    if(e){
      if(!temporary)wireDelete(e)
      return
    }
    // Preserve tool inputs (and the result of a draw) across alternatives.
    let refined=initial,alternate=false
    function refine(value,pending=false){
      refined=value||initial
      if(!alternate)update(refined,pending)
    }
    if(['common','median','chores'].includes(kind))checkTogether($('#refine'),kind,scenario.plans,t,esc,api,refine)
    else smallTool($('#refine'),kind,t,esc,refine)
    if(!temporary)$('#keep-choice').onchange=ev=>{keep=ev.target.checked}
    $('#back-choice').onclick=()=>goBack(1)
    $('#another').onclick=()=>{
      alternate=!alternate
      $('#refine').hidden=alternate
      $('#another').textContent=alternate?t('上个办法','First idea'):t('换个办法','Another idea')
      update(alternate?scenario.plans[1]:refined)
      $('h1').scrollIntoView({block:'nearest'})
    }
    $('#agree').onclick=()=>busy($('#agree'),async()=>{
      const {plan,say,property,limit}=chosen
      const record=await saveQuick({
        everyday:{title,plan,say,property,limit,certificate:scopeOf(chosen,t)},decision:plan,notes:[],suggestions:[]
      },null,temporary||!keep)
      if(!record.temporary)history.replaceState({},'',href('/events/'+record.id))
      settled(record)
    },t('记录中…','Saving…'))
  }

  // A reload loses the in-memory choices. Ignore depths from that old page.
  // No topic, response or calculation goes into history.
  const visit=crypto.randomUUID()
  function render(step){
    if(step===2&&scenario)result()
    else if(step===1&&topic)situations()
    else topics()
  }
  function advance(step){
    if(!temporary)history.pushState({picker:step,visit},'')
    render(step)
  }
  function goBack(step){
    if(!temporary&&history.state?.picker===step+1)history.back()
    else render(step)
  }
  function start(privateMode){
    temporary=privateMode
    window.addEventListener('popstate',ev=>{
      if(new URLSearchParams(location.search).has('page'))return location.reload()
      temporary=privateMode
      render(ev.state?.visit===visit?ev.state.picker:0)
    })
    // Public examples link to a blank worksheet. Reports stay off the URL.
    const example=new URLSearchParams(location.search).get('example')
    if(['fair-chores','duration'].includes(example)){
      const chores=example==='fair-chores'
      topic=everyday(t).find(item=>item.id===(chores?'chores':'plans'))
      scenario=topic.cases[chores?0:2]
      return result()
    }
    topics()
  }
  function settled(record){
    temporary=!!record.temporary
    result(record)
  }

  return {start,settled}
}
