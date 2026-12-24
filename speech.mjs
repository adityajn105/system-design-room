import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
// One offline Whisper process per app. Frame boundaries are independent of pipe reads.
export function speechQueue(python,dir){
 let proc=null,queue=[],idle
 function release(){clearTimeout(idle);if(!queue.length){idle=setTimeout(()=>{const child=proc;proc=null;child?.stdin.end()},180000);idle.unref()}}
 function rejectAll(child){
  if(child!==proc)return
  proc=null;child.kill();for(const t of queue.splice(0)){clearTimeout(t.timer);t.reject(Error('Speech worker unavailable'))}
 }
 function launch(){
  const child=proc=spawn(python,['-u','dictate.py','--stream'],{cwd:dir,stdio:['pipe','pipe','ignore'],env:{...process.env,HF_HUB_OFFLINE:'1',PYTHONDONTWRITEBYTECODE:'1'}})
  child.on('error',()=>rejectAll(child));child.on('exit',()=>rejectAll(child));child.stdin.on('error',()=>rejectAll(child))
  createInterface({input:child.stdout}).on('line',line=>{
   if(proc!==child)return
   const t=queue.shift();if(!t)return;clearTimeout(t.timer)
   try{const data=JSON.parse(line);if(typeof data.text!=='string')throw Error('Invalid speech');t.resolve(data.text)}catch(e){t.reject(e)}
   release()
  })
 }
 return function transcribe(data){
  return new Promise((resolve,reject)=>{
   if(data.length>600000||!data.length||data.length%2||queue.length>=12)return reject(Error('Invalid speech block'))
   clearTimeout(idle);if(!proc)launch()
   const child=proc
   queue.push({resolve,reject,timer:setTimeout(()=>rejectAll(child),45000)})
   const header=Buffer.alloc(4);header.writeUInt32LE(data.length)
   child.stdin.write(Buffer.concat([header,data]))
  })
 }
}
