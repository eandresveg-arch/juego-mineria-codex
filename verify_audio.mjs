import assert from "node:assert/strict";
import fs from "node:fs";
import { AudioManager, AUDIO_ASSETS, getAudioMix } from "./core/AudioManager.js";
let passed=0;
const pass = (label,fn) => { fn(); passed++; console.log("[PASS] "+label); };
const base={ engineOn:true,rpm:720,speedMs:0,reverseAlarmActive:false,inUnderground:true,payloadKg:0 };
pass("Motor apagado: no diésel, hidráulica ni alarma",()=>{
 const m=getAudioMix({...base,engineOn:false,reverseAlarmActive:true},{pumpPressureBar:300},{boom:{velocity:1,speedRadS:1}});
 assert.equal(m.diesel_idle.gain,0);assert.equal(m.diesel_work.gain,0);assert.equal(m.hydraulic.gain,0);assert.equal(m.reverse.gain,0);
});
pass("Ralentí y transición continua de RPM",()=>{
 const a=getAudioMix(base), b=getAudioMix({...base,rpm:2100});
 assert.ok(a.diesel_idle.gain>.5);assert.equal(a.diesel_work.gain,0);assert.ok(b.diesel_work.gain>.5);assert.ok(b.diesel_idle.gain<.01);
 assert.ok(b.diesel_work.rate>a.diesel_work.rate);
});
pass("Hidráulica solo con demanda física",()=>{
 const standby=getAudioMix(base,{pumpPressureBar:240},{boom:{velocity:0,speedRadS:1}});
 const working=getAudioMix(base,{pumpPressureBar:240},{boom:{velocity:.9,speedRadS:1}});
 assert.equal(standby.hydraulic.gain,0);assert.ok(working.hydraulic.gain>.2);
});
pass("Alarma y rodada sujetas al estado físico",()=>{
 const a=getAudioMix(base),b=getAudioMix({...base,speedMs:-2,reverseAlarmActive:true});
 assert.equal(a.reverse.gain,0);assert.equal(a.rolling.gain,0);assert.ok(b.reverse.gain>.3);assert.ok(b.rolling.gain>0);
});
pass("Ambiente y acústica según entorno y cámara",()=>{
 const a=getAudioMix(base),b=getAudioMix({...base,inUnderground:false}),cab=getAudioMix(base,{}, {},{},"interior");
 assert.ok(a.ventilation.gain>0);assert.equal(b.ventilation.gain,0);assert.ok(a.wet>b.wet);assert.ok(cab.cutoff<a.cutoff);assert.ok(cab.diesel_idle.gain<a.diesel_idle.gain);
});
pass("Eventos de roca sin duplicar una descarga continua",()=>{
 const a=new AudioManager({storage:null});let n=0;a.playRock=()=>n++;
 a.update(base,{}, {}, {isDumping:true}); a.update(base,{}, {}, {isDumping:true}); assert.equal(n,1);
 a.update(base,{}, {}, {isDumping:false});a.update(base,{}, {}, {isLoading:true});assert.equal(n,2);
});
pass("Configuración de audio persistida y límites de volumen",()=>{
 const map=new Map(); const storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
 const a=new AudioManager({storage});a.setVolume(2);assert.equal(a.volume,1);a.setVolume(.42);a.setEnabled(false);
 const b=new AudioManager({storage});assert.equal(b.volume,.42);assert.equal(b.enabled,false);
});
pass("Siete efectos MP3 no vacíos y tamaño total razonable",()=>{
 let sum=0;for(const name of Object.keys(AUDIO_ASSETS)){const b=fs.readFileSync(new URL("./assets/audio/"+name+".mp3",import.meta.url));assert.ok(b.length>1000,name);sum+=b.length;}
 assert.ok(sum<900000);console.log("  Total: "+sum+" bytes");
});
console.log("AUDIO: "+passed+"/"+passed+" PASS");
