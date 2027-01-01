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
      <button type="button" class="voice-install" hidden>${t('启用本机语音','Enable on-device speech')}</button>
      <button type="button" class="voice-allow" hidden>${t('同意本次在线识别','Allow online speech once')}</button>
      <button type="button" class="voice-cancel" hidden>${t('取消','Cancel')}</button>
    </div>`
  wrap.prepend(element)
  const toggle=wrap.querySelector('.voice-toggle')
  const feedback=wrap.querySelector('.voice-feedback')
  const message=wrap.querySelector('.voice-message')
  const install=wrap.querySelector('.voice-install')
  const allow=wrap.querySelector('.voice-allow')
  const cancel=wrap.querySelector('.voice-cancel')
  const privateMode=()=>!!field.closest('[data-private]')
  const keyboard=t('可以直接打字。键盘听写可能联网。','You can type. Dictation on your keyboard may use an online service.')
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
    install.hidden=state!=='downloadable'
    allow.hidden=privateMode()||!['consent','downloadable'].includes(state)
    cancel.textContent=state==='installing'?t('关闭提示','Dismiss'):t('取消','Cancel')
    cancel.hidden=!state
    field.dispatchEvent(new CustomEvent('voice-state',{detail:state}))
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
    let engine,timer,clipped=false,received=false,started=false
    const current=()=>active===session&&field.isConnected
    const observer=new MutationObserver(()=>{if(!field.isConnected)finish()})
    observer.observe(document.body,{subtree:true,childList:true})

    function finish(text=''){
      if(active!==session)return
      active=null
      observer.disconnect()
      clearTimeout(timer)
      install.onclick=allow.onclick=cancel.onclick=null
      if(started){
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
      if(shortNote&&!clipped){
        finish()
        if(!original)field.dispatchEvent(new Event('dictated',{bubbles:true}))
        return
      }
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
    const options={langs:[lang],processLocally:true}
    const onlineNotice=t('在线识别可能把本次语音发给浏览器的语音服务商。Deal 不保存录音。',
      'Online recognition may send this audio to your browser’s speech service. Deal does not keep recordings.')
    function choices(reason,canInstall=false){
      if(!current())return
      if(privateMode()&&!canInstall)return fallback(reason)
      display(reason+(privateMode()?keyboard:onlineNotice),canInstall?'downloadable':'consent')
      allow.onclick=privateMode()?null:()=>start(false)
      if(canInstall)install.onclick=async()=>{
        // install() needs a user gesture. The browser owns the download,
        // so dismissing feedback cannot cancel a download already in progress.
        install.onclick=allow.onclick=null
        display(t('正在启用语音包，麦克风未开启。关闭提示不会停止下载。',
          'Setting up speech. The microphone is off. Dismissing this leaves the download running.'),'installing')
        try{
          if(await Recognition.install(options)){
            if(!current())return
            finish(t('语音包已就绪。再点语音输入，在本机识别。','Speech pack ready. Tap Voice input again to dictate on this device.'))
            toggle.focus()
            return
          }
        }catch{/* Keep the microphone off if the browser blocks installation. */}
        choices(t('语音包未启用。','Speech pack setup failed. '))
      }
    }
    function start(local){
      if(!current())return
      if(!local&&privateMode())return fallback(unavailable)
      install.onclick=allow.onclick=null
      display(local?t('正在打开麦克风，本机识别…','Starting on-device speech…'):
        t('正在打开麦克风，已允许本次在线识别…','Starting with online speech allowed for this turn…'),'listening')
      engine.onstart=()=>{
        if(current()&&!toggle.disabled)display(local?
          t('正在本机识别，请说话。','Listening on this device…'):t('本次已允许在线识别，请说话。','Listening with online speech allowed…'),'listening')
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
          'service-not-allowed':t('浏览器不允许使用该语音服务。','The browser blocked this speech service. '),
          'audio-capture':t('无法使用麦克风，请检查设备。','Check that a microphone is available. '),
          'network':t('无法连接语音服务。','Could not reach the speech service. '),
          'no-speech':noSpeech,
          'language-not-supported':t('当前语言暂不支持语音识别。','Speech recognition is unavailable for this language. ')
        }
        fallback(reason[event.error]||unavailable)
      }
      engine.onend=complete
      timer=setTimeout(stopListening,60000)
      started=true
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
        const status=await Recognition.available(options)
        if(!current())return
        if(status==='available'){
          engine.processLocally=true
          if(engine.processLocally===true)return start(true)
        }
        if(status==='downloadable'&&typeof Recognition.install==='function'){
          return choices(t('启用本机语音时，浏览器可能需要下载中文语音包。下载不会打开麦克风。',
            'Enabling on-device speech may download an English pack. The microphone stays off during setup. '),true)
        }
        if(status==='downloading'){
          return finish(t('本机语音包正在下载。请稍后再点语音输入。','Speech pack download in progress. Try Voice input later. ')+keyboard)
        }
      }catch{/* A blocked or unsupported check still requires consent below. */}
    }
    choices(t('暂时无法确认本机识别可用。','On-device speech could not be verified. '))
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
