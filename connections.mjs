import {existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {join} from 'node:path'
import {MongoClient} from 'mongodb'
import {readURI} from './storage.mjs'

export class ConnectionError extends Error {}
const fail=message=>{throw new ConnectionError(message)}
const endpoints={openai:'https://api.openai.com/v1',anthropic:'https://api.anthropic.com/v1'}
export const isAPI=id=>Object.hasOwn(endpoints,id)
const trim=s=>typeof s==='string'?s.trim():''
function writePrivate(path,value){
 if(!value){rmSync(path,{force:true});return}
 const temp=path+'.'+randomUUID()
 try{
  writeFileSync(temp,value,{mode:0o600,flag:'wx',flush:true})
  renameSync(temp,path)
 }finally{rmSync(temp,{force:true})}
}
function credentials({key,model,adaptive}){
 key=trim(key);model=trim(model)
 if(!/^[!-~]{10,1024}$/.test(key))fail('Enter a valid API key.')
 if(!/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,119}$/.test(model)||/^sk-/i.test(model)||model===key)fail('Enter the model ID, separate from your API key.')
 return {key,model,adaptive:adaptive===true}
}
async function providerRequest(id,key,path,body,signal,send){
 if(!isAPI(id))fail('Choose a supported API.')
 const headers=id==='openai'?{Authorization:'Bearer '+key}:{'x-api-key':key,'anthropic-version':'2023-06-01'}
 if(body)headers['Content-Type']='application/json'
 let response
 try{
  response=await send(endpoints[id]+path,{method:body?'POST':'GET',headers,redirect:'error',signal,body:body?JSON.stringify(body):undefined})
 }catch{fail('Could not reach the API. Check your network or try again.')}
 if(!response.ok){
  await response.body?.cancel().catch(()=>{})
  fail(({401:'The API key was rejected.',403:'This key does not have access to that model.',404:'Model not found. Check the model ID and account access.',429:'API limit reached. Check your quota and billing.',400:'The model rejected the request. Check image support or disable automatic effort in Settings.'})[response.status]||'The provider could not complete the request.')
 }
 try{return await response.json()}catch{fail('The provider returned an unreadable response.')}
}

export async function generate(id,config,task,d,signal,send=fetch){
 if(!config)fail('Add an API key in Settings or choose another interviewer.')
 const {key,model,adaptive}=config
 const effort=adaptive&&['low','high'].includes(d.effort)?d.effort:''
 const images=[d.image,d.compareImage].filter(x=>typeof x==='string'&&x.startsWith('data:image/png;base64,'))
 const open=id==='openai',limit=task.mode==='review'?16000:task.mode==='discuss'?8000:4096
 const body=open?{
  model,store:false,instructions:task.system,max_output_tokens:limit,
  ...(effort?{reasoning:{effort}}:{}),
  input:[{role:'user',content:[...images.map(image_url=>({type:'input_image',image_url})),{type:'input_text',text:task.prompt}]}]
 }:{
  model,system:task.system,max_tokens:limit,
  ...(effort?{output_config:{effort}}:{}),
  messages:[{role:'user',content:[...images.map(img=>({type:'image',source:{type:'base64',media_type:'image/png',data:img.split(',')[1]}})),{type:'text',text:task.prompt}]}]
 }
 const timeout=AbortSignal.timeout(task.mode==='review'?200000:120000)
 const data=await providerRequest(id,key,open?'/responses':'/messages',body,AbortSignal.any([signal,timeout]),send)
 const parts=open?data.output?.flatMap(x=>x.type==='message'?x.content:[]):data.content
 const text=parts?.filter(x=>x?.type===(open?'output_text':'text')).map(x=>x.text).join('\n').trim()
 if(!text||data.status==='incomplete'||data.stop_reason==='max_tokens')fail('The response was incomplete. Retry or choose a different model.')
 return {text,meta:{provider:id,model:data.model||model,effort,source:data.model?'reported':'configured'}}
}

// Accept ordinary Atlas and local server URIs. Do not accept file paths,
// external credential providers or options that bypass certificate checks.
function validateURI(uri){
 if(!/^mongodb(?:\+srv)?:\/\//.test(uri)||uri.length>4096||/[\s<>#]/.test(uri))fail('Enter a MongoDB URI with the username and password filled in.')
 const params=new URLSearchParams(uri.split('?')[1])
 const allowed=['retrywrites','retryreads','w','appname','authsource','replicaset','directconnection','readpreference','tls','ssl','authmechanism']
 for(const [key,value] of params){
  if(!allowed.includes(key.toLowerCase())||(/^authmechanism$/i.test(key)&&!/^SCRAM-SHA-(1|256)$/.test(value)))fail('Use a standard Atlas or local MongoDB connection string without extra driver options.')
 }
 const client=new MongoClient(uri,{serverSelectionTimeoutMS:6000,connectTimeoutMS:5000,socketTimeoutMS:8000,maxPoolSize:1,writeConcern:{w:'majority'}})
 if(!client.options.tls&&(client.options.srvHost||!client.options.hosts.every(h=>['localhost','127.0.0.1','::1'].includes(h.host))))fail('Remote MongoDB connections require TLS.')
 return client
}
export async function testMongo(uri){
 let client
 try{
  client=validateURI(uri)
  const collection=client.db('design_room').collection('sessions')
  await collection.findOne({},{projection:{_id:1}})
  // Every regular document has an _id. This non-upsert checks update access without changing records.
  await collection.updateOne({_id:{$exists:false}},{$set:{checked:true}},{upsert:false})
 }catch(e){
  if(e instanceof ConnectionError)throw e
  if(e.code===13)fail('Grant the database user read/write access to design_room.')
  if(e.code===18||e.code===8000)fail('Authentication failed. Check the database user and encoded password.')
  fail('MongoDB connection failed. Check the URI, network and IP access list.')
 }finally{await client?.close().catch(()=>{})}
}

export function connections(folder,history,send=fetch){
 mkdirSync(folder,{recursive:true,mode:0o700})
 const file=id=>join(folder,id==='mongodb'?'atlas-uri':id+'-api.json')
 function get(id){
  if(!isAPI(id)||!existsSync(file(id)))return null
  return credentials(JSON.parse(readFileSync(file(id),'utf8')))
 }
 function profiles(){
  return Object.fromEntries(Object.keys(endpoints).map(id=>{
   const item=get(id)
   return [id,{configured:!!item,model:item?.model||'',adaptive:item?.adaptive??true}]
  }))
 }
 const status=async()=>({apis:profiles(),mongodb:{...await history.handle({op:'state'}),managed:!!process.env.DESIGN_ROOM_MONGODB_URI}})
 let changing=false
 async function handle({op,id,secret,model,adaptive,merge}){
  if(op==='status')return status()
  if((!isAPI(id)&&id!=='mongodb')||!['test','save','remove'].includes(op))fail('Unknown connection.')
  if(changing)fail('Another connection is being checked. Try again shortly.')
  changing=true
  try{
   if(id==='mongodb'){
    if(op!=='test'&&process.env.DESIGN_ROOM_MONGODB_URI)fail('This connection is managed by the server environment.')
    const uri=op==='remove'?'':trim(secret)||(op==='test'?readURI(folder):'')
    if(op==='save'&&merge!==true)fail('Confirm that this database may sync your current history.')
    if(op!=='remove')await testMongo(uri)
    if(op!=='test')await history.reconnect(uri,()=>writePrivate(file(id),uri))
   }else if(op==='remove')writePrivate(file(id),'')
   else{
    const item=credentials({key:trim(secret)||get(id)?.key,model,adaptive})
    const info=await providerRequest(id,item.key,'/models/'+encodeURIComponent(item.model),null,AbortSignal.timeout(12000),send)
    if(!info?.id)fail('The model could not be verified.')
    if(op==='save')writePrivate(file(id),JSON.stringify(item))
   }
   return await status()
  }finally{changing=false}
 }
 return {handle,get,profiles}
}
