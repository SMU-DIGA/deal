// node tests/spoken.mjs
import assert from 'node:assert/strict'
import {parseSpokenRow} from '../plugins/deal/ui/spoken.mjs'

const room = {kind: 'rent', options: ['阳台房', '花园房', '小房间'], total: 3600}
const chores = {kind: 'chores', options: ['洗碗', '拖地']}
const studio = {kind: 'research', options: ['甲团', '乙团']}
const english = {kind: 'choice', options: ['Wednesday', 'Friday']}

function valid(spec, texts, values, floor) {
  for (const text of texts) {
    const row = floor === undefined ? {values} : {values, floor}
    assert.deepEqual(parseSpokenRow(text, spec), row, text)
  }
}
function invalid(spec, texts) {
  for (const text of texts) assert.equal(parseSpokenRow(text, spec), null, text)
}

valid(room, [
  '一千六百，一千一百，九百。',
  '我觉得阳台房值一千六百，花园房值一千一百，小房间值九百。',
  '花园房1100元、小房间900元、阳台房1600元',
  '我的估价分别是 １６００，１１００，９００。',
  '1600,1100,900',
  '$1,600, $1,100, $900',
  'sixteen hundred, eleven hundred, nine hundred.',
  'one thousand six hundred, one thousand one hundred, nine hundred'
], [1600, 1100, 900])
valid(room, ['两千，一千零五十，五百'], [2000, 1050, 500]) // Return for review even when the sum is off.
valid(chores, ['八十 二十', '我给洗碗八十分拖地二十分', '拖地20 洗碗80', 'eighty twenty', 'eighty, twenty.'], [80, 20])
valid(english, ['FRIDAY: 0, Wednesday: 75', 'Wednesday seventy-five points and Friday zero', '七十五、零'], [75, 0])
valid(english, ['I give Wednesday one hundred, Friday zero', 'one hundred zero'], [100, 0])
valid(studio, ['甲团八十，乙团否决，底线六十', '底线是60，80，否决', '80, veto, minimum 60'], [80, -1], 60)
valid(studio, ['最低分0，乙团0分，甲团100分'], [100, 0], 0)

invalid(room, ['一千六、一千一百、九百', '1600, 1100.5, 900', '1600 1100 900 0', '1600 -1100 900',
  '一千6，九百', '9007199254740992 1000 1000', '900,800,700,600'])
invalid(chores, ['', null, '我不想洗碗', '洗碗80，洗碗20', '拖地80，做饭20', '洗碗80，20', '我不打80 20',
  '洗碗八十到九十，拖地二十', '80-90 20', '20', '101 20', '80 20 30', '80.5 20', '洗碗否决拖地20', '80分，-1', '80 20?'])
invalid(english, ['I cannot do Wednesday, Friday 75', 'negative ten and twenty', 'eighty or twenty', 'eighty to ninety', 'thirty point five, ten'])
invalid(studio, ['80 60', '80 否决', '80 60 40', '80 60 底线否决', '80 60 底线101', '80 60 底线30 底线40', '甲团不否决 乙团60 底线30'])
console.log('Spoken rows passed for ordered ratings, named options, vetoes, minimums and ambiguous input')
