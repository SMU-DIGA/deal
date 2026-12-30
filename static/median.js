// Two ideal durations and one public reference fixed before either report.
export const durations=Object.freeze([30,60,90,120,150])
export const reference=90

const ordered=(a,b)=>[a,b,reference].sort((x,y)=>x-y)
const between=(x,a,b)=>Math.min(a,b)<=x&&x<=Math.max(a,b)

// Check the rule on the entire menu, including all unilateral misreports.
// A truthful outcome between the true peak and the alternative is weakly
// preferred under every strictly single-peaked ranking, even asymmetric ones.
function verify(){
  let profiles=0,deviations=0,efficient=true,truthful=true
  for(const a of durations)for(const b of durations){
    const winner=ordered(a,b)[1]
    profiles++
    // Moving either way would hurt the person whose peak is on the other side.
    if(!between(winner,a,b))efficient=false
    for(const report of durations){
      if(report!==a){
        deviations++
        if(!between(winner,a,ordered(report,b)[1]))truthful=false
      }
      if(report!==b){
        deviations++
        if(!between(winner,b,ordered(a,report)[1]))truthful=false
      }
    }
  }
  return {efficient,truthful,profiles,deviations}
}
const checks=verify()

export function medianDecision(a,b){
  if(!durations.includes(a)||!durations.includes(b))throw new RangeError('Choose a listed duration for each person.')
  const sorted=ordered(a,b)
  // Fixing the other report leaves just the menu between it and the reference.
  const ranges=[b,a].map(other=>[Math.min(other,reference),Math.max(other,reference)])
  return {minutes:sorted[1],sorted,ranges,...checks}
}
