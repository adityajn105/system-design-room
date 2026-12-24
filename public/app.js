import {openSettings} from './settings.js'
import {boardCheck} from './pacing.js'
import {phaseProfile} from './effort.js'
import {topics} from './brief.js'
import {scorecard} from './scorecard.js'
import {prepare,remember,immediate,needsWrap,wrapped,clock,closingText,local} from './interviewer.js'
import {lastSyncLabel,storageLabel,openHistory,normalize,saveDrawing,snapshot} from './history.js'
import {LiveInterview} from './live.js'
import {$,esc,icon,initBoard,loadBoard,describe,image,drawing} from './board.js'
initBoard()
const names={ml:'ML system design',system:'System design'}
const apiEngine=id=>['openai','anthropic'].includes(id)
const hostedEngine=id=>apiEngine(id)||['codex','claude'].includes(id)
const models={openai:'OpenAI API',anthropic:'Anthropic API',codex:'GPT via Codex',claude:'Claude Code',apple:'Apple Intelligence',ollama:'Ollama'}
const apiNotice='Uses your saved API key. The provider receives your transcript, whiteboard and debrief context. API charges may apply.'
const details={openai:apiNotice,anthropic:apiNotice,apple:'On-device language model. Reads your transcript and labeled diagram. Requires Apple Intelligence on this Mac.',claude:'Uses your installed Claude Code CLI. The provider receives your transcript and board. Debriefs include feedback, discussion and selected drawings. Usage limits or charges may apply.',codex:'Uses your installed Codex CLI. The provider receives your transcript and board. Debriefs include feedback, discussion and selected drawings. Usage limits or charges may apply.',ollama:'Uses your local Ollama server on port 11434. Choose an installed, on-device model. Reads your transcript and labeled diagram.'}
const $d=$('dialog'),fmt=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
let live=null,livePaused=false,transitioning=false,liveError='',pace=localStorage.getItem('room-pacing-v3')||'adaptive',fastLive=true,resolved=null
let caps={},busy=false,controller,rec,stream,audioData=[],recordStart=0,voiceBusy=false,tts=localStorage.getItem('room-sound')==='yes'
let frame=0,editing=false,archive,initial
try{
 archive=await openHistory()
 const rows=await archive.list()
 if(rows.length)initial=await archive.get(rows[0].id)
}catch{
 document.body.innerHTML='<main style="display:block;padding:32px"><h1>Unable to open session history</h1><p>Open the Design Room Mac app and reload. Existing history is safe.</p></main>'
 throw Error('Local history unavailable')
}
let pref=JSON.parse(localStorage.getItem('room-prefs')||'{"engine":"codex","model":"llama3.2"}')
function create(track='ml',topic=topics.ml[0],level='Senior',minutes=45){
 const feed=topic===topics.ml[0]
 const brief=feed?'Design a personalized home feed that ranks posts from friends, groups and suggested creators.':'Design '+topic[0].toLowerCase()+topic.slice(1)+' for a product used at scale.'
 const intro=brief+' Talk me through how you would approach it.'
 return {id:crypto.randomUUID(),date:Date.now(),track,topic,level,minutes,brief,elapsed:0,started:0,board:[],notes:'',draft:'',messages:[{role:'assistant',text:intro,time:0,step:0}],review:''}
}
// Leave old example sessions intact in history. Start fresh if the example was never used.
const unusedExample=initial&&!initial.finishedAt&&!initial.elapsed&&!initial.draft&&!initial.notes&&initial.messages.length===1&&initial.board.length===7&&initial.board.every(a=>a.starter)
let s=normalize(unusedExample?create():initial||create())
const elapsed=()=>Math.max(0,Math.floor((s.elapsed+(s.started?Date.now()-s.started:0))/1000))
const left=()=>Math.max(0,s.minutes*60-elapsed())
let toastTimer,pendingWrite
function toast(t){$('toast').textContent=t;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3400)}
async function save(leaving=false){
 s.interviewer={...pref}
 s.updated=Math.max(Date.now(),(s.updated||0)+1)
 const ticket=pendingWrite=Symbol()
 try{
  const state=await archive.save(s,leaving)
  if(pendingWrite===ticket){showStorage(state);pendingWrite=null}
  return true
 }catch(error){
  toast(error.message==='conflict'?'A newer version exists. Export your changes and reopen this session.':'Save failed. Export a copy and check that Design Room is running.')
  return false
 }
}
$('saveTranscript').onclick=async()=>{
 const session=s,questions=s.discussion.filter(m=>m.role==='user').length
 const draft=s.followDraft.trim()?' Unsent text saved as a draft.':''
 const button=$('saveTranscript')
 button.disabled=true
 button.textContent='Saving…'
 const saved=await save()
 button.textContent='Save'
 lock()
 if(saved&&session===s){
  const count=questions?' with '+questions+' follow-up'+(questions===1?'':'s'):''
  try{
   const state=await archive.sync()
   showStorage(state)
   toast('Transcript saved'+count+'. '+storageLabel(state)+'.'+draft)
  }catch{toast('Saved on this Mac. Atlas sync status unavailable.')}
 }
}
function showStorage(state){
 $('past').title='Session history · '+storageLabel(state)+' · '+lastSyncLabel(state)
 if($('lastSync'))$('lastSync').textContent=lastSyncLabel(state)
 if($('storeStatus'))$('storeStatus').textContent=storageLabel(state)
}
function addTurn(reply,step=frame){
 if(reply.decision?.action==='wrap'&&wrapped(s))return
 remember(s,reply,elapsed())
 if(reply.text){
  s.messages.push({role:'assistant',text:reply.text,time:elapsed(),step,at:Date.now(),meta:reply.meta})
  cards()
 }
 save()
}
function wrap(){
 return local(closingText(s.track),'wrap')
}
function tick(){
 $('timer').querySelector('b').textContent=fmt(left())
 if(s.started&&!live&&!livePaused&&!transitioning&&!busy&&!voiceBusy&&!rec&&!$d.open&&!drawing()&&needsWrap(s,left())){
  const reply=wrap();addTurn(reply)
  if(tts)read(reply.text)
  if($('app').classList.contains('drawing'))toast(reply.text)
 }
 if(!left()&&s.started){if(live)leaveLive(false);pause();toast('Time is up. Finish for feedback or keep practicing.')}
 if(rec?.state==='recording'){$('mic').querySelector('span').textContent='Stop '+fmt(Math.floor((Date.now()-recordStart)/1000));if(Date.now()-recordStart>=300000)rec.stop()}
}
function timerIcon(){$('timer').firstElementChild.outerHTML=icon(s.started?'pause':'play');$('timer').title=s.started?'Pause timer':'Start timer'}
function start(){if(s.finishedAt)return;if(!s.started&&left()){s.started=Date.now();timerIcon();save()}}
function pause(){if(s.started){s.elapsed+=Date.now()-s.started;s.started=0;timerIcon();save()}}
$('timer').onclick=()=>live||livePaused?$('livePause').click():s.started?pause():start()
function read(text){
 if(live||livePaused)return
 if(!window.speechSynthesis)return toast('Voice playback is unavailable in this browser.')
 speechSynthesis.cancel()
 const line=new SpeechSynthesisUtterance(text.replace(/[*#]/g,''));line.lang='en-US'
 const voice=speechSynthesis.getVoices().find(v=>v.localService&&v.lang.startsWith('en'))
 if(!voice)return toast('No local English voice is available. Try again after voices load.')
 line.voice=voice;speechSynthesis.speak(line)
}
const draftKey=()=>s.finishedAt?'followDraft':'draft'
const talk=()=>s.finishedAt?s.discussion:s.messages
const clockTime=at=>new Date(at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})
function entries(group,after){
 return group.map((m,i)=>{
  const you=m.role==='user',label=after?clockTime(m.at):fmt(m.time),key=(after?'d':'i')+i
  const link=s.finishedAt&&Number.isInteger(m.step)?'<button type="button" data-frame="'+key+'">View board</button>':''
  const discuss=s.finishedAt&&!after?'<button type="button" data-discuss="'+i+'">Discuss</button>':''
  return '<div class="entry"><div class="byline"><span class="badge '+(you?'user':'')+'">'+icon(you?'user':'wave')+'</span>'+(you?'You':'Interviewer')+'<small>'+label+'</small>'+(!you?'<button type="button" data-read="'+key+'" aria-label="Play response" title="Play response">'+icon('audio')+'</button>':'')+'</div><p>'+esc(m.text)+'</p>'+(m.meta?'<div class="modelStamp" title="'+esc(metaTitle(m.meta))+'">'+esc(modelLabel(m.meta))+(m.meta.boardInput==='image'?' · Board attached':m.meta.boardInput==='text'?' · Board labels sent':'')+'</div>':'')+(link||discuss?'<div class="entryActions">'+link+discuss+'</div>':'')+'</div>'
 }).join('')
}
function cards(){
 const done=!!s.finishedAt,chat=$('chat')
 $('jumpReview').hidden=!done
 $('jumpReview').textContent=s.report?s.report.score+'/100':'Feedback'
 $('jumpReview').onclick=()=>{chat.scrollTop=chat.querySelector('.feedback').offsetTop}
 const review=s.review? (s.report?scorecard(s.report,s.level):'<h3>Interview feedback</h3><p>'+esc(s.review)+'</p><button type="button" class="outline" id="addReview">Get detailed score</button>')+(s.reviewMeta?'<small>'+esc(modelLabel(s.reviewMeta))+'</small>':''):'<h3>Interview complete</h3><p>Ask about any answer or keep drawing to try a different design. Your original board is saved.</p><button class="outline" id="addReview" type="button">Get feedback</button>'
 const privateText=[...s.dictations.map(d=>(d.after?'After interview · '+clockTime(d.at):fmt(d.time))+'\n'+d.text),...(done&&s.draft.trim()?['Unsent interview draft\n'+s.draft]:[])]
 $('voiceDrafts').hidden=!privateText.length
 $('voiceText').textContent=privateText.join('\n\n')
 chat.innerHTML=entries(s.messages,false)+(done?'<section class="feedback">'+review+'</section>'+entries(s.discussion,true):'')
 chat.querySelectorAll('[data-source]').forEach(b=>b.onclick=()=>{
  const ref=b.dataset.source
  if(ref==='B'){showBoard(s.finalStep);if(matchMedia('(max-width:790px)').matches&&!$('app').classList.contains('drawing'))$('switchView').click();return}
  const i=Number(ref.slice(1))-1,m=s.messages[i]
  const entry=chat.querySelector('[data-discuss="'+i+'"]')?.closest('.entry')
  if(entry){
   const position=chat.scrollTop,wasEditing=editing,previousFrame=frame
   if(Number.isInteger(m?.step))showBoard(m.step)
   chat.scrollTop=entry.offsetTop;entry.classList.add('cited')
   const back=document.createElement('button')
   back.type='button';back.textContent='Back to score';back.className='backScore'
   back.onclick=()=>{entry.classList.remove('cited');back.remove();showBoard(previousFrame,wasEditing);chat.scrollTop=position}
   entry.querySelector('.backScore')?.remove();entry.prepend(back)
  }
 })
 const message=key=>(key[0]==='d'?s.discussion:s.messages)[+key.slice(1)]
 chat.querySelectorAll('[data-read]').forEach(b=>b.onclick=()=>read(message(b.dataset.read).text))
 chat.querySelectorAll('[data-frame]').forEach(b=>b.onclick=()=>showBoard(message(b.dataset.frame).step))
 chat.querySelectorAll('[data-discuss]').forEach(b=>b.onclick=()=>{
  const m=s.messages[+b.dataset.discuss];if(Number.isInteger(m.step))showBoard(m.step)
  const quote='At '+fmt(m.time)+', '+(m.role==='user'?'I said':'you asked')+' “'+m.text.slice(0,380)+(m.text.length>380?'…':'')+'”'
  $('answer').value=s.followDraft=[s.followDraft,quote+' How could I have handled this better?'].filter(Boolean).join('\n');save();$('answer').focus()
 })
 if($('addReview')){$('addReview').onclick=()=>ask('review');$('addReview').disabled=busy||!!rec||voiceBusy}
 $('followPrompts').hidden=!done||!!s.discussion.length||busy
 chat.scrollTop=chat.scrollHeight
 if(done&&!s.discussion.length)chat.scrollTop=chat.querySelector('.feedback').offsetTop
}
function boardHeader(){
 if(!s.finishedAt)return
 $('replay').max=s.timeline.length;$('replay').value=frame;$('replay').disabled=!s.timeline.length
 const patch=s.timeline[frame-1]
 const label=editing?'Latest':frame===s.finalStep?'Final board':frame===0?'Start':frame>s.finalStep?'Later edit':fmt(patch.time)
 $('frameLabel').textContent=label+' · '+frame+'/'+s.timeline.length
 $('original').setAttribute('aria-pressed',!editing&&frame===s.finalStep)
 $('revision').setAttribute('aria-pressed',editing)
}
function showBoard(index,edit=false){
 frame=Math.min(s.timeline.length,Math.max(0,index));editing=edit
 const list=!s.finishedAt?s.board:edit?s.revision:snapshot(s,frame)
 loadBoard(list,!s.finishedAt||edit?next=>{
  saveDrawing(s,next,elapsed());frame=s.timeline.length;boardHeader();save();live?.board()
 }:null)
 boardHeader()
}
$('replay').oninput=e=>showBoard(+e.target.value)
$('original').onclick=()=>showBoard(s.finalStep)
$('revision').onclick=()=>showBoard(s.timeline.length,true)

function friendly(id){
 return String(id||'').replace(/^(?:[a-z]+\.)?anthropic\./i,'').replace(/^claude-(opus|haiku|sonnet)-(\d+)-(\d+).*/i,(_,name,a,b)=>'Claude '+cap(name)+' '+a+'.'+b).replace(/^gpt-([\d.]+)-([a-z]+)$/i,(_,v,n)=>'GPT-'+v+' '+cap(n)).replace(/^(opus|haiku|sonnet)$/i,x=>'Claude '+cap(x))
}
function cap(x){return x==='xhigh'?'Extra high':x[0].toUpperCase()+x.slice(1)}
function modelLabel(m){
 let name=friendly(m.model)||models[m.provider]||'Default'
 if(m.provider==='ollama')name='Ollama / '+name
 return name+(m.effort?' / '+cap(m.effort):['claude','codex'].includes(m.provider)?' / Default effort':'')
}
function metaTitle(m){
 return [models[m.provider],m.model||'CLI default',m.source==='reported'?'Model reported by provider':'Model from settings',m.effort?(m.effortConfirmed?'Reported effort ':'Configured effort ')+m.effort:''].filter(Boolean).join(' · ')
}
function profileFor(mode,fast=fastLive){
 return phaseProfile(pref,caps.profiles,mode,fast,caps.apis)
}
function labelModel(){
 const m=(live||livePaused)?(live?.reported||profileFor('live')):(resolved||profileFor(s.finishedAt?'discuss':'answer'))
 $('provider').querySelector('span').textContent=modelLabel(m);$('liveModel').textContent=modelLabel(m);$('provider').title=metaTitle(m)+' · '+details[pref.engine];$('sound').innerHTML=icon(tts?'audio':'silent');$('sound').classList.toggle('on',tts);$('sound').setAttribute('aria-pressed',tts)}
function sync(persist=true){
 prepare(s)
 if(s.interviewer){pref={...s.interviewer};resolved=null}
 const done=!!s.finishedAt;$('notes').open=false;$('voiceDrafts').open=false
 $('app').classList.toggle('done',done);$('replayBar').hidden=!done
 $('saveTranscript').hidden=!done
 $('timer').hidden=done;$('end').textContent=done?'Export':'Finish';$('discussion').textContent=done?'Debrief':'Interviewer'
 $('problem').querySelector('span').textContent=s.topic;$('meta').textContent=names[s.track]+' / '+s.level+' / '+(done?fmt(elapsed())+' elapsed':s.minutes+' min')
 $('brief').querySelector('h1').textContent=s.topic;$('brief').querySelector('p').textContent=s.brief;$('brief').querySelector('p').hidden=s.messages[0]?.text.startsWith(s.brief)
 $('send').title=done?'Send follow-up (Enter)':'Send answer (Enter)';$('send').setAttribute('aria-label',done?'Send follow-up':'Send answer')
 $('answer').setAttribute('aria-label',done?'Follow-up question':'Your answer');$('answer').placeholder=done?'Ask about your answer or diagram…':'Talk through your design or type here…'
 $('answer').value=s[draftKey()];$('pad').value=s.notes
 showBoard(s.timeline.length,done)
 cards();tick();timerIcon();labelModel();displayStatus('');lock();if(persist)save()
}
function displayStatus(msg,err=false,action,cb){
 const el=$('status');el.textContent=msg;el.hidden=!msg;el.className=err?'err':''
 if(action){const b=document.createElement('button');b.type='button';b.textContent=action;b.onclick=cb;el.append(b)}
}
$('pad').oninput=e=>{s.notes=e.target.value;save()};$('answer').oninput=e=>{s[draftKey()]=e.target.value;save()}
$('sound').onclick=()=>{tts=!tts;localStorage.setItem('room-sound',tts?'yes':'no');labelModel();if(tts)read(talk().findLast(m=>m.role==='assistant')?.text||s.review||s.messages.at(-1).text);else window.speechSynthesis?.cancel()}
$('switchView').onclick=()=>{$('app').classList.toggle('drawing');$('switchView').textContent=$('app').classList.contains('drawing')?'Show chat':'Expand board'}
function lock(){
 const base=!!(busy||rec||voiceBusy||transitioning),ongoing=!!(live||livePaused)
 for(const id of ['new','problem','past','settings','options','provider','probe','send','beginLive','mic','sound'])$(id).disabled=base||ongoing
 $('mic').disabled=busy||voiceBusy||ongoing||transitioning
 for(const id of ['end','timer','livePause','liveOff','saveTranscript'])$(id).disabled=base
 $('beginLive').hidden=ongoing||!!s.finishedAt;$('probe').hidden=!!s.finishedAt
 $('followPrompts').hidden=!s.finishedAt||!!s.discussion.length||base
 if($('addReview'))$('addReview').disabled=base
 $('editor').hidden=ongoing;$('liveBar').hidden=!ongoing;$('liveInfo').hidden=!ongoing
 $('liveBar').classList.toggle('paused',livePaused)
 $('livePause').innerHTML=livePaused?icon('play')+'Resume':icon('pause')+'Pause'
}
function modal(title,html){$('dtitle').textContent=title;$('content').innerHTML=html;if(!$d.open)$d.showModal();$d.scrollTop=0}
$('close').onclick=()=>$d.close()
const btn=(id,title,cls='primary')=>'<button type="button" id="'+id+'" class="'+cls+'">'+title+'</button>'
const opts=(array,value)=>array.map(x=>'<option '+(x===value?'selected':'')+' value="'+esc(x)+'">'+esc(x)+'</option>').join('')
function modelFields(){
 return '<label for="engine">Interviewer model</label><select id="engine">'+Object.keys(models).map(k=>'<option value="'+k+'" '+(k===pref.engine?'selected':'')+'>'+models[k]+(apiEngine(k)?(caps.apis?.[k]?.configured?'':' (add key)'):hostedEngine(k)?' (CLI)':' (local)')+'</option>').join('')+'</select><div id="hosted"><div class="row"><div><label for="cliModel">Model</label><select id="cliModel"></select></div><div><label for="effort">Manual interview effort</label><select id="effort"></select></div></div><p class="muted" id="activeModel"></p></div><div id="ollama"><label for="modelname">Ollama model</label><input id="modelname" value="'+esc(pref.model)+'"></div><p class="muted" id="privacy"></p><button type="button" id="manageAPI" class="outline" hidden>Manage API connections</button>'
}
function modelsUI(){
 const refresh=()=>{
 const k=$('engine').value,cfg=caps.profiles?.[k];$('ollama').hidden=k!=='ollama';$('hosted').hidden=!cfg
 if(cfg){
  const select=$('cliModel'),eff=$('effort')
  select.innerHTML='<option value="">CLI default'+(cfg.model?' ('+esc(friendly(cfg.model))+')':'')+'</option>'+cfg.models.map(m=>'<option value="'+esc(m.id)+'">'+esc(friendly(m.id))+'</option>').join('')
  select.value=k===pref.engine?pref.cliModel||'':''
  const refreshEffort=()=>{
   const model=select.value||cfg.model,levels=cfg.models.find(m=>m.id===model)?.levels
   const def=model===cfg.model?cfg.effort:''
   eff.innerHTML='<option value="">Default'+(def?' ('+esc(cap(def))+')':'')+'</option>'+(levels?.length?levels:['low','medium','high','max']).map(x=>'<option value="'+x+'">'+cap(x)+'</option>').join('')
   if(k===pref.engine&&(pref.cliModel||'')===select.value)eff.value=pref.effort||''
  }
  select.onchange=refreshEffort;refreshEffort()
  $('activeModel').textContent=(resolved&&k===pref.engine?'Last response from '+modelLabel(resolved)+'. ':'')+'Live interviews default to Low for speed. Feedback and Q&A use High when available.'
 }
 const api=apiEngine(k),configured=caps.apis?.[k]?.configured
 $('manageAPI').hidden=!api||!!$('connectionsLink')
 $('manageAPI').onclick=()=>connectionsPage(k)
 for(const id of ['apply','launch'])if($(id))$(id).disabled=api&&!configured
 if(api){$('privacy').textContent=configured?caps.apis[k].model+'. '+apiNotice:'Add an API key and model ID in Settings first.';return}
 $('privacy').textContent=(caps[k]===false?'Unavailable on this Mac right now. ':'')+details[k]}
 $('engine').onchange=refresh;refresh()
}
function setPref(){const engine=$('engine').value;pref={engine,model:$('modelname').value.trim()||'llama3.2',cliModel:caps.profiles?.[engine]?$('cliModel').value:'',effort:caps.profiles?.[engine]?$('effort').value:''};resolved=null;localStorage.setItem('room-prefs',JSON.stringify(pref));labelModel()}
function connectionsPage(expand){
 pause()
 openSettings({modal,active:pref.engine,expand,
  update(state,id,op){
   caps.apis=state.apis;showStorage(state.mongodb)
   if(id===pref.engine&&op!=='test'){
    resolved=null
    displayStatus(op==='remove'?'API key removed. Choose another interviewer before continuing.':'',true)
   }
   labelModel()
  },
  async use(engine){
   pref={engine,model:pref.model||'llama3.2',cliModel:'',effort:''}
   resolved=null;localStorage.setItem('room-prefs',JSON.stringify(pref))
   labelModel();displayStatus('');$d.close()
   if(await save())toast(models[engine]+' selected')
  }
 })
}
$('settings').onclick=()=>connectionsPage()
function settings(){
 modal('Interviewer settings',modelFields()+'<p class="muted">'+(caps.speech===true?'Whisper is ready for local English dictation.':caps.speech===false?'Whisper is unavailable. See the setup guide or type a response.':'Checking the speech model…')+' Audio stays on this Mac. Live mode sends transcripts and board context automatically.</p><div class="row actions">'+btn('apply','Save settings')+btn('connectionsLink','Settings','outline')+'</div>');modelsUI()
 $('connectionsLink').onclick=()=>connectionsPage(apiEngine($('engine').value)?$('engine').value:undefined)
 $('apply').onclick=()=>{setPref();displayStatus('');save();$d.close();toast('Interviewer updated')}
}
$('options').onclick=$('provider').onclick=settings
function setup(){
 modal('New interview','<label for="track">Track</label><select id="track"><option value="system">System design</option><option value="ml">ML system design</option></select><label for="topic">Design problem</label><select id="topic"></select><input id="custom" aria-label="Custom design problem" placeholder="Your custom problem" maxlength="300" hidden><div class="row"><div><label for="lvl">Level</label><select id="lvl">'+opts(['Mid-level','Senior','Staff'],s.level)+'</select></div><div><label for="len">Length</label><select id="len">'+opts(['45 min','60 min'],s.minutes+' min')+'</select></div></div>'+modelFields()+'<div class="row actions">'+btn('launch','Start interview')+'<small>Current session saved</small></div>')
 $('track').value=s.track
 function topicsUI(){$('topic').innerHTML=opts([...topics[$('track').value],'Custom problem'],s.topic);$('custom').hidden=true}
 $('track').onchange=topicsUI;topicsUI();$('topic').onchange=()=>{$('custom').hidden=$('topic').value!=='Custom problem';if(!$('custom').hidden)$('custom').focus()};modelsUI()
 $('launch').onclick=()=>{const topic=$('custom').hidden?$('topic').value:$('custom').value.trim();if(!topic){$('custom').focus();return}
 pause();save();window.speechSynthesis?.cancel();setPref();s=normalize(create($('track').value,topic,$('lvl').value,parseInt($('len').value)));$d.close();sync();start();if(tts)read(s.messages[0].text)}
}
$('new').onclick=$('problem').onclick=setup
function download(){
 const messages=(arr,post=false)=>arr.map(m=>'**'+(m.role==='user'?'You':'Interviewer'+(m.meta?' / '+modelLabel(m.meta):''))+' ('+(post?new Date(m.at).toLocaleString():fmt(m.time))+')**  \n'+m.text)
 const out=['# '+s.topic,names[s.track]+' / '+s.level+' / '+fmt(elapsed()),'## Interview transcript',...messages(s.messages),
  ...(s.discussion.length?['### Follow-up conversation',...messages(s.discussion,true)]:[]),
  '## Interview board',describe(s.board),'## Notes',s.notes,...($('voiceText').textContent?['## Private dictation and drafts',$('voiceText').textContent]:[]),...(s.priorReview?['## Earlier feedback',s.priorReview]:[]),'## Interview feedback',s.review||'No feedback requested.',...(s.revision?['## Practice board',describe(s.revision)]:[])].join('\n\n')
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([out],{type:'text/markdown'}));a.download='interview-'+s.id.slice(0,6)+'.md';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
$('past').onclick=async()=>{
 try{
 const state=await archive.state()
 const rows=await archive.list()
 modal('Session history','<div class="row"><div class="syncDetails" role="status"><strong id="storeStatus">'+esc(storageLabel(state))+'</strong><small id="lastSync">'+esc(lastSyncLabel(state))+'</small></div>'+(state.configured?btn('syncNow','Sync now','outline'):'')+'</div><p class="muted">Private notes sync when MongoDB is connected and stay hidden from the interviewer. Dictation drafts and unsent messages stay on this Mac.</p><div class="pastList">'+rows.map((x,i)=>'<button type="button" class="history" data-index="'+i+'"><span class="pastTitle">'+esc(x.topic)+'<br><small>'+esc(x.track==='ml'?'ML design':'System design')+' / '+esc(x.level)+' / '+x.minutes+' min</small><br><small>'+new Date(x.date).toLocaleString([],{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})+'</small></span><span class="pastState">'+(x.finishedAt?(Number.isFinite(x.score)?x.score+'/100':'Debrief'):'Resume')+'<small>'+x.turns+' answer'+(x.turns===1?'':'s')+(x.questions?' · '+x.questions+' follow-up'+(x.questions===1?'':'s'):'')+'</small></span></button>').join('')+'</div><div class="row actions">'+btn('down','Export current session','outline')+btn('forget','Delete current','')+'</div>')
 if($('syncNow'))$('syncNow').onclick=async()=>{
  const b=$('syncNow');b.disabled=true;b.textContent='Syncing…'
  try{const state=await archive.sync();showStorage(state);if($d.open&&b.isConnected){$d.close();await $('past').onclick()}}
  catch{toast('Could not sync. Check the local app.')}
  finally{b.disabled=false;b.textContent='Sync now'}
 }
 $('down').onclick=download
 $('forget').onclick=async()=>{
  if(!confirm('Delete this session, all whiteboard edits, transcript and discussion from this Mac and the connected database?'))return
  const key=s.id;await archive.remove(key);pendingWrite=null
  const next=rows.find(x=>x.id!==key)
  s=normalize((next&&await archive.get(next.id))||create());$d.close();sync()
 }
 $('content').querySelectorAll('.history').forEach(b=>b.onclick=async()=>{
  const key=rows[+b.dataset.index].id;pause();window.speechSynthesis?.cancel()
  const row=await archive.get(key);if(!row){toast('That session is no longer available.');return}
  s=normalize(row);$d.close();sync(false)
 })
 }catch{toast('Cannot read session history. Check that the Mac app is running.')}
}
async function finish(){
 if(live||livePaused)await leaveLive(false)
 if(busy||rec||voiceBusy)return;pause();window.speechSynthesis?.cancel()
 if(s.finishedAt){download();return}
 modal('Finish this interview?','<p>Save the interview transcript and board, then discuss your design with '+esc(models[pref.engine])+'. You can keep drawing on the same canvas. The original stays available for comparison.</p><p class="muted">'+(s.draft.trim()?'Your unsent draft stays private. ':'')+esc(details[pref.engine])+'</p><div class="row actions">'+btn('review','Finish &amp; get feedback')+btn('discussNow','Discuss now','outline')+btn('resume','Return','')+'</div>')
 function complete(review){
  $d.close();s.finishedAt=Date.now();s.finalStep=s.timeline.length;s.revision=structuredClone(s.board)
  if($('app').classList.contains('drawing'))$('switchView').click()
  sync()
  if(review)ask('review')
  else $('answer').focus()
 }
 $('review').onclick=()=>complete(true);$('discussNow').onclick=()=>complete(false);$('resume').onclick=()=>$d.close()
}
$('followPrompts').querySelectorAll('button').forEach(b=>b.onclick=()=>{
 $('answer').value=s.followDraft=[s.followDraft,b.dataset.prompt].filter(Boolean).join(' ');save();$('answer').focus()
})

$('end').onclick=finish
async function post(path,body,signal){
 const response=await fetch('/api/'+path,{method:'POST',body,headers:{'X-Design-Room':'round'},signal})
 const data=await response.json();if(!response.ok)throw Error(data.error||'Request failed');return path==='ask'?data:data.text
}
async function ask(mode='answer',retry=false){
 if(busy||rec||voiceBusy||live||livePaused||transitioning)return
 window.speechSynthesis?.cancel()
 if(s.finishedAt&&mode!=='review')mode='discuss'
 if((mode==='answer'||mode==='discuss')&&!retry){
 const text=$('answer').value.trim();if(!text){$('answer').focus();displayStatus(s.finishedAt?'Type or speak a question.':'Type or speak an answer, or choose Ask me for a follow-up.');return}
 talk().push({role:'user',text,time:elapsed(),at:Date.now(),step:frame});s[draftKey()]='';$('answer').value='';save();cards()
 }
 if(mode!=='review')start()
 if(mode!=='review' && matchMedia('(max-width:790px)').matches && $('app').classList.contains('drawing'))$('switchView').click()
 busy=true;lock();controller=new AbortController()
 const sentStep=frame
 displayStatus(mode==='review'?'Scoring your interview against 20 checkpoints…':mode==='discuss'?'Reading your interview and diagram…':'Considering your design…',false,'Cancel',()=>controller.abort())
 try{
 const reply=await requestTurn(mode,'',controller.signal)
 const {text,meta}=reply
 displayStatus('')
 if(mode==='review'){
 if(reply.incomplete){displayStatus(text,true,'Retry',()=>ask('review'));return}
 if(s.review&&!s.report)s.priorReview=s.review
 s.report=reply.report;s.reviewMeta=meta;s.review=text.replace(/\*\*/g,'').replace(/^#{1,4} /gm,'');save()}
 else if(s.finishedAt){s.discussion.push({role:'assistant',text,time:elapsed(),at:Date.now(),step:sentStep,meta});save();cards();if(tts)read(text)}
 else{addTurn(reply,sentStep);if(tts&&text)read(text)}
 }catch(e){displayStatus(e.name==='AbortError'?'Cancelled. Your conversation is saved.':e.message==='Failed to fetch'?'Local server unavailable. Restart Design Room.':e.message,true,'Retry',()=>ask(mode,true));return}
 finally{busy=false;lock()}
 if(mode==='review'){cards();$('chat').scrollTop=$('chat').querySelector('.feedback').offsetTop}
}
$('answer').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();ask()}}
$('send').onclick=()=>ask();$('probe').onclick=()=>ask('probe')
function micButton(active){$('mic').classList.toggle('recording',active);$('mic').innerHTML=icon(active?'stop':'mic')+'<span>'+(active?'Stop':'Speak')+'</span>'}
async function transcribe(blob){
 voiceBusy=true;lock();displayStatus('Transcribing locally with Whisper…')
 try{const text=await post('transcribe',blob);if(!text)throw Error('No speech detected. Check your input device and speak again.')
 s.dictations.push({text,at:Date.now(),time:elapsed(),after:!!s.finishedAt});cards()
 s[draftKey()]=[$('answer').value.trim(),text].filter(Boolean).join(' ');$('answer').value=s[draftKey()];save();displayStatus('Review your transcript, then send it.');$('answer').focus();$('answer').scrollTop=$('answer').scrollHeight}
 catch(e){displayStatus(e.message,true,'Retry',()=>transcribe(blob))}
 finally{voiceBusy=false;lock()}
}
$('mic').onclick=async()=>{
 if(rec){if(rec.state==='recording')rec.stop();return}
 if(caps.speech===false){displayStatus('Whisper is unavailable. Check the local speech setup or type your response.',true);return}
 if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){displayStatus('Open this localhost address in Chrome or Safari for microphone access.',true);return}
 window.speechSynthesis?.cancel();voiceBusy=true;lock()
 try{
 stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})
 audioData=[];rec=new MediaRecorder(stream);rec.ondataavailable=e=>{if(e.data.size)audioData.push(e.data)}
 rec.onstop=()=>{stream.getTracks().forEach(t=>t.stop());const blob=new Blob(audioData,{type:rec.mimeType});audioData=[];rec=null;micButton(false);transcribe(blob)}
 rec.start(1000);start();recordStart=Date.now();micButton(true);displayStatus('Listening on this Mac. Stop to transcribe. Five-minute limit per answer.')
 }catch{stream?.getTracks().forEach(t=>t.stop());rec=null;displayStatus('Microphone unavailable. Allow microphone access for this site in your browser and Mac settings, or type instead.',true)}
 finally{voiceBusy=false;lock()}
}
window.addEventListener('pagehide',()=>{live?.close(true);live=null;livePaused=false;lock();stream?.getTracks().forEach(t=>t.stop());pause();if(pendingWrite)save(true);window.speechSynthesis?.cancel()})
window.speechSynthesis?.getVoices();sync(!initial||unusedExample);setInterval(tick,500)
if(archive.importFailed)toast('Some browser history could not be imported. Reload to retry. Original copies are unchanged.')
setInterval(()=>{if($d.open&&$('storeStatus'))archive.state().then(showStorage).catch(()=>{})},3500)
fetch('/api/status').then(r=>r.json()).then(c=>{caps={...c,apis:caps.apis||c.apis};labelModel();if($('engine')&&$d.open&&$('cliModel').options.length===0)modelsUI();if(c[pref.engine]===false||apiEngine(pref.engine)&&!caps.apis?.[pref.engine]?.configured)displayStatus('Selected model unavailable. Choose another interviewer in settings.',true)}).catch(()=>displayStatus('Start the local server to connect your interviewer.',true))

async function requestTurn(mode,reason,signal,utterance=''){
 const practice=['answer','live','probe'].includes(mode)
 if(practice){
  const short=immediate(s,left(),mode,reason,utterance)
  if(short)return short
 }
 const discussion=mode==='discuss',hosted=hostedEngine(pref.engine)
 const board=s.board,step=frame
 const data={...pref,mode,reason,level:s.level,minutes:s.minutes,track:s.track,left:fmt(left()),topic:s.brief,board:describe(board),messages:s.messages.map(m=>({role:m.role,text:m.text,time:fmt(m.time)}))}
 if(practice){
  data.guide=s.guide;data.utterance=utterance
  const last=s.messages.at(-1)
  const inspect=boardCheck(utterance||(last?.role==='user'?last.text:''),board.length>0)
  data.boardState={step,notes:board.filter(a=>a.type==='text').length,shapes:board.filter(a=>['box','oval','db'].includes(a.type)).length,arrows:board.filter(a=>a.type==='arrow').length,strokes:board.filter(a=>a.type==='pen').length}
  if(inspect&&!board.length)return local('The board is blank on my side. If you’re editing a label, finish the edit so I can see it.','answer')
 }
 if(hosted)data.effort=profileFor(mode).effort
 if(hosted&&board.length)data.image=await image(board,mode==='live'?1440:1900)
 if(discussion){
  const chosen=snapshot(s,frame)
  data.review=s.review;data.discussion=s.discussion.map(m=>({role:m.role,text:m.text}))
  data.view=frame===s.finalStep?'Final interview board':frame<s.finalStep?'Earlier interview drawing':'Practice revision made after the interview'
  if(frame!==s.finalStep){data.compare=describe(chosen);if(hosted&&chosen.length)data.compareImage=await image(chosen)}
 }
 if(signal.aborted)throw new DOMException('Cancelled','AbortError')
 const response=await post('ask',JSON.stringify(data),signal)
 if(practice){
  response.boardStep=step
  if(response.meta&&board.length)response.meta.boardInput=data.image?'image':'text'
 }
 if(signal.aborted)throw new DOMException('Cancelled','AbortError')
 if(practice&&clock(s.track,s.minutes,left()).closing&&['probe','challenge','repair'].includes(response.decision?.action)){
  return needsWrap(s,left())?wrap():local('','wait')
 }
 if(response.meta){if(mode==='live'){if(live)live.reported=response.meta}else resolved=response.meta;labelModel()}
 return response
}
$('sheet').addEventListener('pointerdown',()=>live?.board())
$('desk').addEventListener('input',e=>{if(e.target.id==='textedit')live?.board()})
$('yieldTurn').onclick=()=>live?.invite()
function liveLabel(t){
 $('yieldTurn').disabled=!['Listening','Checking pause'].includes(t)
 $('liveStatus').textContent=t;$('skipVoice').hidden=t!=='Interviewer speaking'
}
const bars=Array.from($('meter').children)
function volume(v){bars.forEach((bar,i)=>bar.style.transform='scaleY('+(.16+.84*v*[.25,.58,.84,1,.77,.43,.3][i])+')')}
async function enterLive(resuming=false){
 if(live||busy||rec||voiceBusy||transitioning)return
 transitioning=true;livePaused=false;liveError='';displayStatus('');window.speechSynthesis?.cancel()
 const round=s,turns=new Map()
 const api={
   level:volume,status:liveLabel,warning:toast,drawing,
   fail:msg=>{liveError=msg;leaveLive(true)},
   transcript(text,key){
    if(s!==round)return
    let m=turns.get(key)
    if(!m||m.text.length>2800){m={role:'user',text:'',time:elapsed(),step:frame,at:Date.now()};turns.set(key,m);s.messages.push(m)}
    m.text=(m.text+' '+text).trim();m.step=frame;cards();save()
   },
   hasBoard:()=>s.board.length>0,
   latestSpeech:()=>s.messages.at(-1)?.role==='user'?s.messages.at(-1).text:'',
   wrapDue:()=>s===round&&needsWrap(s,left()),
   request:(reason,signal,tail)=>requestTurn('live',reason,signal,tail),
   silent:reply=>{if(s===round&&reply.decision)addTurn(reply)},
   question(reply){
    if(s!==round)return
    addTurn(reply,reply.boardStep??frame)
    if($('app').classList.contains('drawing'))toast(reply.text)
   }
 }
 $('turnHint').textContent='Questions get automatic replies. Use Your turn if a question was missed or you want to hand over.'
 const run=live=new LiveInterview(api,pace)
 lock();labelModel();liveLabel('Connecting…')
 try{
  await run.open()
  if(run.closed)return
  transitioning=false;lock();start()
  if(!resuming&&s.messages.at(-1)?.role==='assistant')await run.speak(s.messages.at(-1).text)
 }catch(e){
  liveError=e.name==='NotAllowedError'?'Allow microphone access in your browser and macOS settings, then resume.':e.name==='NotFoundError'?'No microphone detected. Connect one and resume.':e.message
  transitioning=false;await leaveLive(true)
 }
}
async function leaveLive(paused){
 const run=live
 transitioning=true;pause()
 livePaused=paused;liveLabel('Finishing audio…');lock()
 if(run)await run.close()
 live=null;volume(0);transitioning=false;lock();labelModel()
 if(paused)liveLabel('Mic paused')
 if(liveError){displayStatus(liveError,true);toast(liveError)}
 else if(!paused)displayStatus('Live interview stopped. Your transcript is saved.')
 requestAnimationFrame(()=>{$('chat').scrollTop=$('chat').scrollHeight})
}
$('beginLive').onclick=()=>{
 if(!left()){toast('Start a new interview to use live mode after time runs out.');return}
 if(caps.speech===false||caps.live===false){displayStatus('Restart Design Room and check local Whisper before starting live audio.',true);return}
 const hosted=hostedEngine(pref.engine)
 const effortControl=hosted&&(!apiEngine(pref.engine)||caps.apis?.[pref.engine]?.adaptive)
 const styles={
  adaptive:'The interviewer listens for a finished thought and can ask a follow-up after you pause. Keep talking to continue. Direct questions get priority.',
  lead:'Take as long as you need. Ask a question for an answer, or say “Any questions?” when you want a follow-up. A pause alone keeps the interviewer quiet.',
  natural:'The interviewer may follow up after a substantial answer and nine seconds of quiet. You can still ask a question at any time.',
  frequent:'The interviewer may follow up after five seconds of quiet. Speaking again cancels a pending response.'
 }
 modal('Start a live interview?', '<p>Speak and draw freely. The interviewer waits while you talk.</p><label for="pace">When should the interviewer speak?</label><select id="pace" aria-describedby="paceInfo"><option value="adaptive">Natural conversation</option><option value="lead">Wait for my cue</option><option value="natural">After long pauses</option><option value="frequent">More frequent follow-ups</option></select><p id="paceInfo"></p>'+(effortControl?'<label class="quick"><input type="checkbox" id="fastLive"> Faster live replies</label><p class="muted">Use Low effort while speaking. Feedback and Q&amp;A switch to High when available.</p>':'')+'<p><strong id="liveProfile"></strong></p><p class="muted">'+(hosted?'While live, the app automatically sends your transcript and whiteboard snapshots to '+esc(models[pref.engine])+'. Each check can use your provider quota.':'While live, the app automatically passes your transcript and diagram labels to the selected model.')+' Audio stays on this Mac. Pause turns off the mic. Headphones help prevent echoes.</p><div class="row actions">'+btn('goLive','Start listening')+btn('cancelLive','Cancel','outline')+'</div>')
 $('pace').value=Object.hasOwn(styles,pace)?pace:'adaptive'
 const preview=()=>{
  const profile=profileFor('live',effortControl&&$('fastLive').checked)
  $('liveProfile').textContent=modelLabel(profile)
 }
 if(effortControl){
  $('fastLive').checked=true
  $('fastLive').onchange=preview
 }
 preview()
 $('pace').onchange=()=>$('paceInfo').textContent=styles[$('pace').value]
 $('pace').onchange()
 $('goLive').onclick=()=>{pace=$('pace').value;localStorage.setItem('room-pacing-v3',pace)
  if(effortControl)fastLive=$('fastLive').checked
  $d.close();enterLive()}
 $('cancelLive').onclick=()=>$d.close()
}
$('liveOff').onclick=()=>leaveLive(false)
$('livePause').onclick=()=>livePaused?enterLive(true):leaveLive(true)
$('skipVoice').onclick=()=>live?.skip()
