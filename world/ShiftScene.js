import * as T from "../vendor/three/build/three.module.min.js";

// Ring buffer. A teleport never leaves a line joining two destinations.
export function shiftScene(scene,manager,terrain,ug){
 const plane=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
 const stain=new T.MeshBasicMaterial({color:0x271d13,transparent:true,opacity:.39,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
 const tracks=new T.InstancedMesh(plane,stain,480);
 tracks.count=0;tracks.frustumCulled=false;
 const contact=new T.Mesh(plane,stain.clone());
 contact.material.opacity=.72;
 contact.material.onBeforeCompile=s=>{
   s.vertexShader="varying vec2 footprint;\n"+s.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n footprint=uv*2.-1.;");
   s.fragmentShader="varying vec2 footprint;\n"+s.fragmentShader.replace("#include <opaque_fragment>","diffuseColor.a*=1.-smoothstep(.24,1.,length(footprint));\n#include <opaque_fragment>");
 };
 const temp=new T.Object3D();
 const bits=new Float32Array(128*3),g=new T.BufferGeometry();
 g.setAttribute("position",new T.BufferAttribute(bits,3));
 const dust=new T.Points(g,new T.PointsMaterial({size:.145,color:0xc7ae89,opacity:.18,transparent:true,depthWrite:false}));
 dust.material.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace("#include <opaque_fragment>","diffuseColor.a*=1.-smoothstep(.08,.5,length(gl_PointCoord-.5));\n#include <opaque_fragment>");};
 dust.frustumCulled=false;scene.add(contact,dust,tracks);
 let cursor=0,last=null,time=0;
 // Patrol on the level road between the workshop and the fuel station.
 const pickup=manager.getUnit("pickup").object3D.clone(true);
 scene.add(pickup);
 const signal=new T.Mesh(new T.SphereGeometry(.18,10,8),new T.MeshBasicMaterial({color:0xffaf25}));
 pickup.add(signal);signal.position.y=2.55;
 const bays=ug.maneuverBays;
 const lamps=bays.map(b=>{
   const obj=new T.Mesh(signal.geometry,new T.MeshBasicMaterial());
   obj.position.set(b.mouth.x,b.y+4.15,b.mouth.z);scene.add(obj);return obj;
 });
 let distance=0;
 return function update(dt,s,unit,quality,plant,walking=false){
   time+=dt;
   const inside=s.inUnderground,v=Math.abs(s.speedMs||0),a=unit.spec.audited;
   const sn=Math.sin(s.yaw),cs=Math.cos(s.yaw);
   const level=inside?s.levelId:"SUP";
   const wet=plant.weather===2&&!inside;
   const low=quality==="low";
   contact.visible=!walking;contact.scale.set(a.widthM*.94,1,a.lengthM*.87);
   contact.position.set(s.x,s.y+.045,s.z);contact.rotation.set(s.pitch||0,s.yaw,0,"YXZ");
   if(!last||last.level!==level||Math.hypot(s.x-last.x,s.z-last.z)>14){
     cursor=tracks.count=0;last={x:s.x,z:s.z,level};
   }
   tracks.visible=!low;
   if(!low&&!walking&&v>.15&&Math.hypot(s.x-last.x,s.z-last.z)>.42){
     temp.rotation.set(s.pitch||0,s.yaw,0,"YXZ");
     temp.scale.set(a.widthM*.146,1,.34);
     for(const side of [-1,1]){
       const offset=side*a.widthM*.38,x=s.x+cs*offset,z=s.z-sn*offset;
       temp.position.set(x,(inside?s.y:terrain.sampleHeight(x,z))+.054,z);
       temp.updateMatrix();tracks.setMatrixAt(cursor,temp.matrix);
       cursor=(cursor+1)%480;tracks.count=Math.min(480,tracks.count+1);
     }
     tracks.instanceMatrix.needsUpdate=true;last={x:s.x,z:s.z,level};
   }
   dust.visible=!walking&&!wet&&!low&&v>1;
   if(dust.visible){
     dust.position.set(s.x,s.y,s.z);dust.rotation.y=s.yaw;
     dust.material.opacity=Math.min(.23,v*.025+(s.slip||0)*.3);
     for(let i=0;i<128;i++){
       const t=(time*.91+i*.618)%1;
       bits[i*3]=((i%2?1:-1)*.36*a.widthM)+Math.sin(i*21)*t*.71;
       bits[i*3+1]=.12+t*(.55+.43*Math.sin(i*12));
       bits[i*3+2]=Math.sign(s.speedMs)*(a.lengthM*.35+t*4);
     }
     g.attributes.position.needsUpdate=true;
   }
   for(let i=0;i<bays.length;i++){
     const lamp=lamps[i];lamp.visible=inside&&lamp.position.distanceTo(s)<95;
     if(!lamp.visible)continue;
     const b=bays[i],occupied=Array.from(manager.units.values()).some(u=>{
       const q=u.physics.state;return Math.abs(q.y-b.y)<4&&Math.hypot(q.x-b.x,q.z-b.z)<15;
     });
     lamp.material.color.setHex(occupied?0xff4422:0x36f6ab);
   }
   const patrol=plant.patrol??0;
   const x=-448+Math.min(patrol,784-patrol),z=1510+Math.sin(patrol*Math.PI/392)*5;
   const stopped=Array.from(manager.units.values()).some(u=>{
     const q=u.physics.state;return !q.inUnderground&&Math.hypot(q.x-x,q.z-z)<14;
   })||(!inside&&Math.hypot(s.x-x,s.z-z)<14);
   if(!stopped)plant.patrol=(patrol+dt*5)%784;
   pickup.position.set(x,terrain.sampleHeight(x,z),z);pickup.rotation.y=patrol<392?-Math.PI/2:Math.PI/2;
   pickup.visible=!inside&&Math.hypot(s.x-x,s.z-z)<380;
   signal.visible=(time*2)%1<.5;
   distance=pickup.visible?Math.hypot(s.x-x,s.z-z):Infinity;
   return distance<38?(stopped?"Radio · Patrulla detenida, tiene preferencia":"Radio · Patrulla en vía de servicio"):"";
 };
}
