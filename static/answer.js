import {checkBounds} from './bounds.js'
import {icon} from './icons.js'

// One visible template and one copyable version share the same evidence.
// No raw notes, individual reports or event URL go into the copied answer.
export function answerView(answer,t,esc){
  const {label,plan,property,limit}=answer
  const what=t('方案性质','What this achieves'),scope=t('适用范围','Limits')
  const extra=answer.certificate?['',answer.certificate.headline,answer.certificate.why]:[]
  const text=[label,plan,'',what,property,'',scope,limit,...extra].join('\n')
  const copy=plan?`<button type="button" class="plain copy-answer" data-answer="${esc(text)}">${icon('copy',15)} ${t('复制答案','Copy answer')}</button>`:''
  return {
    heading:`<div class="answer-heading"><strong>${esc(label)}</strong>${copy}</div>`,
    body:`<p class="answer-property"><strong>${what}</strong>${esc(property)}</p>
          <p class="answer-limit"><strong>${scope}</strong>${esc(limit)}</p>`
  }
}

export function quickAnswer(q,plan,custom,t){
  const label=q.decision?t('共同决定','Group decision'):custom?t('自拟方案','Your proposal'):t('推荐方案','Recommendation')
  const {notes,evidence,excluded=[],considered}=q
  const entry=!custom&&evidence?.find(item=>item.option===plan)
  const numeric=checkBounds(notes,plan,t(true,false))
  const join=t('',' ')
  let property,limit
  if(entry?.kind==='compromise'){
    property=t('从原话中没找到大家都能接受的选项。这个折中办法改变了原来的安排。','The notes showed no clear common choice. This compromise changes the original arrangement.')
    limit=t('大家对原选项的态度无法说明是否接受这个新办法。','Preferences for the original options do not establish support for the compromise.')
  }else if(entry){
    const {support,preferred,unknown}=entry
    const reason=excluded.find(x=>x.veto)||excluded[0]
    const count=t(`${notes.length} 条发言都表明这个方案可以接受`,`${support} of ${notes.length} notes suggest this could work`)
    property=!support?t('原话里没有明确的支持或反对意见，这个方案只供讨论。','There is no clear support or objection in the notes. This is a starting point.'):
      unknown?t(`有 ${support} 条发言表示可以接受，另有 ${unknown} 条态度不明。`,`${count}. For ${unknown}, the notes are unclear.`):
      count+(preferred?t(`，其中 ${preferred} 条表示更喜欢。`,`, including ${preferred} suggesting a preference.`):t('。','.'))
    if(reason&&reason.option.length<=24){
      property+=join+(reason.veto?t(`“${reason.option}”与至少一人的要求冲突。`,`Someone appears to have ruled out “${reason.option}”.`):
        t(`有人对“${reason.option}”有顾虑。`,`Someone expressed reservations about “${reason.option}”.`))
    }
    limit=unknown?t('没有表态不等于同意。建议只基于能识别的偏好。','Silence does not imply agreement. The suggestion uses only recognized preferences.'):
      t('只根据发言推测。大家都能接受，不一定是每个人的首选。','These are inferences from the notes. A workable choice may not be a first choice, and other plans may exist.')
  }else if(custom&&numeric.length){
    property=numeric.join(join)
    limit=t('只核对这里列明的数值，其他要求和公平性还需另外判断。','Only the limits shown here were checked. Other requirements and fairness remain open.')
  }else if(custom){
    property=plan?t('这是大家提出的具体做法，尚未核验它是否满足每个人的条件。','This is a proposal from the group. Its fit with each person’s requirements is unverified.'):
      considered>0&&excluded.length===considered?t('识别出的每个选项都有人反对或有顾虑。','Each recognized option met an objection or reservation.'):
      t('从原话里还找不到可以核对的具体方案。','The notes do not identify a concrete plan to check yet.')
    limit=plan?t('即使大家都同意，是否公平、还有没有更好的办法，仍需单独判断。','Agreement records acceptance. It does not establish fairness or optimality.'):
      t('可以先提出一种做法，再看它会违反谁的哪些条件。','Suggest one concrete plan and consider whose requirements it might miss.')
  }else{
    property=t('这条旧记录没有保留推断依据。','This older record has no saved evidence for the suggestion.')
    limit=t('无法据此判断支持人数、公平性或最优性。','Support, fairness and optimality cannot be inferred from this record.')
  }
  if(!custom&&numeric.length)property+=join+numeric.join(join)
  return {label,plan,property,limit}
}
