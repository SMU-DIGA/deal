const methods = {
 rent: {name:'Split rent', short:'Rooms & prices', noun:'Room', theory:'Envy-free rent division',
  draft:'We need to assign bedrooms and split the monthly rent.', example:'Roommates in Brooklyn', people:3,
  ask:'Give each room a value in whole dollars. Your values must add up to the total rent. They describe your preferences, not your final payment.',
  why:'Everyone gets one room. At the exact prices, each person values their own room minus its rent at least as highly as any other room minus its rent.',
  limit:'The rule maximizes the lowest net value, keeping payments nonnegative whenever possible. It assumes a dollar has a constant value to each person. It cannot enforce spending caps.',
  source:['Gal et al. (2017) · Which Is the Fairest (Rent Division) of Them All?', 'https://procaccia.info/wp-content/uploads/2017/11/rent.pdf']},
 goods: {name:'Divide items', short:'Belongings & goods', noun:'Item', theory:'Round robin for goods',
  draft:'We want to divide our shared belongings. Each item goes to one person.',example:'Moving out of our flat', people:2,
  ask:'Rate each item from 0 (no value to you) to 100 (very valuable). Each score stands on its own.',
  why:'Imagine taking turns choosing the most valuable item left. If you prefer someone else’s bundle, setting aside their best item in your eyes removes that envy. This property is called EF1.',
  limit:'The rule checks every turn order, favoring fewer envious pairs and then higher total value. It assumes equal claims and additive values. Pairs of items that only work together can break that assumption.',
  source:['Amanatidis et al. · Fair Division of Indivisible Goods', 'https://cgi.cse.unsw.edu.au/~haziz/Fair_Survey.pdf']},
 chores:{name:'Assign chores', short:'Tasks & workload', noun:'Task', theory:'Round robin for chores',
  draft:'We want to divide our weekly chores based on what each person finds difficult.',example:'Weekly house chores',people:4,
  ask:'Rate the burden of each task from 0 (very easy) to 100 (very hard). Higher numbers mean more work for you.',
  why:'Each person takes their easiest remaining task in turn. If you prefer someone else’s load, setting aside your own most burdensome task removes that envy. This is EF1 for chores.',
  limit:'Tasks are assumed to have additive burdens, equal responsibility and no hard restrictions. The rule checks every turn order, prioritizing fewer envious comparisons and then a lower total burden.',
  source:['Aziz et al. · Fair Allocation of Combinations of Indivisible Goods and Chores','https://www.cse.unsw.edu.au/~haziz/fair-division-chore-goods_report.pdf']},
 choice:{name:'Make a choice',short:'One group decision',noun:'Option',theory:'Maximin group choice',
  draft:'We need to agree on one option that works for the whole group.',example:'A weekend away',people:3,
  ask:'Rate your satisfaction with each option from 0 (very unhappy) to 100 (ideal). A zero does not rule an option out.',
  why:'Compare each option’s lowest rating, then pick the option with the highest minimum. A tie goes to the highest total, then the first listed option. No alternative can help someone without hurting someone else.',
  limit:'This assumes people use comparable scales. A zero score is allowed and does not count as a veto.',
  source:['Shah (2016) · Optimal Social Decision Making','https://www.cs.toronto.edu/~nisarg/papers/thesis.pdf']},
 research:{name:'Custom problem',short:'Test new proposals',noun:'Proposal',theory:'Research mode',
  draft:'Can we find a proposal that meets everyone’s minimums and respects their vetoes?',example:'Sharing a studio space',people:2,
  ask:'Rate each proposal from 0 (very unhappy) to 100 (ideal). Veto anything you cannot accept even once. Choose the lowest average score you would accept over a full rotation.',
  why:'Compare every proposal that nobody vetoes. For recurring decisions, test up to seven rounds and, if needed, check whether any longer schedule could work. A separate experiment compares three decision rules and tests whether someone could gain by changing a report.',
  limit:'List concrete options and decide whether repetition makes sense. Rotations assume equally important rounds and scores that add regardless of order. All conclusions apply only to the listed proposals and stated preferences.',
  source:['Stanford · Optimization duality and matrix games','https://web.stanford.edu/class/msande211x/Lecture07LPML.pdf']},
}

// Share references and example group sizes across the two languages.
const chinese = {
  rent: {...methods.rent, name:'分房租', short:'选房间、定租金', noun:'房间', theory:'无嫉妒的租金分摊',
    exampleOptions:['带阳台的房间','花园房','小卧室'],
    draft:'我们想分配卧室，确定每人每月要付多少房租。', example:'在布鲁克林合租',
    ask:'给每间房估价，填整数美元，所有估价相加要等于总房租。估价只表示你的偏好，实际租金会另算。',
    why:'每人分到一间房。按精确租金计算，把每间房的估价减去对应租金，自己那间的净值至少和其他房间一样高。',
    limit:'系统尽量提高最低净值，并尽可能让每间房的租金都不低于零。计算假设每多付一美元对同一个人的影响相同，无法保证每个人的预算上限。'},
  goods: {...methods.goods, name:'分物品', short:'分配共有物品', noun:'物品', theory:'轮流挑选物品',
    exampleOptions:['书桌','沙发','阅读灯','书柜','茶几'],
    draft:'我们要分掉共有的物品，每件只给一个人。', example:'搬家时分家具',
    ask:'逐件给物品打分，0 分表示对你没有价值，100 分表示非常有价值。每件单独评分。',
    why:'大家轮流从剩下的物品中挑自己最看重的一件。如果你更喜欢别人分到的物品，去掉其中你最看重的一件后，你就不会再羡慕对方。这种性质称为 EF1。',
    limit:'系统比较所有挑选顺序，优先减少羡慕他人的情况，再提高总价值。它假设大家享有同等份额，物品价值可以相加。如果两件物品必须配套才有用，这个假设就可能不成立。'},
  chores: {...methods.chores, name:'分家务', short:'分配每个人的任务', noun:'任务', theory:'轮流挑选家务',
    exampleOptions:['洗碗','洗衣','吸尘','采购','垃圾分类','打扫浴室','做饭','除尘'],
    draft:'我们想根据每个人觉得哪些事最费力，分配每周的家务。', example:'每周家务安排',
    ask:'给每项家务的负担打分，0 分表示非常轻松，100 分表示非常费力。分数越高，你的负担越重。',
    why:'大家轮流从剩下的家务中挑自己觉得最轻松的一项。如果你更想做别人的那份，去掉自己最费力的一项后，你就不会再羡慕对方。这是家务分配中的 EF1。',
    limit:'计算假设每个人责任相同，各项负担可以相加，所有人都能做每项家务。系统比较所有挑选顺序，优先减少羡慕他人的情况，再降低总负担。'},
  choice: {...methods.choice, name:'一起选择', short:'共同选出一项', noun:'选项', theory:'优先照顾最低分',
    exampleOptions:['海滨小镇','山间木屋','城市短途游'],
    draft:'我们想选出一个大家都能接受的选项。', example:'周末去哪儿玩',
    ask:'给每个选项的满意度打分，0 分表示非常不满意，100 分表示最理想。打 0 分仍可能选中这一项。',
    why:'先看每个选项拿到的最低分，选择最低分最高的那一项。并列时先看总分，再看排列顺序。这样选出来后，如果想让某个人更满意，就至少会让另一个人更不满意。',
    limit:'这种方法假设大家的评分尺度相近。0 分只表示不满意，没有否决权。'},
  research: {...methods.research, name:'自定方案', short:'设置底线和轮换规则', noun:'方案', theory:'按底线和否决条件筛选',
    exampleOptions:['北乐队周五排练','南乐队周五排练','联合排练'],
    draft:'能否找到一个既满足每个人的底线，又没人否决的方案？', example:'两支乐队共用排练室',
    ask:'给每个方案的满意度打分，0 分表示非常不满意，100 分表示最理想。一次也无法接受的方案请直接否决。若允许轮换，请设定一整个周期内能接受的最低平均分。',
    why:'先排除有人否决的方案，再比较其余方案。如果可以轮换，先试 1 到 7 轮，必要时再检查更长的周期。另有一项实验比较三种规则，检验改变评分能否让自己获益。',
    limit:'请列出具体方案，想一想是否适合轮换。计算假设每轮同样重要，分数能直接相加，先后顺序不影响结果。结论只适用于列出的方案和大家填报的偏好。'},
}

export function methodsFor(zh) {
  return zh ? chinese : methods
}

export function libraryMarkup({methods,t,back,link,href,source,drawing,pages}) {
  const reference='<a class="source" target="_blank" rel="noopener noreferrer" href="https://procaccia.info/wp-content/uploads/2020/03/spliddit.pdf">Goldman and Procaccia’s Spliddit</a>'
  return `${back()}<div class="intro"><h1>${t('方法库','Method library')}</h1>
    <p>${t('先约好规则，再报各自的想法。每条保证都有适用条件，结果可以点开核对。','Agree on a rule before reporting preferences. Open a result to check the assumptions behind its guarantees.')}</p>
    ${pages?`<div class="flex method-worksheets">
      ${link('/?example=fair-chores&private=1&lang='+t('zh','en'),t('两人分家务 · 公平和效率','Divide chores · Fairness and efficiency'))}
      ${link('/?example=duration&private=1&lang='+t('zh','en'),t('定出游时长 · 如实报告','Trip length · Truthful reporting'))}
    </div>`:''}</div>
    <div class="library">${Object.entries(methods).map(([k,m])=>`
      <article class="panel" id="${k}">${drawing(k,72)}<div>
        <span class="tag">${m.name}</span><h2>${m.theory}</h2>
        <p>${m.why}</p><p class="muted">${m.limit}</p>${source(m)}
        <div class="flex controls"><a class="btn small" href="${href('/new?kind='+k)}">${t('使用这个方法','Use this method')}</a>
        ${link('/examples/'+k,t('试试示例','Try example'))}</div>
      </div></article>`).join('')}</div>
    <p class="smallprint">${t(`灵感来自 ${reference}。上面五种评分方法各有保证，都不承诺如实评分总是对自己最有利。`,
      `Inspired by ${reference}. The five scored methods have different guarantees. None promises that reporting truthfully is always optimal.`)}</p>`
}
