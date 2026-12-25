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
  // Hydrocyclone cluster and thickener with a driven rake.
  const y0=terrain.sampleHeight(1510,947);
  for(let i=0;i<6;i++){
    const x=1500+i*4;
    cylinder(root,x,y0+7,947,1.6,6,yellow,.32);
    cylinder(root,x,y0+11,947,1.6,2,metal);
  }
  box(root,1510,y0+3,947,26,1,5,metal);
  const ty=terrain.sampleHeight(1630,976);
  cylinder(root,1630,ty+3,976,21,6,metal);
  cylinder(root,1630,ty+6.1,976,20,.25,slurry);
  const rake=box(root,1630,ty+6.6,976,39,.55,1,yellow);
  const stock=new T.Mesh(new T.ConeGeometry(1,1,24),slurry);root.add(stock);
  const dump=new T.Mesh(new T.ConeGeometry(1,1,24),rubber);root.add(dump);
  const dummy=new T.Object3D();let phase=0,tick=0;
  return (dt,p,waste=0)=>{
    function heap(m,x,z,t){
      const r=Math.min(38,Math.cbrt(Math.max(0,t)*.84));
      m.visible=r>.1;m.scale.set(r,r*.68,r);m.position.set(x,terrain.sampleHeight(x,z)+r*.34,z);
    }
    heap(stock,604,570,p.rom.t);heap(dump,-1662,910,waste);
    if(p.cellFlow>.01)rake.rotation.y+=dt*.12;
    const active=p.running&&(p.rom.t+p.crushed.t+p.ground.t>.00001);
    if(active)phase+=dt;
    if(p.millFlow>.01)for(const d of rotors)d.rotation.x+=dt*.65;
    for(const {inst,ax,az,bx,bz,len} of belts){
      inst.visible=active&&p.crusherFlow>.01;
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
