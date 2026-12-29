// Use the solver's exact fractions even when a cycle is very long.
function fraction(n,d) {
  let a=n<0n?-n:n,b=d
  while(b) [a,b]=[b,a%b]
  return a===d?String(n/d):`${n/a}/${d/a}`
}

export function guidedResult(e,{esc,details,result,responses}) {
  const t=(zh,en)=>e.guided.zh?zh:en
  const r=e.result,x=r.extended,report=e.me?.report
  const raw=result({...e,id:null})
  const panel=(title,summary,proof)=>`<section class="panel result">
    <h2 class="outcome">${title}</h2><p>${summary}</p>
    ${details(t('为什么？依据与限制','Why this result?'),proof+
      `<p>${t('只按已确认的选项和条件计算。分数须可比，规则不保证如实打分最有利。','Only confirmed options and conditions count. Scores must be comparable. Honest reporting may not always be optimal.')}</p>`+
      details(t('原始核验与规则对比（英文）','Solver checks and rule comparisons'),`<div lang="en">${raw}</div>`))}
  </section>`

  const items=r.allocations?.[0]?.items
  if(!items?.length)return r.allocations?.length===0&&r.experiments?.length?panel(
    t('每个方案都有人否决','Every option has a veto'),
    t('即使降低要求，也没有大家都能选的方案。','Lowering minimums alone cannot resolve the vetoes.'),
    `<p>${t('只要有人选了“绝对不行”，该项就不能用，轮换也一样。这次没有剩下任何选项。','A single “Never” rules out an option in every round. That leaves no option for even one round.')}</p>`):raw

  // A certified cycle replaces the best short plan, even when both fall short.
  const {feasible:ok,surplus}=x||r
  const counts=x?x.counts:e.options.map(o=>items.filter(s=>s===o).length)
  if(!/^-?\d+$/.test(surplus)||!Array.isArray(counts)||counts.length!==e.options.length||!counts.every(n=>/^\d+$/.test(n)))return raw
  const used=counts.map((n,j)=>({n:BigInt(n),name:esc(e.options[j]),v:report?.values?.[j]})).filter(o=>o.n)
  const period=used.reduce((s,o)=>s+o.n,0n),single=period===1n
  if(!period||String(period)!==String(x?x.period:items.length))return raw
  const bound=fraction(BigInt(surplus),period),gap=bound.replace(/^-/,'')
  const plan=single?used[0].name:used.map(o=>`${o.name} × ${o.n}`).join(' · ')
  const choice=single&&responses?.().find(([n])=>n===used[0].v)?.[1]
  const mine=choice?`<span class="personal">${t(`你选了“${esc(choice)}”。`,`You chose “${esc(choice)}”. `)}</span>`:''
  let title=single?plan:t(`每 ${period} 轮，${plan}`,`Every ${period} rounds · ${plan}`)
  let summary=single
    ?mine+t('没人否决，所有人都达到了自己的底线。','Everyone meets their own minimum.')
    :t('每轮都避开了否决，每个人的平均分都达到自己的底线。','No round violates a veto. You and everyone else meet your minimums over the full cycle.')
  if(!ok){
    title=e.one_time?t('没有一项能让大家都达标','No single option works for everyone')
      :x?t('增加轮数也无法达标','No rotation works for everyone'):t('七轮内没有可行方案','No agreement within seven rounds')
    summary=t(`最接近的安排也至少有一人差 ${gap} 分。`,`Even the closest plan leaves someone ${gap} ${gap==='1'?'point':'points'} short.`)
  }

  let proof=ok?'':`<p>${t('最接近的安排，仅供讨论','Closest plan for discussion')} · ${plan}</p>`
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
  return panel(title,summary,proof+`<p>${scope}${t('',' ')}${rule}</p><p>${evidence}</p>`)
}
