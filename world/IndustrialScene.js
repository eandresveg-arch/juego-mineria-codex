import * as T from "../vendor/three/build/three.module.min.js";
export function installIndustrialScene(visuals,terrain,ug){
  const root=visuals.surface,metal=new T.MeshStandardMaterial({color:0x53666a,metalness:.6,roughness:.49}),
    yellow=new T.MeshStandardMaterial({color:0xd59024}),rubber=new T.MeshStandardMaterial({color:0x302e2b}),
    slurry=new T.MeshStandardMaterial({color:0x8a654b,roughness:.35}),rotors=[],belts=[];
  const box=(g,x,y,z,w,h,d,m)=>{
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),m);mesh.position.set(x,y,z);g.add(mesh);return mesh;
  };
  const cylinder=(g,x,y,z,r,h,m,r2=r)=>{
    const mesh=new T.Mesh(new T.CylinderGeometry(r,r2,h,24),m);mesh.position.set(x,y,z);g.add(mesh);return mesh;
  };
  // Mill bank and flotation cells on the south apron of the concentrator.
  for(let i=0;i<3;i++){
    const x=1440+i*31,z=908,y=terrain.sampleHeight(x,z);
    const drum=new T.Group();root.add(drum);drum.position.set(x,y+10,z);rotors.push(drum);
    cylinder(drum,0,0,0,7,19,metal).rotation.z=Math.PI/2;
    for(const a of [-8,8])cylinder(drum,a,0,0,7.4,1,yellow).rotation.z=Math.PI/2;
    for(let j=0;j<8;j++){const a=j*Math.PI/4;box(drum,0,7*Math.cos(a),7*Math.sin(a),16,.5,.5,rubber);}
    for(const side of [-1,1])box(root,x+side*10,y+5,z,2,10,9,metal);
  }
  for(let i=0;i<6;i++){
    const x=1550+i*22,z=910,y=terrain.sampleHeight(x,z);
    cylinder(root,x,y+5,z,9.3,10,metal,7);
    cylinder(root,x,y+10,z,8.85,.35,slurry);
    box(root,x,y+11,z,20,1,2,yellow);
    cylinder(root,x,y+13,z,1.4,4,metal);
  }
  for(const [ax,az,bx,bz] of [[140,410,620,520],[620,520,1540,790]]){
    const len=Math.hypot(bx-ax,bz-az);
    const inst=new T.InstancedMesh(new T.DodecahedronGeometry(1.35,0),slurry,Math.ceil(len/9));
    inst.frustumCulled=false;root.add(inst);belts.push({inst,ax,az,bx,bz,len});
  }
  const vent=ug.segments.find(s=>s.type==="raise").pts[0],top=terrain.sampleHeight(vent.x,vent.z);
  cylinder(root,vent.x,top+4,vent.z,3,8,metal);
  cylinder(root,vent.x,top+8,vent.z,3.4,.5,yellow);
  const shaft=cylinder(visuals.underground.root,vent.x,(top-200)/2,vent.z,2.5,top+200,metal.clone());
  shaft.material.side=T.DoubleSide;
  const dummy=new T.Object3D();let phase=0,tick=0;
  return (dt,p)=>{
    const active=p.running&&(p.rom.t+p.crushed.t+p.ground.t>.00001);
    if(active)phase+=dt;
    for(const d of rotors)d.rotation.x=phase*.65;
    for(const {inst,ax,az,bx,bz,len} of belts){
      inst.visible=active;
      if(!active||!root.visible||tick%4)continue;
      for(let i=0;i<inst.count;i++){
        const f=(i/inst.count+phase*6/len)%1,x=ax+(bx-ax)*f,z=az+(bz-az)*f;
        dummy.position.set(x,terrain.sampleHeight(x,z)+13.5,z);dummy.updateMatrix();inst.setMatrixAt(i,dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate=true;
    }
    tick++;
  };
}
