class CourseMic extends AudioWorkletProcessor{
 constructor(){super();this.buf=new Float32Array(2048);this.n=0}
 process(inputs){const x=inputs[0]?.[0];if(x)for(const v of x){this.buf[this.n++]=v;if(this.n===this.buf.length){const b=this.buf;this.port.postMessage(b,[b.buffer]);this.buf=new Float32Array(2048);this.n=0}}return true}
}
registerProcessor('course-mic',CourseMic);