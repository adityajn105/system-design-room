import test from 'node:test'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
import {MongoClient} from 'mongodb'
import {createStorage} from '../storage.mjs'
const folder=()=>mkdtempSync(join(tmpdir(),'design-room-test-'))
const fixture=()=>({id:randomUUID(),updated:1,topic:'Example',date:10,started:0,board:[{text:'Event API'}],
 messages:[{role:'user',text:'Seat map'}],discussion:[{role:'user',text:'How did I do?'}],report:{score:75},review:'Sample',timeline:[{at:1}],draft:'PRIVATE',notes:'My reflection 📝\nReview latency',dictations:['PRIVATE'],followDraft:'PRIVATE'})
test('Mac outbox survives restarts and ignores stale, duplicate or deleted imports',async()=>{
 const dir=folder(),row=fixture()
 let a=createStorage({folder:dir,uri:''})
 await a.handle({op:'import',row})
 await a.handle({op:'save',row:{...row,topic:'New',updated:3}})
 await a.close()
 a=createStorage({folder:dir,uri:''})
 await a.handle({op:'save',row:{...row,updated:2}})
 assert.equal((await a.handle({op:'get',id:row.id})).topic,'New')
 assert.equal((await a.handle({op:'state'})).pending,1)
 await a.handle({op:'remove',id:row.id})
 await a.handle({op:'import',row})
 assert.deepEqual(await a.handle({op:'list'}),[])
 await assert.rejects(a.handle({op:'get',id:{$ne:1}}))
 await a.close()
})
const uri=process.env.DESIGN_ROOM_TEST_URI
test('MongoDB save, clean restore, private exclusions, offline replay and deletion',{skip:!uri},async()=>{
 const dbName='design_room_test_'+randomUUID().replaceAll('-',''),client=new MongoClient(uri),db=client.db(dbName)
 const row=fixture(),dir=folder()
 let a=createStorage({folder:dir,uri:''}),b
 try{
  await a.handle({op:'save',row});await a.close()
  a=createStorage({folder:dir,uri,database:dbName})
  const status=await a.handle({op:'sync'})
  assert.equal(status.online,true,status.problem)
  assert.equal(status.pending,0)
  const remote=await db.collection('sessions').findOne({_id:row.id})
  assert.doesNotMatch(gunzipSync(remote.payload.buffer).toString(),/PRIVATE/)
  assert.equal(remote.summary.score,75)
  b=createStorage({folder:folder(),uri,database:dbName})
  await b.handle({op:'sync'})
  const restored=await b.handle({op:'get',id:row.id})
  for(const k of ['messages','discussion','review','report','timeline','board'])assert.deepEqual(restored[k],row[k])
  assert.equal(restored.notes,row.notes)
  assert.equal((await a.handle({op:'get',id:row.id})).notes,row.notes)
  await b.handle({op:'save',row:{...restored,updated:2,notes:'Updated reflection'}})
  await b.handle({op:'sync'});await a.handle({op:'sync'})
  assert.equal((await a.handle({op:'get',id:row.id})).notes,'Updated reflection')
  await b.handle({op:'save',row:{...restored,updated:3,notes:''}})
  await b.handle({op:'sync'});await a.handle({op:'sync'})
  assert.equal((await a.handle({op:'get',id:row.id})).notes,'')
  await b.handle({op:'remove',id:row.id});await b.handle({op:'sync'});await a.handle({op:'sync'})
  assert.equal(await a.handle({op:'get',id:row.id}),null)
  const deleted=await db.collection('sessions').findOne({_id:row.id})
  assert.equal(deleted.deleted,true);assert.equal(deleted.payload,undefined)
 }finally{await a.close();await b?.close();await db.dropDatabase();await client.close()}
})
test('a stale browser tab cannot overwrite a more recent save or resurrect a deletion',async()=>{
 const row=fixture(),a=createStorage({folder:folder(),uri:''})
 try{
  await a.handle({op:'import',row})
  await a.handle({op:'save',row:{...row,updated:2},writer:'active',base:1})
  assert.equal((await a.handle({op:'save',row:{...row,updated:3},writer:'other',base:1})).conflict,true)
  await a.handle({op:'remove',id:row.id})
  assert.equal((await a.handle({op:'save',row:{...row,updated:Date.now()+15},writer:'active',base:2})).conflict,true)
 }finally{await a.close()}
})

test('untouched or local-only sessions have no successful Atlas timestamp',async()=>{
 const a=createStorage({folder:folder(),uri:''})
 try{
  assert.equal((await a.handle({op:'state'})).lastSyncedAt,null)
  await a.handle({op:'save',row:fixture()})
  assert.equal((await a.handle({op:'sync'})).lastSyncedAt,null)
 }finally{await a.close()}
})
test('completed Atlas sync time persists through restarts and failed retries',{skip:!uri},async()=>{
 const dir=folder(),name='design_room_test_'+randomUUID().replaceAll('-','')
 let store=createStorage({folder:dir,uri,database:name})
 const row=fixture(),client=new MongoClient(uri)
 try{
  const first=await store.handle({op:'sync'})
  assert.ok(first.lastSyncedAt>0)
  const pending=await store.handle({op:'save',row})
  assert.equal(pending.lastSyncedAt,first.lastSyncedAt)
  await new Promise(resolve=>setTimeout(resolve,10))
  const done=await store.handle({op:'sync'})
  assert.ok(done.lastSyncedAt>first.lastSyncedAt)
  await store.close()
  store=createStorage({folder:dir,uri:'invalid-uri'})
  const failed=await store.handle({op:'sync'})
  assert.equal(failed.online,false)
  assert.equal(failed.lastSyncedAt,done.lastSyncedAt)
 }finally{await store.close();await client.db(name).dropDatabase();await client.close()}
})

test('migrates existing private notes once while keeping local drafts separate',async()=>{
 const dir=folder(),row=fixture(),{id,notes,draft,dictations,followDraft,...rest}=row
 const db=new DatabaseSync(join(dir,'sessions.sqlite'))
 db.exec('CREATE TABLE sessions(id TEXT PRIMARY KEY,updated INTEGER NOT NULL,summary TEXT,payload BLOB,private BLOB,pending INTEGER NOT NULL DEFAULT 1)')
 const pack=x=>gzipSync(JSON.stringify(x))
 db.prepare('INSERT INTO sessions VALUES(?,?,?,?,?,0)').run(id,row.updated,JSON.stringify({id}),pack({id,...rest}),pack({notes,draft,dictations,followDraft}))
 db.prepare('INSERT INTO sessions VALUES(?,?,NULL,NULL,NULL,0)').run(randomUUID(),5)
 db.close()
 for(let i=0;i<2;i++){
  const a=createStorage({folder:dir,uri:''})
  try{
   assert.equal((await a.handle({op:'state'})).pending,1)
   assert.deepEqual(await a.handle({op:'get',id}),{...row,updated:row.updated+1})
  }finally{await a.close()}
 }
 const after=new DatabaseSync(join(dir,'sessions.sqlite'),{readOnly:true})
 const item=after.prepare('SELECT payload,private FROM sessions WHERE id=?').get(id)
 assert.equal(JSON.parse(gunzipSync(item.payload)).notes,notes)
 assert.doesNotMatch(gunzipSync(item.payload).toString(),/PRIVATE/)
 assert.deepEqual(JSON.parse(gunzipSync(item.private)),{draft,followDraft,dictations})
 after.close()
})
