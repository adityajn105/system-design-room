import test from 'node:test'
import assert from 'node:assert/strict'
import {wrapLines,labelLayout} from '../public/labels.js'
const measure=text=>[...text].length*9
const label={type:'text',w:200,h:90,text:'first\nsecond'}

test('long labels wrap without truncating paragraphs, long identifiers or blank lines',()=>{
 const text='many words '.repeat(180)+'\n\n'+'abc123'.repeat(120)
 const result=labelLayout({...label,text},measure)
 assert.equal(result.lines.join('').replaceAll(' ',''),text.replace(/\s/g,''))
 assert.ok(result.lines.includes(''))
 assert.ok(result.lines.every(line=>measure(line)<=180))
 assert.ok(result.height>label.h)
 assert.equal(result.size,17)
})
test('wrap long tokens on grapheme boundaries and preserve explicit line breaks',()=>{
 assert.deepEqual(wrapLines('👍🏽👍🏽\nx\n\ny',18,measure),['👍🏽','👍🏽','x','','y'])
})
test('horizontal and vertical alignment use the interior of each shape',()=>{
 for(const type of ['text','box','oval','db']){
  const shape={...label,type,h:180}
  const a=labelLayout({...shape,align:'left',vertical:'top'},measure)
  const b=labelLayout(shape,measure)
  const c=labelLayout({...shape,align:'right',vertical:'bottom'},measure)
  assert.deepEqual([a.anchor,b.anchor,c.anchor],['start','middle','end'])
  assert.ok(a.x<b.x&&b.x<c.x&&b.x===100)
  assert.ok(a.start<b.start&&b.start<c.start)
  assert.ok(c.start+c.lines.length*c.spacing<=shape.h)
 }
})
test('changing width reflows to fit without losing the user-defined minimum height',()=>{
 const large=labelLayout({...label,text:'some words '.repeat(24),w:100},measure)
 assert.ok(large.height>90)
 assert.equal(labelLayout({...label,h:large.height,labelMinHeight:90},measure).height,90)
})
