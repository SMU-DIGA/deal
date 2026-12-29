// node tests/bounds.mjs
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const source=readFileSync(new URL('../static/bounds.js',import.meta.url))
const {checkBounds}=await import('data:text/javascript;base64,'+source.toString('base64'))

const notes=['总预算不超过 600 元。','总预算至少 400 元。','总预算不低于 300 元','总预算至多 800 元']
const budget=plan=>checkBounds(notes,plan,true)[0]
assert.match(budget(''),/400–600 元/)
assert.match(budget('总预算 500 元。'),/500 元符合.*100 元/)
assert.match(budget('总预算是600元'),/600 元符合.* 0 元/)
assert.match(budget('总预算为750元'),/超出上限 600 元.*150 元/)
assert.match(budget('总预算300元'),/低于下限 400 元.*100 元/)
assert.match(checkBounds(['总预算至少601元',...notes],'总预算500元',true)[0],/下限 601 元 高于上限 600 元/)
assert.match(checkBounds(['总费用至多0元'],'总费用是0元',true)[0],/0 元符合/)
assert.match(checkBounds(['总时长至少40分钟'],'总时长为45分钟。',true)[0],/45 分钟符合.*5 分钟/)
const three=checkBounds([...notes,'总费用至少20元','总时长不超过40分钟'],'总时长为41分钟',true)
assert.equal(three.length,2)
assert.match(three[0],/超出上限 40 分钟.*1 分钟/)

for(const other of ['总费用500元','总预算500分钟','总预算至少500元','总预算500美元','总预算500元或300元',
  '人均总预算500元','如果总预算500元。','总预算500元，另付定金','总预算-5元','总预算500.0元','总预算约500元']){
  assert.equal(budget(other),budget(''))
}
for(const note of ['总预算500元','总费用不超过10分钟','总预算至少9007199254740992元',
  '总时长至多50元','总预算不超过600元吗？','不是总预算不超过600元','总预算不超过600元。如果下雨就改。']){
  assert.deepEqual(checkBounds([note],'总预算100元',true),[])
}

assert.match(checkBounds(['Total budget at least 400 yuan.','Total budget at most 600 yuan.'],
  'Total budget is 550 yuan.',false)[0],/400–600 yuan.*50 yuan/)
assert.match(checkBounds(['Total duration at most 60 minutes'],'Total duration 61 minutes',false)[0],
  /exceeds.*1 minute\./)
assert.deepEqual(checkBounds(['Total cost at most 500 dollars'],'Total cost 300 yuan',false),[])
console.log('Bound checks passed')
