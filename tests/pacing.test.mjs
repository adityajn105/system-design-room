import test from 'node:test'
import assert from 'node:assert/strict'
import {turnReason,cueFor} from '../public/pacing.js'
import {LiveInterview} from '../public/live.js'

const first='First, users can post. Second, I want the ability to follow other users.'
const lead={pace:'lead',quiet:120000,words:500,tail:first,sinceReply:200000}
test('thinking, listing and drawing cannot start a follow-up in cue-only mode',()=>{
 for(const tail of [first,'Users can upload videos.','Let me finish.','Just a second.','So next','I’m not done yet.','I have one more thing.','That covers the first one, but next I will explain the other two.']){
  assert.equal(turnReason({...lead,tail}),'',tail)
 }
 assert.equal(turnReason({...lead,tail:'Should we support video?',quiet:300}),'')
 assert.equal(turnReason({...lead,tail:'Any questions?',quiet:0}),'')
})
test('distinguishes clarifications and invitations from silence and incomplete thoughts',()=>{
 assert.equal(cueFor('Should we support video uploads in the first version?'),'clarify')
 assert.equal(cueFor('How many users can I assume'),'clarify')
 assert.equal(cueFor('What about videos? I think we only need photos.'),'')
 assert.equal(cueFor('That covers functional requirements.'),'handoff')
 assert.equal(cueFor('I’m done with requirements.'),'handoff')
 for(const tail of ['Any questions?', 'Do you have any follow-up questions for me?', 'Over to you.', 'Ask me a follow-up.']){
  assert.equal(turnReason({...lead,tail}),'invite')
 }
 assert.equal(turnReason({...lead,requested:true}),'requested')
})
test('long-pause mode waits for substantial new speech, quiet and cooldown',()=>{
 const params={...lead,pace:'natural'}
 assert.equal(turnReason(params),'pause')
 for(const override of [{words:25},{quiet:8000},{sinceReply:85000},{tail:'Give me a second.'}]){
  assert.equal(turnReason({...params,...override}),'')
 }
})
function fixture(request){
 const events=[]
 const l=new LiveInterview({request,level(){},status(){},question:r=>events.push(r),fail:assert.fail,warning:assert.fail},'lead')
 l.words=130;l.tail='Any questions?';l.boardAt=l.speechAt=performance.now()-8000
 return {l,events}
}
const resume=l=>{for(let i=0;i<5;i++)l.frame(new Int16Array(640).fill(8000))}
test('speech and uncommitted drawing suppress calls in all modes',async()=>{
 const {l}=fixture(assert.fail)
 for(const pace of ['lead','adaptive','natural','frequent']){
  l.pace=pace;l.voiced=5;await l.schedule()
  l.voiced=0;l.ui.drawing=()=>true;await l.schedule()
 }
})
test('resuming speech cancels slow inference without losing the candidate turn',async()=>{
 const deferred=Promise.withResolvers()
 let signal
 const {l,events}=fixture((reason,s)=>{signal=s;return deferred.promise})
 const task=l.schedule()
 resume(l)
 assert.equal(signal.aborted,true)
 deferred.resolve({text:'Stale?'})
 await task
 assert.equal(l.seq,0);assert.equal(l.thinking,false);assert.deepEqual(events,[])
})
test('late speech synthesis cannot append or play a cancelled response',{timeout:2000},async t=>{
 const deferred=Promise.withResolvers(),started=Promise.withResolvers()
 t.mock.method(globalThis,'fetch',async()=>{started.resolve();return deferred.promise})
 const {l,events}=fixture(async()=>({text:'Stale?'}))
 l.ctx={decodeAudioData:async()=>({}),createBufferSource:assert.fail}
 const task=l.schedule()
 await started.promise;resume(l);deferred.resolve({ok:true,arrayBuffer:async()=>new ArrayBuffer(1)})
 await task
 assert.equal(l.seq,0);assert.deepEqual(events,[])
})
test('WAIT is silent and does not start a polling loop',async()=>{
 let calls=0
 const {l,events}=fixture(async()=>{calls++;return {text:''}})
 await l.schedule();await l.schedule()
 assert.equal(calls,1);assert.deepEqual(events,[])
})

test('natural conversation checks a completed thought without a handoff and gives lists extra time',()=>{
 const base={...lead,pace:'adaptive',quiet:2500,tail:'I would cache the most recent posts for a minute to limit staleness.'}
 assert.equal(turnReason(base),'auto')
 assert.equal(turnReason({...base,tail:first}),'')
 assert.equal(turnReason({...base,tail:first,quiet:4500}),'auto')
 assert.equal(turnReason({...base,tail:'Let me finish.'}),'')
 assert.equal(turnReason({...base,tail:'We would store that because'}),'')
 assert.equal(turnReason({...base,sinceReply:3500}),'')
 assert.equal(turnReason({...base,words:3}),'')
})
test('short NFR questions and manual requests bypass the follow-up cooldown',()=>{
 const params={pace:'adaptive',words:3,tail:'What latency target?',sinceReply:100,quiet:460}
 assert.equal(turnReason(params),'clarify')
 assert.equal(turnReason({...params,tail:'',quiet:0,requested:true}),'requested')
})
test('a manual request supersedes a pending automatic check',async()=>{
 const events=[]
 const {l}=fixture(async(reason,signal)=>{
  events.push(reason)
  if(reason==='auto')await new Promise(resolve=>signal.addEventListener('abort',resolve))
  return {text:''}
 })
 l.pace='adaptive';l.tail='I plan to use a cache to minimize the cost of feed reads.'
 const check=l.schedule()
 l.invite()
 await check
 assert.deepEqual(events,['auto','requested'])
})
test('drawing while waiting for a direct answer does not restart inference',async()=>{
 const deferred=Promise.withResolvers()
 let signal
 const {l}=fixture(async(reason,s)=>{signal=s;return deferred.promise})
 l.tail='How much traffic should I expect?'
 const check=l.schedule()
 l.board()
 assert.equal(signal.aborted,false)
 deferred.resolve({text:''});await check
})

test('direct and fragmented questions bypass every pacing cooldown without Your turn',()=>{
 for(const pace of ['lead','adaptive','natural','frequent']){
  for(const tail of ['How many tickets are sold. per event.', 'Latency target.', 'Could we first discuss the API contract.', 'Please check the white board.', 'Can you look at my diagram?', 'How long is a reservation valid.', 'What are the labels. Um.']){
   assert.equal(turnReason({pace,tail,quiet:520,words:2,sinceReply:50}),'clarify',tail)
  }
 }
 assert.equal(cueFor('I am writing the requirements on the board.'),'')
 assert.equal(cueFor('Hold on, let me think.'),'hold')
})
test('noise cannot erase an unanswered direct question',async()=>{
 const calls=[]
 const {l}=fixture(async(reason,signal,tail)=>{
  calls.push(tail)
  if(calls.length===1)await new Promise(resolve=>signal.addEventListener('abort',resolve))
  return {text:''}
 })
 l.tail='Do we need account recovery?'
 const check=l.schedule()
 for(let i=0;i<3;i++)l.frame(new Int16Array(640).fill(8000))
 for(let i=0;i<12;i++)l.frame(new Int16Array(640))
 await check;l.speechAt=performance.now()-1600;await l.schedule()
 assert.deepEqual(calls,['Do we need account recovery?','Do we need account recovery?'])
})
test('edits invalidate a pending board answer and recheck after the edit settles',async()=>{
 let version=1
 const versions=[]
 const {l,events}=fixture(async(reason,signal)=>{
  versions.push(version)
  if(version===1)await new Promise(resolve=>signal.addEventListener('abort',resolve))
  return {text:'Version '+version}
 })
 l.tail='Check my whiteboard please.'
 l.speak=async (text,append)=>append()
 const pending=l.schedule();version++;l.board();await pending
 assert.deepEqual(events,[])
 l.boardAt=performance.now()-900
 await l.schedule()
 assert.deepEqual(versions,[1,2])
 assert.deepEqual(events,[{text:'Version 2'}])
})

test('a spoken request to check numbers works without punctuation and after a cooldown',()=>{
 assert.equal(turnReason({...lead,tail:'Please check my numbers',quiet:510,sinceReply:15}),'clarify')
 assert.equal(cueFor('Let me check my numbers.'),'')
})
