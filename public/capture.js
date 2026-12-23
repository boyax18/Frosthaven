// Downsample on the audio thread. Never feed microphone samples to the speakers.
class ParkCapture extends AudioWorkletProcessor {
 constructor(){
  super()
  this.packet=new Uint8Array(480)
  this.phase=this.total=this.count=this.index=this.energy=this.tail=0
 }
 process(inputs){
  const input=inputs[0]?.[0]
  if(!input)return true
  for(let i=0;i<input.length;i++){
   this.total+=input[i];this.count++
   this.phase+=12000
   if(this.phase<sampleRate)continue
   this.phase-=sampleRate
   const x=Math.min(1,Math.max(-1,this.total/this.count))
   this.total=this.count=0
   this.energy+=x*x
   this.packet[this.index++]=128+Math.round(Math.sign(x)*127*Math.log1p(255*Math.abs(x))/Math.log(256))
   if(this.index===480){
    if(this.energy/480>.008**2)this.tail=6
    if(this.tail>0){
     this.port.postMessage(this.packet)
     this.tail--
    }
    this.index=this.energy=0
   }
  }
  return true
 }
}
registerProcessor('park-capture',ParkCapture)
