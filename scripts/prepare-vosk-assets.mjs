import {copyFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
if(process.env.RENDER==='true'||process.env.AHOJ_PREPARE_VOSK==='1'){
 const p=spawnSync('python3',['scripts/prepare-vosk-assets.py'],{stdio:'inherit'});
 if(p.status!==0)throw Error('Vosk assets preparation failed: '+(p.error?.message||p.status));
}else console.log('Vosk assets skipped outside Render; set AHOJ_PREPARE_VOSK=1 to prepare.');

copyFileSync('node_modules/microsoft-cognitiveservices-speech-sdk/distrib/browser/microsoft.cognitiveservices.speech.sdk.bundle-min.js','public/cesky-reading-uiux/azure-speech-sdk.js');
