import assert from "node:assert/strict";
import * as THREE from "./vendor/three/build/three.module.min.js";
import {WORLD_CONFIG} from "./config/worldConfig.js";
import {TerrainGenerator} from "./world/TerrainGenerator.js";
import {UndergroundMineGenerator} from "./world/UndergroundMineGenerator.js";
import {GeologicalModel} from "./world/GeologicalModel.js";
import {buildMineVisuals} from "./world/MineVisuals.js";
import {MaterialSystem} from "./production/MaterialSystem.js";
import {LoadingAndDumpingSystem} from "./production/LoadingAndDumpingSystem.js";
import {MassBalanceAndProduction} from "./production/MassBalanceAndProduction.js";
const t=new TerrainGenerator(),ug=new UndergroundMineGenerator().generate();
const road=t.getPitRoadPoints();
let maxGrade=0,maxError=0;
for(let i=1;i<road.length;i++){let a=road[i-1],b=road[i];maxGrade=Math.max(maxGrade,Math.abs(b.y-a.y)/Math.hypot(b.x-a.x,b.z-a.z));maxError=Math.max(maxError,Math.abs(t.sampleHeight(b.x,b.z)-b.y));}
assert(maxGrade<.15);assert(maxError<.1);console.log("PASS rampa rajo: "+road.length+" puntos, pendiente máx "+(maxGrade*100).toFixed(2)+"%, error de cota "+maxError.toFixed(3)+" m");
const spiral=ug.segments.find(s=>s.id==="rampa_helicoidal");
for(const id of ["N-50","N-100","N-150","N-200"]){
 let seg=ug.segments.find(s=>s.id==="enlace_"+id),p=seg.pts[0],err=Infinity;
 for(let i=1;i<spiral.pts.length;i++){const a=spiral.pts[i-1],b=spiral.pts[i];if(p.y<=a.y&&p.y>=b.y){const k=(p.y-a.y)/(b.y-a.y);err=Math.min(err,Math.hypot(p.x-a.x-(b.x-a.x)*k,p.z-a.z-(b.z-a.z)*k));}}
 assert(err<1e-6);
 const last=seg.pts.at(-1), first=ug.segments.find(s=>s.id==="gal_ppal_"+id).pts[0];assert.deepEqual(last,first);
}
console.log("PASS 4 conexiones geométricas rampa→galerías; "+ug.totalLinearKm+" km de desarrollo, "+ug.segments.length+" tramos");
assert.equal(ug.segments.filter(s=>s.id.startsWith("estocada_refugio_")).length,4);
assert.equal(ug.segments.filter(s=>s.id.startsWith("estocada_")).length,24);
console.log("PASS 24 conexiones de estocadas y refugios");
const scene=new THREE.Scene(),geo=new GeologicalModel();
const start=performance.now(),v=buildMineVisuals(scene,t,ug,geo,WORLD_CONFIG);
let meshes=0,instances=0,tris=0;
scene.traverse(o=>{if(o.isMesh){meshes++;instances+=o.isInstancedMesh?o.count:0;const g=o.geometry;assert(g.attributes.position.count>0);assert(g.attributes.position.array.every(Number.isFinite));tris+=(g.index?g.index.count:g.attributes.position.count)/3;}});
assert(v.tunnelMeshes.length>=54);assert(instances>3000);assert(v.underground.lights.length>100);
console.log("PASS escena Three.js CPU: "+meshes+" mallas, "+instances+" instancias, "+Math.round(tris)+" triángulos base, "+Math.round(performance.now()-start)+" ms");
const mat=new MaterialSystem(ug.trainingSector);
const a=new LoadingAndDumpingSystem(mat),b=new LoadingAndDumpingSystem(mat,null,{maxCapacityTonnes:9});
const prod=new MassBalanceAndProduction(mat,a);prod.loadingSystems=new Map([["a",a],["b",b]]);
for(const l of [a,b]){const chunk=mat.extractFromPile("ACOPIO_ENTRENAMIENTO_N50",3);l._addChunkToBucket(chunk,"N-50");}
assert(prod.getMassBalance().isConserved);assert.equal(prod.getMassBalance().loadedInBucketTonnes,6);
console.log("PASS balance multiequipo: 6 t en dos baldes, error 0");
