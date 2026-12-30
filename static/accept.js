// Each report is a set. Bit 0 accepts A, bit 1 accepts B. A always takes
// priority when both options are shared. Zero explicitly rejects both.
const reports=[0,1,2,3]
const first=mask=>mask&1?0:mask&2?1:null
const utility=(truth,choice)=>Number(choice!==null&&Boolean(truth&(1<<choice)))

// With dichotomous preferences an acceptable outcome already gives 1.
// Without a shared choice, changing one's report can only obtain an
// unacceptable outcome or no choice, both worth 0.
function verify(){
  let profiles=0,deviations=0,truthful=true
  for(const a of reports)for(const b of reports){
    profiles++
    const winner=first(a&b)
    for(const report of reports){
      if(report!==a){
        deviations++
        if(utility(a,first(report&b))>utility(a,winner))truthful=false
      }
      if(report!==b){
        deviations++
        if(utility(b,first(a&report))>utility(b,winner))truthful=false
      }
    }
  }
  return {truthful,profiles,deviations}
}
const checks=verify()

export function acceptable(a,b){
  if(!reports.includes(a)||!reports.includes(b))throw new RangeError('Both people must report which options they accept.')
  const mask=a&b
  return {mask,chosen:first(mask),...checks}
}
