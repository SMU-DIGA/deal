// Each situation has two ready-to-use proposals. Only the first one is
// shown initially. The invitation can be copied separately from the advice.
export function everyday(t){
  const situation=(label,...plans)=>({label,plans})
  function idea(zh,en,tool){
    const [plan,say,property,limit]=t(zh,en)
    return tool?{plan,say,property,limit,tool}:{plan,say,property,limit}
  }
  return [
    {
      id:'meal',label:t('吃什么','What to eat'),question:t('这顿饭怎么选？','What’s tricky about this meal?'),
      cases:[
        situation(t('两个人想吃的不一样','We want different food'),
          idea([
            '找个能一起坐的地方，各点各想吃的。','咱们各挑自己想吃的，坐在一起慢慢吃，好吗？',
            '能一起吃饭，两个人也都能选自己喜欢的。','先确认能一起用餐，价格也都能接受。'
          ],[
            'Pick a shared table and each order what you like.','How about we each get what we’re craving and eat together?',
            'You get both your favorite foods and time together.','Check that you can sit together and both afford the meal.'
          ]),
          idea([
            '这顿让上次没选的人挑，下次换另一位。','这次让上回没挑的人选，下回换过来，行吗？',
            '两顿饭下来，每人都有一次选择权。','轮到谁选，都要顾及对方的忌口和预算。'
          ],[
            'Whoever didn’t pick last time chooses today. Swap next time.','Could whoever missed out last time pick today, then we swap?',
            'Each person gets a turn over two meals.','Both picks need to fit everyone’s diet and budget.'
          ])),
        situation(t('有人有忌口','Someone has dietary restrictions'),
          idea([
            '有忌口的人先挑两家合适的店，另一位选一家。','要不先挑两家你能吃的，我来选最后去哪家？',
            '先照顾饮食限制，两个人都能参与决定。','菜单有疑问时，先向店家确认食材和做法。'
          ],[
            'The person with dietary needs suggests two suitable places. The other picks one.','Could you pick two places that work for you and I’ll choose between them?',
            'Both people have a say, with dietary needs covered first.','If the menu is unclear, ask the restaurant about ingredients and preparation.'
          ]),
          idea([
            '各自选一份合适的餐食，约好时间一起开饭。','我们各自准备能吃的那份，到点一起吃，怎么样？',
            '不必让一道菜同时满足所有人的饮食要求。','各自确认自己的餐食合适，再约用餐地点。'
          ],[
            'Choose meals separately and agree on a time to eat together.','Could we each sort out our own meal and meet to eat?',
            'No single dish has to work for everyone.','Check each meal is suitable before settling on a place to meet.'
          ])),
        situation(t('都说随便，又一直选不定','We keep saying “anything”'),
          idea([
            '一人报两样想吃的，另一人从中挑一样。','我提两个都想吃的，你挑一个，行吗？',
            '一个人缩小范围，另一个人拍板。','两个都不合适，就交换角色再提一次。'
          ],[
            'One person names two meals they’d enjoy. The other picks one.','How about I suggest two meals and you pick one?',
            'One person narrows the options and the other decides.','If neither works, switch roles and try once more.'
          ]),
          idea([
            '今天去最近一家大家都愿意再去的店。','今天省点心，去附近我们都喜欢的老店，好不好？',
            '用距离来选，省去反复比较菜单的时间。','得有一家大家都愿意去、还在营业的店。'
          ],[
            'Go to the nearest place everyone would happily revisit.','Could we keep it simple and go to a nearby favorite?',
            'Distance breaks the tie without another round of menu comparisons.','You need a shared favorite that’s open.'
          ]))
      ]
    },
    {
      id:'time',label:t('约时间','When to meet'),question:t('约时间时，哪里最难？','What gets in the way of meeting?'),
      cases:[
        situation(t('两个人时间凑不上','Our schedules don’t line up'),
          idea([
            '看看接下来几天哪晚两个人都有空，优先约最早那晚。','咱们看看这几晚哪天都有空，先约最早的那晚，好吗？',
            '只从两人都有空的晚上选，减少来回问时间。','同一晚有空，还要确认具体几点和能留多久。'
          ],[
            'Find the earliest evening you both have free over the next few days.','Could we try the first evening we’re both free this week?',
            'Looking for overlap saves a lot of back and forth.','Check the exact start time and how long you each have.'
          ],'time'),
          idea([
            '先约午休时通话十分钟，只聊最要紧的一件事。','午休时能通个十分钟电话吗？我们先把最急的事聊完。',
            '缩短见面的时间，先让最急的事有进展。','需要当面办的事还得另约。'
          ],[
            'Try a ten-minute lunch call about the most urgent item.','Could we call for ten minutes over lunch to cover the urgent part?',
            'A short call can move one thing forward.','Anything that needs an in-person meeting will still need a date.'
          ])),
        situation(t('一个人总在等另一个人','One of us is always waiting'),
          idea([
            '两人出发前互报预计到达时间，再决定几点出门。','出门前咱们互相说声几点能到，尽量别让谁干等，好吗？',
            '有了到达时间，就能调整出门时间。','途中有变化，记得及时告诉对方。'
          ],[
            'Exchange arrival estimates before either of you leaves.','Can we check our arrival times before setting off so neither of us waits around?',
            'You can adjust when you leave to cut down on waiting.','Send an update if your timing changes on the way.'
          ]),
          idea([
            '约在能先做自己事情的地方，晚到十分钟就重新约。','咱们约在图书馆门口吧，等十分钟还没到就改约，行吗？',
            '事先说好等多久，两个人都能安排接下来的时间。','只有双方都能改期时才适用。'
          ],[
            'Meet somewhere useful. Reschedule if either person is over ten minutes late.','Shall we meet at the library and reschedule if either of us is over ten minutes late?',
            'A clear waiting limit helps both people plan their time.','This works only if both people can reschedule.'
          ])),
        situation(t('每次都得同一个人改时间','The same person always adjusts'),
          idea([
            '上次改时间的人先说两个方便的时段，另一位挑一个。','上次是你改时间，这次你先挑两个方便的时段，我来配合，好吗？',
            '让上次迁就的人优先安排自己的时间。','另一位两个时段都不行，就一起找新的时段。'
          ],[
            'Whoever adjusted last time offers two slots. The other picks one.','You moved things around last time. Could you suggest two times that suit you?',
            'The person who adjusted gets first choice this time.','Look for a new slot if neither time works for the other person.'
          ]),
          idea([
            '把这次要商量的事发成一条消息，约好最晚回复时间。','这次我们用留言聊，约个两边都来得及回复的时间，好吗？',
            '两人都能在自己方便的时候回应。','需要立刻来回讨论的事更适合通话。'
          ],[
            'Send the question as a message and agree on a reply deadline.','Could we talk by message this time and agree on when to reply?',
            'Each person can respond at a convenient time.','A call works better for urgent back-and-forth discussion.'
          ]))
      ]
    },
    {
      id:'chores',label:t('分家务','Housework'),question:t('分家务时，最难的是什么？','What’s hard about sharing chores?'),
      cases:[
        situation(t('总是同一个人在做','One person does most of it'),
          idea([
            '把洗碗、拖地和倒垃圾按各自觉得有多费力来分。','咱们各选一下哪些活更费力，再看看怎么分，好吗？',
            '两人分三件家务，总能找到既满足 EF1 又帕累托有效的分法。','假设两人责任相同，都能做这三件事，负担可以相加。还没核对你们的分法。'
          ],[
            'Split dishes, mopping and trash by how much effort each takes for you.','Could we each mark the harder chores and see how to share the work?',
            'For two people with additive costs, an EF1 and Pareto efficient allocation exists.','This assumes equal responsibility and that both can do each chore. No split has been checked yet.'
          ],'chores'),
          idea([
            '这周挑两件天天要做的家务，每人包一件，周末互换。','这周咱们一个管饭后收拾，一个管洗晒衣服，周末换一下试试？',
            '换着做一回，能体会对方平时花了多少工夫。','两件事如果差得太多，要再分一些给轻松的一方。'
          ],[
            'Take one regular chore each this week and swap at the weekend.','Could one of us handle dishes and the other laundry, then swap at the weekend?',
            'Switching jobs helps each person see the effort involved.','If one job takes much longer, share some of that work.'
          ])),
        situation(t('这件活儿谁都不想干','Neither of us wants the job'),
          idea([
            '这次抽签决定谁做，下次换另一位。','要不咱们抽一下谁先做，下回就换人？',
            '两人机会相同，轮完两次各做一回。','适合两人都能做、以后还会再做的事。'
          ],[
            'Draw lots for this turn. The other person takes the next one.','Shall we draw lots for who goes first and swap next time?',
            'Both have an equal chance to go first and each gets one of two turns.','Use this for a recurring job both people can do.'
          ],'draw'),
          idea([
            '把活拆成两半，一人先挑，另一人选什么时候一起开工。','咱们把这活分着干吧，你先挑一半，我定个开工时间，行吗？',
            '两人一起动手，今天就能分担这件事。','要能拆成两份差不多的活，而且两人都有空。'
          ],[
            'Split the job in two. One picks a half and the other picks when to start.','Can we share it? You pick a half and I’ll suggest a time to start together.',
            'Working together shares the burden today.','The halves need similar effort and both people need to be free.'
          ])),
        situation(t('对干净的标准不一样','We disagree on what counts as clean'),
          idea([
            '先定两条都在意的标准，比如水槽清空、桌面擦净。','今晚做到水槽清空、桌面擦净就收工，你觉得够吗？',
            '有了看得见的标准，就知道什么时候算做完。','两条都得是双方认可的要求。'
          ],[
            'Agree on two visible goals, like an empty sink and a wiped table.','Would an empty sink and a clean table be enough for tonight?',
            'Clear targets make it easier to tell when the job is done.','Both people need to accept the two targets.'
          ]),
          idea([
            '先一起收拾公共区域十分钟，个人空间各自安排。','咱们一起把客厅收拾十分钟，自己的桌子自己管，好吗？',
            '把精力先花在每天一起用的地方。','需要及时处理的卫生问题别留到下次。'
          ],[
            'Tidy shared areas together for ten minutes. Handle personal spaces separately.','Can we do ten minutes in the living room and each look after our own desk?',
            'Both people focus on the spaces they share.','Take care of any urgent hygiene issues straight away.'
          ]))
      ]
    },
    {
      id:'money',label:t('分摊费用','Shared costs'),question:t('这笔钱怎么分？','What’s tricky about the bill?'),
      cases:[
        situation(t('大家花得差不多','We spent about the same'),
          idea([
            '大家平摊这笔钱，除不尽时每人最多差一分钱。','咱们这次平摊，零头分开补，每人最多差一分钱，可以吗？',
            '分完刚好是总额，每个人付的钱很接近。','先确认这笔钱都是大家同意分担的。'
          ],[
            'Split the total evenly, with shares at most one cent apart.','Shall we split it evenly and spread any spare cents across the group?',
            'The shares add up to the bill and differ by at most one cent.','Check that everyone agreed to share these costs.'
          ],'split'),
          idea([
            '经常一起买的小东西，这次一人付，下次换人。','这次的小东西咱们轮流请怎么样？下回换个人付。',
            '小额开销不用每次都转账。','适合常一起买、金额相近的小东西，轮流付不保证总额相等。'
          ],[
            'For small repeat purchases, take turns paying the whole bill.','Could we take turns covering these little purchases?',
            'You avoid making a transfer every time.','Use this for similarly priced items. Totals may still differ.'
          ])),
        situation(t('有人用得多，有人用得少','Some people used more'),
          idea([
            '各付自己的部分，大家共用的部分再平分。','各自点的各自付，共享的菜咱们再平摊，好吗？',
            '个人多花的钱由自己承担。','只有实际参与的人才分摊那一项。'
          ],[
            'Pay for personal items separately and split shared items evenly.','Could we each pay for our own order and split what we shared?',
            'Personal extras stay with the person who chose them.','Only include people who shared each item.'
          ]),
          idea([
            '先按实际用量算份数，再按各自份数分账。','要不咱们按实际用了多少来分，比如住几晚就算几份？',
            '用得越多，承担的部分越多。','要有大家认可、能数清的单位，固定费用另议。'
          ],[
            'Count units of use and split the cost in proportion to each person’s share.','Could we split by usage, like one share per night stayed?',
            'People who use more pay more.','Agree on a countable unit and handle fixed costs separately.'
          ])),
        situation(t('有人觉得太贵了','It’s too expensive for someone'),
          idea([
            '先定一个人人都能接受的上限，只在上限内挑。','咱们先说个都轻松的价位，再一起挑，好吗？',
            '先缩小价格范围，省得选好再为难。','适合还没花出去的钱，别漏算附加费。'
          ],[
            'Set a spending cap everyone is comfortable with and stay under it.','Could we choose a price range that feels comfortable for everyone first?',
            'Agreeing on a range early avoids pressure later.','Use this before spending and count any extra fees.'
          ]),
          idea([
            '选大家都负担得起的基础款，想升级的人自付差价。','要不先选实惠的那档，谁想加项目就自己补差价？',
            '想多花一点的人也有选择。','升级需要能单独购买，不能增加别人的费用。'
          ],[
            'Choose an affordable base option. Anyone who upgrades pays the difference.','Could we start with the basic option and each pay for our own extras?',
            'People who want extras can still get them.','Upgrades must be optional and leave everyone else’s cost unchanged.'
          ]))
      ]
    },
    {
      id:'quiet',label:t('作息和噪音','Noise & rest'),question:t('什么时候容易互相打扰？','When does noise get in the way?'),
      cases:[
        situation(t('有人想睡，有人还在忙','One wants to sleep, the other is busy'),
          idea([
            '从准备睡觉起，还在忙的人戴耳机，关大灯、开小灯。','你准备睡时说一声，我们把声音和灯光都调低，好吗？',
            '把声光干扰降下来，手头的事也能继续。','如果小灯或键盘声也影响睡眠，就换地方。'
          ],[
            'At bedtime, switch to headphones and a small lamp.','Can we switch to headphones and low light when you’re ready for bed?',
            'Less sound and light can make it easier to keep working nearby.','Move elsewhere if the lamp or typing still disturbs sleep.'
          ]),
          idea([
            '今晚把通话和收拾东西提前，睡前只留安静的事。','咱们先把要出声的事做完，睡前留一段安静时间，好吗？',
            '把吵的事和休息时间错开。','有临时电话就去能关门的地方接。'
          ],[
            'Make calls and pack up early. Save quiet tasks for bedtime.','Can we get the noisy things done early and keep bedtime quiet?',
            'Noisy tasks and rest happen at different times.','Take unexpected calls somewhere with a door you can close.'
          ])),
        situation(t('开会或学习时总被打断','Calls or study time get interrupted'),
          idea([
            '先留半小时安静时间，门上贴好结束时间。','能留半小时让我专心一下吗？我把结束时间写在门上。',
            '大家知道什么时候能恢复正常活动。','紧急的事情随时可以打断。'
          ],[
            'Set aside half an hour of quiet and put the end time on the door.','Could I have half an hour to focus? I’ll put the end time on the door.',
            'Everyone knows when normal activity can resume.','Allow interruptions for urgent matters.'
          ]),
          idea([
            '把最安静的房间先留给正在通话的人，结束就让出来。','开会的人先用安静的房间，开完就换人，好不好？',
            '把安静空间留给最需要它的那一段时间。','如果会撞在一起，还要另找一个地方。'
          ],[
            'Reserve the quietest room for calls and free it up as soon as each call ends.','Can we give the quiet room to whoever’s on a call, then hand it back?',
            'The quiet space goes to the person using it for a call.','Overlapping calls still need a second space.'
          ])),
        situation(t('想请朋友来，又怕打扰家人','Guests might disturb others at home'),
          idea([
            '先约好最晚散场时间，提前半小时开始收拾。','朋友来坐一会儿，咱们定个结束时间，提前半小时收拾，行吗？',
            '把收尾的动静也算在聚会时间里。','先问家里人是否方便接待客人。'
          ],[
            'Set a finish time and start cleaning up half an hour earlier.','Could we set a finish time for the visit and start tidying thirty minutes before?',
            'The visit includes time for noisy cleanup.','Check that everyone at home is comfortable hosting.'
          ]),
          idea([
            '这次改在附近的公园或咖啡馆见朋友。','要不这次约在附近见，把家里留给要休息的人？',
            '能见到朋友，家里也能保持安静。','先看看天气、营业时间和大家的预算。'
          ],[
            'Meet friends at a nearby park or café this time.','How about meeting nearby so everyone at home can rest?',
            'You can see friends and keep home quiet.','Check the weather, opening hours and everyone’s budget.'
          ]))
      ]
    },
    {
      id:'plans',label:t('去哪儿玩','Going out'),question:t('出门玩，哪里没谈拢？','What’s holding up your plans?'),
      cases:[
        situation(t('一个想外出，一个想休息','One wants to go out, the other needs rest'),
          idea([
            '想出门的人先自己逛，想休息的人留在家，晚饭再碰头。','咱们下午各自放松，晚饭再一起吃，怎么样？',
            '两人都能按自己的节奏过，也留了相处的时间。','先确认可以分开行动，约好碰头时间。'
          ],[
            'One goes out, the other rests at home. Meet again for dinner.','How about an afternoon to ourselves and dinner together?',
            'You each get your own pace and time together later.','Check you can split up and agree on when to meet.'
          ]),
          idea([
            '先休息一会儿，愿意出门再一起到附近散步十分钟。','咱们先歇会儿，等有精神了再下楼走十分钟，累了就回来，好吗？',
            '短路线容易随时折返。','如果还需要休息，就把散步放到改天。'
          ],[
            'Rest first. If both feel up to it, take a ten-minute walk nearby.','Could we rest a bit and try a short walk later if we feel like it?',
            'A short route makes it easy to turn back.','Save the walk for another day if either person still needs rest.'
          ])),
        situation(t('想去的地方不一样','We want different destinations'),
          idea([
            '每人挑一个最想去的地方，路程短就各去一站。','咱们一人挑一站，看看能不能顺路都去？',
            '每人都能保留一个最期待的安排。','先算上路程，太赶就留一站到下次。'
          ],[
            'Pick one stop each and visit both if they’re close.','Could we pick one stop each and see if they fit on the same route?',
            'Each person keeps a highlight of their own.','Include travel time. Save one stop for later if it’s too rushed.'
          ]),
          idea([
            '上次没选地点的人这次选，另一人决定中途在哪儿休息。','上回没挑地方的人这次挑，另一位选歇脚的店，行吗？',
            '两个人都能决定行程的一部分。','目的地和休息点都得在双方预算内。'
          ],[
            'Whoever missed out last time picks the destination. The other picks a break spot.','Could the person who didn’t choose last time pick the outing, and the other pick a café?',
            'Each person shapes part of the outing.','Both stops need to fit both budgets.'
          ])),
        situation(t('有人想多逛，有人怕太赶','We prefer different paces'),
          idea([
            '各选最想逛多久，把两个时长和 90 分钟排好，取中间值。','咱们先定好用 90 分钟作参照，再各选最喜欢的时长，取中间那个，行吗？',
            '在单峰偏好下，任何一人单独改报都不能让自己更满意。','只比较时长，事先固定参照值。同一侧越偏离理想时长就越不喜欢。'
          ],[
            'Take the middle of both ideal durations and a fixed 90 minutes.','Can we fix a 90-minute reference first, then pick our ideal lengths and take the middle value?',
            'Under single-peaked preferences, neither person can benefit by misreporting alone.','Only duration matters. Fix the reference first. Farther from the ideal on either side must be worse.'
          ],'median'),
          idea([
            '约好碰头地点和时间，中途留一小时各逛各的。','中间留一小时，想坐坐就坐坐，想多逛就多逛，行吗？',
            '不同节奏的人都能按自己的体力安排。','只在大家都方便独自行动、能保持联系时用。'
          ],[
            'Set a meeting time and place, then spend an hour at your own pace.','How about an hour to explore or sit down before we meet up again?',
            'Each person can adjust to their energy level.','Everyone needs to be comfortable going solo and able to stay in touch.'
          ]))
      ]
    },
    {
      id:'tradeoff',label:t('其他分歧','Other issues'),question:t('哪种情况最像你们？','Which sounds most like you?'),
      cases:[
        situation(t('一个想快点，一个怕出错','One wants speed, the other worries about mistakes'),
          idea([
            '先在不影响别人的地方演练最关键的一步，出错就停下来改。','咱们先试最怕出错的那一步，过了再商量要不要继续，好吗？',
            '尽早看到结果，也能在正式行动前发现问题。','演练通过仍可能有遗漏，下一步要另外商量。'
          ],[
            'Rehearse the critical step in isolation. Pause and fix any problems.','Can we test the part we’re most worried about before deciding whether to go ahead?',
            'You get early feedback while there’s still time to make changes.','A test can miss problems. Decide separately whether to proceed.'
          ]),
          idea([
            '先做双方都认可、可以撤回的准备，把难以撤回的决定留到核对后。','能不能先做准备，把最难改的那一步留到我们都检查过再定？',
            '等待核对时，也有能推进的事。','如果准备工作本身就有风险，先停下来商量。'
          ],[
            'Start with reversible prep you both accept. Check before making any lasting commitment.','Could we do the prep now and leave the hard-to-undo part until we’ve both checked?',
            'Some work can move ahead while you review the decision.','Pause if the preparation itself carries risk.'
          ])),
        situation(t('都想先用同一样东西','We both want to use it first'),
          idea([
            '先看谁有不能改的截止时间，谁更急谁先用，用完就交接。','咱们看看谁有硬期限，让更急的人先用，约好几点交接，行吗？',
            '先照顾错过时间就来不及的人。','如果两边一样急，就需要另外定顺序。'
          ],[
            'Give the earlier fixed deadline priority and agree on a handover time.','Could we check whose deadline comes first and set a handover time?',
            'The person with less room to wait goes first.','Equal deadlines still need a tie-breaker.'
          ]),
          idea([
            '上次后用的人先用十五分钟，时间一到就换人。','这次让上回排后面的人先来，咱们每十五分钟换一次，好吗？',
            '两人都能预先知道还要等多久。','只适合能随时暂停、轮流使用的东西。'
          ],[
            'Whoever went second last time starts. Switch every fifteen minutes.','Could whoever waited last time start today, then we swap every fifteen minutes?',
            'Both people can tell how long they’ll wait.','Use this only when it’s easy to pause and switch.'
          ])),
        situation(t('越说越急，谁也听不进去','We’re too upset to listen'),
          idea([
            '先停十分钟，约好回来只谈眼前这一件事。','我有点急了，咱们歇十分钟，再回来只聊这件事，好吗？',
            '留一点缓冲时间，也让对方知道还会回来谈。','双方都准备好再继续，没缓过来就另约。'
          ],[
            'Take ten minutes, then come back to just this one issue.','I’m getting worked up. Could we take ten minutes and come back to this one thing?',
            'A planned return leaves room to cool off without dropping the issue.','Resume when both feel ready. Set another time if needed.'
          ]),
          idea([
            '先听对方说完最在意的一点，用自己的话复述，再交换。','我想先听听你最在意的是什么，再说说我听懂了多少，可以吗？',
            '先找出彼此听岔的地方，再一起想办法。','听懂只代表理解了对方，决定还要一起做。'
          ],[
            'Hear what matters most to the other person. Say it back, then swap.','Could I listen to what matters most to you and check I’ve understood?',
            'You can catch misunderstandings before discussing solutions.','Understanding each other leaves the decision open.'
          ]))
      ]
    }
  ]
}
