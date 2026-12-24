// Keep the interviewer's saved model and manual effort independent of the phase.
export function phaseProfile(pref,profiles,mode,fast=true,apis={}){
 const provider=pref.engine,cfg=profiles?.[provider]
 if(['openai','anthropic'].includes(provider)){
  const api=apis[provider]
  return {provider,model:api?.model||'',effort:api?.adaptive?(mode==='live'&&fast?'low':['review','discuss'].includes(mode)?'high':''):''}
 }
 if(!['codex','claude'].includes(provider)){
  return {provider,model:provider==='ollama'?pref.model:'',effort:''}
 }
 const model=pref.cliModel||cfg?.model||''
 const levels=cfg?.models?.find(m=>m.id===model)?.levels
 const preferred=mode==='live'&&fast?'low':['review','discuss'].includes(mode)?'high':''
 const usual=pref.effort||(model===cfg?.model?cfg.effort:'')
 const effort=preferred&&(!levels?.length||levels.includes(preferred))?preferred:usual
 return {provider,model,effort:effort||''}
}
