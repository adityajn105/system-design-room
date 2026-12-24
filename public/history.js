// IndexedDB is read only during import. The local app owns all subsequent writes.
async function call(op,body={},leaving=false){
 const data=JSON.stringify({op,...body})
 const response=await fetch('/api/history',{method:'POST',headers:{'X-Design-Room':'round','Content-Type':'application/json'},body:data,keepalive:leaving&&new Blob([data]).size<60000})
 if(!response.ok)throw Error('Storage unavailable')
 return response.json()
}
function read(r){return new Promise((ok,fail)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)})}
async function importBrowser(){
 // Existing copies remain untouched as a backup. Server-side imports are idempotent.
 const records=new Map()
 function add(row,stamp){
  if(!row?.id)return
  const updated=row.updated||stamp||row.date||Date.now()
  if((records.get(row.id)?.updated||0)<updated)records.set(row.id,{...row,updated,started:0})
 }
 const legacy=JSON.parse(localStorage.getItem('room-history')||'[]')
 for(const [i,row] of legacy.entries())add({...row,finishedAt:row.finishedAt||(row.review?row.date:null)},Date.now()-i)
 if(typeof indexedDB!=='undefined'&&(!indexedDB.databases||(await indexedDB.databases()).some(d=>d.name==='design-room-sessions'))){
  const db=await read(indexedDB.open('design-room-sessions'))
  try{
   if(db.objectStoreNames.contains('rounds')){
    const rows=await read(db.transaction('rounds').objectStore('rounds').getAll())
    for(const row of rows)add(row)
   }
  }finally{db.close()}
 }
 add(JSON.parse(localStorage.getItem('room-last-write')||'null'))
 if(records.size){
  const known=new Set(await call('known'))
  for(const row of records.values())if(!known.has(row.id))await call('import',{row})
 }
}
export function lastSyncLabel({lastSyncedAt}){
 if(!lastSyncedAt)return 'No successful sync yet'
 const date=new Date(lastSyncedAt)
 const time=date.toLocaleTimeString([],{hour:'numeric',minute:'2-digit',second:'2-digit',timeZoneName:'short'})
 const day=date.toLocaleDateString([],{month:'short',day:'numeric',year:'numeric'})
 return 'Last synced at '+time+' · '+day
}
export function storageLabel(state){
 if(!state.configured)return 'On this Mac · Sync off'
 if(state.problem)return 'On this Mac · Sync pending. '+state.problem
 if(state.pending||!state.online)return 'On this Mac · Syncing with Atlas'
 return 'Synced with MongoDB Atlas'
}
export async function openHistory(){
 const writer=crypto.randomUUID(),versions=new Map()
 const state=await call('state')
 let importFailed=false
 try{await importBrowser()}catch{importFailed=true}
 if(state.configured&&!(await call('list')).length)await call('sync')
 return {
  importFailed,
  list:()=>call('list'),
  async get(id){
   const row=await call('get',{id})
   if(row)versions.set(id,row.updated)
   return row
  },
  async save(row,leaving=false){
   const {id,updated}=row
   const result=await call('save',{row,base:versions.get(id),writer},leaving)
   if(result.conflict)throw Error('conflict')
   versions.set(id,Math.max(versions.get(id)||0,updated))
   return result
  },
  remove:id=>call('remove',{id}),
  state:()=>call('state'),
  sync:()=>call('sync')
 }
}
export function normalize(row){
 row.started=0;row.dictations??=[];row.discussion??=[];row.followDraft??='';row.timeline??=[];row.notes??='';row.draft??=''
 if(row.finishedAt){row.finalStep??=row.timeline.length;row.revision??=structuredClone(row.board)}
 return row
}
// Store only changed objects, so a new pen stroke need not duplicate every previous point.
export function saveDrawing(s,list,time){
 const key=s.finishedAt?'revision':'board',last=s[key]
 s.firstBoard??=structuredClone(last)
 const before=new Map(last.map(a=>[a.id,a])),after=new Set(list.map(a=>a.id))
 const changed=list.filter(a=>!before.has(a.id)||JSON.stringify(before.get(a.id))!==JSON.stringify(a))
 const removed=last.filter(a=>!after.has(a.id)).map(a=>a.id)
 if(!changed.length&&!removed.length)return
 const patch={time,at:Date.now(),changed:structuredClone(changed),removed}
 const ids=last.filter(a=>after.has(a.id)).map(a=>a.id).concat(changed.filter(a=>!before.has(a.id)).map(a=>a.id))
 if(list.some((a,i)=>ids[i]!==a.id))patch.order=list.map(a=>a.id)
 s.timeline.push(patch);s[key]=structuredClone(list)
}
export function snapshot(s,n){
 if(n===s.finalStep)return s.board
 if(n===s.timeline.length)return s.revision||s.board
 const map=new Map((s.firstBoard||s.board).map(a=>[a.id,a]))
 for(const p of s.timeline.slice(0,n)){
  for(const id of p.removed)map.delete(id)
  for(const a of p.changed)map.set(a.id,a)
  if(p.order)for(const id of p.order){const a=map.get(id);map.delete(id);map.set(id,a)}
 }
 return Array.from(map.values())
}
