import {href} from './route.js'

// A verified longer cycle supersedes a failed short search for this revision.
export function verified(result){
  if(result?.extended)return result.extended.feasible===true
  return !!result?.checks?.length&&result.feasible!==false&&result.checks.every(c=>c.passed===true)
}
export const agreed=e=>!!e?.id&&(e.quick?!!e.quick.decision:e.submitted===e.people&&verified(e.result))

// Matching cubic segments let the hook uncurl above a stationary dot.
const question='M2 7 C2 3.4 5 1 9.5 1 C14 1 16.7 3.5 16.7 7 C16.7 10.4 14.7 12.2 12 14 C10.1 15.3 9.6 16.4 9.6 19 L7.5 19 C7.4 15.8 8 14 9.7 12 C11.3 10 12 8.9 12 6.5 C12 4.1 10.8 2.7 8.9 2.7 C7.3 2.7 6 3.3 5.9 4.5 C9 8.3 2 11.2 2 7 Z'
const exclamation='M5.7 4 C5.7 2 6.8 1 8.6 1 C10.4 1 11.5 2 11.5 4 C11.5 6 11.1 8.7 10.7 11.6 C10.3 14.1 9.9 16.4 9.6 19 L7.5 19 C7.3 16.8 7 14.6 6.8 13 C6.6 11.3 6.4 10.1 6.2 8.7 C6 7.6 5.9 6.9 5.8 6 C5.8 5.7 5.7 5.2 5.7 4.8 C5.7 4.6 5.7 4.3 5.7 4 Z'
const number=/\d+(?:\.\d+)?/g
const start=question.match(number).map(Number),end=exclamation.match(number).map(Number)
const logo=document.querySelector('.logo')
const mark=logo.querySelector('.punctuation path')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let frame
function punctuation(done){
  const state=done?'agreed':'open'
  if(logo.dataset.state===state)return
  const animate=done&&logo.dataset.state==='open'&&!reduced.matches
  logo.dataset.state=state
  logo.querySelector('.symbol').textContent=done?'!':'?'
  cancelAnimationFrame(frame)
  if(!animate){
    mark.setAttribute('d',done?exclamation:question)
    return
  }
  const began=performance.now()
  function draw(now){
    const fraction=reduced.matches?1:Math.min(1,Math.max(0,(now-began)/1350))
    const ease=fraction*fraction*(3-2*fraction)
    let n=0
    mark.setAttribute('d',question.replace(number,()=>{
      const j=n++
      return start[j]+(end[j]-start[j])*ease
    }))
    if(fraction<1)frame=requestAnimationFrame(draw)
  }
  frame=requestAnimationFrame(draw)
}

export function renderHeader(view,t,icon,event,editing){
  const lang=t('zh','en')
  document.documentElement.lang=t('zh-Hans','en')
  document.body.classList.toggle('focus-home',view==='home')
  const done=view==='discussion'&&!editing&&agreed(event)
  const labels={
    home:t('首页','Home'),events:t('我的讨论','My events'),methods:t('方法库','Methods'),
    manual:t('其他方式与示例','Methods and examples'),example:t('示例','Example'),
    create:t('新讨论','New discussion'),error:t('无法打开','Page unavailable'),
    discussion:editing?t('修改讨论','Edit discussion'):done&&event.quick?t('已达成一致','Agreed'):
      done?t('方案已达标','Proposal verified'):
      event?.result?t('仍有分歧','Needs discussion'):t('讨论中','Discussion in progress')
  }
  const active=({discussion:'events',example:'methods',manual:'home',create:'home'})[view]||view
  const root=href('/?lang='+lang)
  const nav=document.querySelector('nav')
  nav.setAttribute('aria-label',t('主导航','Main navigation'))
  for(const link of nav.querySelectorAll('a')){
    const page=link.dataset.page
    link.href=page==='home'?root:href('/'+page+'?lang='+lang)
    link.textContent=labels[page]
    if(page===active)link.setAttribute('aria-current','page')
    else link.removeAttribute('aria-current')
  }
  const create=document.querySelector('#new'),help=document.querySelector('#help')
  create.href=root
  create.innerHTML=icon('plus',18)+labels.create
  help.innerHTML=icon('help',17)+t('怎样使用','How it works')
  help.setAttribute('aria-label',t('怎样使用','How it works'))
  const brand=done?'Deal!':'Deal?'
  document.title=brand+' · '+labels[view]
  logo.href=root
  logo.setAttribute('aria-label',brand+' · '+t('返回首页','Back to home'))
  logo.title=done&&event.quick?t('大家都同意了','The group agreed'):
    done?t('已找到符合大家条件的方案','The proposal meets the group’s requirements'):
    t('还在商量','Still discussing')
  punctuation(done)
}
