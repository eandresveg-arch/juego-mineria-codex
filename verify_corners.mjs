import assert from "node:assert/strict";
import * as T from "./vendor/three/build/three.module.min.js";
import {UndergroundMineGenerator} from "./world/UndergroundMineGenerator.js";
import {GeologicalModel} from "./world/GeologicalModel.js";
import {continuousMine} from "./world/ContinuousMine.js";
const ug=new UndergroundMineGenerator().generate(),mat=new T.MeshBasicMaterial({side:T.DoubleSide});
const meshes=continuousMine(ug,new GeologicalModel(),{floor:mat,mesh:mat,ore:mat,rock:mat,shotcrete:mat});
const pointMap=new Map(),edges=new Map(),portal=ug.segments[0].pts[0];
let n=0,faces=0,degenerate=0;
for(const m of meshes){
 const g=m.geometry,p=g.attributes.position,ids=[];
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  const k=x+','+y+','+z;
  if(!pointMap.has(k))pointMap.set(k,++n*(Math.hypot(x-portal.x,z-portal.z)<7?-1:1));
  ids.push(pointMap.get(k));
 }
 const ix=g.index.array;
 for(let i=0;i<ix.length;i+=3){
   faces++;
   for(let j=0;j<3;j++){
     let a=ids[ix[i+j]],b=ids[ix[i+(j+1)%3]];
     if(a===b)degenerate++;
     if(a<0&&b<0)continue;
     const k=Math.min(a,b)*2000000+Math.max(a,b);
     edges.set(k,(edges.get(k)||0)+1);
   }
 }
}
let holes=0,extra=0;for(const val of edges.values()){if(val===1)holes++;if(val>2)extra++}
console.log({faces,points:n,holes,extra,degenerate});
let distantHits=0,rays=0,misses=0,blocked=0;
for(const s of ug.segments.filter(s=>['turnout','production','training','transport','alcove','crosscut','training_ramp'].includes(s.type))){
 for(const [i,a] of s.pts.entries()){
  const origin=new T.Vector3(a.x,a.y+2.2,a.z);
  if(i===0||i===s.pts.length-1){const b=s.pts[i===0?1:i-1];origin.addScaledVector(new T.Vector3(b.x-a.x,b.y-a.y,b.z-a.z).normalize(),1.5);}
  const near=meshes.filter(m=>m.geometry.boundingSphere.distanceToPoint(origin)<60);
  for(let j=0;j<24;j++){
    const theta=j*Math.PI/12;
    const ray=new T.Raycaster(origin,new T.Vector3(Math.sin(theta),.32,Math.cos(theta)).normalize(),0,60);
    rays++;if(!ray.intersectObjects(near,false).length){
      // A sightline across a stope can exceed the 60 m local mesh query.
      ray.far=90;if(ray.intersectObjects(meshes,false).length)distantHits++;else misses++;
    }
  }
 }
}
console.log({rays,misses,distantHits});assert.equal(holes,0);assert.equal(extra,0);assert.equal(misses,0);assert.equal(degenerate,0);
import {buildMineVisuals} from "./world/MineVisuals.js";
import {TerrainGenerator} from "./world/TerrainGenerator.js";
import {WORLD_CONFIG} from "./config/worldConfig.js";
const vm=buildMineVisuals(new T.Scene(),new TerrainGenerator(),ug,new GeologicalModel(),WORLD_CONFIG,true);
const active=vm.tunnelMeshes;
let maximum=0;
const targets=[ug.trainingSector.parkingPos,...ug.maneuverBays,ug.trainingSector.parkingPos];
for(const p of targets){
  vm.underground.ensure(p);
  maximum=Math.max(maximum,active.length);
  const origin=new T.Vector3(p.x,p.y+2.2,p.z);
  const close=active.filter(m=>m.geometry.boundingSphere.distanceToPoint(origin)<12);
  for(const sign of [-1,1]){
    const hit=new T.Raycaster(origin,new T.Vector3(0,sign,0),.01,12).intersectObjects(close,false)[0];
    assert(hit&&hit.distance>1.6,"Falta piso o corona "+p.id);
  }
}
const seg=ug.segments.find(s=>s.id==="exp_N-100"),head=seg.pts.at(-1),prev=seg.pts.at(-2);
const dir=new T.Vector3(head.x-prev.x,0,head.z-prev.z).normalize();
const origin=new T.Vector3(head.x,head.y+1.8,head.z).addScaledVector(dir,-3);
vm.underground.ensure(origin);
function depth(){return new T.Raycaster(origin,dir,.01,15).intersectObjects(active,false)[0]?.distance}
const before=depth(),cut={x:head.x,y:head.y+1.8,z:head.z,radius:4.2};
vm.underground.rebuild([cut],[cut]);const after=depth();
vm.underground.rebuild([],[cut]);const restored=depth();
console.log({maximum,before,after,restored});
assert(after>before+3&&Math.abs(before-restored)<.001);
