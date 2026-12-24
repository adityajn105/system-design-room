import {$,esc,icon} from './board.js'
import {lastSyncLabel} from './history.js'

const names={openai:'OpenAI',anthropic:'Anthropic',mongodb:'MongoDB'}
const examples={openai:'gpt-5-mini',anthropic:'claude-sonnet-4-6'}
const keyURLs={openai:'https://platform.openai.com/api-keys',anthropic:'https://console.anthropic.com/settings/keys'}
async function request(body){
 const response=await fetch('/api/settings',{method:'POST',headers:{'Content-Type':'application/json','X-Design-Room':'round'},body:JSON.stringify(body)})
 const result=await response.json()
 if(!response.ok)throw Error(result.error||'Could not update settings.')
 return result
}

export async function openSettings({modal,active,update,use,expand}){
 const dialog=$('dialog')
 modal('Settings','<div id="connections" aria-busy="true">Checking connections…</div>')
 const root=$('connections')
 let state,busy=false,poll
 const current=()=>dialog.open&&root.isConnected
 function preventClose(event){if(busy)event.preventDefault()}
 dialog.addEventListener('cancel',preventClose)
 dialog.addEventListener('close',()=>{
  clearInterval(poll)
  dialog.removeEventListener('cancel',preventClose)
  root.replaceChildren()
 },{once:true})
 function row(id){
  const db=id==='mongodb',cfg=db?state.mongodb:state.apis[id],saved=cfg.configured
  const details=db?(saved?(cfg.problem||lastSyncLabel(cfg)):'History stays on this Mac.'):(saved?cfg.model:'No key saved')
  const action=saved?'Manage':db?'Connect':'Add key'
  const label=db?'Connection string':'API key'
  const placeholder=saved?(db?'Paste a new URI to replace':'Blank keeps the saved key'):db?'mongodb+srv://…':'Paste your API key'
  const locked=db&&cfg.managed
  const badge=db?(saved?(cfg.online&&!cfg.problem?(cfg.pending?'Syncing':'Connected'):'Offline'):''):(saved&&active===id?'In use':'')
  return `<section class="connection" data-id="${id}">
   <div class="row connectionHead">
    <span class="connectionIcon">${icon(db?'db':id==='openai'?'chip':'model')}</span>
    <div><h3>${names[id]}${badge?'<small>'+badge+'</small>':''}</h3><p>${esc(details)}</p></div>
    <button type="button" data-action="expand" class="outline" aria-expanded="false" aria-controls="panel-${id}">${action}</button>
   </div>
   <div class="connectionEditor" id="panel-${id}" hidden>
    ${locked?'<p>This connection is managed by DESIGN_ROOM_MONGODB_URI on the server.</p>':`
     <label for="secret-${id}">${label}${db?'':'<a target="_blank" rel="noopener noreferrer" href="'+keyURLs[id]+'">Get an API key</a>'}</label>
     <input id="secret-${id}" type="password" autocomplete="new-password" spellcheck="false" autocapitalize="none" maxlength="${db?4096:1024}" placeholder="${placeholder}">
     ${db?`<p>Use a database user with read and write access to <code>design_room</code>. Test checks permissions without syncing.</p>
      <label class="check" data-merge ${saved?'hidden':''}><input type="checkbox" id="merge">Sync all interviews and private notes on this Mac with this database. The newest version of each session wins, including deletions.</label>`:`
      <label for="model-${id}">Model ID</label>
      <input id="model-${id}" autocomplete="off" spellcheck="false" maxlength="120" value="${esc(cfg.model||examples[id])}">
      <label class="check"><input type="checkbox" id="adaptive-${id}" ${cfg.adaptive?'checked':''}>Use low effort for live replies and high effort for reviews and Q&amp;A</label>
      <p>Turn this off for models without effort controls. Test checks model access without generating a reply.</p>`}
    `}
    <div class="row connectionActions">
     ${saved&&!locked?'<button type="button" data-action="remove">'+(db?'Disconnect':'Remove key')+'</button>':''}
     <span class="spacer"></span>
     <button type="button" class="outline" data-action="test">Test connection</button>
     ${locked?'':'<button type="button" class="primary" data-action="save" '+(db?'disabled':'')+'>'+(db?'Save &amp; sync':'Save API')+'</button>'}
    </div>
    ${!db&&saved&&active!==id?'<button type="button" class="useApi" data-action="use">Use '+names[id]+' for interviews</button>':''}
    <div class="connectionResult" role="status"></div>
   </div>
  </section>`
 }
 function render(open){
  root.removeAttribute('aria-busy')
  root.innerHTML=`<h3 class="sectionTitle">Model APIs</h3>
   <p>Optional alongside Codex, Claude Code and local models. API usage may incur charges. The selected provider receives the transcript and board.</p>
   ${row('openai')}${row('anthropic')}
   <h3 class="sectionTitle">Session sync</h3>
   ${row('mongodb')}
   <p class="secretNote">Keys and connection strings are stored in owner-only files on this Mac. They stay out of session history and exports.</p>`
  if(open)toggle(root.querySelector('[data-id="'+open+'"]'))
 }
 function toggle(section){
  const panel=section.querySelector('.connectionEditor'),button=section.querySelector('[data-action="expand"]')
  if(!button.dataset.label)button.dataset.label=button.textContent
  panel.hidden=!panel.hidden
  button.setAttribute('aria-expanded',String(!panel.hidden))
  button.textContent=panel.hidden?button.dataset.label:'Close'
  if(panel.hidden){
   section.outerHTML=row(section.dataset.id)
   root.querySelector('[data-id="'+section.dataset.id+'"] [data-action="expand"]').focus({preventScroll:true})
   return
  }
  if(section.dataset.id==='mongodb'&&$('merge')){
   $('merge').checked=false
   mongoInput()
  }
  if(!panel.hidden)panel.scrollIntoView({block:'nearest'})
 }
 function mongoInput(){
  const section=root.querySelector('[data-id="mongodb"]'),changed=!!$('secret-mongodb').value.trim()
  section.querySelector('[data-merge]').hidden=state.mongodb.configured&&!changed
  section.querySelector('[data-action="save"]').disabled=!changed||!$('merge').checked
 }
 function message(section,text,error=false){
  const el=section.querySelector('.connectionResult')
  el.textContent=text;el.classList.toggle('err',error)
  if(text)el.scrollIntoView({block:'nearest'})
 }
 root.oninput=e=>{
  const section=e.target.closest('.connection')
  message(section,'')
  const useButton=section.querySelector('[data-action="use"]')
  if(useButton)useButton.hidden=true
  if(section.dataset.id==='mongodb'){
   if(e.target.id==='secret-mongodb')$('merge').checked=false
   mongoInput()
  }
 }
 root.onclick=async e=>{
  const button=e.target.closest('button[data-action]')
  if(!button||busy)return
  const section=button.closest('section'),id=section.dataset.id,op=button.dataset.action,db=id==='mongodb'
  if(op==='expand')return toggle(section)
  if(op==='use')return use(id)
  if(op==='remove'&&!confirm(db?'Stop syncing and forget this connection? Existing sessions remain on this Mac and in MongoDB.':'Remove the saved '+names[id]+' key from this Mac? This does not revoke it at the provider.'))return
  const data={id,op}
  if(op!=='remove'){
   data.secret=$('secret-'+id)?.value.trim()
   if(db)data.merge=$('merge')?.checked
   else{data.model=$('model-'+id).value.trim();data.adaptive=$('adaptive-'+id).checked}
  }
  busy=true
  const controls=[...root.querySelectorAll('input:enabled,button:enabled'),$('close')]
  controls.forEach(el=>el.disabled=true)
  message(section,op==='remove'?'Disconnecting…':'Checking connection…')
  try{
   state=await request(data)
   if(!current())return
   update(state,id,op)
   if(op==='test'){
    message(section,db?'Read and write checks passed. This test did not sync sessions.':'Key and model access verified. No reply generated.')
   }else{
    // Replace only this editor. Other unsaved connection fields stay intact.
    section.outerHTML=row(id)
    const fresh=root.querySelector('[data-id="'+id+'"]')
    toggle(fresh)
    message(fresh,op==='remove'?(db?'Sync off. Local history is unchanged.':'Key removed from this Mac.'):db?'Connection saved. Check Session history for sync progress.':'API saved. '+(active===id?'The active interviewer is updated.':'Choose it here or in interviewer settings.'))
    fresh.querySelector('[data-action="expand"]').focus({preventScroll:true})
   }
  }catch(err){message(section,err.message||'Connection unavailable.',true)}
  finally{controls.forEach(el=>el.disabled=false);busy=false}
 }
 try{
  state=await request({op:'status'})
  if(current()){
   update(state);render(expand)
   // Refresh just the status line. Never replace a user's in-progress secret.
   poll=setInterval(async()=>{
    if(busy||!current()||!state.mongodb.configured)return
    const prior=state
    try{
     const next=await request({op:'status'})
     if(busy||!current()||prior!==state)return
     state.mongodb=next.mongodb
     const template=document.createElement('template')
     template.innerHTML=row('mongodb')
     root.querySelector('[data-id="mongodb"] .connectionHead>div').replaceWith(template.content.querySelector('.connectionHead>div'))
     update(state)
    }catch{}
   },3500)
  }
 }catch{if(current()){root.removeAttribute('aria-busy');root.textContent='Settings unavailable. Check that the local app is running and reopen Settings.'}}
}
