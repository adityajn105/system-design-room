// Downsample continuously to mono 16 kHz. The browser never has to restart a
// MediaRecorder or wait for Whisper between adjacent parts of an answer.
class InterviewMic extends AudioWorkletProcessor {
 constructor(){super();this.phase=0;this.sum=0;this.n=0;this.frame=new Int16Array(640);this.index=0}
 process(input){
  const channel=input[0]?.[0]
  if(channel)for(const sample of channel){
   this.sum+=sample;this.n++;this.phase+=16000
   if(this.phase>=sampleRate){
    this.phase-=sampleRate
    this.frame[this.index++]=Math.round(32767*Math.max(-1,Math.min(1,this.sum/this.n)))
    this.n=0;this.sum=0
    if(this.index===640){
     this.port.postMessage(this.frame,[this.frame.buffer])
     this.frame=new Int16Array(640);this.index=0
    }
   }
  }
  return true
 }
}
registerProcessor('interview-mic',InterviewMic)
