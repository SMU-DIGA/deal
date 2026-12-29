// One microphone per page. A new participant always makes their own choice
// before any recognition that might send audio to the browser's speech service.
let active
const mic='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><rect x="8.5" y="2" width="7" height="13" rx="3.5"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M9 22h6"/></svg>'
const stop='<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="3" fill="currentColor"/></svg>'

export function wireVoice(container,zh){
  const t=(cn,en)=>zh?cn:en
  for(const field of container.querySelectorAll('textarea, input[name=title], input[name=name], input[name=option], input[name=total]')){
    if(!field.closest('.voice-field')&&!field.readOnly&&!field.disabled)attach(field,t,zh)
  }
}

function attach(field,t,zh){
  const wrap=document.createElement('div')
  const primary=field.closest('.composer,#story')
  const shortNote=field.closest('#quick')
  wrap.className=primary?'voice-field voice-primary':'voice-field'
  const label=field.closest('label')
  const name=field.getAttribute('aria-label')||label?.firstChild.textContent.trim()||''
  const element=label||field
  element.before(wrap)
  // Keep the original label and its field together. Voice controls sit outside it.
  wrap.innerHTML=`<button type="button" class="voice-toggle"></button>
    <div class="voice-feedback" hidden>
      <span class="voice-message" role="status"></span>
      <button type="button" class="voice-allow" hidden>${t('同意并开始','Allow and start')}</button>
      <button type="button" class="voice-cancel" hidden>${t('取消','Cancel')}</button>
    </div>`
  wrap.prepend(element)
  const toggle=wrap.querySelector('.voice-toggle')
  const feedback=wrap.querySelector('.voice-feedback')
  const message=wrap.querySelector('.voice-message')
  const allow=wrap.querySelector('.voice-allow')
  const cancel=wrap.querySelector('.voice-cancel')
  const keyboard=t('可用键盘上的麦克风听写。','Try the microphone on your keyboard.')
  const noSpeech=t('没听清，请再试一次。','No speech detected. Try again. ')
  const unavailable=t('语音识别暂时不可用。','Speech recognition is unavailable. ')
  function display(text='',state=''){
    const listening=state==='listening'
    const action=listening?t('停止','Stop'):t('语音输入','Voice input')
    toggle.innerHTML=(listening?stop:mic)+(primary?action:'')
    toggle.title=(primary&&!shortNote)||!name?action:action+' · '+name
    toggle.setAttribute('aria-label',toggle.title)
    toggle.setAttribute('aria-pressed',String(listening))
    toggle.disabled=!!state&&!listening
    feedback.hidden=!text
    message.textContent=text
    allow.hidden=state!=='consent'
    cancel.hidden=!state
  }
  display()
  field.addEventListener('input',()=>{
    if(active?.field===field){
      if(field.value!==active.value)active.finish() // A manual edit wins over late speech results.
    }else if(!feedback.hidden)display()
  })
  toggle.onclick=async()=>{
    if(active?.field===field)return active.stop()
    active?.finish()
    const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition
    const original=field.value
    const amount=field.name==='total'
    // Replace a prefilled short label or a selected phrase. Otherwise append
    // to the existing thought, keeping the original available for Cancel.
    const selection=field.selectionStart!==field.selectionEnd
    const replace=field.tagName==='INPUT'&&original===field.defaultValue
    const before=selection?original.slice(0,field.selectionStart):replace?'':original
    const after=selection?original.slice(field.selectionEnd):''
    const session={field,value:original,finish,stop:stopListening,cancel}
    active=session
    let engine,timer,clipped=false,received=false
    const current=()=>active===session&&field.isConnected
    const observer=new MutationObserver(()=>{if(!field.isConnected)finish()})
    observer.observe(document.body,{subtree:true,childList:true})

    function finish(text=''){
      if(active!==session)return
      active=null
      observer.disconnect()
      clearTimeout(timer)
      allow.onclick=cancel.onclick=null
      if(engine){
        engine.onstart=engine.onresult=engine.onerror=engine.onend=null
        try{engine.abort()}catch{/* Already stopped. */}
      }
      display(text)
    }
    function fallback(reason){
      if(!current())return
      finish(reason+keyboard)
      field.focus()
    }
    function complete(){
      if(!current())return
      if(!received)return fallback(amount?t('请逐位说出金额，如三六零零。','Say the amount digit by digit. '):noSpeech)
      if(shortNote&&!clipped)return finish()
      finish(clipped?t('已达字数上限，请核对内容。','Character limit reached. Review the text.'):
        t('已转为文字，请核对后再继续。','Review the text before continuing.'))
    }
    function stopListening(){
      if(!current()||toggle.disabled)return
      clearTimeout(timer)
      display(t('正在整理文字…','Finishing…'),'stopping')
      timer=setTimeout(complete,4000)
      try{engine.stop()}catch{complete()}
    }
    cancel.onclick=()=>{
      if(!current())return
      finish()
      if(field.value!==original){
        field.value=original
        field.dispatchEvent(new Event('input',{bubbles:true}))
      }
      toggle.focus()
    }
    const lang=zh?'zh-CN':'en-US'
    function start(local){
      if(!current())return
      display(t('正在打开麦克风…','Starting microphone…'),'listening')
      engine.onstart=()=>{
        if(current()&&!toggle.disabled)display(local?
          t('正在本机识别，请说话。','Listening on this device…'):t('正在听，请说话。','Listening…'),'listening')
      }
      engine.onresult=event=>{
        if(!current())return
        // Results contain the whole session, including revisions of earlier guesses.
        const words=Array.from(event.results,r=>r[0].transcript.trim()).filter(Boolean).join(zh?'':' ')
        let value
        if(amount){
          // Reject ambiguous amounts and leave the old amount intact.
          const digits=words.normalize('NFKC').replace(/^[¥$]/,'').replace(/(?:美元|元|dollars?)?[.。]?$/i,'')
            .replace(/[零一二三四五六七八九]/g,c=>'零一二三四五六七八九'.indexOf(c)).replace(/\s/g,'')
          received=/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(digits)
          value=received?digits.replaceAll(',',''):original
        }else{
          const space=!zh&&!selection&&before&&!/\s$/.test(before)?' ':''
          const room=field.maxLength<0?Infinity:Math.max(0,field.maxLength-before.length-after.length)
          const phrase=space+words
          clipped=phrase.length>room
          received=!!words
          value=words?before+phrase.slice(0,room).replace(/[\uD800-\uDBFF]$/,'')+after:original
        }
        session.value=value
        field.value=session.value
        field.scrollTop=field.scrollHeight
        field.dispatchEvent(new Event('input',{bubbles:true}))
      }
      engine.onerror=event=>{
        const reason={
          'not-allowed':t('请在浏览器设置中允许使用麦克风。','Allow microphone access in your browser settings. '),
          'audio-capture':t('无法使用麦克风，请检查设备。','Check that a microphone is available. '),
          'network':t('无法连接语音服务。','Could not reach the speech service. '),
          'no-speech':noSpeech,
          'language-not-supported':t('当前语言暂不支持语音识别。','Speech recognition is unavailable for this language. ')
        }
        fallback(reason[event.error]||unavailable)
      }
      engine.onend=complete
      timer=setTimeout(stopListening,60000)
      try{engine.start()}catch{fallback(unavailable)}
    }

    if(!Recognition||!window.isSecureContext)return fallback(unavailable)
    try{
      engine=new Recognition()
      engine.lang=lang
      engine.interimResults=true
      engine.continuous=field.tagName==='TEXTAREA'&&!shortNote
    }catch{return fallback(unavailable)}
    if('processLocally' in engine&&Recognition.available){
      display(t('正在检查本机语音支持…','Checking on-device speech support…'),'checking')
      try{
        const status=await Recognition.available({langs:[lang],processLocally:true})
        if(!current())return
        if(status==='available'){
          engine.processLocally=true
          if(engine.processLocally)return start(true)
        }
      }catch{/* A blocked or unsupported check still requires consent below. */}
    }
    if(!current())return
    display(t('浏览器可能会把这段语音发送给语音服务商处理。Deal 不保存录音。',
      'Your browser may send audio to its speech service. Deal does not store recordings.'),'consent')
    allow.onclick=()=>start(false)
  }
}

// Stop before a form is read, a participant changes, or the tab is hidden.
document.addEventListener('submit',()=>active?.finish(),true)
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!event.isComposing)active?.cancel.click()
})
document.addEventListener('click',event=>{
  if(active&&!active.field.closest('.voice-field')?.contains(event.target)&&
    event.target.closest('button, a, select, input, textarea'))active.finish()
},true)
document.addEventListener('visibilitychange',()=>{if(document.hidden)active?.finish()})
window.addEventListener('pagehide',()=>active?.finish())
