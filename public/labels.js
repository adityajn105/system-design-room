// Widths are measured at the normal board font size and reused at every zoom.
export const labelFont='500 17px "Helvetica Neue",Arial,sans-serif'
const segmenter=new Intl.Segmenter(undefined,{granularity:'grapheme'})
export function wrapLines(text,width,measure){
 const lines=[]
 for(const paragraph of text.split(/\r\n?|\n/)){
  let line=''
  for(const token of paragraph.match(/\s+|\S+/gu)||[]){
   if(measure(line+token)<=width){line+=token;continue}
   if(line.trim()){lines.push(line.trimEnd());line=''}
   if(!token.trim())continue
   if(measure(token)<=width){line=token;continue}
   // Split long URLs and identifiers without dividing an emoji or combining mark.
   for(const {segment} of segmenter.segment(token)){
    if(line&&measure(line+segment)>width){lines.push(line);line=''}
    line+=segment
   }
  }
  lines.push(line.trimEnd())
 }
 return lines
}

export function labelLayout(a,measure){
 const padX=a.type==='oval'?a.w*.16:Math.min(10,a.w*.12)
 const width=Math.max(1,a.w-2*padX)
 const inset=a.type==='oval' ? .16 : 0
 const iconHeight=a.symbol?30:0
 const top=(a.type==='db'?27:6)+iconHeight,bottom=a.type==='db'?10:6
 const minHeight=a.labelMinHeight??a.h
 const align=['left','right'].includes(a.align)?a.align:'center'
 const vertical=['top','bottom'].includes(a.vertical)?a.vertical:'middle'
 let size=17,lines,block
 const text=String(a.text||'').replaceAll('\t','    ')
 for(;;){
  lines=wrapLines(text,width*17/size,measure)
  block=lines.length*size*1.25
  if(a.type==='text'||size<=13||block+top+bottom<=minHeight*(1-2*inset))break
  size-=2
 }
 const height=Math.max(minHeight,Math.ceil((block+top+bottom)/(1-2*inset)))
 const free=height*(1-2*inset)-top-bottom-block
 const start=height*inset+top+(vertical==='top'?0:vertical==='bottom'?free:free/2)
 const x=align==='left'?padX:align==='right'?a.w-padX:a.w/2
 const anchor=align==='left'?'start':align==='right'?'end':'middle'
 return {height,lines,size,x,anchor,start,spacing:size*1.25}
}
