// Only the end of the current utterance can give the interviewer the floor.
// Whisper sometimes omits punctuation or splits a question across two chunks.
export function lastThought(text){
 // Keep short trailing fragments that Whisper sometimes punctuates as sentences.
 return text.slice(-600).toLowerCase().replaceAll('’',"'").trim()
  .replace(/[.!?…]+\s*(?:uh|um|okay|yeah|please|if so i can move on)[.!?…]*$/,'')
  .replace(/[.…]+\s+(?=(?:per (?:event|day|user|second|request)|at (?:a time|peak|the peak)|in (?:production|scope)|for (?:each|a single)|to (?:api|the next)|and (?:like )?how many)\b)/g,' ')
  .replace(/[?.!…]+$/,'').split(/[?.!…]+\s*/).at(-1).replace(/[-,]/g,' ').replace(/\s+/g,' ').trim()
}
export function directQuestion(text){
 const q=lastThought(text)
 // Distinguish questions addressed to the interviewer from narrated design decisions.
 if(/\b(?:what i (?:am|will|would)|how (?:i|we) (?:can|will)|i (?:think|will|would) (?:we|use)|let me (?:think|explain))\b/.test(q)&&!text.trim().endsWith('?'))return false
 return /\b(?:how (?:many|much|long|often)|(?:can|could|would) you (?:tell|clarify|confirm|provide|give|repeat|explain|help|share)|(?:can|may|should|could|shall) (?:i|we)|do (?:we|i) (?:need|have)|are we (?:expecting|targeting|assuming)|does (?:this|that|it) (?:sound|look|make)|is (?:this|that|it) (?:right|correct|okay|fine)|what (?:about|scale|is the|are the|latency|throughput|availability|qps|sla|volume|should|do we)|what's the)\b/.test(q)||
  /^(?:(?:ok|okay|well|so|and|also|then|first|now|just to clarify) )*(?:who|what|where|when|why|how|should|would|could|can|do|does|are|is|will|did|may)\b/.test(q)||
  /^(?:the )?(?:p9[59] )?(?:latency|availability|throughput|traffic|retention|label delay|qps|scale|peak load)(?: target| requirement| limit| budget)?$/.test(q)
}
export function cueFor(text){
 const tail=text.slice(-450).toLowerCase().replaceAll('’',"'").trim()
 const words=lastThought(tail)
 if(/\b(let me (finish|think|complete|continue)|give me (a |one |some )?(second|minute|moment|time)|^hold on|wait (a |one )?(minute|second)|i('m| am) (still|not done)|don't interrupt|one more thing)\b/.test(words))return 'hold'
 if(/\b(any (other |more |follow up )?questions( for me| so far)?|your turn|over to you|ask (me )?(a |another |the next )?(follow up( question)?|question)|go ahead( and ask)?|ready for (your |a )?(questions?|follow ups?))( please| now)?$/.test(words))return 'invite'
 if(/\b(that('s| is) (it|all)|that (covers|completes|wraps up)|i('m| am) (done|finished)|those are (all )?(my|the) (functional |non functional )?requirements)\b[^.!?]{0,75}$/.test(words)&&!/\b(and|but|then|next|now|also|going to)\b/.test(words.split(/\b(that|those|i'm|i am)\b/).at(-1)))return 'handoff'

 if(/\b(and|or|but|because|for example|such as|including|then|so|another|also|like|let's say|number \w+|would be|in terms of|we need to|uh|um)$/.test(words))return 'hold'
 if(/\b(?:check|verify|confirm|review|double check) (?:my |the |these )?(?:math|estimates?|numbers|calculations?|units|assumptions?)\b/.test(words)&&!/\b(?:i|we|let me)(?:'ll| will)? (?:check|verify|review)\b/.test(words))return 'clarify'
 if(boardCheck(tail)||/\?["']?$/.test(tail)||directQuestion(tail))return 'clarify'
 if(/\b(first|next|second)$/.test(words))return 'hold'
 return ''
}

// This is permission to evaluate a pause, never permission to interrupt.
// The LLM decides whether the point is complete and may return WAIT.
export function turnReason({pace='adaptive',quiet,words,tail,sinceReply,requested}){
 if(requested)return 'requested'
 const cue=cueFor(tail)
 if(cue==='hold')return ''
 if(cue)return quiet>=(cue==='handoff'?1400:450)?cue:''
 if(pace==='adaptive'&&words>=7&&sinceReply>=24000){
  const listing=/\b(first|second|third|number (one|two|three)|another requirement)\b/i.test(tail.slice(-125))
  if(quiet>=(listing?4300:2300))return 'auto'
 }
 if(pace==='natural'&&words>=55&&quiet>=9000&&sinceReply>=90000)return 'pause'
 if(pace==='frequent'&&words>=30&&quiet>=5000&&sinceReply>=45000)return 'pause'
 return ''
}

// A request to inspect the canvas can be imperative and have no question mark.
export function boardCheck(text,hasBoard=false){
 const end=text.toLowerCase().slice(-300).replace(/white[ -]?board/g,'board').trim()
 const parts=end.replace(/[.!?]+$/,'').split(/[.!?]+\s+/)
 const recent=parts.slice(/\b(?:should|can|may|could) (?:we|i) (?:move|proceed|continue|go)|^(?:what|which|how|does|is|and|also)\b/.test(parts.at(-1))?-2:-1).join(' ')
 if(/^(?:i|we|i'll|we'll|let me) (?:can see|(?:will )?(?:look|draw|check|walk through)|am (?:drawing|writing))\b/.test(recent)&&!end.endsWith('?'))return false
 if(hasBoard&&/\b(?:check|verify|confirm|review|double check) (?:my |the |these )?(?:math|estimates?|numbers|calculations?|units|assumptions?)\b/.test(recent))return true
 return /\b(?:look at|check|review|read|verify|see|inspect|take a look at|refer to|walk through|tell me what's on)\b.{0,85}\b(?:board|canvas|diagram|drawing|sketch|arrow|box|node|i(?:'ve| have) (?:drawn|written)|i drew)\b|\b(?:board|diagram|drawing|canvas|sketch)\b.{0,50}\b(?:look right|make sense|correct|look good|missing|what do you think)\b/.test(recent)||
  /\b(?:on (?:my|the|this) (?:board|canvas|diagram)|in (?:my|the|this) (?:diagram|drawing|sketch))\b/.test(recent)&&/\?|\b(?:what|which|does|can you)\b/.test(recent)
}
