// A verified longer cycle supersedes a failed short search for this revision.
export function verified(result){
  if(result?.extended)return result.extended.feasible===true
  return !!result?.checks?.length&&result.feasible!==false&&result.checks.every(c=>c.passed===true)
}

// Counts and margins in a long-cycle certificate may exceed Number precision.
export function fraction(n,d){
  let a=n<0n?-n:n,b=d
  while(b)[a,b]=[b,a%b]
  return a===d?String(n/d):`${n/a}/${d/a}`
}

function researchAnswer(e,t){
  const r=e.result,x=r.extended
  const {feasible:ok,surplus}=x||r
  const label=ok?t('推荐方案','Recommendation'):t('当前结论','Finding')
  const items=r.allocations?.[0]?.items
  if(!items?.length){
    if(r.eligible!==0&&!r.experiments?.length)return null
    return {label,plan:t('每个方案都有人否决','Every option has a veto'),
      property:t('每个方案都违反了至少一人的硬性要求，轮换也无法避开。','Every listed option breaks a hard constraint, even in a rotation.'),
      limit:t('只针对现有选项。降低分数底线也没用，需要增加选项或重新讨论否决条件。','This covers the listed options. Lowering score thresholds alone cannot help. Add an option or revisit vetoes.')}
  }
  const counts=x?x.counts:e.options.map(o=>items.filter(s=>s===o).length)
  if(!/^-?\d+$/.test(surplus)||!Array.isArray(counts)||counts.length!==e.options.length||!counts.every(n=>/^\d+$/.test(n)))return null
  const used=counts.map((n,j)=>({n:BigInt(n),name:e.options[j],v:e.me?.report?.values?.[j]})).filter(o=>o.n)
  const period=used.reduce((s,o)=>s+o.n,0n)
  if(!period||String(period)!==String(x?x.period:items.length))return null
  const single=period===1n,bound=fraction(BigInt(surplus),period)
  const schedule=single?used[0].name:used.map(o=>`${o.name} × ${o.n}`).join(' · ')
  let plan=single?schedule:t(`每 ${period} 轮，${schedule}`,`${period}-round rotation · ${schedule}`)
  let property,limit
  if(ok){
    const margin=bound==='0'?t('至少一人刚好达标。','At least one person is exactly at their minimum.'):
      t(`每人至少比自己的底线高 ${bound} 分。`,`Everyone clears their minimum by at least ${bound} points.`)
    property=(single?t('没人否决，所有人都达到各自的底线。','No one vetoed this option and everyone meets their minimum. '):
      t('单选无法让大家都达标。轮换避开了否决项，每个人的平均分都达标。','No single option works. This rotation respects all vetoes and meets each minimum on average. '))+margin
    limit=single?t('只比较已填报的单项方案。满足底线不代表人人首选。','Only listed single options were compared. Meeting a minimum need not mean a first choice.'):
      t('假设各轮同等重要，顺序不影响得分。单独一轮可能低于底线。','Rounds count equally and order must not affect scores. One round can fall below a minimum.')+
      (x?t('这个周期未必最短。',' This cycle may not be the shortest.'):t('只比较了 1 至 7 轮。',' The search covered one to seven rounds.'))
  }else{
    const gap=bound.replace(/^-/,'')
    plan=e.one_time?t('没有一项能让大家都达标','No single option works for everyone'):
      x?t('增加轮数也无法达标','No rotation works for everyone'):t('七轮内没有可行方案','No solution within seven rounds')
    property=t(`即使选最接近的安排，仍至少有一人差 ${gap} 分。`,`Even the closest plan tested leaves someone ${gap} points short.`)
    limit=e.one_time?t('仅排除了已列出的单次选择。如果能轮换，结论可能改变。','Only the listed single choices are ruled out. A rotation could change the result.'):
      x?t('已核验任意长度的等权轮换。增加新方案或调整底线后，需要重新计算。','The bound covers every equal-weight cycle length for these options and minimums. Changes require a new calculation.'):
      t('只检查了 1 至 7 轮。更长的轮换能否达标，仍未确定。','Only one to seven rounds were checked. Longer cycles remain unresolved.')
  }
  return {label,plan,property,limit,period,used,bound,single,schedule}
}

export function allocationDetail(kind,a,t){
  if(!t(true,false))return a.detail
  if(kind==='rent')return a.detail.replace(/^Pay /,'支付 ').replace(/^Receive /,'收取 ')
    .replace(' (exact share ','（精确金额 ').replace(' dollar)',' 美元）')
  if(kind==='goods'||kind==='chores')return a.items.length+(kind==='goods'?' 件':' 项')
  return a.detail
}

export function solverAnswer(e,t){
  const r=e.result,f=r.facts
  if(e.kind==='research')return researchAnswer(e,t)
  const label=verified(r)?t('推荐方案','Recommendation'):t('当前结论','Finding')
  const plan=e.kind==='choice'?r.allocations?.[0]?.items?.[0]:r.allocations?.map(a=>
    [a.name,a.items.join(t('、',', '))||'—',e.kind==='rent'?allocationDetail(e.kind,a,t):''].filter(Boolean).join(' · ')).join('\n')
  if(!f||!verified(r)){
    return {label,plan:plan||r.title,property:r.summary,
      limit:t('只以本次记录中通过的核验为准，其他性质尚未确定。','Only checks passed in this record are established. Other properties are unknown.')}
  }
  let property,limit
  if(e.kind==='rent'){
    const gain=f.max_gain_cents
    property=t(`租金合计正好是 $${e.total}。按精确租金，没人换房能提高净收益。`,`Payments total $${e.total}. At exact prices nobody gains by switching rooms.`)
    if(f.rounded)property+=gain?t(`按美分支付时，换房最多能多得 ${gain} 美分。`,` At payable prices, switching can gain up to ${gain}¢.`):
      t('按美分支付后依然如此。',' This also holds at the rounded prices.')
    limit=(f.credits?t('需要给部分住户补贴。','Some residents need a credit. '):'')+
      t('按每个人的房间估值减去租金来比较，未核对各自的预算上限。','Comparisons use reported room value minus rent. Individual spending caps were not checked.')
  }else if(e.kind==='choice'){
    property=t('这项选择让最低分尽可能高。在列出的选项里，无法让一个人得分更高而其他人都不受损。','This maximizes the lowest rating. No listed alternative improves someone’s score without reducing someone else’s.')
    limit=(f.total_gap?t(`总分比最高总分少 ${f.total_gap} 分。`,`The total is ${f.total_gap} points below the highest possible total. `):
      t('总分也达到最高。','It also reaches the highest total. '))+
      (f.ties>1?t(`${f.ties} 项并列，按原顺序选了第一项。`,`${f.ties} options tied, so the first listed wins.`):
        t('假设大家的评分尺度相近，零分不代表否决。','Ratings must be comparable. Zero does not veto an option.'))
  }else{
    const chores=e.kind==='chores'
    property=t('每项只分一次，大家分到的数量最多相差一项。','Every entry is assigned once and counts differ by at most one. ')
    property+=!f.envy?t(`按填报分数，${f.comparisons} 次两两比较中，没人更想要别人的那份。`,`Across ${f.comparisons} comparisons, nobody prefers another share.`):
      t(`${f.comparisons} 次两两比较中，有 ${f.envy} 次更想要别人的那份。`,`${f.envy} of ${f.comparisons} comparisons favor another share. `)+
      (chores?t('比较时暂不算自己最费力的一项，就不会再羡慕对方。','In each comparison, setting aside one’s most burdensome task removes that envy.'):
        t('比较时暂不算对方那份中自己最看重的一件，就不会再羡慕对方。','In each comparison, setting aside the most valued item in the other share removes that envy.'))
    limit=chores?t('假设各项负担可以相加，人人都能做每项家务。数量接近不保证耗时相同。','Burdens add up and everyone can do every task. Similar counts do not ensure equal time.'):
      t('按各件价值相加来比较。若物品必须配套才有用，结论可能改变。','Values are added item by item. Items that only work as a set can change this conclusion.')
  }
  return {label,plan,property,limit}
}
