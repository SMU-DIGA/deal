// node tests/accept.mjs
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const source=readFileSync(new URL('../static/accept.js',import.meta.url))
const {acceptable}=await import('data:text/javascript;base64,'+source.toString('base64'))

for(const bad of [null,undefined,false,true,NaN,Infinity,-1,0.5,4,'1',[],{}]){
  assert.throws(()=>acceptable(bad,0),RangeError)
  assert.throws(()=>acceptable(0,bad),RangeError)
}

// Use lists rather than masks to check the intersection and fixed priority.
const choices=[[],[0],[1],[0,1]]
let profiles=0,deviations=0
for(const a of choices.keys())for(const b of choices.keys()){
  profiles++
  const common=choices[a].filter(x=>choices[b].includes(x))
  const {mask,chosen,truthful,profiles:n,deviations:m}=acceptable(a,b)
  assert.deepEqual(choices[mask],common)
  assert.equal(chosen,common[0]??null)
  assert.equal(truthful,true)
  assert.equal(n,16)
  assert.equal(m,96)
  for(const [who,truth] of [a,b].entries()){
    const utility=outcome=>Number(choices[truth].includes(outcome))
    for(const lie of choices.keys()){
      if(lie===truth)continue
      deviations++
      const after=who===0?acceptable(lie,b):acceptable(a,lie)
      assert.ok(utility(after.chosen)<=utility(chosen))
    }
  }
}
assert.equal(profiles,16)
assert.equal(deviations,96)

// If A is worth 1, B is worth 2 and no agreement is worth 0, both are
// acceptable. Hiding A benefits the first person if the second accepts both.
const value=[1,2]
const before=acceptable(3,3).chosen,after=acceptable(2,3).chosen
assert.equal(before,0)
assert.equal(after,1)
assert.ok(value[after]>value[before])
console.log('Acceptance checks passed for 16 profiles, 96 deviations and a graded-preference counterexample')
