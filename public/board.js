import {labelFont,labelLayout} from './labels.js'
export const $=id=>document.getElementById(id)
const icons={
align_left:'M3 5h18M3 10h11M3 15h18M3 20h11',
align_center:'M3 5h18M6 10h12M3 15h18M6 20h12',
align_right:'M3 5h18M10 10h11M3 15h18M10 20h11',
align_top:'M3 4h18M7 9h10M7 14h10',
align_middle:'M3 12h18M7 7h10M7 17h10',
align_bottom:'M3 20h18M7 15h10M7 10h10',
gear:'M10 3 10.5 2h3L14 4l2 .9 2-.9 2 2-1 2 .9 2 2.1.5v3l-2.1.5-.9 2 1 2-2 2-2-1-2 .9-.5 2.1h-3l-.5-2.1-2-.9-2 1-2-2 1-2-.9-2-2.1-.5v-3L4.1 10 5 8 4 6l2-2 2 .9L10 4Z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
down:'m6 9 6 6 6-6',up:'M12 20V4m-7 7 7-7 7 7',right:'m9 6 6 6-6 6',plus:'M5 12h14M12 5v14',minus:'M5 12h14',close:'M6 6l12 12M18 6 6 18',play:'M6 4v16l13-8Z',pause:'M8 5v14M16 5v14',history:'M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l4 2',undo:'M3 10h11a6 6 0 0 1 0 12M9 4l-6 6 6 6',redo:'M21 10H10a6 6 0 0 0 0 12M15 4l6 6-6 6',save:'M12 3v12M7 10l5 5 5-5M4 15v5h16v-5',tune:'M3 6h4m4 0h10M3 18h10m4 0h4M7 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0',mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 10v2a7 7 0 0 0 14 0v-2M12 19v3',stop:'M5 5h14v14H5z',chip:'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',audio:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 4q8 8 0 16',silent:'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',wave:'M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4',user:'M8 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M4 21a8 7 0 0 1 16 0',
select:'M5 3l15 10-7 1-4 7Z',pan:'M6 12V6a1.6 1.6 0 0 1 3.2 0v5-7a1.6 1.6 0 1 1 3.2 0v7-6a1.6 1.6 0 1 1 3.2 0v7-4a1.6 1.6 0 0 1 3.2 0v7c0 9-10 9-13 3l-3-5q-1-4 3-1Z',pen:'M4 16 16 4q2-2 4 0t0 4L8 20l-5 1zM14 6l4 4',box:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Z',oval:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0',db:'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0M4 6v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0',arrow:'M4 20 20 4M8 4h12v12',text:'M4 7V4h16v3M12 4v16M8 20h8',eraser:'M4 17q-2-2 0-4L14 3q1-1 3 0l4 4q1 1 0 3L11 20H7zM8 9l7 7M9 20h12',
phone:'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2ZM10 18h4',server:'M3 4h18v6H3zM3 14h18v6H3zM6 7h1m-1 10h1',model:'M5 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4M5 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4M19 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4M7 6l10 5M7 18l10-5M5 7v10'}
export const icon=(n,size=20)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[n]+'"/></svg>'
export const esc=t=>String(t??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const colors=['#344564','#3159cb','#118471','#9b5921','#9146ba'],fills=['#ffffff','#ecf2ff','#e6f8f1','#fff3dc','#f6edff']
const area=$('sheet'),svg=$('board'),tools=['select','pan','pen','box','oval','db','arrow','text','eraser'],keys='vhprodate'
let mode='select',color=0,items=[],selected,drag,z=1,ox=0,oy=0,undo=[],redo=[],save=()=>{},wasSpace=false
const copy=a=>JSON.parse(JSON.stringify(a)),id=()=>crypto.randomUUID(),button=(title,body)=>'<button type="button" aria-label="'+title+'" title="'+title+'">'+body+'</button>'
const isNode=a=>a&&['box','oval','db','text'].includes(a.type)
const center=a=>[a.x+a.w/2,a.y+a.h/2]
function endpoint(a,p){const [x,y]=center(a),u=p[0]-x,v=p[1]-y,m=Math.max(.001,Math.abs(u)/(a.w/2),Math.abs(v)/(a.h/2));return [x+u/m,y+v/m]}
function ends(a,items=boardItems()){
 const s=items.find(b=>b.id===a.from),t=items.find(b=>b.id===a.to),p=s?center(s):[a.x,a.y],q=t?center(t):[a.x+a.w,a.y+a.h]
 return [s?endpoint(s,q):p,t?endpoint(t,p):q]
}
function box(a,list=items){
 const pts=a.type==='pen'?a.points:a.type==='arrow'?ends(a,list):[[a.x,a.y],[a.x+a.w,a.y+a.h]]
 let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity;for(const [u,v] of pts){x=Math.min(x,u);y=Math.min(y,v);X=Math.max(X,u);Y=Math.max(Y,v)}return {x,y,w:X-x,h:Y-y}
}
function bounds(items=boardItems()){
 if(!items.length)return {x:0,y:0,w:640,h:400}
 const b=items.map(a=>box(a,items)),x=Math.min(...b.map(a=>a.x)),y=Math.min(...b.map(a=>a.y));return {x,y,w:Math.max(...b.map(a=>a.w+a.x))-x,h:Math.max(...b.map(a=>a.h+a.y))-y}
}
const metrics=document.createElement('canvas').getContext('2d')
metrics.font=labelFont
const layouts=new WeakMap()
function layout(a){
 const cached=layouts.get(a)
 const height=a.labelMinHeight??a.h
 if(cached&&cached.text===a.text&&cached.width===a.w&&cached.height===height&&cached.align===a.align&&cached.vertical===a.vertical)return cached.result
 const result=labelLayout(a,text=>metrics.measureText(text).width)
 layouts.set(a,{text:a.text,width:a.w,height,align:a.align,vertical:a.vertical,result})
 return result
}
function reflow(a){
 a.labelMinHeight??=a.h
 a.h=layout(a).height
}
function shape(a,list){
 const {x,y,w,h,type,c}=a,col=colors[c],fill=fills[c],cx=x+w/2,cy=y+h/2
 let body=''
 if(type==='box')body='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="11"/>'
 if(type==='oval')body='<ellipse cx="'+cx+'" cy="'+cy+'" rx="'+w/2+'" ry="'+h/2+'"/>'
 if(type==='db'){const dy=Math.min(h/5,13);body='<path d="M'+x+' '+(y+dy)+'a'+w/2+' '+dy+' 0 0 1 '+w+' 0v'+(h-2*dy)+'a'+w/2+' '+dy+' 0 0 1 '+(-w)+' 0Z M'+x+' '+(y+dy)+'a'+w/2+' '+dy+' 0 0 0 '+w+' 0"/>'}
 if(type==='pen'||type==='arrow'){
  const pts=type==='pen'?a.points:ends(a,list),d='M'+pts.map(p=>p.join(',')).join(' L')
  body='<path d="'+d+'" stroke="transparent" fill="none" stroke-width="16"/><path d="'+d+'" fill="none" stroke-width="'+(type==='pen'?2.6:2)+'"/>'
  if(type==='arrow'){let [[u,v],[i,j]]=pts;body+='<path transform="translate('+i+' '+j+') rotate('+Math.atan2(j-v,i-u)*180/Math.PI+')" d="M-10 -5L0 0 -10 5" stroke-width="2.2" fill="none"/>'}
 }
 if(isNode(a)){
  if(type==='text')body+='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="transparent" stroke="none"/>'
  const label=layout(a)
  // Keep old saved objects inside their original bounds until the next edit.
  const scale=Math.min(1,h/label.height)
  if(a.symbol&&h>=67)body+='<g color="'+col+'" transform="translate('+(cx-12)+' '+(y+(label.start-30)*scale)+')" stroke="none">'+icon(a.symbol,24)+'</g>'
  const offset=x+label.x
  body+='<text x="'+offset+'" fill="'+col+'" stroke="none" font-family="Helvetica Neue,Arial,sans-serif" font-size="'+label.size*scale+'" font-weight="500" text-anchor="'+label.anchor+'" dominant-baseline="central" xml:space="preserve" style="white-space:pre">'+label.lines.map((line,i)=>'<tspan x="'+offset+'" y="'+(y+(label.start+(i+.5)*label.spacing)*scale)+'">'+esc(line)+'</tspan>').join('')+'</text>'
 }
 return '<g data-id="'+a.id+'" stroke="'+col+'" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8" fill="'+fill+'">'+body+'</g>'
}
const boardItems=()=>items
let frozen=false,lastTap=null
function art(list=items){return [...list].sort((a,b)=>Number(b.type==='arrow')-Number(a.type==='arrow')).map(a=>shape(a,list)).join('')}
const bar=$('labelTools')
function placeTools(cx,top,bottom){
 const t=$('textedit')
 bar.hidden=false
 $('rename').textContent=t?'Done':'Edit text'
 $('rename').title=t?'Finish editing (Enter)':'Edit selected label (Enter)'
 for(const b of bar.querySelectorAll('[data-align]')){
  const value=b.dataset.align
  b.setAttribute('aria-pressed',value===(selected.align||'center')||value===(selected.vertical||'middle'))
 }
 const width=bar.offsetWidth,height=bar.offsetHeight
 const floor=$('tools').offsetTop+$('tools').offsetHeight+6
 const above=top-height-10,below=bottom+10
 const y=above>=floor?above:below+height<=area.clientHeight-65?below:floor
 bar.style.left=Math.max(4,Math.min(area.clientWidth-width-4,cx-width/2))+'px'
 bar.style.top=Math.max(2,Math.min(area.clientHeight-height-2,y))+'px'
}
function render(){
 let mark=''
 if(!$('textedit'))bar.hidden=true
 if(selected&&items.includes(selected)){
 const {x,y,w,h}=box(selected);mark='<rect x="'+(x-5)+'" y="'+(y-5)+'" width="'+(w+10)+'" height="'+(h+10)+'" fill="none" stroke="#3159cb" stroke-dasharray="5 4" pointer-events="none"/>'
 if(isNode(selected)&&!frozen&&!$('textedit')&&!drag){
  const cx=ox+(x+w/2)*z,top=oy+y*z,bottom=oy+(y+h)*z
  if(ox+x*z<=area.clientWidth&&ox+(x+w)*z>=0&&bottom>=0&&top<=area.clientHeight)placeTools(cx,top,bottom)
 }
 if(isNode(selected))mark+='<rect data-size="1" x="'+(x+w-2)+'" y="'+(y+h-2)+'" width="12" height="12" fill="#3159cb" stroke="white" style="cursor:nwse-resize"/>'
 }
 svg.innerHTML='<g transform="translate('+ox+' '+oy+') scale('+z+')">'+art()+mark+'</g>'
 area.style.backgroundPosition=ox+'px '+oy+'px';area.style.backgroundSize=22*z+'px '+22*z+'px'
 $('fit').textContent=Math.round(z*100)+'%';$('undo').disabled=!undo.length;$('redo').disabled=!redo.length
 $('clear').textContent=items.some(a=>a.starter)?'Clear example':'Clear board';$('clear').disabled=!items.length
}
function fit(){
 if(!area.clientWidth)return
 const b=bounds();z=!items.length?1:Math.max(.06,Math.min(1.12,(area.clientWidth-85)/Math.max(1,b.w),(area.clientHeight-Math.min(220,area.clientHeight*.46))/Math.max(1,b.h)));ox=(area.clientWidth-b.w*z)/2-b.x*z;oy=(area.clientHeight-b.h*z)/2-b.y*z+7;render()
}
function zoom(mult,x=area.clientWidth/2,y=area.clientHeight/2){const next=Math.max(.06,Math.min(4,z*mult));ox=x-(x-ox)*next/z;oy=y-(y-oy)*next/z;z=next;render()}
const pos=e=>{const r=area.getBoundingClientRect();return [(e.clientX-r.left-ox)/z,(e.clientY-r.top-oy)/z]}
const hit=e=>items.find(a=>a.id===e.target.closest('[data-id]')?.dataset.id)
function at(x,y){return items.findLast(a=>isNode(a)&&x>=a.x-6&&x<=a.x+a.w+6&&y>=a.y-6&&y<=a.y+a.h+6)}
function commit(prev){if(JSON.stringify(prev)!==JSON.stringify(items)){undo.push(prev);if(undo.length>65)undo.shift();redo=[];save(items)}render()}
function replay(from,to){if(!from.length)return;to.push(items);items=from.pop();selected=null;save(items);render()}
function remove(a){if(!a)return;items=items.filter(x=>x!==a&&x.from!==a.id&&x.to!==a.id);selected=null}
function tool(name){mode=name;selected=null;$('colors').hidden=true;[...$('tools').querySelectorAll('button')].forEach((b,i)=>b.classList.toggle('active',tools[i]===mode));area.style.cursor=mode==='pan'?'grab':mode==='select'?'default':mode==='text'?'text':'crosshair';render()}
function edit(a,prev=copy(items)){
 if(frozen||!isNode(a)||!items.includes(a)||$('textedit'))return
 lastTap=null;selected=a
 const t=document.createElement('textarea')
 t.id='textedit';t.setAttribute('aria-label','Shape label')
 t.value=a.text||'';t.placeholder='Label';t.rows=1
 $('desk').append(t)
 function position(){
  const w=Math.min(area.clientWidth-16,Math.max(180,a.w*z))
  const cx=Math.max(w/2+8,Math.min(area.clientWidth-w/2-8,ox+(a.x+a.w/2)*z))
  const floor=$('tools').offsetTop+$('tools').offsetHeight+58
  const maxHeight=Math.max(48,Math.min(320,area.clientHeight-floor-8))
  const scroll=t.scrollTop
  t.style.width=w+'px';t.style.left=cx+'px'
  t.style.textAlign=a.align||'center'
  t.style.paddingBlock='7px'
  t.style.height='0px'
  const content=t.scrollHeight+2
  const height=Math.min(maxHeight,Math.max(content,a.h*z,46))
  const extra=Math.max(0,height-content)
  t.style.paddingTop=(7+(a.vertical==='top'?0:a.vertical==='bottom'?extra:extra/2))+'px'
  t.style.height=height+'px'
  t.scrollTop=scroll
  const top=Math.min(area.clientHeight-height-6,Math.max(floor,oy+(a.y+a.h/2)*z-height/2))
  t.style.top=top+'px'
  placeTools(cx,top,top+height)
 }
 let cancel=false
 t.oninput=position
 t.onkeydown=e=>{
  if(e.isComposing)return
  if(e.key==='Escape'){cancel=true;t.blur()}
  else if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();t.blur()}
 }
 t.onblur=()=>{
  const value=t.value.trim()?t.value:''
  t.remove()
  if(cancel){items=prev;selected=null;render();return}
  const changed=value!==a.text
  if(changed){a.starter=false;a.text=value}
  if(a.type==='text'&&!value)remove(a)
  else if(changed||!prev.some(item=>item.id===a.id))reflow(a)
  commit(prev)
 }
 position();t.focus({preventScroll:true});t.select()
}
function alignLabel(value){
 if(frozen||!isNode(selected))return
 const key=['left','center','right'].includes(value)?'align':'vertical'
 if((selected[key]??(key==='align'?'center':'middle'))===value)return
 const t=$('textedit'),prev=t?null:copy(items)
 selected[key]=value;lastTap=null
 if(t)t.oninput()
 else commit(prev)
}
export function drawing(){return !!(drag||$('textedit'))}
function press(e){
 if(drag||e.button===2||$('textedit'))return
 const [x,y]=pos(e),a=hit(e),prev=copy(items);area.setPointerCapture(e.pointerId);$('colors').hidden=true
 let op=frozen||wasSpace||e.button===1?'pan':mode
 if(op==='pan'){drag={op,ox,oy,px:e.clientX,py:e.clientY};return}
 if(op==='eraser'){remove(a);commit(prev);return}
 if(op==='select'){
 area.focus({preventScroll:true})
 if(!a||e.target.dataset.size)lastTap=null
 if(e.target.dataset.size&&selected){drag={op:'size',x,y,prev,a:selected};return}
 selected=a;if(a)drag={op:'move',x,y,prev,a,px:e.clientX,py:e.clientY};render();return
 }
 if(op==='text'&&isNode(a)){tool('select');edit(a);return}
 const n={id:id(),type:op,x,y,w:0,h:0,text:'',c:color};if(op==='pen')n.points=[[x,y],[x+.1,y+.1]]
 if(op==='arrow')n.from=at(x,y)?.id
 items.push(n);drag={op,x,y,prev,a:n};render()
}
function move(e){
 if(!drag)return
 const {op,x,y,a}=drag,[u,v]=pos(e),dx=u-x,dy=v-y
 if(op==='pan'){ox=drag.ox+e.clientX-drag.px;oy=drag.oy+e.clientY-drag.py}
 else if(op==='size'){a.w=Math.max(55,u-a.x);a.labelMinHeight=Math.max(35,v-a.y);reflow(a);a.starter=false}
 else if(op==='move'){
 if(!drag.moved&&Math.hypot(e.clientX-drag.px,e.clientY-drag.py)<4)return
 drag.moved=true;lastTap=null
 const orig=drag.prev.find(b=>b.id===a.id)
 if(a.type==='pen')a.points=orig.points.map(p=>[p[0]+dx,p[1]+dy])
 else if(a.type==='arrow'&&(a.from||a.to))return
 else{a.x=orig.x+dx;a.y=orig.y+dy}
 if(Math.hypot(dx,dy)>2)a.starter=false
 }else if(op==='pen'){if(Math.hypot(u-a.points.at(-1)[0],v-a.points.at(-1)[1])>1)a.points.push([u,v])}
 else if(op==='arrow'){a.w=dx;a.h=dy;const b=at(u,v);a.to=b?.id!==a.from?b?.id:undefined}
 else{a.x=Math.min(u,x);a.y=Math.min(v,y);a.w=Math.abs(dx);a.h=Math.abs(dy)}
 render()
}
function up(e){
 if(!drag)return
 const {op,a,prev,moved}=drag;drag=null
 // SVG elements are replaced on every render. Match taps by stable object ID.
 if(op==='move'&&!moved&&isNode(a)&&e.type==='pointerup'){
  const t=performance.now()
  const twice=lastTap?.id===a.id&&t-lastTap.t<500&&Math.hypot(lastTap.x-e.clientX,lastTap.y-e.clientY)<12
  lastTap={id:a.id,t,x:e.clientX,y:e.clientY}
  render()
  if(twice)edit(a)
  return
 }
 lastTap=null
 if(op==='pan')return
 if(op==='arrow'&&Math.hypot(a.w,a.h)<5)remove(a)
 if(['box','db','text','oval'].includes(op)){
 if(op==='text'){
  if(a.w<18){a.w=Math.max(80,Math.min(320,(area.clientWidth-32)/z));a.x-=a.w/2}
  if(a.h<35){a.h=42;a.y-=a.h/2}
 }else if(a.w<18||a.h<18){a.w=155;a.h=82;a.x-=a.w/2;a.y-=a.h/2}
 tool('select');selected=a;render();edit(a,prev);return
 }
 if(op==='arrow')tool('select')
 commit(prev)
}
export function loadBoard(list,onChange){
 lastTap=null;frozen=!onChange;items=copy(list);drag=null;undo=[];redo=[];save=onChange||(()=>{})
 $('desk').classList.toggle('frozen',frozen);tool(frozen?'pan':'select');fit()
}
export function describe(items=boardItems()){
 const label=a=>a?(a.text||a.type)+' ['+a.type+']'+(a.starter?' (starter)':''):'unlabeled point'
 return items.map(a=>a.type==='arrow'?label(items.find(b=>b.id===a.from))+' → '+label(items.find(b=>b.id===a.to)):a.type==='pen'?'Freehand stroke':label(a)+' at '+center(a).map(Math.round)).join('; ')||'Blank'
}
export async function image(list=items,limit=1900){
 const b=bounds(list),w=b.w+90,h=b.h+90,s=Math.min(2,limit/Math.max(w,h)),canvas=document.createElement('canvas');canvas.width=Math.ceil(w*s);canvas.height=Math.ceil(h*s)
 const source='<svg xmlns="http://www.w3.org/2000/svg" width="'+canvas.width+'" height="'+canvas.height+'" viewBox="'+[b.x-45,b.y-45,w,h].join(' ')+'">'+art(list)+'</svg>'
 const img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(source);await img.decode();const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0);return canvas.toDataURL()
}
export function initBoard(){
 document.querySelectorAll('[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i))
 const names=['Select and move','Pan','Pen','Rectangle','Ellipse','Database','Arrow','Text','Erase']
 $('tools').innerHTML=tools.map((t,i)=>(i===2||i===8?'<div class="divider"></div>':'')+button(names[i]+' ('+keys[i].toUpperCase()+')',icon(t))).join('')+button('Stroke color','<span id="swatch"></span>')
 $('swatch').style.setProperty('--pick',colors[color]);$('colors').innerHTML=colors.map((c,i)=>button(['Ink','Blue','Green','Amber','Purple'][i],'<span style="--pick:'+c+'"></span>')).join('')
 ;[...$('tools').querySelectorAll('button')].forEach((b,i)=>b.onclick=()=>i===tools.length?$('colors').hidden=!$('colors').hidden:tool(tools[i]))
 ;[...$('colors').children].forEach((b,i)=>b.onclick=()=>{color=i;$('swatch').style.setProperty('--pick',colors[i]);$('colors').hidden=true;if(selected){const prev=copy(items);selected.c=color;commit(prev)}})
 area.onpointerdown=press;area.onpointermove=move;area.onpointerup=up;area.onpointercancel=up
 for(const value of ['left','center','right','top','middle','bottom']){
  if(value==='left'||value==='top')bar.insertAdjacentHTML('beforeend','<span class="divider"></span>')
  bar.insertAdjacentHTML('beforeend',button('Align '+value,icon('align_'+value)))
  const b=bar.lastElementChild
  b.dataset.align=value;b.onclick=()=>alignLabel(value)
 }
 // Pointer actions in the toolbar must not blur and save the textarea first.
 bar.onpointerdown=e=>{if($('textedit'))e.preventDefault()}
 $('rename').onclick=()=>{const t=$('textedit');if(t)t.blur();else edit(selected)}
 area.onwheel=e=>{e.preventDefault();if(e.ctrlKey||e.metaKey)zoom(Math.exp(-e.deltaY*.01),e.clientX-area.getBoundingClientRect().left,e.clientY-area.getBoundingClientRect().top);else{ox-=e.deltaX;oy-=e.deltaY;render()}}
 $('undo').onclick=()=>replay(undo,redo);$('redo').onclick=()=>replay(redo,undo);$('in').onclick=()=>zoom(1.2);$('out').onclick=()=>zoom(1/1.2);$('fit').onclick=fit
 $('clear').onclick=()=>{const prev=copy(items);if(items.some(a=>a.starter)){const ids=new Set(items.filter(a=>a.starter).map(a=>a.id));items=items.filter(a=>!a.starter&&!ids.has(a.from)&&!ids.has(a.to))}else items=[];selected=null;commit(prev);if(!items.length)fit()}
 $('export').onclick=async()=>{const link=document.createElement('a');link.href=await image();link.download='design-board.png';link.click()}
 window.addEventListener('keydown',e=>{
 if(frozen||e.target.matches('textarea,input,select')||$('dialog').open||!area.clientWidth)return
 let key=e.key.toLowerCase();if((e.metaKey||e.ctrlKey)&&key==='z'){e.preventDefault();$(e.shiftKey?'redo':'undo').click();return}
 if(e.metaKey||e.ctrlKey||e.altKey)return
 if(key===' '&&e.target.tagName!=='BUTTON'){wasSpace=true;e.preventDefault()}
 if(key==='escape')tool('select')
 if((key==='enter'||key==='f2')&&isNode(selected)&&e.target.tagName!=='BUTTON'){e.preventDefault();edit(selected)}
 if(keys.includes(key)&&key)tool(tools[keys.indexOf(key)])
 if((key==='delete'||key==='backspace')&&selected){e.preventDefault();const prev=copy(items);remove(selected);commit(prev)}
 })
 window.addEventListener('keyup',e=>{if(e.key===' ')wasSpace=false});window.addEventListener('blur',()=>wasSpace=false)
 new ResizeObserver(()=>{if(area.clientWidth){fit();$('textedit')?.oninput()}}).observe(area)
}
