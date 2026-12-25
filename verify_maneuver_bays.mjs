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
assert.equal(ug.maneuverBays.length,24);
assert(ug.segments.filter(s=>s.type==="ramp"||s.type==="transport"||s.type==="crosscut").every(s=>s.width>=7.2&&s.height>=6));
assert(ug.segments.filter(s=>s.type==="turnout").every(s=>s.width===26&&s.lengthM>=35.99&&s.height>=6.4));
console.log("PASS: 24 estocadas de maniobra de 26×36 m; "+ug.totalLinearKm+" km desarrollados.");
let clearance=Infinity,turns=0;
for(const b of ug.maneuverBays){
  const rx=b.dz,rz=-b.dx;
  const unit=new EquipmentPhysics(spec,col),s=unit.state,startYaw=b.yaw;
  // Ingress 12 m from the mouth, continue to depth 16 m before turning.
  Object.assign(s,{x:b.mouth.x+b.dx*10-rx*4.5,y:b.y,z:b.mouth.z+b.dz*10-rz*4.5,yaw:startYaw,engineOn:true,parkingBrake:false,inUnderground:true,speedMs:1.5});
  let depth=()=>((s.x-b.mouth.x)*b.dx+(s.z-b.mouth.z)*b.dz);
  for(let k=0;k<300&&depth()<17;k++)unit.step(.025,{throttle:.15,steer:0});
  assert(depth()>=16.9,b.id+" no entra a estocada");
  s.steerAngleRad=spec.physics.maxSteerAngleRad;
  let hit=0,localMin=Infinity;
  for(let k=0;k<1000&&s.yaw-startYaw<Math.PI;k++){
    unit.step(.025,{throttle:.12,steer:1});
    if(s.collided)hit++;
    localMin=Math.min(localMin,unit.clearance.minWallDistM);
  }
  assert(s.yaw-startYaw>=Math.PI,b.id+" giro 180 incompleto");
  assert(hit===0,b.id+" giro con impactos "+hit);
  assert(localMin>0.1,b.id+" margen de envolvente insuficiente "+localMin);
  // Align and leave towards the entrance without teleporting the machine.
  for(let k=0;k<300&&depth()>5.8;k++)unit.step(.025,{throttle:.08,steer:0});
  assert(depth()<8,b.id+" no vuelve hacia boca");
  clearance=Math.min(clearance,localMin);turns++;
}
console.log("PASS: "+turns+" giros físicos de 180° sin colisiones; margen mínimo "+clearance.toFixed(2)+" m.");
const scene=new THREE.Scene(),visual=buildMineVisuals(scene,terrain,ug,new GeologicalModel(),WORLD_CONFIG);
scene.updateMatrixWorld(true);
let open=0;
for(const b of ug.maneuverBays){
  // Cross the opening from the parent gallery towards the visible heading,
  // at both center and offset typical of a wheel/chassis.
  for(const off of [0,-2.3,2.3]){
    const x=b.mouth.x+b.dz*off-b.dx*2,z=b.mouth.z-b.dx*off-b.dz*2;
    const origin=new THREE.Vector3(x,b.y+2.2,z),ray=new THREE.Raycaster(origin,new THREE.Vector3(b.dx,0,b.dz),.1,29);
    const nearby=visual.tunnelMeshes.filter(m=>m.geometry.boundingSphere.distanceToPoint(origin)<30);
    const hits=ray.intersectObjects(nearby,false);
    assert.equal(hits.length,0,b.id+" boca cerrada/obstáculo visible a "+hits[0]?.distance.toFixed(2)+" m, "+hits[0]?.object.name);
  }
  open++;
}
console.log("PASS: "+open+" bocas renderizadas abiertas, 72 rayos de accesibilidad sin pared interna.");
