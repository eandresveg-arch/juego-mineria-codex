import * as T from "../vendor/three/build/three.module.min.js";
import {EquipmentPhysics} from "./EquipmentPhysics.js";
import {HydraulicAnimationController} from "./HydraulicAnimationController.js";

const catalog=[
  ["jumbo","Jumbo · dos brazos",0xeeb521,2.7,10.6,24500],
  ["shotcrete","Robot de shotcrete",0xe76827,2.55,10.6,19100],
  ["scaler","Scaler · acuñador",0xe4a624,2.65,10.6,22400],
  ["bolter","Apernador",0x46a0b0,2.6,10.6,20500],
  ["pickup","Camioneta 4×4",0xe1ded1,2.02,5.4,2800]
];
const paint=c=>new T.MeshStandardMaterial({color:c,roughness:.64,metalness:.27});
const steel=paint(0x9aa6a6),black=paint(0x20262a),rubber=paint(0x141718),glass=paint(0x234050);
const lamp=new T.MeshBasicMaterial({color:0xffedbd}),red=new T.MeshBasicMaterial({color:0xf83816});
const cube=new T.BoxGeometry(),tube=new T.CylinderGeometry(1,1,1,16);
function part(group,g,m,x,y,z,w,h,l){
 const a=new T.Mesh(g,m);a.position.set(x,y,z);a.scale.set(w,h,l);group.add(a);return a;
}
const box=(g,m,...p)=>part(g,cube,m,...p);
function pivot(root,name,x,y,z){
 const o=new T.Group();o.name=name;o.position.set(x,y,z);root.add(o);return o;
}
function model(spec,color){
 const car=spec.id==="pickup",w=spec.audited.widthM,r=spec.audited.wheelRadiusM;
 const root=new T.Group(),body=paint(color),c=car?.56:.95;
 const cabZ=car?-.46:-.36,cabY=car?1.52:2.14;
 box(root,black,0,c,0,w*.79,.4,car?5:6.5);
 box(root,body,0,c+.33,0,w*.97,.58,car?5.2:6.4);
 box(root,glass,0,cabY,cabZ,w*.78,car?.75:1.31,car?2.13:1.82);
 box(root,body,0,cabY+(car?.42:.7),cabZ,w*.88,.14,car?2.3:2.05);
 box(root,black,0,cabY+(car?.57:.84),cabZ,1.25,.09,.23);
 for(const side of [-1,1]){
   box(root,red,.46*side,cabY+(car?.65:.94),cabZ,.32,.12,.19);
   for(const end of [-1,1]){
    box(root,body,w*.39*side,cabY,cabZ+end*(car?1.03:.88),.09,car?.84:1.41,.1);
    const hub=pivot(root,"rueda"+side+end,w*.402*side,r,end*(car?1.67:2.11));
    spec.nodes.wheels.push(hub.name);
    for(const [rad,len,mat] of [[r,.196,rubber],[r*.60,.203,body],[r*.29,.211,steel]])
      part(hub,tube,mat,0,0,0,rad,w*len,rad).rotation.z=Math.PI/2;
   }
   box(root,lamp,.34*w*side,c+.46,car?-2.62:-3.23,.31,.18,.09);
   box(root,red,.34*w*side,c+.45,car?2.62:3.23,.24,.14,.08);
   box(root,steel,side*w*.49,c-.06,0,.11,.13,1.8);
 }
 if(car){
   box(root,black,0,1.2,1.72,1.72,.08,1.56);
   for(const side of [-1,1])box(root,body,side*.91,1.38,1.72,.11,.4,1.61);
   box(root,body,0,1.38,2.50,1.85,.4,.13);
   box(root,black,0,.89,-2.62,.8,.3,.06);
   box(root,steel,.85,2.04,2.25,.025,2.2,.025);
   box(root,red,.69,3.06,2.25,.34,.2,.02);
   return root;
 }
 box(root,body,0,1.78,1.93,2.14,.74,2.34);
 for(let i=0;i<9;i++)box(root,black,0,1.49+.073*i,3.11,1.71,.036,.05);
 for(const side of [-1,1])box(root,steel,side*1.01,2.27,1.92,.055,.055,2.1);
 const twin=spec.id==="jumbo";
 for(const side of twin?[-1,1]:[0]){
   const head=side===1?"bucket":"boom";
   const yaw=pivot(root,"giro"+side,.83*side,1.42,-2.49);
   const arm=pivot(yaw,head,0,0,0);
   box(arm,body,0,0,-1.9,.34,.36,3.81);
   box(arm,steel,0,.05,-4.76,.21,.19,2.16);
   box(arm,black,.19,.15,-2.6,.05,.07,5.33);
   box(arm,black,0,-.26,-1.21,.19,.16,2.28);
   box(arm,steel,0,-.25,-2.94,.1,.11,1.46);
   if(spec.id==="shotcrete"){
     part(arm,tube,black,0,.22,-2.89,.11,5.88,.11).rotation.x=Math.PI/2;
     part(arm,tube,body,0,.19,-6.09,.19,.61,.19).rotation.x=Math.PI/2;
   }else if(spec.id==="scaler"){
     box(arm,black,0,.12,-6,.41,.46,1.1);
     box(arm,steel,0,.14,-6.93,.14,.14,.93);
   }else{
     box(arm,body,0,.28,-5.75,.42,.16,3.84);
     box(arm,steel,0,.47,-6.3,.09,.09,2.88);
     box(arm,black,0,.47,-4.64,.32,.32,.74);
     if(!twin)for(let i=0;i<5;i++)box(arm,steel,.23+i*.09,.29,-5,.054,.054,3);
   }
 }
 return root;
}
export function addServiceFleet(manager,scene,faces,terrain){
 const units=[];
 for(const [i,[id,name,color,w,l,massKg]] of catalog.entries()){
   const car=id==="pickup",f=faces[i%4],spawn=car?{x:-550,z:1505,y:terrain.sampleHeight(-550,1505),yaw:Math.PI/2}:{x:f.x,y:f.y,z:f.z+12,yaw:0};
   const spec={id,name,service:true,spawn,nodes:{wheels:[]},audited:{widthM:w,lengthM:car?l:13.6,heightM:car?3.15:3.22,
     rearChassisLengthM:car?2.7:3.26,frontChassisLengthM:car?2.7:10.34,wheelRadiusM:car?.42:.69,wheelbaseM:car?3.34:4.22,undergroundCompatible:true},
     physics:{massKg,maxSpeedFwdKmh:car?55:19,maxSpeedRevKmh:car?17:9,accelMs2:car?3:1.5,brakeDecelMs2:4.8,rollingDragMs2:.86,
       steeringType:"front",maxSteerAngleRad:.54,fuelTankLiters:car?92:320,idleFuelLph:car?1:5,fullLoadFuelLph:car?19:41},
     actuators:car?[]:["boom","bucket"].map((key,k)=>({id:key,node:k&&id!=="jumbo"?"giro0":key,axis:k&&id!=="jumbo"?"y":"x",minRad:k&&id!=="jumbo"?-.28:-.1,maxRad:k&&id!=="jumbo"?.28:.39,speedRadS:.29}))};
   const unit={spec,physics:new EquipmentPhysics(spec,manager.collision),hydraulics:new HydraulicAnimationController(spec)};
   Object.assign(unit.physics.state,{inUnderground:!car,levelId:car?"Superficie":f.levelId,laborId:car?"Taller":"Desarrollo"});
   manager.units.set(id,unit);manager.attachObject3D(id,model(spec,color),"procedural");scene.add(unit.object3D);units.push(unit);
 }
 return units;
}
