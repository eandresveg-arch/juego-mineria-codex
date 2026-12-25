import assert from "node:assert/strict";
import * as T from "./vendor/three/build/three.module.min.js";
import {EquipmentManager} from "./machinery/EquipmentManager.js";
import {failures,simulateDrive,workshop,resetDrive} from "./machinery/Powertrain.js";
import {Plant} from "./production/Plant.js";
import {grainMap} from "./world/TunnelSurfaceMaterials.js";
import {shiftScene} from "./world/ShiftScene.js";
import {readFileSync,existsSync} from "node:fs";
const manager=new EquipmentManager(null),u=manager.selectEquipment("scooptram_lhd");
const s=u.physics.state,h=u.hydraulics,p=new Plant();
for(const key of Object.keys(failures)){
 resetDrive(s);Object.assign(s,{defect:key,parkingBrake:false,engineOn:true,speedMs:0,gear:"F",x:0,z:0});
 for(let i=0;i<2200;i++)simulateDrive(s,.1,1,.65,1,5);
 if(key==="alternator")assert(!s.engineOn&&s.battery===0);
 if(["radiator","clutch","fuel"].includes(key))assert(s.derate<1);
 if(key==="tire")assert(s.slip>.2);
 h.defect=key;
 const a=h.actuators.bucket,b=h.actuators.boom;
 a.value=0;a.target=.2;b.value=b.target=.25;
 h.update(.1,true,1);
 if(key==="valve")assert.equal(a.value,0);
 if(key==="seal")assert(b.value<.25);
 if(["pump","filter"].includes(key))assert(h.degradation.efficiencyFactor<.8);
 s.engineOn=false;s.parkingBrake=true;
 const cost=p.maintenance;
 assert.equal(workshop(u,p,null),failures[key][2]);
 workshop(u,p,"bad");workshop(u,p,key);assert.equal(p.maintenance,cost);
 const copy=JSON.parse(JSON.stringify(manager.exportSaveState()));
 s.defect="";manager.importSaveState(copy);assert.equal(s.defect,key);
 const mobile=key==="alternator";
 if(!mobile)Object.assign(s,{x:-480,z:1505});
 workshop(u,p,key,mobile);assert(!s.defect);
 assert.equal(p.maintenance,cost+failures[key][1]+(mobile?350:0));
}
console.log("PASS 9 averías, diagnóstico, persistencia y costos");
for(let agreement=0;agreement<3;agreement++){
 const plant=new Plant({agreement}),zones=new Map([[1,{expectedType:"mineral",oreTonnes:600,oreCu:7}]]);
 for(let i=0;i<1300;i++)plant.step(1,zones);
 assert(Math.abs(plant.error("t"))<1e-6&&Math.abs(plant.error("cu"))<1e-6);
 assert(Math.abs(plant.feedTonnes-600)<1e-5);
 plant.sell();assert(plant.finishShift(600));assert(!plant.finishShift(600));
 assert.equal(plant.ledger[0].bonus,plant.contract[3]);
 const restored=new Plant(JSON.parse(JSON.stringify(plant)));assert.equal(restored.balance,plant.balance);
}
console.log("PASS contratos y flujos, sin duplicación de bonos");
assert.equal(grainMap().image.data.length,2048*2048);
const scene=new T.Scene();
manager.units.set("pickup",{object3D:new T.Group(),physics:{state:{x:0,z:0}}});
const fx=shiftScene(scene,manager,{sampleHeight:()=>0},{maneuverBays:[]});
Object.assign(s,{x:0,y:0,z:0,speedMs:3,inUnderground:false});
for(let i=0;i<500;i++){s.z-=.6;fx(.1,s,u,"high",p)}
const marks=scene.children.find(m=>m.isInstancedMesh);
assert.equal(marks.count,480);s.x=500;fx(.1,s,u,"medium",p);assert.equal(marks.count,0);
const assets=JSON.parse(readFileSync("sw.js","utf8").split("CORE_ASSETS = ")[1].split(";")[0]);
assert(assets.every(existsSync));assert(assets.includes("./machinery/Powertrain.js")&&assets.includes("./world/ShiftScene.js"));
console.log("PASS detalle 2K, límite de huellas y caché",assets.length);
