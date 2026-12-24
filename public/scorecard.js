import {esc} from './board.js'
export function scorecard(report,level){
 const {score,earned,basis,summary,groups,missing,errors,next}=report
 const sections=groups.map(group=>{
  const checks=group.checks.map(c=>{
   const source=c.ref==='B'?'<button type="button" data-source="B">View board</button>':
    c.source?'<button type="button" data-source="'+esc(c.ref)+'">'+esc(c.source)+'</button>':'<small>Not demonstrated</small>'
   return '<li><div><b>'+c.score+'/2</b> '+esc(c.title)+' '+source+'</div>'+esc(c.comment)+'</li>'
  }).join('')
  return '<details><summary>'+esc(group.name)+' <b>'+group.earned+'/'+group.max+'</b></summary><ul>'+checks+'</ul></details>'
 }).join('')
 const fixes=errors.map(([at,wrong,fix])=>'<li><strong>'+esc(at)+' · '+esc(wrong)+'</strong><br>'+esc(fix)+'</li>').join('')
 const drills=next.map(([name,how])=>'<li><strong>'+esc(name)+'</strong><br>'+esc(how)+'</li>').join('')
 return '<div class="scorecard"><h3>'+esc(level)+' practice score</h3><div class="points"><strong>'+score+'/100</strong> <small>'+earned+' of 40 points</small></div><p>'+esc(summary)+'</p><small>'+esc(basis)+'</small><h4>Score breakdown</h4>'+sections+
 '<h4>What to correct</h4>'+(fixes?'<ul>'+fixes+'</ul>':'<p>No specific factual errors were identified with a source.</p>')+
 '<h4>What was missing</h4><p>'+esc(missing.join(' • ')||'Every checkpoint had some evidence.')+'</p>'+
 '<h4>What to practice next</h4><ol>'+drills+'</ol></div>'
}
