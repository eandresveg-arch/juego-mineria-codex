import assert from "node:assert/strict";
import {approach,surfaceRoutes} from "./world/MineVisuals.js";
import {TerrainGenerator} from "./world/TerrainGenerator.js";
import {weatherMachine} from "./world/Graphics.js";
import * as T from "./vendor/three/build/three.module.min.js";
const terrain=new TerrainGenerator();
const routes=surfaceRoutes(terrain.getPitRoadPoints());
const points=approach(...routes.find(([p])=>p.x===480&&p.z===-560));
for(let i=0;i<3;i++){
  const a=points[Math.max(0,i-1)],b=points[i+1],d=Math.hypot(b.x-a.x,b.z-a.z);
  for(let s=-9;s<=9;s++){
    const x=points[i].x+s*(b.z-a.z)/d,z=points[i].z-s*(b.x-a.x)/d;
    assert(x-z<=1040.001);
    assert(Math.abs(terrain.sampleHeight(x,z))<.25);
  }
}
const obj=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({name:"Tire_Rubber"}));
const g=obj.geometry;weatherMachine(obj);assert.equal(g,obj.geometry);assert.equal(obj.material.roughness,.89);
console.log("Portal N0, 57 samples across road. GLB material hook preserves geometry.");
