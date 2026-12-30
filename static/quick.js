import {href,picnic} from './route.js'
import {saveQuick} from './local.js'
import {wireVoice} from './voice.js'
import {answerView,quickAnswer} from './answer.js'
import {conversation,describeModel} from './conversation.js'

// One shared page. Only the group's explicit action below records a decision.
export function quickUI({main,esc,i,api,eventApi,busy,toast,dialog,guided}){
  const {t}=guided
  const $=selector=>main.querySelector(selector)
  const startPrivate=new URLSearchParams(location.search).get('private')==='1'
  const privateHome=()=>href('/?private=1&lang='+t('zh','en'))
  function mode(temporary){
    main.toggleAttribute('data-private',temporary)
    if(temporary){
      for(const link of document.querySelectorAll('#new,.logo,nav [data-page=home]'))link.href=privateHome()
    }
  }
  const person=n=>t(`第 ${n} 位`,`Person ${n}`)
  const examples=()=>t(['比如，我只能周五。','比如，周三或周五都行。'],
    ['Friday only.','Wed or Fri.'])
  const privacy=temporary=>temporary?
    t('临时讨论 · 仅本机语音，刷新或离开页面即清空。','Temporary · On-device speech only. Leaving or reloading clears this discussion.'):
    t('记录保存在此浏览器，共用的人都能查看。','Saved in this browser. Anyone using it can see the notes.')
  // Clear sensitive DOM, including a manual copy dialog, before a browser
  // can park the document in its back/forward cache.
  window.addEventListener('pagehide',()=>{
    if(!main.hasAttribute('data-private'))return
    main.replaceChildren()
    document.querySelector('#dialog').replaceChildren()
  })
  window.addEventListener('pageshow',ev=>{
    if(ev.persisted&&main.hasAttribute('data-private'))location.reload()
  })
  const shell=content=>{
    main.innerHTML=`<section class="hero shared">
      <img alt="" src="${picnic}" fetchpriority="high" class="picnic">
      <div class="hero-copy">${content}</div>
    </section>`
  }

  function home(previous=null,notes=previous?.quick.notes||['',''],temporary=previous?!!previous.temporary:startPrivate,initial=previous?.quick.clarification){
    guided.navigation(previous?'discussion':'home',previous,!!previous,true)
    mode(temporary)
    shell(`<h1>${t('一人说一句。','One thought each.')}</h1>
      <p>${t('点麦克风各说一句，也能一次说完「第一位…第二位…」。','Speak separately or say “Person one… person two…” into the first microphone.')}</p>
      <form class="composer" id="quick" autocomplete="off" spellcheck="false" autocorrect="off">
        <div id="notes"></div>
        <div id="follow-up"></div>
        <div id="understood" aria-live="polite"></div>
        <div class="flex between">
          <button type="button" class="plain textlink" id="add-person">${i('plus',17)} ${t('加一人','Add person')}</button>
          <button class="btn" id="suggest-now">${t('看看建议','See suggestion')} ${i('right',17)}</button>
        </div>
      </form>
      ${previous?'':`<label class="private-choice"><input type="checkbox" id="private-session" autocomplete="off" ${temporary?'checked':''}>
        ${t('临时讨论 · 仅本机语音，不存记录','Temporary · Local speech only, no history')}</label>`}
      <small class="local-note">${previous?privacy(temporary):temporary?t('本次内容只在当前页面，离开或刷新即清空。','This discussion clears when you leave or reload.'):t('本机整理和保存，不调用云端大模型。在线语音会先征得同意。','Organized and saved here, without a cloud LLM. Online speech requires your permission.')}</small>
      <div class="flex between switch-flow">
        ${previous?`<button class="plain textlink" id="back-proposal">${t('取消修改','Cancel edits')}</button>`:
          `<a class="textlink" id="manual" href="${href('/?setup=manual')}">${t('其他方式与示例','Methods and examples')}</a>`}
        <button class="plain textlink" id="lang">${t('English','中文')}</button>
      </div>`)
    const form=$('#quick')
    const fields=()=>[...form.querySelectorAll('[name=note]')]
    const read=()=>fields().map(field=>field.value)
    let coach
    function renderNotes(values){
      $('#notes').innerHTML=values.map((note,n)=>`<div class="thought">
        <div class="flex between"><label for="note-${n}">${person(n+1)}</label>
          ${n<2?'':`<button type="button" class="plain" data-remove="${n}" aria-label="${t('移除','Remove ')+person(n+1)}">${i('x',16)}</button>`}
        </div>
        <textarea id="note-${n}" name="note" maxlength="1500" aria-label="${person(n+1)}" placeholder="${examples()[n]||t('说说你的想法','Share your thoughts')}"></textarea>
      </div>`).join('')
      fields().forEach((field,n)=>field.value=values[n])
      wireVoice(form,t(true,false))
      coach?.preview()
      $('#add-person').hidden=values.length>=6
      for(const button of form.querySelectorAll('[data-remove]')){
        button.onclick=()=>renderNotes(read().filter((_,n)=>n!==Number(button.dataset.remove)))
      }
    }
    renderNotes(notes)
    coach=conversation({form,t,esc,api,read,initial})
    if(!previous)$('#private-session').onchange=ev=>{
      home(null,read(),ev.target.checked,coach.clarification())
      $('#private-session').focus({preventScroll:true})
    }
    $('#add-person').onclick=()=>{
      renderNotes([...read(),''])
      fields().at(-1).closest('.thought').scrollIntoView({block:'nearest'})
    }
    $('#lang').onclick=()=>{
      guided.toggleLanguage()
      home(previous,read(),temporary,coach.clarification())
    }
    if(previous)$('#back-proposal').onclick=()=>event(previous)
    form.onsubmit=ev=>{
      ev.preventDefault()
      const values=read().map(value=>value.trim())
      const empty=values.indexOf('')
      if(empty!==-1){
        toast(t(`请${person(empty+1)}说一句。`,`Add a thought for person ${empty+1}.`))
        fields()[empty].focus()
        return
      }
      busy($('#suggest-now'),async()=>{
        const clarification=coach.clarification()
        const draft=await api('quick',{notes:values,zh:t(true,false),clarification})
        if(!form.isConnected||clarification!==coach.clarification()||JSON.stringify(values)!==JSON.stringify(read().map(s=>s.trim())))return
        const saved=await saveQuick({...draft,notes:values,clarification},previous,temporary)
        if(!previous&&!temporary)history.replaceState({},'',href('/events/'+saved.id))
        event(saved)
      },t('整理中…','Thinking…'))
    }
  }

  function event(e,custom=false){
    guided.navigation('discussion',e)
    mode(!!e.temporary)
    const {notes,suggestions,decision,question}=e.quick
    const plan=decision||suggestions[0]
    const own=!plan||custom
    const prompt=t('说说你们的方案','Suggest your own plan')
    const edit=t('改一下原话','Edit notes')
    const describe=value=>answerView(quickAnswer(e.quick,value,own||e.quick.custom,t),t,esc)
    const answer=describe(own?'':plan)
    shell(`<div class="shared-result" id="${decision?'settled':'proposal'}">
      <div id="answer-top">${answer.heading}</div>
      ${own?`<h1 class="question">${esc(question||prompt)}</h1>
        <div class="composer"><textarea name="plan" autocomplete="off" spellcheck="false" autocorrect="off" maxlength="1500" aria-label="${prompt}" placeholder="${t('比如，周五下午三点见。','Meet Friday at 3 pm.')}"></textarea></div>`:
        `<h1>${esc(plan)}</h1>`}
      <div id="answer-facts">${answer.body}</div>
      ${decision?`<div class="flex"><a class="btn" href="${e.temporary?privateHome():href('/')}">${i('plus',17)} ${t('新讨论','New discussion')}</a>
          <button class="plain textlink" id="edit-notes">${t('重新商量','Revisit')}</button></div>`:
        `<div class="flex">
          <button class="btn" id="agree">${i('check',19)} ${t('都同意','We all agree')}</button>
          ${!own&&suggestions.length>1?`<button class="btn secondary" id="next-option">${t('换一个','Another idea')}</button>`:''}
        </div>
        <div class="flex alternatives">
          <button class="textlink" id="edit-notes">${edit}</button>
          ${plan?`<button class="textlink" id="custom-plan">${own?t('返回建议','Back to suggestion'):t('自己提方案','Suggest a plan')}</button>`:''}
        </div>`}
      <details><summary>${t('讨论要点与原话','Summary and notes')} · ${notes.length}${t(' 人',' people')} ${i('chevron',17)}</summary>
        ${describeModel(e.quick,notes,t,esc)}
        ${notes.map((note,n)=>`<p><strong>${person(n+1)}</strong> ${esc(note)}</p>`).join('')}
        ${e.temporary?'':`<button class="plain" id="delete-quick">${i('bin',16)} ${t('删除讨论','Delete discussion')}</button>`}
      </details>
      <small class="local-note">${privacy(e.temporary)}</small>
    </div>`)
    window.scrollTo(0,0)
    $('#edit-notes').onclick=()=>home(e)
    if(!e.temporary)$('#delete-quick').onclick=()=>{
      const modal=dialog(`<h2>${t('删除这场讨论和所有原话？','Delete this discussion and its notes?')}</h2>
        <button class="btn red" id="delete-final">${t('删除','Delete')}</button>`)
      const remove=modal.querySelector('#delete-final')
      remove.onclick=()=>busy(remove,async()=>{
        await eventApi(e.id,'',null,'DELETE')
        location.href=href('/events')
      },t('删除中…','Deleting…'))
    }
    if(decision)return
    if(own){
      wireVoice($('.composer'),t(true,false))
      $('[name=plan]').oninput=ev=>{
        const next=describe(ev.target.value.trim())
        $('#answer-top').innerHTML=next.heading
        $('#answer-facts').innerHTML=next.body
      }
    }
    if(plan)$('#custom-plan').onclick=()=>event(e,!custom)
    const next=$('#next-option')
    if(next)next.onclick=()=>busy(next,async()=>{
      const rotated=[...suggestions.slice(1),suggestions[0]]
      event(await saveQuick({...e.quick,suggestions:rotated},e))
    },t('换一个','Another idea'))
    $('#agree').onclick=()=>{
      const chosen=own?$('[name=plan]').value.trim():plan
      if(!chosen){
        toast(prompt)
        $('[name=plan]').focus()
        return
      }
      busy($('#agree'),async()=>{
        event(await saveQuick({...e.quick,decision:chosen,custom:own},e))
      },t('保存中…','Saving…'))
    }
  }

  return {home,event}
}
