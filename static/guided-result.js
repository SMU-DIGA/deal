import {answerView} from './answer.js'
import {solverAnswer,fraction} from './solver-answer.js'

export function guidedResult(e,{esc,details,result,responses}) {
  const t=(zh,en)=>e.guided.zh?zh:en
  const r=e.result,x=r.extended,report=e.me?.report
  const answer=solverAnswer(e,t)
  if(!answer)return result(e,true)
  const raw=result({...e,id:null},true)
  const view=answerView(answer,t,esc)
  const panel=proof=>`<section class="panel result">
    ${view.heading}<h2 class="outcome">${esc(answer.plan)}</h2>
    ${view.body}
    ${details(t('为什么？依据与限制','Why this result?'),proof+
      `<p>${t('只按已确认的选项和条件计算。分数须可比，规则不保证如实打分最有利。','Only confirmed options and conditions count. Scores must be comparable. Honest reporting may not always be optimal.')}</p>`+
      details(t('原始核验与规则对比（英文）','Solver checks and rule comparisons'),`<div lang="en">${raw}</div>`))}
  </section>`

  const {single,period,used,bound,schedule}=answer
  if(!used)return panel(`<p>${t('每个可选项都至少有一票“绝对不行”。','Each listed option has at least one “Never”.')}</p>`)
  const ok=(x||r).feasible
  const choice=single&&responses?.().find(([n])=>n===used[0].v)?.[1]
  let proof=ok?'':`<p>${t('最接近的安排，仅供讨论','Closest plan for discussion')} · ${esc(schedule)}</p>`
  if(choice)proof+=`<p class="personal">${t(`你选了“${esc(choice)}”。`,`You chose “${esc(choice)}”.`)}</p>`
  if(Number.isInteger(report?.floor)&&used.every(o=>Number.isInteger(o.v)&&o.v>=0)){
    const total=used.reduce((s,o)=>s+o.n*BigInt(o.v),0n)
    const score=single?total:`(${used.map(o=>o.n+' × '+o.v).join(' + ')}) ÷ ${period} = ${fraction(total,period)}`
    proof+=`<p class="personal">${t('你的得分','Your score')} ${score} · ${t('最低要求','Minimum')} ${report.floor}</p>`
  }
  const scope=e.one_time||ok&&single
    ?t('排除否决项后，逐一比较剩下的方案。单选可行时优先单选。','The solver compared all options without vetoes. A feasible single choice takes priority.')
    :t('排除否决项后，单选都不行。系统逐一检查了 1 至 7 轮的所有组合。每轮权重相同，顺序不限，单轮可能低于要求。','After vetoes, no single choice worked. The solver checked every combination over one to seven equally weighted rounds. Order is flexible. One round may fall below a minimum.')
  const rule=t('个人得分减去最低要求就是余量，轮换时用平均分。比较各方案中最小的余量，选这个值最大的方案。','A margin is a score minus a personal minimum. Rotations use average scores. The rule maximizes the smallest margin.')
  const evidence=x
    ?t(`系统找到一组总和为 1 的非负权重。按此给每人加权，所有可选项的平均余量都不超过 ${bound} 分，任何轮换也一样。最小余量不超过加权平均值，这个安排恰好达到上限，周期未必最短。`,
       `Nonnegative weights on people sum to one and bound each option’s weighted margin by ${bound}. This also bounds every rotation and its smallest margin. The plan reaches the bound. Its cycle may not be the shortest.`)
    :t(`在已检查的安排中，最高的最小余量是 ${bound} 分。这个值达到 0，大家就都达标。`,`The best minimum margin tested is ${bound}. A nonnegative value means everyone meets their minimum.`)
  return panel(proof+`<p>${scope}${t('',' ')}${rule}</p><p>${evidence}</p>`)
}
