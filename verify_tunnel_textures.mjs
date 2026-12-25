import assert from "node:assert/strict";
import * as THREE from "./vendor/three/build/three.module.min.js";
import { generateTunnelTextureFields,createTunnelMaterials,TUNNEL_MATERIAL_KINDS } from "./world/TunnelSurfaceMaterials.js";
import { TunnelMeshGenerator } from "./world/TunnelMeshGenerator.js";
import { buildTunnelRenderGeometry } from "./world/TunnelRenderGeometry.js";
import { GeologicalModel } from "./world/GeologicalModel.js";
import { UndergroundMineGenerator } from "./world/UndergroundMineGenerator.js";
import { TerrainGenerator } from "./world/TerrainGenerator.js";
import { WORLD_CONFIG } from "./config/worldConfig.js";
import { buildMineVisuals } from "./world/MineVisuals.js";

const maps=generateTunnelTextureFields(512);
const hashes=new Set();
for(const kind of TUNNEL_MATERIAL_KINDS){
  const m=maps[kind];assert.equal(m.albedo.length,512*512*4);assert.equal(m.normal.length,m.albedo.length);assert.equal(m.orm.length,m.albedo.length);
  const reds=m.albedo.filter((_,i)=>i%4===0),rough=m.orm.filter((_,i)=>i%4===1);
  assert(Math.max(...reds.subarray(0,65000))-Math.min(...reds.subarray(0,65000))>25,kind+" color plano");
  assert(new Set(rough).size>15,kind+" roughness plano");
  for(let i=0;i<m.normal.length;i+=4*21){const nx=m.normal[i]/127.5-1,ny=m.normal[i+1]/127.5-1,nz=m.normal[i+2]/127.5-1;assert(Math.abs(Math.hypot(nx,ny,nz)-1)<.02,kind+" normal no unitaria");}
  let boundary=0,interior=0;
  for(let i=0;i<512;i++){
    const x=i*4,y=i*512*4;
    boundary+=Math.abs(m.albedo[x]-m.albedo[(511*512*4)+x])+Math.abs(m.albedo[y]-m.albedo[y+511*4]);
    interior+=Math.abs(m.albedo[x]-m.albedo[x+512*4])+Math.abs(m.albedo[y]-m.albedo[y+4]);
  }
  assert(boundary<interior*2.5,kind+" discontinuidad de mosaico");
  hashes.add(m.albedo.filter((_,i)=>i%1001===0).join(","));
}
assert.equal(hashes.size,6);console.log("PASS 6 materiales PBR de 512²: albedo, normal, AO/rugosidad/metal; costuras periódicas y normales unitarias.");
const ug=new UndergroundMineGenerator().generate(),geo=new GeologicalModel(),gen=new TunnelMeshGenerator(geo),m=new THREE.MeshBasicMaterial({side:THREE.FrontSide});
let maxFloor=0,minCrown=99,minW=99,maxCrown=0,n=0;
for(const seg of ug.segments){
  if(seg.type==="raise")continue;
  const opt={radialSegs:32,stepLen:1.5,detailedProfile:true},data=gen.buildSegmentData(seg,opt),g=buildTunnelRenderGeometry(gen,seg,opt);
  minW=Math.min(minW,data.metrics.minWidthM);assert(data.metrics.minWidthM>=4.2&&data.metrics.minHeightM>=4.3,seg.id);
  const [a,b]=seg.pts.slice(1).map((b,i)=>[seg.pts[i],b]).sort((a,b)=>Math.hypot(b[0].x-b[1].x,b[0].z-b[1].z)-Math.hypot(a[0].x-a[1].x,a[0].z-a[1].z))[0];
  const y=(a.y+b.y)/2,p=new THREE.Vector3((a.x+b.x)/2,y+2.2,(a.z+b.z)/2),mesh=new THREE.Mesh(g,m);
  const f=new THREE.Raycaster(p,new THREE.Vector3(0,-1,0),0,10).intersectObject(mesh)[0],r=new THREE.Raycaster(p,new THREE.Vector3(0,1,0),0,10).intersectObject(mesh)[0];
  assert(f&&r,seg.id+" orientación incorrecta");
  assert(Math.abs(f.point.y-y)<.08&&f.face.normal.y>.9,seg.id+" piso");assert(r.point.y-y>=4.3&&r.point.y-y<seg.height*1.32&&r.face.normal.y<-.8,seg.id+" corona");
  maxFloor=Math.max(maxFloor,Math.abs(f.point.y-y));minCrown=Math.min(minCrown,r.point.y-y);maxCrown=Math.max(maxCrown,r.point.y-y);n++;g.dispose();
}
console.log("PASS "+n+" galerías detalladas: ancho mín "+minW.toFixed(2)+" m, corona "+minCrown.toFixed(2)+"–"+maxCrown.toFixed(2)+" m, error piso "+maxFloor.toFixed(3)+" m.");
const scene=new THREE.Scene(),v=buildMineVisuals(scene,new TerrainGenerator(),ug,geo,WORLD_CONFIG),names=new Set();
let floorTriangles=0,wallTriangles=0;
for(const mesh of v.tunnelMeshes){
  const g=mesh.geometry;let count=0;
  for(const gr of g.groups){count+=gr.count;assert(gr.materialIndex>=0&&gr.materialIndex<mesh.material.length);names.add(mesh.material[gr.materialIndex].name);if(gr.materialIndex===1)floorTriangles+=gr.count/3;else wallTriangles+=gr.count/3;}
  assert.equal(count,g.index.count);assert(g.boundingSphere.radius<95);
}
assert(names.has("Tunnel_floor")&&names.has("Tunnel_shotcrete")&&names.has("Tunnel_mesh")&&names.has("Tunnel_ore")&&names.has("Tunnel_rock"));
assert(floorTriangles>1000&&wallTriangles>1000);
const camera=new THREE.PerspectiveCamera();camera.position.set(1295,-47.5,-1060);v.update({inUnderground:true,x:1295,z:-1060},camera);
assert(v.tunnelMeshes.some(x=>x.visible)&&v.tunnelMeshes.some(x=>!x.visible));
console.log("PASS "+v.tunnelMeshes.length+" bloques de render: "+floorTriangles+" triángulos piso, "+wallTriangles+" paredes/corona, materiales distintos y culling por distancia; "+v.underground.details.length+" lotes de detalle.");
