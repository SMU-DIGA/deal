import {icon} from './icons.js'

// Tools only refine a suggestion. The agreement button belongs to the caller.
export function smallTool(root,tool,t,esc,update){
  const output='<div class="tool-result" role="status"></div>'
  function report(result,message=''){
    root.querySelector('.tool-result').textContent=message
    update(result)
  }
  if(tool==='draw'){
    root.innerHTML=`<button type="button" class="btn secondary tool-draw">${t('抽签看谁先做','Draw for the first turn')}</button>${output}`
    const button=root.querySelector('.tool-draw')
    button.onclick=()=>{
      button.disabled=true
      button.textContent=t('已抽签','Draw complete')
      const first=(crypto.getRandomValues(new Uint8Array(1))[0]&1)===0
      const who=first?t('点按钮的这位','The person who tapped'):t('另一位','The other person')
      report({
        certificate:{status:'checked',headline:t('抽签前各有一半机会先做','Equal odds before a single draw'),
          why:t('随机字节的最低位有两种等可能的值，分别对应两人。这只适用于接受一次抽签结果，重抽后挑结果会破坏保证。','The low bit of a uniform random byte gives two equally likely results. The guarantee requires accepting one draw without selective retries.')},
        plan:t(`${who}这次做，下次两人交换。`,`${who} goes first. Swap next time.`),
        say:first?t('抽到我先做，下次换你，好吗？','I drew the first turn. Can you take the next one?'):
          t('这次抽到你，下次换我，好吗？','You drew the first turn. Can I take the next one?'),
        property:t('两人抽到第一轮的机会一样。轮完两次，每人各做一次。','Both have an equal chance to start. Each gets one turn in two.'),
        limit:t('适合两个人都能做、下次工作量也差不多的家务。','Best when both can do the chore and each turn takes similar effort.')
      })
    }
    return
  }
  if(tool==='time'){
    const now=new Date()
    const start=now.getHours()>=18?1:0
    const days=Array.from({length:3},(_,i)=>new Date(now.getFullYear(),now.getMonth(),now.getDate()+start+i,12))
    const names=t(['我','对方'],['Me','Them'])
    const weekdays=t(['周日','周一','周二','周三','周四','周五','周六'],['Sun','Mon','Tue','Wed','Thu','Fri','Sat'])
    const date=d=>t(`${d.getMonth()+1}月${d.getDate()}日`,d.toLocaleDateString('en-US',{month:'short',day:'numeric'}))
    root.innerHTML=`<details class="tool-time">
      <summary>${t('找个共同的晚上','Find a free evening')}${icon('chevron',16)}</summary>
      <table><caption>${t('勾出两个人各自有空的晚上','Check the free evenings for each of you')}</caption>
      <thead><tr><td></td>${days.map(d=>`<th scope="col">${weekdays[d.getDay()]}<br>${esc(date(d))}</th>`).join('')}</tr></thead>
      <tbody>${names.map((name,n)=>`<tr><th scope="row">${name}</th>
        ${days.map((d,i)=>`<td><label><input type="checkbox" data-person="${n}" data-day="${i}"
          autocomplete="off" aria-label="${name} ${esc(date(d))}"><span></span></label></td>`).join('')}
      </tr>`).join('')}</tbody></table>${output}
    </details>`
    const rows=[...root.querySelectorAll('tbody tr')].map(row=>[...row.querySelectorAll('input')])
    root.querySelector('table').onchange=()=>{
      if(rows.some(row=>!row.some(input=>input.checked)))
        return report(null,t('两行都勾好，就能找共同时间。','Check at least one evening in each row.'))
      const d=days.find((_,i)=>rows.every(row=>row[i].checked))
      if(!d)return report({
        certificate:{status:'conflict',headline:t('已核对三晚无交集，午休待确认','No shared evening. Lunch is unverified.'),
          why:t('逐晚检查，没有一列两行都勾选。不能据此排除其他时间。','No column has both boxes checked. This says nothing about other times.')},
        plan:t('这三晚没找到共同时间，试试午休时聊十分钟。','No evening matched. Try a ten-minute call at lunch.'),
        say:t('这几晚时间对不上，找个午休聊十分钟怎么样？','Our evenings don’t line up. Could we talk for ten minutes over lunch?'),
        property:t('两个时段表里没有共同勾选的晚上。','No evening was checked by both people.'),
        limit:t('只核对了这三晚，午休时间还要确认。','Only these three evenings were checked. Confirm a lunch break together.')
      })
      const when=t(`${date(d)}晚上`,`the evening of ${date(d)}`)
      report({
        certificate:{status:'checked',headline:t('已核对 · 最早共同可选的晚上','Checked · Earliest common evening'),
          why:t('按时间顺序逐列取交集，第一列双方都勾选的就是最早匹配。没有比较偏好强度。','Intersect the rows from earliest to latest. The first common mark is the earliest feasible evening. Preference intensity is unknown.')},
        plan:t(`先约在${when}，几点见面再商量。`,`Try ${when}. Agree on an exact time together.`),
        say:t(`${when}我们都有空，几点见方便？`,`We both marked ${when}. What time works?`),
        property:t('这是两行都勾选的最早一晚。','This is the earliest evening marked in both rows.'),
        limit:t('只看这三晚，具体时段还可能错开。','Only these three evenings were checked. Exact hours may differ.')
      })
    }
    return
  }
  if(tool!=='split')return
  root.innerHTML=`<details class="tool-split">
    <summary>${t('算一下每人付多少','Calculate each share')}${icon('chevron',16)}</summary>
    <div class="tool-values">
      <label>${t('总金额（元）','Total (yuan)')}<input name="amount" inputmode="decimal" autocomplete="off" placeholder="0.00"></label>
      <label>${t('人数','People')}<select name="count" autocomplete="off">
        ${Array.from({length:19},(_,i)=>`<option>${i+2}</option>`).join('')}
      </select></label>
    </div>${output}
  </details>`
  const input=root.querySelector('[name=amount]')
  const count=root.querySelector('[name=count]')
  // Parse and distribute integer cents so that the shares always add up.
  const amount=n=>Math.floor(n/100)+'.'+String(n%100).padStart(2,'0')
  function calculate(){
    const text=input.value.trim()
    const match=/^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(text)
    const cents=match&&Number(match[1])*100+Number((match[2]||'').padEnd(2,'0'))
    input.setAttribute('aria-invalid',String(!!text&&!cents))
    if(!text)return report(null)
    if(!cents)return report(null,t('请输入大于零的金额，整数最多九位，小数最多两位。','Enter a positive total with up to 9 digits and 2 decimal places.'))
    const n=Number(count.value)
    const base=Math.floor(cents/n),extra=cents%n
    if(base*(n-extra)+(base+1)*extra!==cents)throw new Error('Unbalanced split')
    const low=amount(base),high=amount(base+1)
    const group=(size,share)=>size===1?t(`1 人付 ${share} 元`,`one person pays ${share} yuan`):
      t(`${size} 人各付 ${share} 元`,`${size} people pay ${share} yuan each`)
    const shares=extra?
      group(extra,high)+t('，另外 ',' and ')+group(n-extra,low):
      t(`每人付 ${low} 元`,`each person pays ${low} yuan`)
    report({
      certificate:{status:'checked',headline:extra?t('总额相符 · 一分钱是最小差距','Balanced · One cent is the minimum gap'):
        t('总额相符 · 每人完全相等','Balanced · Identical payments'),
        why:t(`共 ${cents} 分 = ${base} × ${n} + ${extra}。按整分付清时，余数为零才能完全平分。否则给 ${extra} 人各多分摊一分钱，差距已最小。只比较金额。`,
          `${cents} cents = ${base} × ${n} + ${extra}. Equal whole-cent shares require zero remainder. Otherwise one extra cent each for the remainder achieves the smallest possible gap. This compares amounts only.`)},
      plan:t(`${n} 人分 ${amount(cents)} 元，${shares}。`,`For ${n} people sharing ${amount(cents)} yuan, ${shares}.`),
      say:t(`这次总共 ${amount(cents)} 元，${shares}，这样可以吗？`,`The bill is ${amount(cents)} yuan. Would it work if ${shares}?`),
      property:extra?t('合计正好等于总金额，每人最多差一分钱。','The total is exact and shares differ by at most 0.01 yuan.'):
        t('每人付一样多，合计正好等于总金额。','Shares are equal and add up to the exact total.'),
      limit:extra?t('谁多付一分钱还需商量，下次可以换人。','Agree who covers the extra cents and rotate next time.'):
        t('适合大家花费相近、都愿意平摊的情况。','Best for similar expenses when everyone agrees to split equally.')
    })
  }
  input.oninput=count.onchange=calculate
}
