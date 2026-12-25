import assert from "node:assert/strict";
import * as THREE from "./vendor/three/build/three.module.min.js";
import { WORLD_CONFIG } from "./config/worldConfig.js";
import { TerrainGenerator } from "./world/TerrainGenerator.js";
import { UndergroundMineGenerator } from "./world/UndergroundMineGenerator.js";
import { GeologicalModel } from "./world/GeologicalModel.js";
import { CollisionSystem } from "./world/CollisionSystem.js";
import {Development,setupTransfers,workFaces} from "./production/Development.js";
import {MaterialSystem} from "./production/MaterialSystem.js";
import {MassBalanceAndProduction} from "./production/MassBalanceAndProduction.js";
import {BlockModel} from "./world/BlockModel.js";
import {ExcavationSystem} from "./world/ExcavationSystem.js";
import {EquipmentManager} from "./machinery/EquipmentManager.js";
import {addServiceFleet} from "./machinery/ServiceFleet.js";
import {createTruck} from "./machinery/Haulage.js";
import {installWorkScene,installFinds} from "./world/WorkScene.js";
import {Plant} from "./production/Plant.js";
const ug=new UndergroundMineGenerator().generate(),t=new TerrainGenerator(),faces=workFaces(ug);
const m=new MaterialSystem(ug.trainingSector),ex=new ExcavationSystem(new BlockModel(),c=>m.spawnFromExcavation(c));
const col=new CollisionSystem(t,ug,ex,WORLD_CONFIG.infrastructure);
ex.isVoid=(x,y,z)=>{const e=col.findNearestUndergroundEnvelope(x,y,z);return e&&e.wallMarginM>=0&&y>=e.floorY&&y<=e.ceilingY};
const manager=new EquipmentManager(col,ex),scene=new THREE.Scene(),prod=new MassBalanceAndProduction(m,null);
prod.loadingSystems=new Map();
setupTransfers(m,faces);assert.equal(faces.length,4);
createTruck(true,{x:1320,y:-50,z:-1060,yaw:0},manager,prod.loadingSystems,m,prod);
const units=addServiceFleet(manager,scene,faces,t);
assert.equal(units.length,5);
const ops=new Development(faces,m,ex,prod),plant=new Plant();
const show=installWorkScene(scene,ops,manager),find=installFinds(scene,ops,manager,t),cam=new THREE.PerspectiveCamera();
for(const [x,z] of [[451,-547],[-504,1513],[-1605,914]]){
 for(let i=0;i<2;i++)find({x,z,y:t.sampleHeight(x,z)+1.75},true,()=>{});
}
assert.equal(ops.finds.length,3);
const unit=manager.getUnit("jumbo"),h=unit.hydraulics;
for(const key of ["relay","filter","seal"]){
 ops.challenge(unit);h.caseFault=ops.fault;
 h.setTarget("boom",.28);
 if(key==="relay"){
   for(let i=0;i<49;i++)h.update(.1,true,1);
   assert.equal(h.actuators.boom.value,0);
   for(let i=0;i<5;i++)h.update(.1,true,1);
   assert(h.actuators.boom.value>0);
 }
 if(key==="filter"){h.update(.1,true);assert(h.degradation.efficiencyFactor<.6)}
 if(key==="seal"){h.actuators.boom.value=.28;h.update(.1,true);assert(h.actuators.boom.value<.28)}
 ops.repair(unit,"invalid");assert(ops.fault);ops.repair(unit,key);assert(!ops.fault);
 h.caseFault=null;
}
console.log("PASS flota, 3 hallazgos, relé, filtro y sellos");
const events={notify:msg=>{if(msg.includes("sin roca"))throw Error(msg)},rebuild:c=>assert(c.underground)};
let restores=0;
for(let n=0;n<4;n++){
 ops.index=n;const f=faces[n];
 let guard=0;
 while(ops.job.rounds<5){
   assert(++guard<60);
   const u=manager.selectEquipment(ops.task[1]),s=u.physics.state;
   Object.assign(s,ops.target,{engineOn:true,parkingBrake:true,speedMs:0,inUnderground:true});
   assert.equal(ops.start(u),"");
   let steps=0;
   while(ops.job.active){
     assert(++steps<6000);
     ops.step(.25,u,events);plant.step(.25,m.dumpZones);
     if(steps===1){
       u.physics.step(.025,{});assert(Math.abs(s.y-f.y)<.1);
       show(cam,s,u,true,"medium");scene.updateMatrixWorld();
     }
     if(ops.job.cargo&&restores<ops.completed+1){
       const saved=JSON.parse(JSON.stringify([ops.save(),m.exportState(),ex.exportState()]));
       m.importState(saved[1]);ex.importState(saved[2]);ops.restore(saved[0]);restores++;
       assert(prod.getMassBalance().isConserved);
     }
   }
   assert(prod.getMassBalance().isConserved);
 }
 console.log("PASS",f.levelId,ops.job.rounds,"avances",ops.job.trips,"viajes",ops.job.delivered.toFixed(2),"t");
}
assert.equal(ops.completed,20);assert.equal(restores,20);assert.equal(ex.cavities.length,20);
assert(Math.abs(plant.error("cu"))<1e-6&&Math.abs(plant.error("t"))<1e-6);
console.log("PASS 20 partidas restauradas en tránsito",prod.getMassBalance());
for(let i=0;i<200;i++)plant.step(1,m.dumpZones);
plant.sell();
assert.equal(prod.stats.accumulatedHauledTonnes,0);
assert(Math.abs(ops.hauled-8819.12)<.05);
assert(plant.finishShift(ops.hauled));assert(!plant.finishShift(ops.hauled));
assert.notEqual(plant.price,8000);assert.equal(ops.rank,"Administrador");
console.log("PASS turno y precio",plant.shift,plant.price,ops.hauled,plant.sold.cu);
const practice=new Development(faces,m,ex,prod);
for(let i=0;i<16;i++){
 const key=["relay","filter","seal"][i%3];
 practice.challenge(unit);Object.assign(unit.physics.state,{engineOn:false,parkingBrake:true,speedMs:0});
 practice.parts[key]=1;practice.repair(unit,key);
}
assert.equal(practice.rank,"Operador");assert.equal(practice.bonus,540);
for(const mode of ["manual","assisted"])for(const phase of [1,4,6,7]){
 practice.mode=mode;
 Object.assign(practice.job,{phase,seconds:0,active:false});
 const u=manager.selectEquipment(practice.task[1]),h=u.hydraulics;
 Object.assign(u.physics.state,practice.target,{engineOn:true,parkingBrake:true,speedMs:0,inUnderground:true});
 assert.equal(practice.start(u),"");
 h.actuators.boom.value=-.1;practice.step(.1,u,events);assert.equal(practice.job.seconds,0);
 const seen=new Set();
 for(let i=0;practice.job.active&&i<900;i++){
   const t=practice.control;seen.add(t.k);
   h.setTarget("boom",t.left);if(mode==="manual")h.setTarget("bucket",t.right);
   h.update(.05,true,.8,0,0);practice.step(.05,u,events);
 }
 assert.equal(seen.size,4);assert.equal(practice.job.phase,phase+1);
 practice.restore(practice.save());assert.equal(practice.mode,mode);
}
console.log("PASS 16 reparaciones, 8 secuencias asistidas y manuales");
import {drive,contact} from "./machinery/FleetContact.js";
const a=manager.getUnit("scooptram_lhd"),b=unit;
Object.assign(a.physics.state,{x:0,y:0,z:0,yaw:0,steerAngleRad:0,speedMs:4});
Object.assign(b.physics.state,{x:0,y:0,z:-13,yaw:.1,steerAngleRad:0});
const s=a.physics.state;
assert(!contact(a,s,b));assert(contact(a,{...s,z:-8},b)>0);
const ghost={...a,physics:{state:s,computeArticulatedEnvelope:a.physics.computeArticulatedEnvelope.bind(a.physics),step(){s.z=-8}}};
drive(ghost,.1,{},[b]);assert(s.contact&&s.damagePct>0&&s.z===0&&s.speedMs===0);
assert.equal(contact(a,{...s,z:-8,y:-50},b),0);
import {weather} from "./world/Atmosphere.js";
const testScene=new THREE.Scene();testScene.background=new THREE.Color();testScene.fog=new THREE.FogExp2();
const rain=weather(testScene);rain(2,cam.position,false,false);assert(testScene.children[0].visible);
rain(2,cam.position,true,false);assert(!testScene.children[0].visible);
import {finishRock} from "./world/TunnelSurfaceMaterials.js";
const mat={},shader={...THREE.ShaderLib.standard,uniforms:{}};
finishRock(mat,{});mat.onBeforeCompile(shader);
const fs=shader.fragmentShader;
assert(fs.indexOf("float cgWet")>0&&fs.indexOf("roughnessFactor=mix")>fs.indexOf("float cgWet"));
console.log("PASS contacto articulado, clima de superficie y composición del shader");
