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
const terrain=new TerrainGenerator(),ug=new UndergroundMineGenerator().generate(),col=new CollisionSystem(terrain,ug,null,WORLD_CONFIG.infrastructure);
const spec=EQUIPMENT_CATALOG.find(s=>s.id==="scooptram_lhd");
const [a,b]=ug.segments[0].pts,L=Math.hypot(b.x-a.x,b.z-a.z),dx=(b.x-a.x)/L,dz=(b.z-a.z)/L
const heading=Math.atan2(-dx,-dz);
function spawn(t,off,yaw=heading){
 const u=new EquipmentPhysics(spec,col);
 Object.assign(u.state,{x:a.x+dx*t+dz*off,z:a.z+dz*t-dx*off,y:t>0?t*b.y/L:0,yaw,inUnderground:t>0,engineOn:true,parkingBrake:false,gear:"F",speedMs:0});
 return u;
}
const along=s=>col.portalPosition(s.x,s.z).along;
for(const dir of [-1,1])for(const off of [-2.2,0,2.2])for(const rev of [true,false]){
 const u=spawn(dir===1?-35:90,off,heading+((dir<0)!==rev?Math.PI:0)),s=u.state;
 for(let i=0;i<1200;i++){
   const y=s.y;
   u.step(.025,{throttle:rev?-1:1});
   assert(Math.abs(y-s.y)<.02,"salto de cota "+(s.y-y));
 }
 console.log(dir,off,rev,along(s),s.speedMs);
 assert(dir===1?along(s)>80&&s.inUnderground:along(s)<-20&&!s.inUnderground);
}
for(const fps of [30,60,110]){
 for(const off of [-2.45,2.45]){
  const u=spawn(100,off),s=u.state;s.speedMs=3;
  for(let i=0;i<fps*3;i++)u.step(1/fps,{throttle:1,steer:i<fps?Math.sign(off):0});
  console.log("wall",fps,off,along(s),s.speedMs,u.clearance.minWallDistM,s.steerAngleRad);
  assert(s.speedMs>2&&along(s)>109&&u.clearance.minWallDistM>=0);
 }
}
const path=[...ug.segments[2].pts.slice().reverse(),...ug.segments[1].pts.slice(0,12).reverse(),...ug.segments[0].pts.slice(0,-1).reverse(),{x:450,z:-530}];
const points=[];
for(let i=1;i<path.length;i++){
 let a=path[i-1],b=path[i],n=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z));
 for(let k=0;k<n;k++)points.push({x:a.x+(b.x-a.x)*k/n,z:a.z+(b.z-a.z)*k/n});
}
const unit=spawn(100,0,Math.atan2(points[0].x-points[1].x,points[0].z-points[1].z)),s=unit.state;
Object.assign(s,path[0]);unit.selectRange(2);let i=0,dy=0;
const dist=k=>Math.hypot(points[k].x-s.x,points[k].z-s.z);
for(let k=0;k<22000&&i<points.length-8;k++){
 while(i<points.length-8&&dist(i+1)<dist(i))i++;
 const p=points[i+7],err=Math.atan2(s.x-p.x,s.z-p.z)-s.yaw,old=s.y;
 unit.step(.025,{throttle:1,steer:Math.sin(err)*1.85});
 dy=Math.max(dy,Math.abs(old-s.y));
}
assert(i>=points.length-8&&!s.inUnderground&&s.speedMs>2&&dy<.02);
console.log("PASS N-50 → espiral → N0 → superficie",s.distanceTraveledM,dy);
for(const reverse of [false,true]){
 for(const gear of [0,1,2,3,4]){
  const u=new EquipmentPhysics(spec,null),s=u.state;
  Object.assign(s,{engineOn:true,parkingBrake:false,gear:reverse?"R":"F"});
  u.selectRange(gear);
  const seen=new Set();
  for(let i=0;i<500;i++){u.step(.025,{throttle:1,useGearSelector:true});seen.add(s.range)}
  if(!gear)assert.deepEqual([...seen],[1,2,3,4]);
  const top=(reverse?-18:24)*[1,.25,.46,.71,1][gear];
  assert(Math.abs(s.speedMs*3.6-top)<.001);
  if(gear===4){
    u.selectRange(1);const v=s.speedMs;u.step(.025,{throttle:1,useGearSelector:true});
    assert(Math.abs(s.speedMs-v)<.1);
  }
 }
}
import {DualSense} from "./ui/DualSense.js";
const pad=new DualSense(),p={id:"DualSense",mapping:"standard",axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
pad.read([p],true,true);p.buttons[11].pressed=true;
for(const [id,name] of [[15,"rangeUp"],[14,"rangeDown"],[12,"rangeAuto"]]){
 p.buttons[id].pressed=true;assert.deepEqual(pad.read([p],true,true).events,[name]);
 assert.deepEqual(pad.read([p],true,true).events,[]);p.buttons[id].pressed=false;pad.read([p],true,true);
}
console.log("PASS 4F/4R, automático, rebaje progresivo y mando");
import {terrainPatch} from "./world/MineVisuals.js";
const ground=[250,500].map(x=>new THREE.Mesh(terrainPatch(terrain,x,-750,250,50),new THREE.MeshBasicMaterial({side:THREE.DoubleSide})));
for(const offset of [-2,0,2])for(const h of [.25,1.5,3]){
 const origin=new THREE.Vector3(a.x-dx*10+dz*offset,h-10*b.y/L,a.z-dz*10-dx*offset);
 const ray=new THREE.Raycaster(origin,new THREE.Vector3(dx,b.y/L,dz).normalize(),0,95);
 assert.equal(ray.intersectObjects(ground,false).length,0);
}
console.log("PASS 9 rayos libres bajo la superficie del portal");
