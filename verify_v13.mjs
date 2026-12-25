import assert from "node:assert/strict";
import {WORLD_CONFIG as cfg} from "./config/worldConfig.js";
import {TerrainGenerator} from "./world/TerrainGenerator.js";
import {UndergroundMineGenerator} from "./world/UndergroundMineGenerator.js";
import {CollisionSystem} from "./world/CollisionSystem.js";
import {EquipmentPhysics} from "./machinery/EquipmentPhysics.js";
import {EQUIPMENT_CATALOG} from "./machinery/EquipmentRegistry.js";
import {grovePlan,reserve,scenicBlocks} from "./world/Valley.js";
import {surfaceRoutes} from "./world/MineVisuals.js";
const terrain=new TerrainGenerator(),roads=surfaceRoutes(terrain.getPitRoadPoints());
const plan=grovePlan(terrain,cfg.infrastructure,roads);
assert.deepEqual(plan,grovePlan(terrain,cfg.infrastructure,roads));
for(const p of plan){
  assert(terrain.pitCoordinates(p.x,p.z).nd>1.08);
  for(const [a,b] of roads){
    const dx=b.x-a.x,dz=b.z-a.z;
    const f=Math.min(1,Math.max(0,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)));
    assert(Math.hypot(p.x-a.x-dx*f,p.z-a.z-dz*f)>12);
  }
}
console.log("Vegetation by type", [0,1,2,3].map(i=>plan.filter(p=>p.type===i).length));
const col=new CollisionSystem(terrain,new UndergroundMineGenerator().generate(),null,[...cfg.infrastructure,...scenicBlocks]);
const spec=EQUIPMENT_CATALOG.find(x=>x.id==="scooptram_lhd");
function drive(x,z,yaw,n){
  const u=new EquipmentPhysics(spec,col);
  Object.assign(u.state,{x,y:-35,z,yaw,engineOn:true,gear:"F",parkingBrake:false,speedMs:0,inUnderground:false});
  for(let i=0;i<n;i++)u.step(.025,{throttle:1});
  return u.state;
}
const east=drive(-240,2050,-Math.PI/2,4000),west=drive(420,2050,Math.PI/2,3600);
assert(east.x>370&&west.x<0);
const stopped=drive(350,2050,0,800);
assert(stopped.z<2023&&stopped.z>reserve.z+reserve.d/2&&stopped.speedMs===0);
console.log("Road east/west, shoreline stop",east.x,west.x,stopped.z);
