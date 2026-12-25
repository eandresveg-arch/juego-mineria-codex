import * as T from "../vendor/three/build/three.module.min.js";
const steel=new T.MeshStandardMaterial({color:0x708086,metalness:.5,roughness:.62});
const cement=new T.MeshStandardMaterial({color:0x85827a,roughness:.97,side:T.DoubleSide,vertexColors:true});
const amber=new T.MeshBasicMaterial({color:0xffbf35}),dark=new T.MeshBasicMaterial({color:0x1d1913});
const box=new T.BoxGeometry(),round=new T.CylinderGeometry(1,1,1,10);
function piece(parent,geometry,material,x,y,z,w,h,d){
 const obj=new T.Mesh(geometry,material);
 obj.position.set(x,y,z);obj.scale.set(w,h,d);parent.add(obj);return obj;
}
// Shotcrete follows a polycentric arch with a rough, mottled finish.
function lining(){
 const pos=[],color=[],ix=[],cols=32;
 for(let i=0;i<=12;i++)for(let k=0;k<=cols;k++){
   const a=-.44+(Math.PI+.88)*k/cols,j=i*(cols+1)+k;
   const n=(Math.sin(k*327.4+i*127.1)*1701.8)%1;
   const radius=3.49+n*.053;
   pos.push(Math.cos(a)*radius,1.8+Math.sin(a)*radius,-i*.37);
   const v=.82+.13*n;color.push(v,v,v);
   if(i&&k)ix.push(j-1,j,j-cols-1,j-1,j-cols-1,j-cols-2);
 }
 const g=new T.BufferGeometry();
 g.setAttribute("position",new T.Float32BufferAttribute(pos,3));
 g.setAttribute("color",new T.Float32BufferAttribute(color,3));
 g.setIndex(ix);g.computeVertexNormals();return g;
}
const shell=lining();
function support(){
 const group=new T.Group(),plates=new T.InstancedMesh(box,steel,14),dummy=new T.Object3D();
 for(let i=0;i<14;i++){
   const a=i%7*Math.PI/6;
   dummy.position.set(Math.cos(a)*3.30,1.8+Math.sin(a)*3.30,-1-2*(i>6));
   dummy.rotation.z=a;dummy.scale.set(.14,.24,.24);dummy.updateMatrix();plates.setMatrixAt(i,dummy.matrix);
 }
 group.add(plates);
 const skin=new T.Mesh(shell,cement);group.add(skin);
 const lines=[];
 for(let i=0;i<21;i++){
   const a=Math.PI*i/20,x=Math.cos(a)*3.34,y=1.8+Math.sin(a)*3.34;
   lines.push(x,y,0,x,y,-4.4);
   if(i)for(let r=0;r<19;r++)lines.push(x,y,-r*.24,3.34*Math.cos(a-Math.PI/20),1.8+3.34*Math.sin(a-Math.PI/20),-r*.24);
 }
 const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(lines,3));
 const mesh=new T.LineSegments(g,new T.LineBasicMaterial({color:0x686865}));
 group.add(mesh);
 const duct=piece(group,round,amber,-2.17,3.72,-2.2,.29,4.45,.29);duct.rotation.x=Math.PI/2;
 return {group,skin,duct};
}
export function installWorkScene(scene,ops,manager){
 const work=ops.faces.map(f=>{
   const group=new T.Group();scene.add(group);group.position.set(f.x,f.y,f.z);
   const marks=new T.Group();group.add(marks);
   for(let i=0;i<17;i++){
     const a=-.34+i*(Math.PI+.68)/16;
     const groove=piece(marks,round,dark,Math.cos(a)*2.58,1.55+Math.sin(a)*2.58,.54,.086,.95,.086);
     groove.rotation.x=Math.PI/2;
   }
   const signs=[];
   for(let i=0;i<8;i++)for(const side of [-1,1])signs.push([side*3.83,1.4,5+i*10]);
   const tabs=new T.InstancedMesh(box,amber,signs.length),tmp=new T.Object3D();
   signs.forEach(([x,y,z],i)=>{tmp.position.set(x,y,z);tmp.scale.set(.15,.42,.08);tmp.updateMatrix();tabs.setMatrixAt(i,tmp.matrix)});group.add(tabs);
   const supports=Array.from({length:5},(_,i)=>{const a=support();a.group.position.z=1.65-i*4.4;group.add(a.group);return a});
   return {group,marks,supports};
 });
 const truck=manager.getUnit("camion_ug").object3D.clone(true);scene.add(truck);
 const cargo=piece(truck,box,new T.MeshStandardMaterial({color:0x6b5141}),0,2.64,1.8,2.5,.7,4);
 const dustGeo=new T.BufferGeometry(),positions=[];
 for(let i=0;i<480;i++)positions.push(Math.sin(i*97)*2.95,2.4+2.2*Math.sin(3.7*i),Math.sin(i*9.3)*8);
 dustGeo.setAttribute("position",new T.Float32BufferAttribute(positions,3));
 const dust=new T.Points(dustGeo,new T.PointsMaterial({color:0xffdaa0,size:.039,opacity:.2,transparent:true,depthWrite:false}));
 scene.add(dust);
 const cab=new T.Group(),rim=new T.Group();cab.add(rim);
 const rubber=new T.MeshStandardMaterial({color:0x161b1c});
 piece(cab,box,rubber,0,-.36,-.69,1.47,.23,.36);
 const wheel=new T.Mesh(new T.TorusGeometry(.16,.017,7,28),rubber);rim.add(wheel);
 rim.position.set(-.11,-.28,-.5);
 piece(rim,box,steel,0,0,0,.31,.026,.025);
 piece(rim,round,rubber,0,0,0,.046,.05,.046).rotation.x=Math.PI/2;
 const controls=[];
 for(const side of [-1,1]){
   piece(cab,box,rubber,side*.63,0,-.76,.054,1.13,.075).rotation.z=.1*side;
   const stick=new T.Group();cab.add(stick);stick.position.set(.31+side*.066,-.33,-.56);
   piece(stick,round,steel,0,.085,0,.012,.17,.012);piece(stick,round,rubber,0,.176,0,.025,.08,.025);controls.push(stick);
 }
 const rpm=piece(cab,box,amber,.06,-.262,-.5,.12,.015,.014);
 return function update(camera,player,unit,interior,quality){
   const f=ops.face,j=ops.job;
   for(const [i,o] of work.entries()){
     const k=ops.state[i],point=ops.faces[i];
     o.group.visible=player.inUnderground&&Math.abs(player.y-point.y)<12&&Math.hypot(player.x-point.x,player.z-point.z)<140;
     o.marks.visible=k.phase===1||k.phase===2;o.marks.position.z=-k.rounds*4.4;
     o.supports.forEach(({group,skin,duct},n)=>{
       group.visible=n<k.rounds||n===k.rounds&&k.phase>=7;
       skin.visible=n<k.rounds||k.phase>=8;duct.visible=n<k.rounds;
     });
   }
   truck.visible=j.active&&j.phase===5&&player.inUnderground&&Math.abs(f.y-player.y)<12;
   truck.position.set(f.x,f.y,f.z+j.position);cargo.visible=!!j.cargo;
   dust.visible=player.inUnderground&&quality!=="low"&&player.headlights;
   dust.position.set(player.x-Math.sin(player.yaw)*8,player.y,player.z-Math.cos(player.yaw)*8);
   dust.rotation.y=player.yaw;dust.position.y+=.24*Math.sin(ops.elapsed*.53);
   dust.material.opacity=j.phase===3?.41:.10;
   if(!cab.parent){camera.add(cab);scene.add(camera)}
   cab.visible=interior;rim.rotation.z=player.steerAngleRad*2.4;rpm.scale.x=Math.max(.009,(player.rpm||0)*.000095);
   const a=unit.hydraulics.actuators;controls[0].rotation.x=a.boom?.value||0;controls[1].rotation.z=a.bucket?.value||0;
 }
}

// Objects are tied to the current terrain, including the graded western road.
export function installFinds(scene,ops,manager,terrain){
 const old=manager.getUnit("pickup").object3D.clone(true);
 old.scale.setScalar(.87);old.rotation.y=-1.18;
 const patina=new T.MeshStandardMaterial({color:0x97502f,roughness:1});
 old.traverse(m=>{if(m.material?.color?.getHex()===0xe1ded1)m.material=patina});
 const reel=new T.Group(),lamp=new T.Group();
 for(const s of [-1,1])piece(reel,round,patina,0,.75,s*.47,.75,.085,.75).rotation.x=Math.PI/2;
 piece(reel,round,dark,0,.75,0,.56,.91,.56).rotation.x=Math.PI/2;
 piece(lamp,box,steel,0,.47,0,.77,.94,.54);
 piece(lamp,round,amber,0,1.12,0,.22,.34,.22);
 piece(lamp,round,steel,0,1.34,0,.28,.09,.28);
 const objects=[[old,-504,1513,"Camioneta de 1965"],[reel,-1605,914,"Carrete de la antigua faena"],[lamp,451,-547,"Lámpara del primer turno"]];
 // A fictional heritage shunter, revealed by the three survey clues.
 const loco=new T.Group();
 piece(loco,box,patina,0,.77,0,2.1,.56,5.2);
 piece(loco,box,patina,0,1.57,-.98,1.9,1.22,2.77);
 piece(loco,box,dark,0,1.65,1.47,2,1.43,1.8);
 piece(loco,box,steel,0,2.87,1.47,2.18,.17,2);
 for(const side of [-1,1]){
   piece(loco,box,patina,side*.91,2.46,.69,.11,.8,.11);
   piece(loco,box,patina,side*.91,2.46,2.25,.11,.8,.11);
   piece(loco,box,steel,side*.77,.11,0,.12,.18,13);
   for(const z of [-1.65,0,1.65])piece(loco,round,dark,side*.77,.51,z,.39,.24,.39).rotation.z=Math.PI/2;
 }
 for(let i=-6;i<=6;i++)piece(loco,box,dark,0,.04,i,2.42,.12,.2);
 piece(loco,round,amber,0,1.91,-2.42,.18,.17,.18).rotation.x=Math.PI/2;
 loco.position.set(429,terrain.sampleHeight(429,-527),-527);scene.add(loco);
 for(const [obj,x,z] of objects){obj.position.set(x,terrain.sampleHeight(x,z),z);scene.add(obj)}
 return (s,onFoot,notice)=>{
   const away=loco.position.distanceTo(s);
   loco.visible=!s.inUnderground&&away<160;
   if(onFoot&&loco.visible&&away<6&&ops.finds.length===3&&!ops.archive){
     ops.archive=true;notice("Archivo de Cabildo · La última locomotora · historia en Operaciones");
   }
   for(const [obj,x,z,name] of objects){
     const d=Math.hypot(x-s.x,z-s.z,obj.position.y-s.y);
     obj.visible=!s.inUnderground&&d<210;
     if(obj.visible&&onFoot&&d<5&&!ops.finds.includes(name)){
       ops.finds.push(name);notice(name+" · "+ops.finds.length+"/3");
     }
   }
 };
}
