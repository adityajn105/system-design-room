// Each live run owns its mic, transcription queue, pending model request and playback.
import {turnReason,boardCheck} from './pacing.js'
const now=()=>performance.now()
const norm=w=>w.toLowerCase().replace(/[^a-z0-9]/g,'')
function overlap(previous,text){
 const a=previous.split(/\s+/),b=text.split(/\s+/)
 for(let n=Math.min(8,a.length,b.length);n>=1;n--){
  const s=norm(b.slice(0,n).join(' '))
  if(s.length>=3&&s===norm(a.slice(-n).join(' ')))return b.slice(n).join(' ')
 }
 return text
}
const headers={'X-Design-Room':'round'}
export class LiveInterview{
 constructor(ui,speed){
  this.ui=ui;this.pace=speed||'adaptive'
  this.queue=Promise.resolve();this.pending=0;this.buffer=[];this.pre=[];this.current=0;this.previous=''
  this.floor=.002;this.voiced=0;this.quiet=0;this.attack=0;this.speechAt=0
  this.words=0;this.tail='';this.boardAt=0;this.lastReply=-Infinity;this.closed=false
  this.requested=false;this.turn=null
  this.abort=new AbortController();this.reading=null;this.seq=0;this.overlapped=false
 }
 async open(){
  if(!navigator.mediaDevices?.getUserMedia||!window.AudioContext)throw Error('Open this app in Chrome or Safari on localhost to use live audio.')
  this.ctx=new AudioContext({latencyHint:'interactive'})
  await this.ctx.resume()
  if(this.closed)return
  await this.ctx.audioWorklet.addModule('/capture.js')
  if(this.closed)return
  const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
  if(this.closed){stream.getTracks().forEach(t=>t.stop());return}
  this.stream=stream
  const track=stream.getAudioTracks()[0]
  track.onended=()=>this.error('Microphone disconnected. Reconnect it and resume.')
  this.src=this.ctx.createMediaStreamSource(stream)
  this.node=new AudioWorkletNode(this.ctx,'interview-mic',{numberOfOutputs:1,outputChannelCount:[1]})
  this.node.port.onmessage=e=>this.frame(e.data)
  this.src.connect(this.node);this.node.connect(this.ctx.destination)
  this.loop=setInterval(()=>this.schedule(),100);this.started=now();this.status()
 }
 status(){
  if(this.closed)return
  const label=this.reading?'Interviewer speaking':this.thinking?(this.inspect?'Checking board':this.reason==='auto'?'Checking pause':'Preparing reply'):this.voiced?'Hearing you':this.pending?'Transcribing':this.requested?'Waiting for a pause':'Listening'
  if(this.label!==label){this.ui.status(label);this.label=label}
 }
 board(){
  if(this.closed)return
  this.boardAt=now()
  if(this.inspect&&this.turn){
   // A changed canvas invalidates a pending board answer. Resend after edits settle.
   if(this.reason==='requested')this.requested=true
   this.cancelTurn()
  }else if(!this.direct())this.cancelTurn()
 }
 direct(){
  return this.reason==='requested'||this.reason==='clarify'||this.reason==='invite'
 }
 cancelTurn(){
  if(this.turn&&!this.turn.signal.aborted){
   this.turn.abort()
   this.current++
  }
 }
 invite(){
  if(this.closed||this.reading||this.requested)return
  if(this.thinking){
   if(this.direct())return
   this.cancelTurn()
  }
  this.requested=true
  if(this.voiced&&this.quiet>=2)this.flush(false)
  this.status()
  this.schedule()
 }
 frame(buf){
  if(this.closed)return
  let sum=0
  for(let v of buf)sum+=v*v
  const rms=Math.sqrt(sum/buf.length)/32768
  const threshold=Math.max(.008,Math.min(.038,this.floor*3.6))
  const talking=rms>threshold
  if(!talking)this.floor=.98*this.floor+.02*rms
  this.ui.level(Math.min(1,rms*10))
  if(this.reading){
   // Keep pre-roll so the first word survives when the candidate cuts in.
   if(!talking){this.reading.talk=0}
   else{this.reading.talk++}
   this.reading.recent.push(buf);if(this.reading.recent.length>10)this.reading.recent.shift()
   if(this.reading.talk>=5){
    const frames=this.reading.recent
    this.silence();this.pre=frames.slice(0,-1);this.attack=2
   }else return
  }
  if(talking){
   this.attack++;this.quiet=0;this.speechAt=now()
   if(this.attack===3){
    // Invalidate a slow model reply or speech synthesis before it can be heard or saved.
    this.cancelTurn()
    // Keep the unanswered words until we have the next transcript. A cough or
    // a discarded audio block should not erase a direct question.
    if(this.turn&&!this.direct())this.tail=''
   }
  }
  else{this.attack=0;this.quiet++}
  if(!this.voiced){
   this.pre.push(buf);if(this.pre.length>9)this.pre.shift()
   if(this.attack<3)return
   this.buffer=this.pre;this.pre=[];this.voiced=3;this.quiet=0;this.status()
  }else{
   this.buffer.push(buf);if(talking)this.voiced++
  }
  if(this.quiet>=(this.requested?2:10)||(this.buffer.length>=110&&this.quiet>=5))this.flush(false)
  else if(this.buffer.length>=200)this.flush(true)
 }
 flush(split){
  const frames=this.buffer,voiced=this.voiced,over=this.overlapped,seq=this.seq
  this.pre=split?frames.slice(-12):[];this.buffer=[];this.voiced=0;this.attack=0;this.overlapped=split
  if(voiced<5){this.status();return}
  const audio=new Blob(frames,{type:'application/octet-stream'})
  if(this.pending>=7){this.error('Transcription is falling behind. Pause and resume when the Mac is less busy.');return}
  this.pending++;this.status()
  this.queue=this.queue.then(async()=>{
   if(this.discard)return
   const result=await fetch('/api/listen',{method:'POST',headers,body:audio,signal:AbortSignal.timeout(46000)})
   if(!result.ok)throw Error('Transcription stopped. Check the local Whisper setup and resume.')
   const raw=(await result.json()).text.trim()
   const text=over?overlap(this.previous,raw):raw
   this.previous=raw
   if(!text||this.discard)return
   this.ui.transcript(text,seq)
   if(this.closed||seq!==this.seq)return
   this.words+=text.split(/\s+/).length
   this.tail=(this.tail+' '+text).trim().slice(-600)
  }).catch(e=>{if(!this.closed)this.error(e.message);else if(!this.discard)this.ui.warning('The last segment could not be transcribed.')}).finally(()=>{this.pending--;this.status()})
 }
 async schedule(){
  if(this.closed||this.thinking||this.reading||this.pending||this.voiced||this.attack)return
  const closing=this.ui.wrapDue?.()
  if(!this.tail&&!this.requested&&!closing)return
  const t=now()
  let reason=turnReason({pace:this.pace,quiet:t-this.speechAt,words:this.words,
   tail:this.tail,sinceReply:t-this.lastReply,requested:this.requested})
  if(closing&&reason!=='clarify'&&reason!=='requested'){
   if(t-this.speechAt<1700)return
   reason='wrap'
  }
  if(!reason)return
  if(reason!=='requested'&&reason!=='clarify'&&(this.ui.drawing?.()||(this.boardAt&&t-this.boardAt<1250)))return
  this.inspect=boardCheck(this.tail||this.ui.latestSpeech?.()||'',this.ui.hasBoard?.())
  if(this.inspect&&this.ui.drawing?.()){
   if(this.label!=='Finish board edit'){this.label='Finish board edit';this.ui.status(this.label)}
   return
  }
  if(this.inspect&&this.boardAt&&t-this.boardAt<450)return
  this.reason=reason
  const turn=this.turn=new AbortController()
  this.thinking=true;this.requested=false;this.status()
  try{
   const result=await this.ui.request(reason,turn.signal,this.tail)
   if(this.closed||turn.signal.aborted)return
   if(!result.text){this.tail='';this.ui.silent?.(result);return}
   this.action=result.decision?.action
   await this.speak(result.text,()=>this.ui.question(result),turn.signal)
  }catch(e){if(!this.closed&&!turn.signal.aborted)this.error(e.message)}
  finally{
   this.turn=null;this.reason=null;this.action=null;this.inspect=false;this.thinking=false;this.status()
   if(this.requested&&!this.closed)this.schedule()
  }
 }
 async speak(text,append,signal=this.abort.signal){
  if(this.closed)return
  const token=++this.current
  this.silence()
  let sound
  try{
   const r=await fetch('/api/voice',{method:'POST',headers,body:JSON.stringify({text}),signal})
   if(!r.ok)throw Error('Audio playback is unavailable')
   sound=await this.ctx.decodeAudioData(await r.arrayBuffer())
  }catch{if(!this.closed&&!signal.aborted)this.ui.warning('Question shown in chat. Local audio playback is unavailable.')}
  if(this.closed||token!==this.current||signal.aborted)return
  // Recheck after both network hops. Never play or append over new speech.
  if(this.voiced||this.attack||this.pending||(!this.direct()&&this.ui.drawing?.()))return
  if(append&&this.ui.wrapDue?.()&&['probe','challenge','repair'].includes(this.action))return
  if(append){
   this.seq++;this.words=0;this.tail='';this.previous=''
   append()
  }
  if(append&&!['answer','fact','yield'].includes(this.action)&&this.reason!=='clarify')this.lastReply=now()
  if(!sound)return
  const source=this.ctx.createBufferSource();source.buffer=sound;source.connect(this.ctx.destination)
  this.reading={source,talk:0,recent:[]}
  source.onended=()=>{if(this.reading?.source===source)this.silence()}
  source.start();this.status()
 }
 silence(){
  if(this.reading){
   const {source}=this.reading;this.reading=null;source.onended=null
   try{source.stop();source.disconnect()}catch{}
   this.status()
  }
 }
 skip(){this.current++;this.silence()}
 error(msg){if(!this.closed)this.ui.fail(msg)}
 async close(discard=false){
  if(this.closed)return this.queue
  this.closed=true;this.discard=discard;clearInterval(this.loop);this.cancelTurn();this.abort.abort();this.skip()
  this.stream?.getTracks().forEach(t=>{t.onended=null;t.stop()})
  this.src?.disconnect();this.node?.disconnect();this.node?.port.close();this.ctx?.close().catch(()=>{})
  if(!discard&&this.voiced)this.flush(false)
  this.buffer=[];this.pre=[];await this.queue
 }
}
