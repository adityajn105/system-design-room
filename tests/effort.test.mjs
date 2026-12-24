import test from 'node:test'
import assert from 'node:assert/strict'
import {phaseProfile} from '../public/effort.js'
import {options} from '../providers.mjs'

for(const engine of ['codex','claude']){
 test(engine+' uses fast live turns and high debrief effort without changing manual settings',()=>{
  const profiles={[engine]:{model:'chosen',effort:'medium',models:[{id:'chosen',levels:['low','medium','high','max']}]}}
  const pref=Object.freeze({engine,effort:'max'})
  for(const [mode,effort] of Object.entries({live:'low',answer:'max',probe:'max',review:'high',discuss:'high'})){
   const profile=phaseProfile(pref,profiles,mode)
   assert.deepEqual(profile,{provider:engine,model:'chosen',effort})
  }
  assert.equal(phaseProfile(pref,profiles,'live',false).effort,'max')
  assert.equal(phaseProfile(pref,profiles,'discuss',false).effort,'high')
  assert.equal(phaseProfile({engine},profiles,'answer').effort,'medium')
 })
 test(engine+' formats the requested effort for the CLI',()=>{
  for(const [mode,level] of [['live','low'],['review','high'],['discuss','high']]){
   const {effort}=phaseProfile({engine},undefined,mode)
   assert.deepEqual(options({engine,effort}).args,engine==='codex'?['-c','model_reasoning_effort="'+level+'"']:['--effort',level])
  }
 })
}
test('unavailable levels fall back to model-specific settings and local models keep no effort',()=>{
 const profiles={codex:{model:'a',effort:'high',models:[{id:'b',levels:['medium']}]}}
 for(const mode of ['live','review','discuss']){
  assert.equal(phaseProfile({engine:'codex',cliModel:'b',effort:'medium'},profiles,mode).effort,'medium')
  assert.equal(phaseProfile({engine:'codex',cliModel:'b'},profiles,mode).effort,'')
  for(const engine of ['apple','ollama'])assert.equal(phaseProfile({engine,effort:'max'},profiles,mode).effort,'')
 }
})
