// Keep the local reading separate from the shareable proposal. Only words
// explicitly added to the proposal by the group enter the copied answer.
function structure(frame){
  const byKind=kind=>frame.points.filter(point=>point.kind===kind).map(point=>point.text)
  const goals=byKind('goal'), concerns=byKind('concern')
  const limits=[...byKind('constraint'),...byKind('condition')]
  // Only specialize a positive release goal and a stated product risk.
  const release=goals.length===1&&goals.some(s=>/发布|上线|发版|投产|\b(ship|launch|release|deploy)\b/i.test(s))
    &&concerns.some(s=>/返工|质量|故障|缺陷|测试|漏洞|出错|崩溃|\b(rework|quality|bugs?|defects?|testing|outages?)\b/i.test(s))
  return {goals,concerns,limits,release}
}

// Use short quotes for unfamiliar topics. Keep the speaker's words and
// any negation intact. These questions are local and never copied.
function shortQuotes(lines){
  return lines.every(s=>s.length<=32&&!s.endsWith('…'))
}

export function focalQuestion(frame,t){
  const {goals,concerns,limits,release}=structure(frame)
  if(release){
    if(limits.length)return t('满足哪些条件后，才可以考虑发布？','What needs to be true before release?')
    return frame.urgent?t('怎样尽早发布，又能降低质量风险？','How can we release sooner while managing quality risks?'):
      t('发布前，哪些风险需要先排除？','Which risks should we rule out before release?')
  }
  if(goals.length===1&&concerns.length===1&&shortQuotes([...goals,...concerns])){
    return t(`面对「${goals[0]}」和「${concerns[0]}」，怎样兼顾两边？`,
      `How could we reconcile “${goals[0]}” with “${concerns[0]}”?`)
  }
  if(limits.length)return t('哪些做法能满足这些条件？','What could work within these limits?')
  if(!goals.length)return t('大家希望事情最后变成什么样？','What outcome would you like to reach?')
  if(goals.length===1&&!concerns.length)return t('要实现这个目标，最大的难处是什么？','What stands in the way of this goal?')
  if(goals.length===2&&!concerns.length&&shortQuotes(goals)){
    return t(`「${goals[0]}」和「${goals[1]}」能同时实现吗？`,`Can we meet both goals, “${goals[0]}” and “${goals[1]}”?`)
  }
  if(!concerns.length)return t('怎样判断这些目标能否同时做到？','How could we tell whether the goals fit together?')
  return frame.urgent?t('哪一步可以先做，又能控制风险？','What could move forward now with limited risk?'):
    t('怎样兼顾目标和顾虑？','How could we address both the goal and the concern?')
}

export function describeOpen(frame,t,esc,editable){
  const names={goal:t('目标','Goal'),concern:t('顾虑','Concern'),constraint:t('限制','Limit'),
    condition:t('条件','Condition'),statement:t('原话','Note')}
  const rows=frame.points.map(point=>{
    const words='<b>'+names[point.kind]+'</b><span>'+esc(point.text)+'</span>'
    const attrs='class="understanding-row"'
    return editable?'<button type="button" data-note="'+esc(point.person)+'" '+attrs+'>'+words+'</button>':
      '<div '+attrs+'>'+words+'</div>'
  }).join('')
  return '<div class="understanding"><div class="understanding-title">'+esc(focalQuestion(frame,t))+'</div>'+rows+
    (editable?'<div class="understanding-tools">'+t('点一行可以改原话','Tap a line to edit the transcript')+'</div>':'')+'</div>'
}

// These are proposals for a next step, never votes or feasibility results.
// A stated condition takes precedence over trying anything in practice.
export function outlineFor(frame,t){
  const {goals,concerns,limits,release}=structure(frame)
  if(limits.length)return {
    plan:release?t('先逐条核对发布条件，有一条没通过就暂缓发布。','Check each release condition first. Hold the release if any check fails.'):
      t('先按现有条件走一遍设想，碰到冲突就只改那一步。','Walk through the idea against each condition. Revise any step that conflicts.'),
    property:t('先找出具体卡在哪一步，保留其余能做的部分。','This helps isolate a conflict while keeping the workable parts of an idea.'),
    limit:t('条件来自原话，是否都能满足还需双方核实。','The group still needs to check whether all the stated conditions can be met.'),
    question:limits.length===1&&shortQuotes(limits)?
      t(`「${limits[0]}」，具体怎么安排？`,`How would you account for “${limits[0]}”?`):
      t('怎么才算满足了条件？','How will you know the conditions are met?'),
    example:t('说一个具体做法','Describe one specific action')
  }
  if(release)return {
    plan:t('先在测试环境跑通核心流程，再决定是否小范围发布。','Test the core workflow in a sandbox before deciding on a limited release.'),
    property:t('先验证最容易导致返工的环节，让团队尽早看到结果。','Testing high-risk steps early can give the team feedback before costly rework.'),
    limit:t('这里只约定如何验证。正式发布仍需另议，测试通过也可能有遗漏。','This covers testing only. Release approval is a separate decision and tests can miss defects.'),
    question:t('出现什么情况就暂停发布？','What would put the release on hold?'),
    example:t('比如，核心流程失败一次就暂停','For example, pause if the core workflow fails once')
  }
  if(!goals.length||(!concerns.length&&goals.length===1))return {
    plan:t('先找一件双方都想改善的事，约定怎样才算有进展。','Find one thing both sides want to improve and agree on a sign of progress.'),
    property:t('先用一个具体情形核对大家对问题的理解。','A specific example helps check whether you mean the same thing.'),
    limit:t('大家希望达成的目标和具体做法仍需商量。','The desired outcome and a concrete plan remain open.'),
    question:t('看到什么变化，大家会觉得好一些？','What change would count as an improvement?'),
    example:t('说一个看得见的变化','Describe one observable change')
  }
  if(!concerns.length)return {
    plan:t('先用同一个例子，看看各自的目标能否同时做到。','Use one concrete example to check whether the goals can be met together.'),
    property:t('用实际情形找出冲突发生在哪一步。','A shared example can reveal where the goals come into conflict.'),
    limit:t('一个例子只能说明一种情形，其他情况仍需核对。','One example covers a single case. Other situations still need checking.'),
    question:t('什么情形最能说明双方的分歧？','Which situation best illustrates the disagreement?'),
    example:t('说一件最近发生的事','Describe a recent situation')
  }
  return {
    plan:frame.urgent?t('先模拟最急的那一步。能控制风险，再商量要不要做。','Simulate the most urgent step, then discuss proceeding if the risk can be managed.'):
      t('先把设想缩小到一步，模拟一下担心的事会怎样发生。','Pick one small step and walk through how the concern could play out.'),
    property:t('在实际行动前，先找出一个需要停下来调整的信号。','This helps identify a reason to pause before taking action.'),
    limit:t('这是一次推演。实际风险和双方能接受的范围还要核实。','This is a rehearsal. Actual risks and what each side can accept still need checking.'),
    question:t('出现什么情况就先停下来？','What would make you pause?'),
    example:t('说一个能观察到的信号','Name an observable warning sign')
  }
}
