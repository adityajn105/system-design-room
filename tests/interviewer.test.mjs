import test from 'node:test'
import assert from 'node:assert/strict'
import {prepare,remember,immediate,needsWrap,clock,intent} from '../public/interviewer.js'
import {topics} from '../public/brief.js'
import {decide,planFor,interviewPrompt} from '../policy.mjs'
import {rubrics,scoreReview} from '../review.mjs'
import {LiveInterview} from '../public/live.js'
function round(track='system'){
 const s={topic:track==='ml'?'News feed ranking':'A URL shortener',level:'Senior',minutes:45,left:'15:00',mode:'live',reason:'auto',track,
 messages:[{role:'assistant',text:'Go ahead.',time:'00:00'},{role:'user',text:'Let us walk through the main design.',time:'01:14'}],board:'Blank'}
 prepare(s);return s
}
function probe(s,target,text,extra={}){
 const response=decide(s,JSON.stringify({action:'probe',area:target,target,signal:'partial',text,...extra}))
 remember(s,response,1700)
 return response.text
}
test('all built-in scenarios have private constraints before the first answer',()=>{
 for(const [track,items] of Object.entries(topics))for(const topic of items){
  const {brief}=prepare({track,topic,messages:[]})
  assert.ok(brief.facts.latency&&brief.facts.reads&&brief.risk&&brief.facts.scope)
  assert.ok(track==='ml'?brief.facts.labels:brief.facts.writes)
 }
})
test('repeat facts without steering, and send ambiguous questions to the model',()=>{
 for(const [s,q,term] of [[round(),'How many reads are we expecting per day?',/1 billion/],[round(),'How many new URLs per day?',/10 million/],[round('ml'),'When will labels be available?',/24 hours/],[round('ml'),'What p99 latency do we need?',/200/]]){
  const reply=immediate(s,2400,'live','clarify',q);assert.match(reply.text,term)
  assert.equal(immediate(structuredClone(s),2200,'live','clarify',q).text,reply.text)
 }
 assert.equal(immediate(round(),2400,'live','clarify','What happens if my cache fails?'),null)
})
test('honor candidate transitions and prevent the analytics backfill spiral',()=>{
 const s=round();s.left='27:13'
 const moving='With the schema settled I will now move on to architecture before discussing bottlenecks.'
 assert.equal(intent(moving),'transition')
 assert.equal(immediate(s,1633,'live','auto',moving).text,'')
 assert.equal(immediate(s,1633,'live','clarify','Should I move to the main design?').text,'Yes, go ahead.')
 assert.equal(probe(s,'analytics','How would warehouse analytics work?'),'')
 s.left='14:20';s.guide.log.push({area:'architecture',signal:'partial'})
 assert.ok(probe(s,'analytics','How would late clicks affect daily aggregates?'))
 assert.equal(probe(s,'reliability','What if the monthly backfill fails?'),'')
 assert.equal(probe(s,'storage','How will you store backfills?'),'')
 assert.ok(!interviewPrompt(s,'').system.includes('always ask'))
})
test('security of the score boundary and self-correction for math',()=>{
 const s=round();s.messages.at(-1).text='I get 100 TB for 10 years. Does that sound right?'
 assert.match(decide(s,'{"action":"answer","text":"3.65 TB."}').text,/units/)
 assert.doesNotMatch(decide(s,'{"action":"answer","text":"3.65 TB."}').text,/3.65/)
 assert.doesNotMatch(decide(s,'{"action":"probe","text":"oops"').text,/action/)
})
for(const track of ['ml','system']){
 test(track+' gives up after two probes, records deferred issues and allows one critical challenge',()=>{
  const s=round(track),k=track==='ml'?'labels':'correctness'
  s.guide.log.push({area:'architecture',signal:'partial',note:'Explained end-to-end flow.'})
  assert.ok(probe(s,k,'What could go wrong?'))
  assert.ok(probe(s,k,'Take a concrete example. How does this work?',{action:'repair'}))
  assert.equal(probe(s,k,'One more time?'),'')
  assert.ok(probe(s,k,'Could this critical risk invalidate your design?',{action:'challenge'}))
  assert.equal(probe(s,k,'And one final thing?',{action:'challenge'}),'')
  assert.ok(planFor(s).context.includes('Revisit'))
 })
 test(track+' keeps Your turn on topic and respects explicit invitations',()=>{
  const s=round(track),k=track==='ml'?'serving':'reliability'
  assert.equal(probe(s,k,'What if it fails?',{signal:'strong',note:'Demonstrated failover.'}),'')
  s.reason='requested'
  assert.doesNotMatch(probe(s,k,'What if it fails?'),/\?/)
  s.reason='invite'
  assert.equal(probe(s,'architecture','How does the main path work?'),'How does the main path work?')
  assert.ok(planFor(s).context.includes('Demonstrated failover.'))
  assert.equal(round(track).guide.log.length,0)
 })
 test(track+' closes once in both durations and suppresses late probes',()=>{
  for(const [minutes,remaining] of [[45,180],[60,240]]){
   const s=round(track);s.minutes=minutes;s.left=minutes===45?'02:59':'03:59'
   assert.equal(clock(track,minutes,remaining+1).closing,false)
   assert.ok(needsWrap(s,remaining))
   const reply=immediate(s,remaining,'live','wrap','')
   assert.equal(reply.decision.action,'wrap');remember(s,reply,10)
   assert.ok(!needsWrap(s,remaining-1))
   assert.equal(probe(s,'architecture','What about another edge case?'),'')
   assert.equal(immediate(s,remaining-1,'live','wrap','').text,'')
  }
 })
 test(track+' validates candidate sources and calculates category and overall scores',()=>{
  const s=round(track)
  const raw=['SUMMARY|Clear answer',...Array.from({length:20},(_,i)=>(i+1)+'|'+(i%2+1)+'|T2|Claim at this turn.'),'NEXT|Repeat a drill|Give an alternative.','ERROR|T2|Bad estimate|Use consistent units.'].join('\n')
  const r=scoreReview(s,raw)
  assert.equal(r.report.score,75);assert.equal(r.report.groups.length,Object.keys(rubrics[track]).length)
  assert.equal(r.report.errors[0][0],'01:14')
  assert.equal(scoreReview(s,raw.replace('T2','T1')),null)
  assert.equal(scoreReview(s,raw.replace('T2','B')),null)
  assert.equal(scoreReview(s,raw.replace('T2','-')),null)
 })
}
test('wrap-up is offered after a live pause even when the last model check returned WAIT',async()=>{
 const calls=[]
 const l=new LiveInterview({wrapDue:()=>true,status(){},level(){},request:r=>{calls.push(r);return {text:''}}},'adaptive')
 l.speechAt=performance.now()-3000;l.voiced=10;await l.schedule();assert.deepEqual(calls,[])
 l.voiced=0;await l.schedule();assert.deepEqual(calls,['wrap'])
})

test('custom constraints and explanations bypass canned scenario answers',()=>{
 const s=round()
 s.topic='Build a URL shortener for 400 daily users'
 delete s.guide
 assert.equal(immediate(s,2400,'live','clarify','How many users are we expecting?'),null)
 assert.equal(immediate(round(),2400,'live','auto','When we get a redirect request, we look up the slug.'),null)
})
test('a short check after a separate numeric speech chunk keeps its context',()=>{
 const s=round()
 s.messages.at(-1).text='That gives me 100 TB over ten years.'
 s.utterance='Does that sound right?'
 s.messages.push({role:'user',text:s.utterance})
 assert.equal(decide(s,'{"action":"answer","text":"That is right."}').decision.action,'repair')
 s.messages.splice(-1,0,{role:'assistant',text:'What else?'})
 assert.equal(planFor(s).numeric,false)
})

test('ticketing distinguishes seat holds, seat availability and crowds from retention, uptime and DAU',()=>{
 const s=round();s.topic='A ticket reservation service';delete s.guide
 for(const [q,answer] of [
  ['For capacity planning, how many seeds. per event?',/100 active events/],
  ['How many people browse simultaneously?',/concurrent visitors/],
  ['What is the peak traffic at launch?',/five minutes/],
  ['What is the reservation TTL?',/ten minutes/],
  ['What about seat availability during checkout?',/seat map/],
  ['How many daily active users?',/daily active users/]
 ]){
  assert.match(immediate(s,2300,'live','clarify',q)?.text||'',answer,q)
 }
 assert.equal(immediate(s,2300,'live','clarify','How many tickets per user?'),null)
})
test('neither automatic replies nor Your turn override the ticketing candidate’s plan',()=>{
 const s=round()
 for(const text of ['May we proceed to the interface contract?', 'Let me finish the API contract before sketching services.', 'Can we go step by step? I plan to sketch the gateway later.']){
  s.messages.at(-1).text=text
  for(const reason of ['requested','clarify','auto']){
   s.reason=reason
   assert.equal(immediate(s,2200,'live',reason,text)?.decision.action,'yield',text)
   assert.equal(decide(s,'{"action":"wait"}').decision.action,'yield')
  }
 }
})
test('a mixed reply retains the clarification, not the appended probe',()=>{
 const s=round();s.reason='clarify';s.messages.at(-1).text='Do we need refunds?'
 assert.equal(decide(s,'{"action":"probe","text":"Refunds are out of scope. How will you handle payments?"}').text,'Refunds are out of scope.')
 assert.match(decide(s,'{"action":"wait"}').text,/clarify/)
})
test('board inspection takes priority over canned facts, numeric prompts and handoffs',()=>{
 const s=round();s.board=[{type:'text',text:'Hold 8 minutes'}]
 assert.equal(immediate(s,1800,'live','clarify','How many users per day?'),null)
 s.messages.at(-1).text='Please verify the estimates on the board. May we proceed to the interface contract?'
 assert.equal(immediate(s,1800,'live','requested',s.messages.at(-1).text),null)
 s.board='Hold 8 minutes [text]';s.reason='requested'
 assert.equal(planFor(s).inspect,true)
 assert.match(interviewPrompt(s,'').prompt,/Hold 8 minutes/)
 assert.match(decide(s,'{"action":"answer","text":"Your board shows eight minutes. Yes, go ahead."}').text,/eight minutes/)
 s.messages.at(-1).text='The annotations are complete.'
 assert.doesNotMatch(decide(s,'{"action":"probe","target":"architecture","text":"Walk through the components you’ve drawn?"}').text,/components/)
})

test('an implicit math check reads the board even without the word whiteboard',()=>{
 const s=round()
 s.messages.at(-1).text='Please check my numbers.'
 s.board='50 million lookups daily divided by 100,000 seconds [text]'
 s.reason='clarify'
 assert.equal(planFor(s).inspect,true)
 assert.match(decide(s,JSON.stringify({action:'answer',text:'I see your 100,000 second approximation.'})).text,/100,000/)
 s.board='Blank'
 assert.equal(planFor(s).inspect,false)
})
test('Your turn will not introduce an unrelated issue after a candidate explanation',()=>{
 const s=round();s.reason='requested'
 s.messages.at(-1).text='The reservation payload includes a client request ID.'
 const reply=decide(s,JSON.stringify({action:'probe',area:'api',target:'operations',text:'What alerts would you add?'}))
 assert.equal(reply.decision.action,'yield')
 assert.doesNotMatch(reply.text,/alerts/)
})
