import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,statSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {connections,generate,testMongo} from '../connections.mjs'
import {phaseProfile} from '../public/effort.js'
import {createStorage} from '../storage.mjs'
import {MongoClient} from 'mongodb'
import {randomUUID} from 'node:crypto'

const folder=()=>mkdtempSync(join(tmpdir(),'room-settings-'))
const key='fake-credential-for-testing',model='test-model'
const ok=async()=>Response.json({id:model})
const history={handle:async()=>({configured:false})}
for(const id of ['openai','anthropic']){
 test(id+' tests without saving and saves only validated credentials outside session data',async()=>{
  const dir=folder(),file=join(dir,id+'-api.json')
  const manager=connections(dir,history,async(url,opts)=>{
   assert.equal(url,'https://api.'+id+'.com/v1/models/'+model)
   assert.equal(opts.redirect,'error');assert.equal(opts.method,'GET')
   assert.equal(opts.headers.Authorization||opts.headers['x-api-key'],(id==='openai'?'Bearer ':'')+key)
   return ok()
  })
  const data={id,secret:key,model,adaptive:true}
  await manager.handle({...data,op:'test'})
  assert.equal(existsSync(file),false)
  const saved=await manager.handle({...data,op:'save'})
  assert.equal(statSync(file).mode&0o777,0o600)
  assert.equal(JSON.stringify(saved).includes(key),false)
  assert.equal(saved.apis[id].configured,true)
  const restarted=connections(dir,history,ok)
  assert.equal(restarted.get(id).key,key)
  const rejected=connections(dir,history,async()=>Response.json({error:key},{status:401}))
  await assert.rejects(rejected.handle({...data,op:'save',secret:'invalid-replacement'}),/key was rejected/)
  assert.equal(manager.get(id).key,key)
  await restarted.handle({op:'save',id,model:'other-model',secret:''})
  assert.equal(manager.get(id).key,key)
  await restarted.handle({op:'remove',id})
  assert.equal(manager.get(id),null)
 })
 test(id+' sends only interview context to a fixed endpoint and uses phase effort',async()=>{
  const config={key,model,adaptive:true},apis={[id]:config}
  const image='data:image/png;base64,Zmlyc3Q=',compareImage='data:image/png;base64,c2Vjb25k'
  for(const [mode,effort] of Object.entries({live:'low',answer:'',review:'high',discuss:'high'})){
   const profile=phaseProfile({engine:id},null,mode,true,apis)
   assert.equal(profile.effort,effort);assert.equal(profile.model,model)
   const response=await generate(id,config,{mode,system:'role',prompt:'context'},{image,compareImage,effort,notes:'secret note',key:'untrusted',model:'untrusted'},new AbortController().signal,async(url,opts)=>{
    const body=JSON.parse(opts.body),open=id==='openai'
    assert.equal(url,open?'https://api.openai.com/v1/responses':'https://api.anthropic.com/v1/messages')
    assert.equal(body.model,model)
    assert.equal((body.reasoning||body.output_config)?.effort||'',effort)
    assert.doesNotMatch(opts.body,/secret note|untrusted|fake-credential/)
    assert.ok(opts.body.indexOf('Zmlyc3Q=')<opts.body.indexOf('c2Vjb25k'))
    assert.equal((body.input||body.messages)[0].content.length,3)
    if(open)assert.equal(body.store,false)
    return Response.json(open?{model:'actual',output:[{type:'message',content:[{type:'output_text',text:'OK'}]}]}:{model:'actual',content:[{type:'text',text:'OK'}]})
   })
   assert.deepEqual(response,{text:'OK',meta:{provider:id,model:'actual',source:'reported',effort}})
  }
  assert.equal(phaseProfile({engine:id},null,'review',true,{[id]:{...config,adaptive:false}}).effort,'')
 })
}
test('rejects invalid models and connection strings before making network calls',async()=>{
 const manager=connections(folder(),history,()=>assert.fail('unexpected request'))
 for(const model of ['../escape','sk-example',key,'model?url=invalid']){
  await assert.rejects(manager.handle({op:'save',id:'openai',model,secret:key}),/model ID/)
 }
 await assert.rejects(manager.handle({op:'save',id:'../file',model,secret:key}),/Unknown/)
 await assert.rejects(manager.handle({op:'save',id:'mongodb',secret:'mongodb://localhost'}),/Confirm/)
 for(const uri of ['https://invalid','mongodb://host.invalid','mongodb://localhost/?tlsCAFile=bad','mongodb://localhost/?tlsInsecure=true','mongodb://localhost/?authMechanism=MONGODB-AWS']){
  await assert.rejects(testMongo(uri))
 }
})
test('disconnect keeps local interviews, reconnect uploads acknowledged history to an empty database',{skip:!process.env.DESIGN_ROOM_TEST_URI},async()=>{
 const uri=process.env.DESIGN_ROOM_TEST_URI,dir=folder(),database='test_'+randomUUID(),client=new MongoClient(uri)
 const store=createStorage({folder:dir,uri:'',database})
 const sessions=client.db(database).collection('sessions')
 try{
  const row={id:'example',messages:[{text:'hello'}],board:[],updated:1,notes:'saved'}
  await store.handle({op:'save',row})
  await store.reconnect(uri,()=>{})
  assert.equal((await store.handle({op:'sync'})).pending,0)
  assert.equal(await sessions.countDocuments(),1)
  await store.reconnect('',()=>{})
  assert.equal((await store.handle({op:'state'})).lastSyncedAt,null)
  assert.equal((await store.handle({op:'get',id:row.id})).notes,'saved')
  await sessions.deleteOne({_id:'example'})
  await store.reconnect(uri,()=>{})
  await store.handle({op:'sync'})
  assert.equal(await sessions.countDocuments(),1)
 }finally{await store.close();await client.db(database).dropDatabase();await client.close()}
})
