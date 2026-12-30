import {icon} from './icons.js'
import {acceptable} from './accept.js'
import {durations,reference,medianDecision} from './median.js'

// A rule's theorem and a checked instance answer different questions.
// Only cite fixed sources. Never use a URL from a saved discussion.
export const sources={
  chores:['Aziz et al. · Fair allocation of combinations of indivisible goods and chores · Theorem 8','https://cgi.cse.unsw.edu.au/~haziz/fair_mixed_journal.pdf#page=10'],
  median:['Moulin (1980) · On strategy-proofness and single peakedness','https://doi.org/10.1007/BF00128122']
}

export function scopeOf(plan,t){
  if(plan.certificate)return plan.certificate
  const conditional=(headline,why,source)=>({status:'conditional',headline,why,source})
  switch(plan.tool){
    case 'chores':return conditional(t('选完就能核对分工是否公平、高效','Mark burdens to check fairness and efficiency'),
      t('两人负担可相加时，定理保证存在这样的分法。网页将逐一检查 8 种分法。EF1 指在比较时，最多扣掉自己最累的一件，就不会觉得自己的活更重。','With additive costs such a split exists. We check all eight assignments. EF1 means that ignoring at most your heaviest chore removes any envy.'),'chores')
    case 'median':return conditional(t('单峰偏好下，单独改报无利可图','Strategy-proof for single-peaked preferences'),
      t('90 分钟是事前约定的参照值。它和对方的选择限定了你能改变结果的范围。','The preset 90 minutes and the other person’s choice bound the outcomes you can induce.'),'median')
    case 'draw':return conditional(t('同等机会先做，做满两次各一次','Equal chances to start, one turn each over two turns'),
      t('用一个均匀随机位选第一位，下次由另一位做。机会相同不代表两次的工作量相同。','A uniform random bit picks the first person. The second turn goes to the other person. Effort may differ.'))
    case 'split':return conditional(t('按分平摊，付款差距最小','Smallest payment gap in whole cents'),
      t('均分后把剩余的分币每人最多补一分。不能整除时，差距至少一分。','Give at most one extra cent to each payer. When the bill is indivisible, a gap of at least one cent is unavoidable.'))
    case 'time':return conditional(t('只从两人都勾选的晚上中选','Only jointly marked evenings qualify'),
      t('按日期从早到晚找第一个交集。三晚都不重叠，只能说明这三晚没找到。','Check dates in order. No overlap only rules out a match among these three reported evenings.'))
    default:return {status:'guide',headline:t('沟通建议，未核验公平性','Discussion idea. Fairness unverified.'),
      why:t('选中情境只说明讨论的主题。建议没有经过双方偏好、效率或激励检验。','Choosing a situation gives context only. The proposal has no verified preference, efficiency or incentive guarantee.')}
  }
}

function divide(result,t,tasks){
  const {bundles,comparisons,ef,ef1,efPossible,efficient,partitions}=result
  if(!ef1||!efficient||partitions!==8||ef!==efPossible)throw new Error('Allocation check failed')
  const [a,b]=bundles.map(bundle=>bundle.map(n=>tasks[n]).join(t('、',', ')))
  const lines=comparisons.map(({own,other,remove,after},index)=>{
    const who=t(index?'对方':'我',index?'Them':'Me')
    const check=own<=other?t('不用扣掉任何一项就满足无嫉妒','no envy without removing a task'):
      t(`比较时扣掉${tasks[remove]}后，${after} ≤ ${other}`,`ignoring ${tasks[remove]} gives ${after} ≤ ${other}`)
    return t(`${who}的估计 · 自己做 ${own} 份，另一人做 ${other} 份。${check}。`,
      `${who} · own ${own}, other ${other}. ${check}.`)
  })
  return {
    plan:t(`我负责${a}，对方负责${b}。`,`I’ll take ${a}. The other person takes ${b}.`),
    say:t(`这次我来做${a}，你来做${b}，试试看？`,`Could I take ${a} and you take ${b} this time?`),
    property:(ef?t('双方按自己的判断都不想交换整份家务。','Neither person prefers swapping bundles.'):
      t('8 种分法里没有完全无嫉妒的分法。比较时各自最多扣掉最费力的一项，就不会觉得自己更累（EF1）。实际仍要做完三项。','None of the eight splits is envy-free. Each can remove envy by ignoring at most their own heaviest chore (EF1). All tasks still get done.'))+
      t('没有别的分法能让一人更轻松又不加重另一人的负担。',' No other allocation lightens one person’s load without raising the other’s.'),
    limit:t('只按这次填报的负担相加，假定两人责任相同，三项都能做。不保证用时相同或补偿以往付出。有人可能从虚报中获利。','Equal responsibility, additive reported costs, all chores feasible. Time and past work may differ. A misreport can help.'),
    certificate:{status:'checked',headline:ef?t('无嫉妒（EF）且帕累托有效','Envy-free and Pareto efficient'):t('满足 EF1，帕累托有效，仍有嫉妒','EF1 and Pareto efficient. Some envy remains.'),
      source:'chores',why:t('定理 8 保证这样的分法存在。这里穷举 8 种分法，筛出满足 EF1 且帕累托有效的，再依次减少嫉妒人数和总负担。平局按轮选结果再按固定顺序决定。举个虚报获利的例子，两人都报每件 1 份时，第一位分两件。若第一位把拖地和倒垃圾报成 2 份，就只分到洗碗。','Theorem 8 guarantees existence. We enumerate all eight allocations, keep EF1 and Pareto efficient ones, then minimize envy count and total burden. Round robin and fixed order break remaining ties. For example, with all unit costs the first person gets two tasks. Reporting double costs for mopping and trash leaves them with only dishes.')},
    lines
  }
}

function outing(peaks,t){
  const {minutes,sorted,ranges,efficient,truthful,profiles,deviations}=medianDecision(...peaks)
  if(!efficient||!truthful)throw new Error('Median check failed')
  return {
    plan:t(`这次一起逛 ${minutes} 分钟。`,`Spend ${minutes} minutes together.`),
    say:t(`按咱们选的时长和约好的参照值，逛 ${minutes} 分钟怎么样？`,`Using our two choices and the fixed reference, how about ${minutes} minutes?`),
    property:t('单峰偏好下，说真话是弱占优策略。对方报什么都不影响这一点。如果都如实报，结果在两人的理想时长之间，有帕累托效率。','Under single-peaked preferences truthful reporting is weakly dominant. With truthful reports the result lies between the peaks and is Pareto efficient.'),
    limit:t('只在这五个时长中选择，提前固定 90 分钟。每人有唯一理想时长，同一侧越远越不喜欢。若还要赶车或有两个高峰，保证可能失效。','Only these five lengths count. Fix 90 minutes before reporting. Each person has one peak and dislikes moving farther away on either side. Deadlines or multiple peaks can invalidate the model.'),
    lines:[t(`排序为 ${sorted.join('、')} 分钟，取中间的 ${minutes} 分钟。`,`Sorting gives ${sorted.join(', ')} minutes. The middle is ${minutes}.`),
      t(`对方不变时，我能选出的结果范围是 ${ranges[0].join('–')} 分钟。反过来是 ${ranges[1].join('–')} 分钟。`,
      `With the other report fixed, I can induce ${ranges[0].join('–')} minutes. Their range is ${ranges[1].join('–')} minutes.`)],
    certificate:{status:'checked',source:'median',headline:t('单峰条件下，个人改报无利可图','No individual gain from a misreport under single-peakedness'),
      why:t(`广义中位数机制。对方的选择和参照值限定了可改变的范围。如实报时，要么得到理想值，要么得到同侧最近的端点。核对了 ${profiles} 组选择和 ${deviations} 次单方改报。无法从选项判断偏好是否真的单峰。`,
      `Generalized median rule. The other peak and reference bound the attainable interval. Truth gives your peak or the nearest endpoint on the same side. Checked ${profiles} pairs and ${deviations} unilateral changes. Single-peakedness itself is assumed.`)}
  }
}

function common(reports,plans,t){
  const {mask,chosen,truthful,profiles,deviations}=acceptable(...reports)
  if(!truthful)throw new Error('Acceptance check failed')
  const both=mask===3,none=!mask
  const which=chosen===0?'A':'B'
  const certificate={
    status:none?'conflict':'checked',
    headline:none?t('两种办法都缺少共同支持','Neither option has joint support'):
      both?t('两种都能接受，按事先顺序取 A','Both qualify. A wins by fixed order.'):
      t(`只有 ${which} 是双方都接受的`,`Only ${which} is jointly acceptable`),
    why:t(`只分能接受（1）和其余结果（含不选，0）时，单独改报没有好处。有交集就已得 1，没有交集也不能改变对方能接受的范围。已检查 ${profiles} 组表态和 ${deviations} 种单方改报。若更喜欢 B，隐瞒能接受 A 可能获利。`,
      `For binary preferences (acceptable 1, otherwise 0 including no outcome), unilateral misreports cannot help. A match already gives 1. Without a match, the other person’s set stays fixed. Checked ${profiles} profiles and ${deviations} deviations. Someone who prefers B could gain by hiding support for A.`)
  }
  if(none)return {
    plan:t('这两个办法暂时都放下。','Set both options aside for now.'),
    say:t('现在这两个办法都没谈拢，要不要各说一个最想改的地方？','Neither idea works for both of us. What would each of us change?'),
    property:t('两组选择没有交集。不会用多数或总分覆盖拒绝。','The reported sets do not intersect. There is no override of a rejection.'),
    limit:t('只排除了这两种办法，其他方案仍可能可行。','Only these two ideas are ruled out. Others may still work.'),
    certificate,blocked:true
  }
  return {...plans[chosen],certificate,
    property:t(`双方都勾选了 ${which}。只从交集中选择，尊重双方的否决。 `,`Both accepted ${which}. The intersection respects both vetoes. `)+plans[chosen].property,
    limit:t('只验证两人是否接受，不能推断强烈偏好或分配公平。','Acceptance alone does not establish preference intensity or distributive fairness. ')+plans[chosen].limit}
}

// Neither row is prefilled. A blank row is different from a veto.
// Only the chosen plan, conditions and general proof are safe to persist.
export function checkTogether(root,kind,plans,t,esc,api,report){
  const chores=kind==='chores',median=kind==='median'
  const options=chores?t(['洗碗','拖地','倒垃圾','一样累'],['Dishes','Mop','Trash','Equal']):
    median?durations:t(['都不行','只选 A','只选 B','都可以'],['Neither','A only','B only','Both'])
  const order=chores||median?options.map((_,i)=>i):[1,2,3,0]
  const title=chores?t('分三件家务，核对公平性','Divide three chores and check fairness'):
    median?t('选理想时长，看看结果','Choose ideal durations'):t('核对两个人都接受哪种','Check which ideas work for both')
  const help=chores?t('各自点出更费力的活，可多选。每件算两份，没选的算一份。','Mark the harder chores for each person. Each counts twice as much as an unmarked chore.'):
    median?t(`各选最喜欢的分钟数。先约好参照值为 ${reference} 分钟。同一侧越偏离理想值越不喜欢时适用。`,
      `Pick ideal minutes. Fix ${reference} minutes as the reference first. Only use this when moving farther from your ideal on each side is worse.`):
      t('各选能接受的办法。两个都匹配时先选 A。','Mark acceptable options. A has priority if both match.')
  const names=t(['我','对方'],['Me','Them'])
  const list=chores||median?'':plans.map((p,n)=>`<div class="given-option"><b>${n?'B':'A'}</b>${esc(p.plan)}</div>`).join('')
  root.innerHTML=`<details class="check-tool" data-kind="${kind}" ${chores||median?'open':''}>
    <summary>${title}${icon('chevron',16)}</summary>${list}
    <div class="check-instructions">${help}</div>
    ${names.map((name,n)=>`<div class="choice-row" role="group" aria-label="${name}"><b>${name}</b>
      ${order.map(j=>`<button type="button" data-row="${n}" data-value="${j}" aria-pressed="false">${options[j]}</button>`).join('')}
    </div>`).join('')}
    <div class="check-feedback" role="status"></div>
    <button type="button" class="textlink" id="clear-check" hidden>${t('清除选择','Clear choices')}</button>
  </details>`
  let revision=0
  const rows=[null,null]
  const feedback=root.querySelector('.check-feedback')
  function display(){
    root.querySelector('#clear-check').hidden=rows.every(x=>x===null)
    for(const btn of root.querySelectorAll('[data-row]')){
      const row=rows[Number(btn.dataset.row)],value=Number(btn.dataset.value)
      const active=chores&&value<3?!!(row&(1<<value)):row===(chores?0:value)
      btn.setAttribute('aria-pressed',String(active))
    }
  }
  root.querySelector('#clear-check').onclick=()=>{
    revision++
    rows.fill(null)
    display()
    feedback.textContent=''
    report(null)
  }
  for(const button of root.querySelectorAll('[data-row]'))button.onclick=async()=>{
    const generation=++revision
    const n=Number(button.dataset.row),value=Number(button.dataset.value)
    rows[n]=chores?(value===3?0:((rows[n]||0)^(1<<value))||null):value
    display()
    feedback.textContent=''
    if(rows.includes(null)){
      if(rows.every(x=>x===null))return report(null)
      feedback.textContent=t('还差一行，空白不算同意。','One row left. Blank does not mean yes.')
      return report(null,true)
    }
    try{
      let answer
      if(chores){
        report(null,true)
        const burdens=rows.map(mask=>[0,1,2].map(j=>mask&(1<<j)?2:1))
        const data=await api('fair-chores',{burdens})
        if(!root.isConnected||revision!==generation)return
        answer=divide(data,t,options)
      }else answer=median?outing(rows.map(j=>durations[j]),t):common(rows,plans,t)
      report(answer)
    }catch{
      if(!root.isConnected||revision!==generation)return
      feedback.textContent=t('本次核对失败，请重新选择。','Could not verify. Try again.')
      report(null,true)
    }
  }
}
