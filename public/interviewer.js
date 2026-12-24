import {cueFor,lastThought,boardCheck} from './pacing.js'
import {makeBrief,lookup,topics} from './brief.js'

export function prepare(s){
 if(!s.guide){
  // Existing rounds may already have negotiated different values.
  const legacy=s.messages.some((m,i)=>i>0&&m.role==='assistant')
  s.guide={brief:makeBrief(s.track,s.topic),log:[],legacy}
 }
 // Older saved rounds may predate the event-specific facts.
 if(s.topic==='A ticket reservation service'&&!s.guide.brief?.facts?.concurrent){
  const updated=makeBrief(s.track,s.topic)
  s.guide.brief={...updated,facts:{...updated.facts,...s.guide.brief?.facts}}
 }
 return s.guide
}
export function clock(track,minutes,remaining){
 const ml=track==='ml',long=minutes===60,wrap=long?240:180
 const total=long?60:45,at=total-remaining/60
 const ends=long?[6,12,20,33,50,56]:[5,10,15,25,38,42]
 const stages=ml?['product goal and constraints','prediction task and success metrics','data, labels and features','training through serving, including a baseline','model choices, offline evaluation and experiment design','production risks, drift and feedback','summary']:
 ['scope and constraints','design-changing estimates','API contracts and storage choices','end-to-end architecture','two or three important trade-offs','failures, scale and observability','summary']
 const index=ends.filter(x=>x<=at).length
 return {index,focus:stages[index],wrap,closing:remaining<=wrap,remaining}
}
export const closingText=track=>track==='ml'
 ?'Let’s wrap up. Could you summarize your ML system, how you’d know it works in production, and the biggest risk you’d address next?'
 :'Let’s wrap up. Could you summarize your design, its biggest limitation, and what you’d improve next?'
export function local(text,action,extra={}){
 return {text,decision:{action,...extra}}
}
export function wrapped(s){return !!s.guide?.log.some(e=>e.action==='wrap'||e.action==='summary')}
export function needsWrap(s,left){
 return !s.finishedAt&&left>0&&clock(s.track,s.minutes,left).closing&&!wrapped(s)
}
export function remember(s,response,time){
 const d=response.decision
 if(!d)return
 const guide=prepare(s)
 guide.log.push({...d,time,turn:s.messages.length-1,...(response.text?{said:response.text}:{})})
}
export function intent(text){
 const end=text.toLowerCase().replaceAll('’',"'").trim().slice(-310).replace(/\b(the|to|a|our)\.\s+/g,'$1 ')
 const last=lastThought(end)
 // A request to continue takes precedence over a calculation earlier in the turn.
 if(/\b(?:can|may|could|should|shall) (?:we|i) (?:(?:now|first|please|just) )*(?:move (?:on|ahead|to)|proceed|continue|go (?:to|ahead|on|step by step)|start with|cover|discuss)\b/.test(last)&&
    !/\b(?:move (?:on to |to )?(?:redis|sql|kafka|dynamo|a database)|how many|how much|what (?:is|are)|do we need)\b/.test(last))return 'transition'
 if(/\b(?:can we go (?:like )?step by step|(?:haven't|have not|didn't|did not) (?:drawn?|designed|covered) (?:any |the )?(?:components?|architecture|design)|(?:let me|can (?:i|we)|i want to) (?:first )?(?:finish|complete) (?:the |my )?(?:api|data model|requirements|metrics|features))\b/.test(end)&&
    !/\b(?:how (?:many|much|long)|do we need|what (?:is|are|about))\b/.test(last))return 'transition'
 if(/\b(?:go with|move (?:data|records|users|traffic|events)|switch (?:from|to) (?:redis|sql|kafka|dynamo|a database))\b/.test(end))return ''
 if(/\b(?:can|may|could|should|shall) (?:i|we) (?:now )?(?:move|go|proceed|continue|switch|jump)\b|\b(?:let me|let's|i(?:'ll| will| want to| would like to)|we(?:'ll| will)) (?:now )?(?:move (?:on|ahead|to)|go (?:ahead|on|to|over)|proceed|switch|jump|talk about|discuss|start with|cover)\b/.test(end)&&
 !/\b(?:how many|what (?:is|are|would|should)|how (?:long|much)|what's|do we need|which (?:one|deep dive)|any questions|why)\b[^.!?]*\??$/.test(end)){
  // An announced change of topic followed by actual design content is no longer a transition.
  const target=end.split(/\b(?:move|go|proceed|switch|continue|jump|discuss|talk about|cover|start with)\b/).at(-1)
  if(target.length<125&&!/[.!?]\s+\w/.test(target.trim()))return 'transition'
 }
 if(/\b(?:does (?:this|that|it) (?:sound|look|seem) (?:right|correct|reasonable|good)|is (?:this|that|it) (?:right|correct)|check (?:my|the) (?:math|calculation|numbers|estimate)|(?:can|could) you verify)\b/.test(end))return 'check'
 if(/\b(?:which|what) (?:one|area|deep dive|topic).*(?:prefer|first|explore|focus|like)|\b(?:where|what) (?:should|would) (?:i|we|you) (?:go|focus|explore|dive|like)\b/.test(end))return 'invite'
 return ''
}
export function immediate(s,remaining,mode,reason,utterance){
 const guide=prepare(s),live=mode==='live',request=mode==='probe'||reason==='requested'
 const last=s.messages.at(-1)
 const text=last?.role==='user'?(utterance||last.text):''
 const kind=intent(text)
 const time=clock(s.track,s.minutes,remaining)
 if(reason==='wrap')return needsWrap(s,remaining)?local(closingText(s.track),'wrap'):local('','wait')
 const hasBoard=!!s.board?.length&&s.board!=='Blank'
 if(boardCheck(text,hasBoard))return null
 if(kind==='transition'&&!time.closing){
  return local(live&&!request&&!/\b(?:can|may|could|should|shall) (i|we)\b|\?\s*$/i.test(text)?'':'Yes, go ahead.','yield',{defer:text.slice(-165)})
 }
 const direct=cueFor(text)==='clarify'
 if(!hasBoard&&!guide.legacy&&topics[s.track]?.includes(s.topic)&&kind!=='check'&&kind!=='invite'&&direct){
  const reply=lookup(guide.brief,text)
  if(reply)return local(reply,'fact')
 }
 if(time.closing&&!direct){
  if(!wrapped(s)){
   if(/\b(?:to summarize|in summary|to sum up|my biggest limitation|in conclusion)\b/i.test(text)&&text.split(/\s+/).length>20)return local(live?'':'Thank you for the summary.','summary')
   return local(closingText(s.track),'wrap')
  }
  if(!text||request||kind==='invite')return local(live?'':'Please finish your summary when you’re ready.','wait')
  if(!/\?\s*$/.test(text)&&reason!=='clarify')return local(live?'':'Thanks. You can finish the round whenever you’re ready.','summary')
 }
 return null
}
