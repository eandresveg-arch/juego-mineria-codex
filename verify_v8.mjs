import assert from "node:assert/strict";
import * as THREE from "./vendor/three/build/three.module.min.js";
import { WORLD_CONFIG } from "./config/worldConfig.js";
import { TerrainGenerator } from "./world/TerrainGenerator.js";
import { UndergroundMineGenerator } from "./world/UndergroundMineGenerator.js";
import { GeologicalModel } from "./world/GeologicalModel.js";
import { CollisionSystem } from "./world/CollisionSystem.js";
import { buildMineVisuals } from "./world/MineVisuals.js";
import { EquipmentPhysics } from "./machinery/EquipmentPhysics.js";
import { EQUIPMENT_CATALOG } from "./machinery/EquipmentRegistry.js";
const terrain=new TerrainGenerator(),ug=new UndergroundMineGenerator().generate(),col=new CollisionSystem(terrain,ug);
const spec=EQUIPMENT_CATALOG.find(s=>s.id==="scooptram_lhd");
import {Plant} from './production/Plant.js';
import {MassBalanceAndProduction} from './production/MassBalanceAndProduction.js';
import {BlockModel} from './world/BlockModel.js';
import {ExcavationSystem} from './world/ExcavationSystem.js';
import {overbreak} from './world/ContinuousMine.js';
const u=new EquipmentPhysics(spec,col),s=u.state;
Object.assign(s,{x:467,z:-546,y:terrain.sampleHeight(467,-546),yaw:-.77,inUnderground:false,engineOn:true,parkingBrake:false,gear:'F',speedMs:0});
for(let i=0;i<1200;i++)u.step(.025,{throttle:.6});
assert(s.inUnderground&&s.y< -6.5);
assert(Math.abs(s.y-col.findNearestUndergroundEnvelope(s.x,s.y+1.4,s.z).floorY)<.02);
console.log('PASS descenso Portal N0',s.y);
let w={x:467,z:-546,y:1.75};
for(const dir of [1,-1]){
  for(let i=0;i<350;i++)w=col.resolvePlayerStep(w,{x:w.x+.1*dir,y:w.y,z:w.z-.101*dir},w.zoneKind==="tunnel");
  assert.equal(w.zoneKind,dir===1?"tunnel":"surface");
}
console.log("PASS entrada y salida a pie");
let max=0;
for(const [x,z,X,Z] of [[-480,1505,-640,1505],[-640,1505,-1620,910],[-1620,910,-1620,860]]){
 let prev=terrain.sampleHeight(x,z);
 for(let i=1;i<=5000;i++){
   let h=terrain.sampleHeight(x+(X-x)*i/5000,z+(Z-z)*i/5000);
   max=Math.max(max,Math.abs(h-prev)*5000/Math.hypot(X-x,Z-z));prev=h;
 }
}
assert(max<.05);console.log('PASS pendiente eje taller–botadero',max);
const prod=new MassBalanceAndProduction(null,null);
prod.stats.accumulatedHauledTonnes=14;
prod.step(3600,{physics:u});prod.step(.02,{physics:{state:{distanceTraveledM:0}}});
assert.equal(prod.stats.tonnesPerHour,14);
const copy=new MassBalanceAndProduction(null,null);copy.importState(prod.exportState());
assert.equal(copy.stats.fleetSeconds,3600.02);
console.log('PASS cambio de equipo y restauración de t/h');
const e=new ExcavationSystem(new BlockModel()),cut=x=>e.excavateVolume(x,-100,1200,4.2,'N-100');
const first=cut(100),next=cut(104.4);assert(next&&next.tonnage<first.tonnage&&next.tonnage>0);assert(!cut(104.4));
console.log('PASS dos avances y rechazo de duplicado',first.volumeM3,next.volumeM3);
const samples=Array.from({length:300},(_,i)=>overbreak(1100+.5*i,-46,-1060));
assert(Math.max(...samples)-Math.min(...samples)>.45);assert(Math.min(...samples)>=0);
console.log('PASS variación de relieve',Math.min(...samples),Math.max(...samples));
for(const mode of [0,1,2]){
 const plant=new Plant({mode,mill:false}),zones=[{expectedType:'mineral',oreTonnes:10,oreCu:.1}];
 for(let i=0;i<100;i++)plant.step(.4,zones);
 assert.equal(plant.concentrate.t,0);plant.mill=true;
 for(let i=0;i<100;i++)plant.step(.4,zones);
 assert(Math.abs(plant.concentrate.cu-[.092,.088,.082][mode])<.00001);
 assert(Math.abs(plant.error("t"))<.00001&&Math.abs(plant.error("cu"))<.00001);
}
console.log('PASS detención de molienda, tres regímenes, conservación de Cu y masa');
import {galleryGuide} from './ui/MiniMap.js';
const guide=galleryGuide(ug);
for(const target of [...ug.refuges,ug.segments[0].pts[0]]){
 const route=guide(ug.trainingSector.parkingPos,target);
 console.log("Ruta",target.id||"N0",route.length);
 assert(route.length>2);
}
import {MaterialSystem} from './production/MaterialSystem.js';
import {LoadingAndDumpingSystem} from './production/LoadingAndDumpingSystem.js';
import {EquipmentManager} from './machinery/EquipmentManager.js';
for(const hz of [30,60,90,120]){
 const m=new MaterialSystem(ug.trainingSector),l=new LoadingAndDumpingSystem(m),pr=new MassBalanceAndProduction(m,l);
 l.production=pr;
 const unit=new EquipmentManager(col).selectEquipment("scooptram_lhd");
 const at=q=>Object.assign(unit.physics.state,{engineOn:true,x:q.x,y:q.y,z:q.z+5.4,yaw:0,speedMs:0});
 const run=(k,n)=>{for(let i=0;i<n;i++)l.update(unit,1/hz,{[k]:true})};
 at(ug.trainingSector.muckPilePos);run("loadActive",hz*4);
 assert(Math.abs(l.bucket.tonnes-14)<1e-8);
 at(ug.trainingSector.dumpPointPos);run("dumpActive",hz/3);l.update(unit,1/hz,{});
 assert.equal(pr.stats.cycleCount,0);
 l.importState(JSON.parse(JSON.stringify(l.exportState())));
 run("dumpActive",hz*3);assert.equal(pr.stats.cycleCount,1);
 assert.equal(pr.stats.accumulatedHauledTonnes,14);
 const zone=m.dumpZones.get("DESCARGA_ENTRENAMIENTO_N50");
 assert(Math.abs(zone.totalTonnes-14)<1e-8&&Math.abs(zone.cuTonnes-14*.0118)<1e-8);
 console.log('PASS carga, corte, restauración, un ciclo y 14 t a',hz,'Hz');
}
const {centerX:x,centerZ:z}=terrain.pit;
const old=terrain.sampleHeight(x,z);terrain.benchCuts=[{x,z,radius:4.2}];
assert(terrain.sampleHeight(x,z)<old-1.7);terrain.benchCuts=[];
assert.equal(terrain.sampleHeight(x,z),old);
console.log("PASS cota dinámica del banco y restauración");
