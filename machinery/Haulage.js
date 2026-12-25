import * as T from "../vendor/three/build/three.module.min.js";
import {EquipmentPhysics} from "./EquipmentPhysics.js";
import {HydraulicAnimationController} from "./HydraulicAnimationController.js";
import {LoadingAndDumpingSystem} from "../production/LoadingAndDumpingSystem.js";

export function createTruck(ug,spawn,manager,loads,material,production){
  const w=ug?3.3:6.4,l=ug?10:13,r=ug?.85:1.42,capacity=ug?30:90;
  const id=ug?"camion_ug":"caex",name=ug?"Camión interior · 30 t":"CAEX · 90 t";
  const spec={id,name,truck:true,spawn,audited:{widthM:w,lengthM:l,heightM:ug?3.45:6.2,
    wheelbaseM:l*.54,wheelRadiusM:r,undergroundCompatible:ug},
    physics:{massKg:ug?28500:69000,maxPayloadKg:capacity*1000,maxSpeedFwdKmh:ug?26:44,
      maxSpeedRevKmh:12,accelMs2:1.8,brakeDecelMs2:4.5,rollingDragMs2:.85,
      steeringType:ug?"articulated":"front",maxSteerAngleRad:ug?.63:.54,
      fuelTankLiters:ug?380:1100,idleFuelLph:ug?6:15,fullLoadFuelLph:ug?49:140},
    nodes:{wheels:[],frontFrame:ug?"tractor":null},actuators:[
      {id:"boom",node:"tolva",axis:"x",minRad:0,maxRad:ug?.32:.88,speedRadS:.43,label:"Tolva"}]};
  const root=new T.Group(),front=new T.Group(),bed=new T.Group();
  root.name=name;front.name="tractor";bed.name="tolva";root.add(front,bed);
  const paint=color=>new T.MeshStandardMaterial({color,roughness:.67,metalness:.25});
  const yellow=paint(ug?0xe19922:0xe6ac29),dark=paint(0x24292d),glass=paint(0x294b57),metal=paint(0x737775);
  function box(parent,x,y,z,a,b,c,m){
    const mesh=new T.Mesh(new T.BoxGeometry(a,b,c),m);mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  }
  box(root,0,r*1.12,l*.21,w*.66,r*.77,l*.54,dark);
  box(front,0,r*1.35,-l*.24,w*.83,r*.98,l*.49,yellow);
  box(front,0,r*1.3,-l*.49,w*.94,r*.42,.3,dark);
  const cabY=ug?2.44:4.22,cabX=-w*.21;
  box(front,cabX,cabY,-l*.32,w*.44,r*1.53,l*.23,glass);
  box(front,cabX,cabY+r*.8,-l*.32,w*.49,.15,l*.26,yellow);
  for(const side of [-1,1]){
    for(const end of [-1,1]){
      box(front,cabX+side*w*.215,cabY,-l*.32+end*l*.115,.095,r*1.54,.095,yellow);
      const axle=end===1?root:front,hub=new T.Group();
      hub.name="wheel"+side+"_"+end;spec.nodes.wheels.push(hub.name);
      hub.position.set(side*w*.395,r,end*l*.27);axle.add(hub);
      for(const [radius,depth,mat] of [[r,w*.20,dark],[r*.58,w*.213,yellow],[r*.24,w*.224,metal]]){
        const wheel=new T.Mesh(new T.CylinderGeometry(radius,radius,depth,20),mat);
        wheel.rotation.z=Math.PI/2;hub.add(wheel);
      }
      for(let j=0;j<12;j++){
        const a=j*Math.PI/6;
        box(hub,0,Math.cos(a)*r*.98,Math.sin(a)*r*.98,w*.19,.07,.21,dark).rotation.x=a;
      }
    }
    box(front,side*w*.35,r*1.62,-l*.49,.38,.22,.18,new T.MeshBasicMaterial({color:0xffefbb}));
    box(root,side*w*.33,r*1.41,l*.482,.32,.17,.11,new T.MeshBasicMaterial({color:0xeb4125}));
  }
  bed.position.set(0,r*1.92,l*.46);
  box(bed,0,0,-l*.29,w,.22,l*.61,yellow);
  box(bed,0,r*.86,-l*.586,w,r*1.85,.2,yellow);
  for(const side of [-1,1]){
    box(bed,side*w*.47,r*.78,-l*.29,.18,r*1.6,l*.61,yellow);
    for(let j=0;j<6;j++)box(bed,side*w*.49,r*.7,-l*(.04+.096*j),.13,r*1.54,.13,metal);
  }
  const ore=box(bed,0,.16,-l*.29,w*.87,1,l*.54,paint(0x795339));ore.visible=false;
  const unit={spec,physics:new EquipmentPhysics(spec,manager.collision),hydraulics:new HydraulicAnimationController(spec),object3D:root,loadStatus:"procedural",ore};
  manager.units.set(id,unit);
  const load=new LoadingAndDumpingSystem(material,production,{maxCapacityTonnes:capacity,maxVolumeM3:capacity*.57,loadRateTps:ug?5:10,dumpRateTps:ug?8:18,loadReachM:8});
  load.getBucketTipWorld=u=>{
    const s=u.physics.state;
    return {x:s.x+Math.sin(s.yaw)*l*.34,y:s.y+1,z:s.z+Math.cos(s.yaw)*l*.34};
  };
  loads.set(id,load);return unit;
}
export function transferToTruck(unit,source,manager,loads,dt){
  if(!source||unit.spec.truck||!unit.physics.state.engineOn||source.bucket.tonnes<=.001)return false;
  const tip=source.getBucketTipWorld(unit);
  for(const [id,u] of manager.units){
    if(!u.spec.truck||!u.physics.state.parkingBrake||u.hydraulics.actuators.boom.value>.1)continue;
    const target=loads.get(id),p=target.getBucketTipWorld(u);
    if(Math.hypot(tip.x-p.x,tip.y-p.y,tip.z-p.z)>5)continue;
    const amount=Math.min(dt*6,target.config.maxCapacityTonnes-target.bucket.tonnes,
      (target.config.maxVolumeM3-target.bucket.volumeM3)*source.bucket.tonnes/Math.max(.001,source.bucket.volumeM3));
    if(amount>.001){
      const level=source.bucket.originLevelId,chunk=source._removeChunkFromBucket(amount);
      chunk.pileId=chunk.originPileId;target._addChunkToBucket(chunk,level);
      u.physics.setPayloadKg(target.bucket.tonnes*1000);unit.physics.setPayloadKg(source.bucket.tonnes*1000);
      source.bucket.statusMessage="Cargando "+u.spec.name+" · "+target.bucket.tonnes.toFixed(1)+" t";
    }else source.bucket.statusMessage="Tolva llena";
    return true;
  }
  return false;
}
