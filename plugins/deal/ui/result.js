// The web app and worksheet use the same localized interpretation of the
// solver's checks, including certificates for cycles longer than seven rounds.
const checkNames = {
  rent: ['总额与租金一致', '按精确租金换房没有收益', '最低净收益达到上界'],
  goods: ['每件物品只分一次', '件数最多相差一件', '至多去掉一件即可消除嫉妒（EF1）'],
  chores: ['每项家务只分一次', '项数最多相差一项', '至多去掉一项即可消除嫉妒（EF1）'],
  choice: ['最低分最高', '最低分相同时总分最高', '没有能让一方更好且无人变差的选项'],
  research: ['避开所有否决项', '底线达标', '完成规定范围内的搜索']
}

function reasoning() {
  const f = result.facts
  if (kind === 'rent') return '用每个人的估价减去对应房租，得到住进各间房的净收益。逐一核对了 ' +
    f.comparisons + ' 种换房选择，同时检查了精确租金和按分取整的金额。'
  if (kind === 'choice') return '先比较各选项的最低分，再用总分打破平局。如果另一个选项能让某人获益且无人受损，最低分就不会更低，总分也一定更高，因此它本应胜出。'
  if (kind === 'research') {
    if (!result.eligible) return '每个选项都至少被一人否决。轮换的每一轮也要满足这些否决条件。'
    return '剔除被否决的选项后，检查了 ' + result.checked +
      ' 种安排。每个人的得分减去自己的底线，得到余量。优先选择最小余量最高的安排。' +
      (result.extended ? '七轮内没有可行解。进一步算出的加权上界与最佳周期的最低平均余量一致，因而也能判断更长的周期。' : '')
  }
  return '比较了 ' + f.orders + ' 种轮流选取的顺序。' +
    (kind === 'chores'
      ? '每次挑剩下最轻松的一项。比较时，先扣掉自己最后挑的一项。自己的每一项都能配对到对方稍后挑的一项，当时那一项也能选，所以自己的负担不会更重。'
      : '每次挑剩下最想要的一件。比较时，先扣掉对方最先挑的一件。对方之后挑的每一件，都能配对到自己之前挑的一件，按自己的估值不会吃亏。') +
    '扣除只用于比较，实际分配保持不变。'
}

function showResult() {
  const options = draft.options.slice(0, draft.count)
  const answer = solverAnswer({kind, options, result, total: draft.total, one_time: draft.single}, t)
  const ok = verified(result)
  const outcome = $('#outcome')
  outcome.classList.toggle('infeasible', !ok)
  outcome.replaceChildren(element('h2', answer.label))
  if (kind === 'research' || kind === 'choice') {
    outcome.append(element('strong', answer.plan, 'plan'))
  } else {
    for (const part of result.allocations) {
      const row = element('div', null, 'allocation')
      row.append(element('strong', part.name), element('span', part.items.join(t('、', ', ')) || '—'),
        element('b', allocationDetail(kind, part, t)))
      outcome.append(row)
    }
  }
  outcome.append(element('p', answer.property))
  $('#edit').textContent = t('修改偏好', 'Edit preferences')
  $('#evidence summary').textContent = t('查看核验依据与限制', 'Checks, proof and limits')
  const checks = $('#checks')
  checks.replaceChildren()
  const item = (passed, text) => {
    const line = element('div', null, passed ? 'pass' : 'miss')
    line.append(element('b', passed ? '✓' : '×'), element('span', text))
    checks.append(line)
  }
  const extended = result.extended
  for (const [index, check] of result.checks.entries()) {
    let label = t(checkNames[kind][index], check.label)
    if (kind === 'research' && result.eligible === 0) label = t('存在未被否决的选项', check.label)
    if (extended && index === 1) label = t('在七轮内达到所有底线', 'All minimums met within seven rounds')
    item(check.passed, label)
  }
  if (extended) item(extended.feasible, t('存在达标的长期轮换', 'A longer rotation meets all minimums'))
  if (language === 'zh') checks.append(element('h3', '怎样核对'), element('p', reasoning()))
  checks.append(element('h3', t('适用条件', 'Limits')), element('p', answer.limit))
  const proof = element('details', null, 'proof')
  proof.append(element('summary', t('展开计算证明原文（英文）', 'Full solver proof')))
  for (const data of [result, extended].filter(Boolean)) {
    proof.append(element('h3', data.title))
    for (const check of data.checks || data.experiments || []) proof.append(element('p', check.detail))
    proof.append(element('p', data.proof))
    for (const limit of data.limits) proof.append(element('p', limit))
  }
  checks.append(proof)
  renderHandoff(answer)
  if (offline) readback(answer)
}
