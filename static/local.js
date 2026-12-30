// Pages keeps each discussion and its seats in a single browser-storage write.
// These seats are a way to pass the device around, not a privacy boundary.
const prefix='deal.pages.v1.'+new URL('.',location.href).pathname+':'
const seatKey=id=>prefix+'seat.'+id
export const currentMember=id=>Number(sessionStorage.getItem(seatKey(id)))||0
export const selectMember=(id,index)=>sessionStorage.setItem(seatKey(id),String(index))
export const localIds=()=>Object.keys(localStorage).filter(k=>k.startsWith(prefix))
  .map(k=>k.slice(prefix.length)).filter(id=>/^[a-f0-9-]{36}$/.test(id))

let engine
async function loadEngine(){
  const embedded=document.getElementById('offline-wasm')
  let bytes
  if(embedded){
    bytes=Uint8Array.from(atob(embedded.textContent),c=>c.charCodeAt(0))
  }else{
    const res=await fetch('./deal.wasm')
    if(!res.ok)throw new Error('Could not load the local solver. Reconnect and refresh the page.')
    bytes=await res.arrayBuffer()
  }
  const {instance}=await WebAssembly.instantiate(bytes)
  return instance.exports
}

function compute(wasm,request){
  const bytes=new TextEncoder().encode(JSON.stringify(request))
  const ptr=wasm.alloc(bytes.length)
  new Uint8Array(wasm.memory.buffer,ptr,bytes.length).set(bytes)
  // The module reuses its buffer on each call. Copy the output before freeing it.
  const out=wasm.run(ptr,bytes.length)
  const len=wasm.result_len()
  try{
    const value=new TextDecoder().decode(new Uint8Array(wasm.memory.buffer,out,len))
    return JSON.parse(value)
  }finally{wasm.free(out,len)}
}

function failure(status,message){
  return Object.assign(new Error(message),{status})
}

function save(key,record){
  try{
    localStorage.setItem(key,JSON.stringify(record))
  }catch(err){
    if(err.name==='QuotaExceededError')throw failure(507,'浏览器空间已满，请先删除不再需要的讨论。 Browser storage is full.')
    throw err
  }
}

// A shared decision has no individual seats, reports or verification result.
export function saveQuick(quick,previous,temporary=previous?.temporary){
  const id=previous?.id||crypto.randomUUID()
  // A temporary conversation lives only in this page. Even the list and URL
  // must not receive a title, an identifier, or the participants' words.
  if(temporary)return {id,quick,people:quick.notes.length,temporary:true}
  const key=prefix+id
  function update(){
    if(previous&&JSON.parse(localStorage.getItem(key))?.revision!==previous.revision)
      throw failure(409,'讨论已更改或删除，请刷新。 This discussion changed. Please reload.')
    const label=quick.decision||quick.outline?.plan||quick.suggestions[0]||quick.notes[0]
    const chars=Array.from(label)
    const record={id,quick,kind:'choice',people:quick.notes.length,created:previous?.created??Date.now(),
      title:chars.slice(0,60).join('')+(chars.length>60?'…':''),revision:(previous?.revision||0)+1}
    save(key,record)
    return record
  }
  return previous&&navigator.locks?navigator.locks.request(key,update):update()
}

export async function localApi(url,body,method,eventId){
  if(url==='config')return {ai:false}
  const wasm=await (engine??=loadEngine().catch(err=>{engine=null; throw err}))
  const create=url==='events'||url==='guided'
  const id=eventId||crypto.randomUUID()
  const key=prefix+id
  function update(){
    const record=eventId?JSON.parse(localStorage.getItem(key)):null
    if(eventId&&!record)throw failure(404,'这场讨论只保存在创建它的浏览器里，或已被删除。 This discussion is unavailable in this browser.')
    const tokens=record?.tokens||[]
    const seat=currentMember(id)
    if(method==='DELETE'){
      if(seat!==0)throw failure(403,'Switch to the organizer to delete this discussion.')
      localStorage.removeItem(key)
      sessionStorage.removeItem(seatKey(id))
      return {ok:true}
    }
    if(record?.quick&&method==='GET')return {...record,id,kind:'choice'}
    const response=compute(wasm,{
      url,body:body??null,method,id,created:Date.now(),event:record?.event??null,
      token:tokens[seat]??null,newToken:crypto.randomUUID().replaceAll('-','')
    })
    if(response.error)throw failure(response.status,response.error)
    if(response.event){
      const joined=create||url.endsWith('/join')
      if(joined)tokens.push(response.data.token)
      save(key,{event:response.event,tokens})
      if(joined)selectMember(id,tokens.length-1)
    }
    return response.data
  }
  // Serialize edits to the same discussion across tabs where supported.
  return eventId&&method!=='GET'&&navigator.locks ? navigator.locks.request(key,update) : update()
}
