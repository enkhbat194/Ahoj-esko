import assert from 'node:assert/strict';
import {loadVoskModel} from '../public/cesky-reading-uiux/vosk-loader.mjs';
let m;
class Model{constructor(){m=this;this.handlers={};this.ready=false;this.worker=new EventTarget();this.worker.terminated=0;this.worker.terminate=()=>this.worker.terminated++}on(k,f){this.handlers[k]=f}emit(k,v){this.handlers[k]?.(v)}}
let p=loadVoskModel({Model},'url');m.ready=true;m.emit('load',{result:true});assert.equal(await p,m);
p=loadVoskModel({Model},'url');m.emit('error',{error:'bad model'});await assert.rejects(p,/bad model/);assert.equal(m.worker.terminated,1);
p=loadVoskModel({Model},'url',{timeoutMs:5});await assert.rejects(p,/хариу/);assert.equal(m.worker.terminated,1);
p=loadVoskModel({Model},'url');m.worker.dispatchEvent(new Event('error'));await assert.rejects(p,/Worker/);assert.equal(m.worker.terminated,1);
console.log('Vosk load, explicit upstream error, worker failure and timeout cleanup: 4/4 PASS');
