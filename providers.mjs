import {readFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
const home=homedir(),codex=process.env.CODEX_HOME||join(home,'.codex'),claude=process.env.CLAUDE_CONFIG_DIR||join(home,'.claude')
function read(path){try{return readFileSync(path,'utf8')}catch{return ''}}
function json(path){try{return JSON.parse(read(path))}catch{return {}}}
const safe=v=>typeof v==='string'&&/^[\w.\-/:]{1,100}$/.test(v)?v:''
export function config(){
 const toml=read(join(codex,'config.toml')).split(/^\s*\[/m)[0]
 const def=k=>safe(toml.match(new RegExp('^\\s*'+k+'\\s*=\\s*["\']([^"\']+)','m'))?.[1])
 const settings=json(join(claude,'settings.json')),all=json(join(codex,'models_cache.json')).models||[]
 const offered=all.filter(m=>m.visibility!=='hide'&&m.supported_in_api!==false&&safe(m.slug)).map(m=>({id:m.slug,levels:(m.supported_reasoning_levels||[]).map(l=>safe(l.effort)).filter(Boolean)}))
 const model=def('model'),cm=safe(process.env.ANTHROPIC_MODEL||settings.env?.ANTHROPIC_MODEL||settings.model)
 if(model&&!offered.some(x=>x.id===model))offered.unshift({id:model,levels:[]})
 const models=[...new Set([cm,'opus','sonnet','haiku'].filter(Boolean))]
 return {codex:{model,effort:def('model_reasoning_effort'),models:offered},claude:{model:cm,effort:safe(process.env.CLAUDE_CODE_EFFORT_LEVEL||settings.env?.CLAUDE_CODE_EFFORT_LEVEL||settings.effortLevel),models:models.map(id=>({id,levels:['low','medium','high','xhigh','max']}))}}
}
export function options(d){
 const cfg=config()[d.engine]
 if(!cfg)return {args:[],meta:{provider:d.engine,model:d.engine==='apple'?'Apple Intelligence':safe(d.model),effort:''}}
 const model=d.cliModel||cfg.model
 const chosen=cfg.models.find(m=>m.id===model)
 if(model&&!chosen)throw Error('Unknown CLI model')
 const effort=d.effort||(!d.cliModel||model===cfg.model?cfg.effort:'')
 const allowed=chosen?.levels?.length?chosen.levels:['low','medium','high','xhigh','max','ultra']
 if(effort&&!allowed.includes(effort))throw Error('Unsupported effort')
 const args=[]
 if(d.cliModel)args.push('--model',model)
 if(effort)args.push(...(d.engine==='claude'?['--effort',effort]:['-c','model_reasoning_effort="'+effort+'"']))
 return {args,meta:{provider:d.engine,model,effort,source:'configured'}}
}
