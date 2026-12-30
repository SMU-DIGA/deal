// node tests/median.mjs
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const source=readFileSync(new URL('../static/median.js',import.meta.url))
const {durations,reference,medianDecision}=await import('data:text/javascript;base64,'+source.toString('base64'))

assert.deepEqual(durations,[30,60,90,120,150])
assert.equal(reference,90)
for(const bad of [null,undefined,NaN,Infinity,0,45,91,180,'60',true,[60],{}]){
  assert.throws(()=>medianDecision(bad,60),RangeError)
  assert.throws(()=>medianDecision(60,bad),RangeError)
}

// In a strict single-peaked ranking, the least preferred remaining option
// is always one of the two endpoints. Enumerate all such orders, best first.
function rankings(options){
  if(options.length===1)return [options]
  return [
    ...rankings(options.slice(1)).map(order=>[...order,options[0]]),
    ...rankings(options.slice(0,-1)).map(order=>[...order,options.at(-1)])
  ]
}
const orders=rankings(durations)
assert.equal(new Set(orders.map(order=>order.join())).size,16)
const choose=(a,b)=>medianDecision(a,b).minutes
for(const a of durations)for(const b of durations){
  const {minutes,sorted,ranges,efficient,truthful,profiles,deviations}=medianDecision(a,b)
  assert.deepEqual(sorted,[a,b,reference].sort((x,y)=>x-y))
  assert.equal(minutes,Math.max(Math.min(a,b),Math.min(reference,Math.max(a,b))))
  assert.equal(efficient,true)
  assert.equal(truthful,true)
  assert.equal(profiles,25)
  assert.equal(deviations,200)
  for(const [i,choices] of [durations.map(x=>choose(x,b)),durations.map(x=>choose(a,x))].entries()){
    const [lo,hi]=ranges[i]
    assert.deepEqual([...new Set(choices)],durations.filter(x=>lo<=x&&x<=hi))
    assert.deepEqual([lo,hi],[Math.min(...choices),Math.max(...choices)])
  }
}

// Independently verify the claims using direct preference comparisons for
// all 256 pairs of full rankings, including cross-peak asymmetry.
for(const a of orders)for(const b of orders){
  const winner=choose(a[0],b[0])
  for(const x of durations){
    assert.ok(a.indexOf(winner)<=a.indexOf(choose(x,b[0])))
    assert.ok(b.indexOf(winner)<=b.indexOf(choose(a[0],x)))
    if(x!==winner)assert.ok(a.indexOf(winner)<a.indexOf(x)||b.indexOf(winner)<b.indexOf(x))
  }
}
console.log('Median checks passed for 25 peak pairs, 200 deviations and 256 pairs of strict single-peaked rankings')
