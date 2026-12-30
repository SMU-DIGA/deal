import {agreed,renderHeader} from './header.js'
import {wireVoice} from './voice.js'
import {guidedResult} from './guided-result.js'
import {href,pages} from './route.js'
import {currentMember,selectMember} from './local.js'

const $=(q,el=document)=>el.querySelector(q)
const all=(q,el=document)=>[...el.querySelectorAll(q)]
const key='deal.access.'

// A second participant may explicitly join on this device. The owner
// stays saved separately. Switching roles is scoped to the current tab.
export const sharedDevice={
  partner:id=>localStorage.getItem('deal.partner.'+id),
  active(id){return sessionStorage.getItem('deal.turn.'+id)==='guest'&&this.partner(id)},
  join(id,token){
    localStorage.setItem('deal.partner.'+id,token)
    sessionStorage.setItem('deal.turn.'+id,'guest')
  },
  flip(id){sessionStorage.setItem('deal.turn.'+id,this.active(id)?'owner':'guest')},
  clear(id){
    sessionStorage.removeItem('deal.turn.'+id)
    localStorage.removeItem('deal.partner.'+id)
  }
}

export function guidedUI({main,esc,i,api,eventApi,storeAccess,busy,toast,back,dialog,details,result,failed,hasAI}){
  const requested=new URLSearchParams(location.search).get('lang')
  if(['zh','en'].includes(requested))localStorage.setItem('deal.lang',requested)
  let zh=(requested || localStorage.getItem('deal.lang') || (pages?'zh':navigator.language)).startsWith('zh')
  const t=(cn,en)=>zh?cn:en
  const responses=()=>[[90,t('喜欢','Prefer')],[50,t('可以','Works')],[10,t('勉强','If needed')],[-1,t('绝对不行','Never')]]
  const button=(id,label)=>`<button id="${id}" type="button" class="plain textlink">${label}</button>`
  const topic=()=>t(['约时间','分家务','需要安静','还说不清'],['Find a time','Split chores','Need quiet','Not sure yet'])
  const starter=(choices=topic())=>`<div class="quick">${choices.map(c=>`<button type="button" data-thought="${esc(c)}">${esc(c)}</button>`).join('')}</div>`
  const privacy=()=>t('提案可能透露原话中的细节，请略去隐私。','Suggestions may reveal details. Leave out sensitive information.')
  const localPrivacy=()=>t('讨论只保存在当前浏览器里。共用浏览器的人能查看所有回答。','Discussions stay in this browser. Anyone using it can see all answers.')
  const nextName=e=>t('成员 ','Member ')+(e.joined+1)
  const consent=(enabled=false)=>hasAI()?`<label class="ai-ok"><input type="checkbox" name="ai" ${enabled?'checked':''}>${t('同意使用 AI。全员同意后，陈述、问题、方案和是否达标会发给 OpenAI。','Allow AI drafts. If everyone opts in, notes, questions, options and feasibility go to OpenAI.')}</label>`:''

  const warning=()=>t('更新后会重新整理方案，所有人都需要再次确认。','Updating the draft starts a new review for everyone.')
  let poll

  function toggleLanguage(){
    zh=!zh
    localStorage.setItem('deal.lang',t('zh','en'))
    const url=new URL(location.href)
    url.searchParams.set('lang',t('zh','en'))
    history.replaceState({},'',url)
  }

  function navigation(view,e=null,edit='',quick=false){
    const simple=quick||!!e?.quick||(pages&&['events','methods'].includes(view))
    renderHeader(view,t,i,e,edit)
    const download=pages&&!$('#offline-wasm')?`<a href="./Deal.html" download="Deal.html" class="textlink">${t('下载离线版（不含讨论记录）','Download offline copy without discussions')} ${i('right',16)}</a>`:''
    $('#help').onclick=()=>$('#everyday')?dialog(`<h2>${t('怎样一起商量','How it works')}</h2>
      <ol class="steps">
        <li>${t('选一件事，再选最像你们的情况。比如点「分家务」，再点「总是同一个人在做」。','Pick a topic, then a situation. Try Housework, then One person does most of it.')}</li>
        <li>${t('先看看建议，点「复制这句」就能把商量的话带走。不合适就换个办法。','Try a suggestion. Copy a message to discuss it with someone, or try another idea.')}</li>
        <li>${t('大家都点头了，再点一次「都同意」。选中的办法才会记到「我的讨论」，也可以取消保存。','Tap We agree once everyone agrees. You can save the plan to My events or turn saving off.')}</li>
      </ol>
      <p>${t('点方案下方的结论，查看成立条件和依据。普通建议只供商量。两个人可以在同一屏选出各自的想法，核对分工、时长或共同接受的办法。结果只依据填报内容。','Tap the claim below a plan to see conditions and reasoning. General suggestions are starting points. Two people can check a split, a duration or mutual acceptance on one screen using their own reports.')}</p>
      <p class="smallprint">${localPrivacy()}</p>${download}`):
      dialog(`<h2>${t('怎样一起商量','How it works')}</h2><ol class="steps">
      ${simple?`<li>${t('点第一个麦克风就能讲完两边的难处，比如“团队想赶紧发布产品，工程师担心质量和返工”。也可以每人一栏，或用“第一位…第二位…”分开说。','Use the first microphone to describe both sides, for example “We want to launch soon, but engineers worry about quality.” You can also use separate fields or say “Person one… person two…”')}</li>
      <li>${t('看看整理出的目标、顾虑或选项。点一行能改原话。点「看看建议」后，可以再说一句，把条件加进方案。','Check the goals, concerns or options. Tap a line to edit the transcript. After See suggestion, you can add a condition to the proposed next step.')}</li>
      <li>${t('大家口头同意后，点一次同意，Deal? 就会变成 Deal! 如果约定的是下一步，最后的决定仍可另议。','Once everyone agrees, tap the agreement button to turn Deal? into Deal! Agreeing on a next step leaves the final decision open.')}</li>`:
      `<li>${pages?t('选好总人数，轮流在同一台设备上写下各自的想法。','Choose the group size and pass this device around so everyone can share a thought.'):t('各说一句自己的难处。可以分开填，也可以两人共用一台设备。','Share one thought each, separately or together on one device.')}</li>
      <li>${t('我会把想法整理成选项。核对一下，有误就改，没把握的我会再问。','Review the draft options. Correct any mistakes and answer any open questions.')}</li>
      <li>${t('大家确认后，查看方案和依据。有遗漏就再补一句。','See the plan and its reasoning after everyone confirms. Add a detail to try again.')}</li>`}
      </ol>
      <p>${t('语音优先在本机识别。若浏览器提示需要语音包，可自行启用。在线识别需要逐次授权，可能把语音发给服务商。Deal 不保存录音。','Speech uses on-device recognition when available. You can enable a language pack if offered. Online recognition requires permission each time and may send audio to a service. Deal does not keep recordings.')}</p>
      ${simple?`<p>${t('内容敏感时，开口前勾选「临时讨论」。网页只允许本机识别，离开或刷新页面即清空讨论。键盘听写由系统处理，可能联网。','For sensitive topics, choose Temporary before speaking. The page only permits local recognition and clears the discussion when you leave or reload. Keyboard dictation may use an online service.')}</p>`:''}
      <p>${simple?t('建议由本机规则生成，可能漏掉细节。点同意会记录共同决定，不会逐人投票。','Local rules may miss details. Agreement records a shared decision without individual votes.'):t('Deal? 表示还在商量。大家确认后，方案符合所有人填报的条件，问号就会变成感叹号。','Deal? means the discussion is open. When everyone has confirmed and the proposal passes the checks, it becomes Deal!')}</p>
      <p class="smallprint">${pages?localPrivacy()+t('换设备不会同步，清除网站数据会删除记录。',' Discussions do not sync across devices. Clearing site data removes them.'):privacy()+' '+t('内容会保存在本机数据库。使用同一浏览器的人可以看到该浏览器的记录。','Notes stay in the local database. Anyone using the same browser profile can access its saved discussions.')}</p>
      ${download}`)
  }

  function wireStarters(form){
    const input=$('textarea',form)
    all('[data-thought]',form).forEach(btn=>btn.onclick=()=>{
      const choice=btn.dataset.thought
      input.value=topic().includes(input.value)||!input.value.trim()?choice:input.value.trim()+'\n'+choice
      input.dispatchEvent(new Event('input',{bubbles:true}))
      input.focus()
    })
  }

  function home(el,manual){
    const prev=$('form',el)?new FormData($('form',el)):null
    navigation('home')
    el.lang=t('zh-Hans','en')
    el.innerHTML=`<h1>${t('一起想个办法。','Find common ground.')}</h1>
      <p>${pages?t('2 到 6 人共用一台设备，轮流说说各自的难处。','Take turns on one device. Share what’s hard for each of you.'):t('先说一句哪里不方便，想不清楚也没关系。','A few words about what’s hard are enough.')}</p>
      <form class="composer guided-start">
        <textarea name="description" maxlength="1500" aria-label="${t('哪里不方便？','What feels difficult?')}" placeholder="${t('比如，周三我要接孩子，只能周五见。','I can only meet on Friday.')}">${esc(prev?.get('description'))}</textarea>
        ${starter()}
        <div class="flex between">
          <label class="people">${i('people',18)}<select name="people" aria-label="${t('总人数','Group size including you')}">${[2,3,4,5,6].map(n=>`<option value="${n}">${n} ${t('人','people')}</option>`).join('')}</select>${i('chevron',15)}</label>
          <button class="btn">${t('下一步','Continue')} ${i('right')}</button>
        </div>
        ${consent(prev?.has('ai'))}
      </form>
      ${pages?`<small class="local-note">${localPrivacy()}</small>`:''}
      <div class="flex between switch-flow">${button('manual',t('其他方式与示例','Methods and examples'))}${button('lang',t('English','中文'))}</div>`
    const form=$('form',el)
    if(prev)form.elements.people.value=prev.get('people')
    wireStarters(form)
    wireVoice(form,zh)
    $('#lang').onclick=()=>{
      toggleLanguage()
      home(el,manual)
    }
    $('#manual').onclick=()=>{
      const draft=new FormData(form)
      document.body.classList.remove('focus-home')
      manual()
      const inputs=$('.composer').elements
      inputs.description.value=draft.get('description')
      inputs.people.value=draft.get('people')
    }
    form.onsubmit=evt=>{
      evt.preventDefault()
      const note=form.elements.description.value.trim()||topic().at(-1)
      const chinese=zh||/[\u3400-\u9fff]/u.test(note)
      const payload={name:chinese?'成员 1':'Member 1',people:+form.elements.people.value,note,zh:chinese,ai:!!form.elements.ai?.checked}
      busy(evt.submitter,async()=>storeAccess(await api('guided',payload)),t('准备中…','Starting…'))
    }
  }

  // Always offer a way to continue with a tap when we recognize the topic.
  // These are additional ideas, never a prediction of anyone's preferences.
  function ideas(e){
    const options=e.options
    const families=[
      t(['周一','周二','周三','周四','周五','周六','周日'],['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']),
      t(['上午','中午','下午','晚上'],['Morning','Noon','Afternoon','Evening']),
      t(['家里','办公室','咖啡馆','公园','博物馆','图书馆'],['Home','Office','Cafe','Park','Museum','Library']),
      t(['线上','线下'],['Online','In person']),
      t(['工作日','周末'],['Weekday','Weekend'])
    ]
    const group=families.find(f=>options.some(o=>f.includes(o)))
    if(group)return group.filter(o=>!options.includes(o))
    if(!options.length&&/(时间|哪一天|时段|time|day)/i.test(e.guided.question))
      return families[1]
    return []
  }

  function storyForm(e,edit){
    const g=e.guided, editing=edit==='story', together=edit==='together'
    const clarify=!editing&&g.stage==='clarify', add=edit==='feedback'
    const ask=editing?t('修改我的想法','Edit my thought'):add?t('还有哪里不合适？','What isn’t working?'):
      clarify?esc(g.question):t('说说你的难处','What feels difficult?')
    const choices=ideas(e)
    const sharing=pages||together||sharedDevice.partner(e.id)
    const warningText=pages?localPrivacy():sharing?t('共用此浏览器，双方都能查看彼此的回答。','Both of you can see each other’s answers in this browser.'):privacy()
    const join=pages?t('作为'+nextName(e)+'加入','Join as '+nextName(e)):t('作为第二位加入','Join as the second person')
    const action=together?join:editing||add?t('重新整理','Update draft'):t('继续','Continue')
    return `<form class="panel fields" id="story" data-append="${clarify||add}">
      <h1>${ask}</h1>
      ${clarify&&e.options.length?`<p>${t('已想到','So far')} <b>${esc(e.options[0])}</b></p>`:''}
      <div><textarea rows="2" name="note" aria-label="${t('我的想法','My thought')}" maxlength="1500" ${editing||clarify||add?'required':''} placeholder="${add?t('只补充新情况就好，比如周四也可以','Just add what’s changed, e.g. Thursday works too'):t('几个字就行，比如周五更方便','A few words, like Friday works better')}">${editing?esc(e.me.note):''}</textarea>
      ${editing?'':add&&!choices.length?'':starter(choices.length?choices:clarify?topic().slice(0,3):topic())}
      ${consent(!together&&e.me?.ai)}</div>
      <small>${(editing||add)&&g.stage!=='collecting'?warning():warningText}</small>
      <div class="flex between">${edit?button('cancel',t('返回','Back')):clarify?button('edit-model',t('自己提方案','Suggest options')):'<span></span>'}
        <button class="btn">${action} ${i('right')}</button>
      </div>
    </form>`
  }

  function progress(e){
    const collecting=['collecting','clarify'].includes(e.guided.stage)
    const count=e.members.filter(m=>collecting?m.contributed:m.submitted).length
    const done=agreed(e)
    const label=e.result&&!done?t('仍有分歧','Needs discussion'):collecting?t('已发言','shared'):t('已确认','confirmed')
    return `<span class="tag ${done?'':'amber'}">${i(done?'circle':'people',16)} ${count}/${e.people} ${label}</span>`
  }

  function sidebar(e){
    const g=e.guided
    const previous=g.previous
    return `<aside>
      ${details(t('讨论详情','Discussion details'),`
        <p>${e.members.map(m=>esc(m.name)+(m.name===e.me.name?t('（你）',' (you)'):'')).join(' · ')}</p>
        ${e.me.note?`<div class="personal"><strong>${t('我的想法','My thought')}</strong><p>${esc(e.me.note)}</p>${button('edit-story',t('修改','Edit'))}</div>`:''}
        ${previous?`<div><strong>${t('上一轮','Previous round')}</strong><p>${previous.feasible?t('当时可行','Previously feasible'):t('未达成一致','No agreement')} ${esc(previous.plan?.join(' → '))}</p></div>`:''}
        <small>${g.mode==='ai'?t('AI 协助整理','AI assisted draft'):g.mode==='edited'?t('成员提出的方案','Options from members'):t('本地整理','Local draft')} · ${t('仅按大家确认的条件计算。','Only confirmed answers are used.')}</small>
        ${e.me.owner?`<button type="button" class="plain danger" id="delete">${i('bin')} ${t('删除讨论','Delete discussion')}</button>`:''}`)}
    </aside>`
  }

  // Prefer a seat that still needs a note (for example after a refresh
  // between joining and writing). Only create a new seat when necessary.
  function nextTurn(e){
    const collecting=e.guided.stage==='collecting'
    return e.members.findIndex(m=>collecting?!m.contributed:!m.submitted)
  }

  function passDevice(e){
    const collecting=e.guided.stage==='collecting'
    const next=nextTurn(e)
    const name=next<0?nextName(e):esc(e.members[next].name)
    return `<section class="panel fields invite">
      <h1>${t('轮到'+name+'了',name+'’s turn')}</h1>
      <p>${collecting?t('请把设备交给下一位。大家都说完后，再一起看方案。','Pass the device to the next person. You’ll see options once everyone has shared.'):t('请把设备交给下一位核对选择。大家都确认后，结果会自动出现。','Pass the device on for review. The result will appear after everyone confirms.')}</p>
      <button type="button" id="${next<0?'together':'pass'}" class="btn">${i('people')}${collecting?t('开始填写','Share a thought'):t('开始核对','Review my answers')} ${i('right')}</button>
      ${collecting?`<small>${localPrivacy()}</small>`:button('edit-report',t('改我的选择','Change my answers'))}
    </section>`
  }

  function invite(e){
    const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname)
    const two=e.people===2
    const pass=two?`<button type="button" id="together" class="btn ${local?'':'secondary'}">${i('people')} ${t('就在身边，换对方说','Pass this device')}</button>`:''
    return `<section class="panel fields invite">
      <h1>${two?t('轮到对方了','Their turn'):t('邀请其他人','Invite the others')}</h1>
      <p>${t('等大家都说完，再一起看方案。','You’ll see options once everyone has shared.')}</p>
      ${local?pass:''}
      <button class="btn ${two&&local?'secondary':''}" id="copy">${i('link')} ${t('复制邀请链接','Copy invite link')}</button>
      <input id="join-url" hidden readonly aria-label="${t('邀请链接','Invitation link')}" value="${esc(location.origin+'/events/'+e.id)}">
      ${local?'':pass}
      <small>${local?t('链接仅限本机，可在其他浏览器或无痕窗口打开。','Local link. Open in another browser or private window on this device.'):t('拿到链接的人可以加入，直到满员。','Anyone with the link can take an open spot.')}</small></section>`
  }

  function editModel(e){
    return `<form class="panel fields" id="model">
      <h2>${t('换个办法试试','Try a different approach')}</h2>
      <p>${esc(e.guided.question||t('有什么新办法是你愿意试一次的？','What else would you be willing to try?'))}</p>
      <div><div class="label">${t('大家要比较的方案','Ideas to compare')} <small>${t('2 至 6 项','2 to 6')}</small></div>
        <div id="suggested"></div><div id="ideas"></div>${button('add',i('plus')+t('加个办法','Add an idea'))}</div>
      <label>${t('这件事可以轮换吗？','Can this decision repeat?')}
        <select name="frequency">
          <option value="once">${t('只选一次','Choose once')}</option>
          <option value="repeat" ${e.one_time?'':'selected'}>${t('可以，单选不行时再考虑轮换','Allow rotations if no single option works')}</option>
        </select></label>
      <small>${warning()} ${t('方案对成员可见。','Options are visible to members.')}</small>
      <div class="flex between">${button('cancel',t('返回','Back'))}<button class="btn">${t('一起核对新版','Review new draft')} ${i('right')}</button></div>
    </form>`
  }

  function wireOptions(e){
    const read=()=>all('#ideas input').map(input=>input.value)
    function set(items){
      while(items.length<2)items.push('')
      $('#ideas').innerHTML=items.map((item,j)=>`<div class="option">
        <input maxlength="48" name="option" aria-label="${t('方案','Option')} ${j+1}" placeholder="${t('方案','Option')} ${j+1}" required value="${esc(item)}">
        ${items.length>2?`<button type="button" class="plain remove" aria-label="${t('移除方案','Remove option')} ${j+1}">${i('x')}</button>`:''}
      </div>`).join('')
      wireVoice($('#ideas'),zh)
      all('#ideas .remove').forEach((btn,j)=>btn.onclick=()=>set(read().filter((_,n)=>n!==j)))
      $('#add').hidden=items.length===6
      const more=ideas(e).filter(name=>!items.includes(name))
      $('#suggested').innerHTML=more.length&&items.length<6?starter(more):''
      all('#suggested button').forEach(btn=>btn.onclick=()=>{
        const values=read()
        const blank=values.findIndex(v=>!v.trim())
        values[blank<0?values.length:blank]=btn.dataset.thought
        set(values)
        $('#model').dispatchEvent(new Event('input'))
      })
    }
    set([...e.options])
    $('#add').onclick=()=>{set([...read(),'']);all('#ideas input').at(-1).focus()}
  }

  function review(e){
    const draft=e.me.report||e.me.hints
    const floor=draft.floor??50
    const rule=e.one_time?t('只选一次','One decision'):t('可以轮换','Rotation allowed')
    const minimum=floor===50?t('至少「可以」','At least “Works”'):floor+t(' 分',' points')
    return `<form class="panel fields" id="confirm-plan">
      <div class="flex between"><span class="muted">${rule}</span>${button('edit-model',i('edit',16)+t('改方案','Edit options'))}</div>
      <h1 id="ask" aria-live="polite"></h1>
      <div class="answers">${e.options.map((opt,j)=>`<fieldset class="reply" hidden>
        <legend>${esc(opt)}</legend>
        <div>${responses().map(([n,word])=>`<label><input required type="radio" name="choice-${j}" value="${n}" ${draft.values[j]===n?'checked':''}><span>${word}</span></label>`).join('')}</div>
        <small>${t('“勉强”表示偶尔可以。“绝对不行”一次也不行。','“If needed” can work occasionally. “Never” rules it out entirely.')}</small>
      </fieldset>`).join('')}
      ${button('all-ok','')}<div id="answers-so-far"></div></div>
      <div class="rule-note">${details(t('我的底线','My minimum')+' · '+(e.one_time?'':t('平均','Average '))+minimum,`
        <p>${t('喜欢计 90 分，可以计 50 分，勉强计 10 分。默认底线是 50 分。绝对不行的方案每一轮都排除。','Prefer scores 90, Works 50 and If needed 10. The default minimum is 50. Never excludes an option in every round.')}</p>
        <p>${t('优先照顾离底线最近的人。只有列出的方案和确认的条件参与计算。','We maximize the smallest margin over each person’s minimum. Only listed options and confirmed answers count.')}</p>
        <label class="minimum">${t('最低要求','Minimum')}<input type="number" min="0" max="100" required name="floor" value="${floor}"></label>`)}</div>
      <button class="btn" id="confirm" hidden>${i('check')} ${t('确认','Confirm')}</button>
      ${button('clarify',t('有遗漏，补充一句','Add a missing detail'))}
    </form>`
  }

  function wireReview(e,form){
    const rows=all('.reply',form)
    const value=row=>$('input:checked',row)?.value
    function show(index,move=false){
      const unknown=rows.filter(r=>!value(r))
      const active=rows[index]||unknown[0]
      const count=unknown.length
      rows.forEach(row=>row.hidden=row!==active)
      $('#confirm').hidden=!!active
      const remaining=unknown.map(row=>$('legend',row).textContent).join(t('、',', '))
      $('#all-ok').hidden=count<2||value(active)!=null||remaining.length>46
      $('#all-ok').textContent=t(remaining+'都可以','All work for me ('+remaining+')')
      $('#ask').textContent=active?t('这个办法你能接受吗？','Would this work for you?'):t('这样理解对吗？','Does this look right?')
      if(!active&&e.me.hints.mode==='revised')$('#ask').textContent=t('之前的选择还合适吗？','Do these choices still work?')
      const answers=$('#answers-so-far')
      answers.innerHTML=rows.map((row,j)=>{
        const n=value(row)
        if(!n||row===active)return ''
        const label=responses().find(([score])=>score===+n)[1]
        return `<button type="button" class="answer-line" data-index="${j}"><span>${esc(e.options[j])}</span><b class="${n==='-1'?'danger':''}">${label}</b>${i('edit',15)}</button>`
      }).join('')
      all('button',answers).forEach(b=>b.onclick=()=>show(+b.dataset.index,true))
      if(move){
        const target=active?$('input:checked',active)||$('input',active):$('#confirm')
        target.focus({preventScroll:true})
      }
    }
    rows.forEach(row=>row.addEventListener('click',ev=>{
      if(ev.target.type==='radio'&&ev.target.checked)show(null,true)
    }))
    $('#all-ok').onclick=()=>{
      rows.filter(r=>!value(r)).forEach(r=>$('input[value="50"]',r).checked=true)
      form.dispatchEvent(new Event('input'))
      show(null,true)
    }
    const floor=form.elements.floor
    floor.oninvalid=()=>floor.closest('details').open=true
    floor.oninput=()=>{
      const label=t('我的底线','My minimum')+' · '+(e.one_time?'':t('平均','Average '))+floor.value+t(' 分',' points')
      $('.rule-note summary').firstChild.textContent=label
    }
    show()
  }

  function body(e,edit){
    const g=e.guided
    if(!e.me&&e.joined>=e.people)return `<div class="panel"><h1>${t('成员已到齐','All places taken')}</h1><p>${t('如果已加入，请用之前的浏览器打开。','If you have joined, return in your original browser.')}</p></div>`
    if(['story','together','feedback'].includes(edit)||!e.me?.note)return storyForm(e,edit)
    if(edit==='model')return editModel(e)
    if(g.stage==='collecting'&&pages)return passDevice(e)
    if(g.stage==='collecting')return e.joined<e.people?invite(e):`<section class="panel fields">
      <h1>${t('等大家说完','Waiting for the others')}</h1>
      <p>${t('收到所有人的想法后，方案会自动出现。','Options will appear when everyone has shared.')}</p></section>`
    if(g.stage==='clarify')return storyForm(e,'')
    if(e.result){
      const r=e.result.rotation_preview,idea=e.result.next_option
      return `${guidedResult(e,{esc,details,result,responses})}
        ${r?`<form class="panel fields tint" id="rotation">
          <h3>${t('如果这件事可以轮换','If this decision can repeat')}</h3>
          <p><strong>${esc(r.plan.join(' → '))}</strong></p>
          <p>${t(`按刚才的条件，每 ${r.period} 轮都能让大家平均达标。改成轮换需要所有人重新确认。`,`With the same answers, everyone meets their minimum over ${r.period} rounds. All participants must confirm the change.`)}</p>
          <button class="btn">${t('发起轮换确认','Ask everyone to review')}</button></form>`:''}
        ${idea?`<form class="panel fields tint" id="next-idea">
          <h3>${t('要不要试试这个办法？','One more idea to try')}</h3>
          <p>${esc(idea)}</p>
          <button class="btn">${t('加入方案，大家再确认','Add it for everyone to review')}</button></form>`:''}
        <div class="flex between refine">${button('another-thought',i('plus',16)+t('补充一句','Add a detail'))}
          ${button('edit-model',i('edit',16)+t('换个方案','Revise options'))}</div>`
    }
    if(e.me.report&&edit!=='report'){
      if(pages)return passDevice(e)
      const pass=sharedDevice.partner(e.id)
      return `<div class="panel fields">
        <h1>${pass?t('该对方确认了','Their turn to confirm'):t('已确认','You’ve confirmed')}</h1>
        ${pass?`<button type="button" class="btn" id="pass">${t('切换到对方','Switch to the other person')} ${i('right')}</button>`:
          `<p>${t('等大家都确认后，方案会自动出现。','The plan will appear once everyone has confirmed.')}</p>`}
        ${button('edit-report',t('改我的选择','Change my answers'))}
      </div>`
    }
    return review(e)
  }

  function read(form,e){
    const data=new FormData(form)
    if(form.id==='story'){
      const input=data.get('note').trim()||(e.me?.note&&form.elements.note.required?'':topic().at(-1))
      if(!input)return toast(t('说几个字，或点一下提示。','Share a few words or tap a suggestion.'))
      const note=form.dataset.append==='true'?e.me.note+'\n'+input:input
      if([...note].length>1500)return toast(t('请先精简一下之前的想法。','Shorten your earlier note first.'))
      return {action:'story',note,ai:data.has('ai')}
    }
    if(form.id==='next-idea')return {action:'model',options:[...e.options,e.result.next_option],one_time:e.one_time}
    if(form.id==='rotation')return {action:'model',options:e.options,one_time:false}
    if(form.id==='model'){
      const options=data.getAll('option').map(s=>s.trim())
      if(options.includes('')||new Set(options.map(s=>s.toLowerCase())).size!==options.length)
        return toast(t('每项都要填写，名称不能重复。','Give every option a distinct name.'))
      return {action:'model',options,one_time:data.get('frequency')==='once'}
    }
    if($('#confirm',form).hidden)return
    return {action:'confirm',values:e.options.map((_,j)=>+data.get('choice-'+j)),floor:+data.get('floor')}
  }

  // Two invitees can submit at the same moment. Retry a first note only
  // while its author's seat is still empty. Never replay a stale confirmation.
  async function submit(e,change){
    let current=e
    for(let attempt=0;;attempt++){
      try{
        return await eventApi(e.id,'/guide',{...change,revision:current.guided.revision})
      }catch(err){
        if(err.status!==409||attempt>=e.people||change.action!=='story'||e.me.note)throw err
        current=await eventApi(e.id)
        if(current.me.note||current.guided.stage!=='collecting')throw err
      }
    }
  }

  function event(e,edit=''){
    clearTimeout(poll)
    const g=e.guided
    zh=g.zh
    navigation('discussion',e,edit)
    const together=edit==='together'
    const shared=(pages||sharedDevice.partner(e.id))&&e.me
    const switching=shared&&!edit&&(!pages||e.joined>1)
    const speaker=pages&&together?nextName(e):esc(e.me?.name)
    main.innerHTML=`<section id="guided" lang="${t('zh-Hans','en')}">
      <div class="topline flex between">
        ${shared?`<span class="speaker">${speaker} ${switching?button('switch',t('换人','Switch')):''}</span>`:back('/?lang='+t('zh','en'),t('首页','Home'))}
        <div id="progress">${together&&!pages?t('第二位','Second person'):e.me?progress(e):''}</div>
      </div>
      <div id="stale" role="status" hidden></div>
      <div class="discussion">${body(e,edit)}</div>
      ${e.me&&!edit?sidebar(e):''}
    </section>`
    const panel=$('#guided')
    const on=(id,fn)=>{const btn=$('#'+id);if(btn)btn.onclick=fn}
    const switchTo=mode=>{if(!sending){event(e,mode);scrollTo(0,0)}}
    on('edit-story',()=>switchTo('story'))
    on('another-thought',()=>switchTo('feedback'))
    on('clarify',()=>switchTo('feedback'))
    on('together',()=>switchTo('together'))
    function flip(){
      if(sending)return
      sharedDevice.flip(e.id)
      location.reload()
    }
    async function changeMember(index){
      if(sending)return
      sending=true
      try{
        selectMember(e.id,index)
        event(await eventApi(e.id))
        scrollTo(0,0)
      }catch(err){failed(err)}
      finally{sending=false}
    }
    on('pass',pages?()=>changeMember(nextTurn(e)):flip)
    on('switch',pages?()=>{
      if(sending)return
      const active=currentMember(e.id)
      const collecting=['collecting','clarify'].includes(g.stage)
      const modal=dialog(`<h2>${t('切换成员','Switch member')}</h2>
        <p>${localPrivacy()}</p>
        ${e.members.map((m,j)=>{
          const state=collecting?(m.contributed?t('已发言','Shared'):t('待发言','Not shared')):(m.submitted?t('已确认','Confirmed'):t('待确认','To review'))
          return `<button type="button" class="answer-line" data-member="${j}" aria-current="${j===active}">
            <span>${esc(m.name)}${j===active?t('（当前）',' (current)'):''}</span>
            <small>${state}</small>${i(j===active?'check':'right',16)}</button>`
        }).join('')}`)
      all('[data-member]',modal).forEach(btn=>btn.onclick=()=>{
        modal.close()
        if(+btn.dataset.member!==active)changeMember(+btn.dataset.member)
      })
    }:flip)
    on('edit-report',()=>switchTo('report'))
    on('edit-model',()=>switchTo('model'))
    on('cancel',()=>switchTo(''))
    on('copy',async()=>{
      const url=$('#join-url')
      try{await navigator.clipboard.writeText(url.value);toast(t('已复制邀请链接','Invitation link copied.'))}
      catch{url.hidden=false;url.select();toast(t('请复制选中的链接','Copy the selected link.'))}
    })
    on('delete',()=>{
      const box=dialog(`<h2>${t('删除这场讨论？','Delete this discussion?')}</h2>
        <p>${t('所有人的陈述、选择和结果都会被永久删除。','This permanently removes all notes, answers and results for everyone.')}</p>
        <button class="btn red" id="erase">${t('确认删除','Delete discussion')}</button>`)
      $('#erase').onclick=()=>busy($('#erase'),async()=>{
        await eventApi(e.id,'',null,'DELETE')
        if(!pages){
          localStorage.removeItem(key+e.id)
          sharedDevice.clear(e.id)
        }
        location.href=href('/')
      })
    })
    if($('#model'))wireOptions(e)
    if($('#story')){
      wireStarters($('#story'))
      wireVoice($('#story'),zh)
    }
    if($('#confirm-plan'))wireReview(e,$('#confirm-plan'))
    const form=$('form',panel)
    let dirty=false,sending=false
    function stale(){
      clearTimeout(poll)
      const banner=$('#stale')
      banner.hidden=false
      banner.innerHTML=`${t('有人刚更新了内容，请先核对新版。','The draft has changed. Review the latest version.')} ${button('refresh',t('查看新版','Refresh'))}`
      $('#refresh').onclick=()=>busy($('#refresh'),async()=>{
        const next=await eventApi(e.id)
        if(form?.id==='confirm-plan'&&next.guided.stage==='review'&&!next.me.report&&next.me.note===e.me.note){
          // An open ballot can follow reordered options but must never be
          // sent against a different draft without another explicit review.
          const data=new FormData(form)
          const answers=new Map(e.options.map((label,j)=>[label,data.get('choice-'+j)]))
          const hints=next.me.hints
          next.options.forEach((label,j)=>{
            const value=answers.get(label)
            if(value!=null)hints.values[j]=Number(value)
          })
          if(form.elements.floor.validity.valid)hints.floor=Number(data.get('floor'))
          hints.mode='revised'
          event(next)
        }else if(form?.id==='story'&&next.me.note===e.me.note&&!together){
          const words=form.elements.note.value
          const mode=edit|| (next.guided.stage==='clarify'?'':'feedback')
          event(next,mode)
          $('#story textarea').value=words
          $('#story textarea').dispatchEvent(new Event('input',{bubbles:true}))
        }else event(next)
      },t('加载中…','Loading…'))
      banner.scrollIntoView({block:'center'})
    }
    if(form){
      form.oninput=()=>dirty=true
      form.onclick=ev=>{if(ev.target.closest('.remove'))dirty=true}
      form.onsubmit=ev=>{
        ev.preventDefault()
        sending=true
        busy(ev.submitter,async()=>{
          try {
            const change=read(form,e)
            if(!change)return
            if(!e.me||together&&(pages?e.me.note:e.me.owner)){
              const joined=await eventApi(e.id,'/join',{name:''})
              if(!pages){
                if(together)sharedDevice.join(e.id,joined.token)
                else localStorage.setItem(key+e.id,joined.token)
              }
              e=await eventApi(e.id)
            }
            const updated=await submit(e,change)
            event(updated)
            scrollTo(0,0)
          }catch(err){
            if(err.status===409&&e.me)stale()
            else throw err
          }finally{sending=false}
        },t('整理中…','Working…'))
      }
    }
    if(pages||!e.me||together)return
    async function refresh(){
      if(!panel.isConnected)return
      try{
        const next=await eventApi(e.id)
        if(!panel.isConnected)return
        if(!sending){
          const changed=e.guided.revision!==next.guided.revision||!!e.result!==!!next.result||JSON.stringify(e.me.report)!==JSON.stringify(next.me.report)
          if(changed){
            if(dirty&&!e.me.note&&!next.me.note)e=next
            else if(dirty)return stale()
            else return event(next)
          }
          $('#progress').innerHTML=progress(next)
          if(next.joined===e.people&&$('#join-url'))return event(next)
        }
      }catch(err){if([401,404].includes(err.status))return failed(err)}
      if(panel.isConnected)poll=setTimeout(refresh,3000)
    }
    poll=setTimeout(refresh,3000)
  }

  return {home,event,navigation,t,toggleLanguage}
}
