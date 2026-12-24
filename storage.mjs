import { DatabaseSync } from 'node:sqlite'
import { MongoClient } from 'mongodb'
import { gzipSync,gunzipSync } from 'node:zlib'
import { mkdirSync,readFileSync,existsSync,chmodSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const pack=value=>gzipSync(JSON.stringify(value),{level:3})
const unpack=bytes=>JSON.parse(gunzipSync(bytes,{maxOutputLength:28*1024*1024}))
const localFields=['draft','dictations','followDraft']
const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(id)
function summary(row){
 const {id,date,updated,topic,level,track,minutes,finishedAt,elapsed}=row
 return {id,date,updated,topic,level,track,minutes,finishedAt,elapsed,review:!!row.review,
  score:row.report?.score,turns:row.messages.filter(m=>m.role==='user').length,
  questions:row.discussion?.filter(m=>m.role==='user').length||0}
}
export function readURI(folder){
 const file=join(folder,'atlas-uri')
 return process.env.DESIGN_ROOM_MONGODB_URI|| (existsSync(file)?readFileSync(file,'utf8').trim():'')
}

// Local atomic write-through cache. Pending changes survive offline use and app restarts.
// Notes sync with the session. Unsent drafts and raw dictation stay on this Mac.
export function createStorage({
 folder=process.env.DESIGN_ROOM_HOME||join(homedir(),'Library','Application Support','Design Room'),
 uri=readURI(folder),database='design_room',retryMs=30000
}={}){
 mkdirSync(folder,{recursive:true,mode:0o700})
 const path=join(folder,'sessions.sqlite')
 const db=new DatabaseSync(path)
 chmodSync(path,0o600)
 db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
 CREATE TABLE IF NOT EXISTS sync_state(id INTEGER PRIMARY KEY CHECK(id=1),last_synced_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(
 id TEXT PRIMARY KEY, updated INTEGER NOT NULL, summary TEXT, payload BLOB, private BLOB,
 pending INTEGER NOT NULL DEFAULT 1);
 CREATE INDEX IF NOT EXISTS pending_sessions ON sessions(pending,updated);`)
 const get=db.prepare('SELECT * FROM sessions WHERE id=?')
 const put=db.prepare(`INSERT INTO sessions(id,updated,summary,payload,private,pending) VALUES(?,?,?,?,?,?)
 ON CONFLICT(id) DO UPDATE SET updated=excluded.updated,summary=excluded.summary,payload=excluded.payload,
 private=excluded.private,pending=excluded.pending WHERE excluded.updated>sessions.updated`)
 // Upgrade 1.2.x records once, including closed sessions that may never be opened again.
 // Move the field and enqueue the upload atomically. Never resurrect deleted rows.
 if(db.prepare('PRAGMA user_version').get().user_version<1){
  db.exec('BEGIN IMMEDIATE')
  try{
   const legacy=db.prepare('SELECT id FROM sessions WHERE private IS NOT NULL AND payload IS NOT NULL').all()
   for(const {id} of legacy){
    const item=get.get(id),personal=unpack(item.private)
    if(!Object.hasOwn(personal,'notes'))continue
    const shared=unpack(item.payload)
    shared.notes??=personal.notes??''
    delete personal.notes
    shared.updated=item.updated+1
    put.run(id,shared.updated,JSON.stringify(summary(shared)),pack(shared),pack(personal),1)
   }
   db.exec('PRAGMA user_version=1; COMMIT')
  }catch(error){db.exec('ROLLBACK');throw error}
 }
 const pending=db.prepare('SELECT count(*) AS n FROM sessions WHERE pending=1')
 const batch=db.prepare('SELECT id,updated,summary,payload FROM sessions WHERE pending=1 ORDER BY updated LIMIT 25')
 const ack=db.prepare('UPDATE sessions SET pending=0 WHERE id=? AND updated=?')
 const listing=db.prepare('SELECT summary FROM sessions WHERE summary IS NOT NULL ORDER BY updated DESC')
 const lastSync=db.prepare('SELECT last_synced_at AS value FROM sync_state WHERE id=1')
 const markSynced=db.prepare('INSERT OR REPLACE INTO sync_state(id,last_synced_at) VALUES(1,?)')
 const writers=new Map()
 let client,collection,busy,timer,retry,switching=false,online=false,closed=false,problem='',pulled=false
 const state=()=>({configured:!!uri,online,pending:pending.get().n,problem,lastSyncedAt:lastSync.get()?.value??null})
 function schedule(){
  if(!uri||closed||timer)return
  timer=setTimeout(()=>{timer=null;sync()},800);timer.unref()
 }
 function apply(row,importing,writer,base){
  if(!validId(row?.id)||!Number.isSafeInteger(row.updated)||row.updated<=0||!Array.isArray(row.messages)||!Array.isArray(row.board)||!row.messages.length)throw Error('Invalid interview')
  const old=get.get(row.id)
  if(importing&&old)return
  if(old&&writer&&(!old.summary||writers.get(row.id)!==writer&&old.updated!==base))return 'conflict'
  if(old&&(!old.summary||old.updated>=row.updated))return
  const shared={...row,started:0},personal={}
  for(const key of localFields){personal[key]=shared[key];delete shared[key]}
  const payload=pack(shared)
  if(payload.length>15*1024*1024)throw Error('Interview is too large')
  put.run(row.id,row.updated,JSON.stringify(summary(shared)),payload,pack(personal),1)
  if(writer)writers.set(row.id,writer)
  schedule()
 }
 function restore(doc){
  if(!validId(doc._id)||!Number.isSafeInteger(doc.updated))throw Error('Invalid remote record')
  const prev=get.get(doc._id)
  if(prev&&prev.updated>=doc.updated)return
  writers.delete(doc._id)
  if(doc.deleted){put.run(doc._id,doc.updated,null,null,null,0);return}
  const row=unpack(doc.payload)
  if(row.id!==doc._id||row.updated!==doc.updated)throw Error('Invalid remote record')
  // A newer pre-upgrade cloud document can lack notes. Preserve the notes
  // on this Mac in that case. An explicit empty string is a deliberate clear.
  if(!Object.hasOwn(row,'notes')&&prev?.payload){
   const prior=unpack(prev.payload)
   if(Object.hasOwn(prior,'notes')){
    row.notes=prior.notes
    row.updated++
    put.run(row.id,row.updated,JSON.stringify(summary(row)),pack(row),prev.private,1)
    return
   }
  }
  put.run(row.id,row.updated,JSON.stringify(summary(row)),doc.payload,prev?.private??null,0)
 }
 async function exchange(refresh){
  if(!collection){
   client=new MongoClient(uri,{appName:'DesignRoom',promoteBuffers:true,serverSelectionTimeoutMS:5500,
    connectTimeoutMS:5000,socketTimeoutMS:15000,maxPoolSize:3,writeConcern:{w:'majority'}})
   collection=client.db(database).collection('sessions')
  }
  const pull=!pulled||refresh||!online
  if(pull){
   // Fetch only newer sessions. A deletion marker prevents stale browser imports resurrecting sessions.
   for await(const head of collection.find({},{projection:{updated:1}})){
    const local=get.get(head._id)
    if(!local||head.updated>local.updated){
     const doc=await collection.findOne({_id:head._id})
     if(doc)restore(doc)
    }
   }
   pulled=true
  }
  const rows=batch.all()
  for(const row of rows){
   const {id:_id,updated}=row
   const doc=row.summary?{_id,updated,summary:JSON.parse(row.summary),payload:Buffer.from(row.payload),format:'json-gzip-v1'}:{_id,updated,deleted:true}
   try{
    await collection.replaceOne({_id,updated:{$lte:updated}},doc,{upsert:true})
    ack.run(_id,updated)
   }catch(e){
    if(e.code!==11000)throw e
    const newer=await collection.findOne({_id})
    if(!newer||newer.updated<=updated)throw e
    restore(newer)
   }
  }
  online=true;problem=''
  if(pending.get().n)schedule()
  // A queued timer may run after a manual sync already drained the outbox.
  else if(pull||rows.length)markSynced.run(Date.now())
 }
 function sync(refresh=false){
  if(!uri||closed||switching)return Promise.resolve()
  if(!busy)busy=exchange(refresh).catch(e=>{
   online=false
   problem=e.code===8000||e.code===18?'Check the Atlas database user and password.':
    e.code===13?'Check the database user permissions.':e.code===8001?'Check the free cluster storage limit.':
    'Check your internet connection and the Atlas IP access list.'
  }).finally(()=>{busy=null})
  return busy
 }
 function startSync(){
  if(!uri)return
  retry=setInterval(()=>{if(!online||pending.get().n)sync()},retryMs);retry.unref()
  sync(true)
 }
 startSync()
 async function reconnect(next,persist){
  if(switching||closed)throw Error('Connection unavailable')
  switching=true
  clearTimeout(timer);timer=null;clearInterval(retry)
  try{
   await busy
   await client?.close()
   client=collection=null
   persist()
   uri=next;online=pulled=false;problem=''
   // Reconcile all local sessions, including previously acknowledged saves,
   // with the new destination. Pull remote revisions before pushing local ones.
   db.exec('DELETE FROM sync_state; UPDATE sessions SET pending=1 WHERE summary IS NOT NULL')
  }finally{switching=false;startSync()}
 }
 async function handle({op,id,row,writer,base}){
  if(closed)throw Error('Storage closed')
  if(op==='known')return db.prepare('SELECT id FROM sessions').all().map(r=>r.id)
  if(op==='state')return state()
  if(op==='sync'){await sync(true);return state()}
  if(op==='list')return listing.all().map(r=>JSON.parse(r.summary))
  if(op==='save'||op==='import'){
   if(apply(row,op==='import',writer,base)==='conflict')return {conflict:true}
   return state()
  }
  if(!validId(id))throw Error('Invalid session')
  const item=get.get(id)
  if(op==='get')return item?.summary?{...unpack(item.payload),...(item.private?unpack(item.private):{})}:null
  if(op==='remove'){
   writers.delete(id)
   if(item?.summary){put.run(id,Math.max(item.updated+1,Date.now()),null,null,null,1);schedule()}
   return state()
  }
  throw Error('Unknown storage request')
 }
 return {handle,reconnect,async close(){closed=true;clearTimeout(timer);clearInterval(retry);await busy;await client?.close();db.close()}}
}
