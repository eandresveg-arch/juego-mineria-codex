import * as T from "../vendor/three/build/three.module.min.js";

export const reserve={id:"humedal",x:350,z:1940,w:174,d:150};
export const scenicBlocks=[reserve,...[-26,-22,-14,70,78,82].map(x=>({x,z:2004,w:2.1,d:5.4})),
  ...[-9,16,41].map(x=>({x,z:2008,w:11,d:7}))];
const tau=Math.PI*2;
function random(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}
function distance(x,z,a,b){
  const dx=b.x-a.x,dz=b.z-a.z;
  const f=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(x-a.x-dx*f,z-a.z-dz*f);
}
const within=(x,z,b,pad)=>Math.abs(b.x-x)<(b.w/2||b.r)+pad&&Math.abs(b.z-z)<(b.d/2||b.r)+pad;
export function grovePlan(terrain,sites,roads){
  const rand=random(43213),plants=[];
  const exclusion=[...sites,reserve,{x:350,z:2031,w:32,d:30},{x:282,z:2030,w:33,d:30},
    {x:20,z:2013,w:146,d:47},{x:-450,z:1537,w:269,d:19},{x:640,z:666,w:234,d:15},{x:1550,z:942,w:320,d:160},{x:480,z:-560,w:72,d:74},
    {x:565,z:597,w:90,d:78},{x:-275,z:1510,w:480,d:42},{x:20,z:2009,w:95,d:61}];
  function add(x,z,h,type){
    if(Math.max(Math.abs(x),Math.abs(z))>2490||terrain.pitCoordinates(x,z).nd<1.084)return;
    if(exclusion.some(b=>within(x,z,b,9))||roads.some(([a,b])=>distance(x,z,a,b)<15))return;
    const y=terrain.sampleHeight(x,z);
    if(y>265||Math.abs(y-terrain.sampleHeight(x+3,z+3))>2)return;
    plants.push({x,y,z,h,type,tone:rand()});
  }
  // Eucalyptus belts on the valley floor, patches of sclerophyll woodland above.
  for(let i=0;i<1050;i++){
    const x=rand()*5000-2500,z=rand()*5000-2500;
    const lush=z>0||Math.abs(x+1280+220*Math.sin(z*.0014))<220;
    const n=lush?27:10;
    for(let j=0;j<n;j++){
      const a=rand()*tau,r=rand()*100,kind=rand()<.25?2:rand()<.34?1:0;
      add(x+r*Math.cos(a),z+r*Math.sin(a),kind===2?1+rand()*2:(lush?6:3)+rand()*8,kind);
    }
  }
  for(const [a,b] of roads){
    const dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz);
    for(const side of [-1,1])for(let d=6;d<l;d+=6+rand()*9){
      const off=side*(18+rand()*11),x=a.x+(dx*d+dz*off)/l,z=a.z+(dz*d-dx*off)/l;
      add(x,z,5+rand()*10,rand()<.45?0:1);
      for(let j=0;j<4;j++)add(x+rand()*16-8,z+rand()*16-8,.7+rand()*1.8,2);
    }
  }
  for(const x of [-76,-64,-45,-27,0,32,59,76,106,132,243,453,490]){
    for(const z of [1987,2024]){
      plants.push({x,z,y:-35,h:8+rand()*6,type:rand()<.5?0:1,tone:rand()});
    }
  }
  // Open sight lines toward the middle, shelter belts at the edges.
  for(const [x,z] of [[332,2033],[368,2033],[330,2019],[372,2019],[310,2003],[389,1998],[305,2010],[395,2010],[260,2027],[304,2027]]){
    plants.push({x,z,y:-35,h:10+rand()*4,type:0,tone:rand()});
  }
  for(let j=0;j<110;j++){
    const a=rand()*tau,x=350+79*Math.cos(a),z=1940+68*Math.sin(a);
    if(z<1970||x>401||x<298)plants.push({x,z,y:-35,h:6+rand()*9,type:j%3===0?0:1,tone:rand()});
  }
  for(let j=0;j<2200;j++){
    const x=rand()*756-270,z=rand()*155+1880;
    if(Math.abs(x-20)<120&&z<2026||within(x,z,reserve,0)||Math.abs(x-350)<14)continue;
    plants.push({x,z,y:-35,h:.24+rand()*.48,type:3,tone:rand()});
  }
  return plants.filter(p=>roads.every(([a,b])=>distance(p.x,p.z,a,b)>14));
}

// Paint branched crowns and individual grass blades into a mipmapped cutout atlas.
function foliage(){
  const n=256,W=n*4,a=new Uint8Array(W*n*4),rand=random(41);
  for(let k=0;k<4;k++){
    function dab(x,y,r,c){
      const left=Math.max(0,Math.floor(x-r)),right=Math.min(n-1,Math.ceil(x+r));
      for(let j=Math.max(0,Math.floor(y-r));j<=Math.min(n-1,y+r);j++)for(let i=left;i<=right;i++){
        if((i-x)**2+(j-y)**2>r*r)continue;
        const p=(j*W+k*n+i)*4;
        a[p]=c[0];a[p+1]=c[1];a[p+2]=c[2];a[p+3]=255;
      }
    }
    function line(x,y,X,Y,r,c){
      const l=Math.ceil(Math.hypot(X-x,Y-y)*1.35);
      for(let i=0;i<=l;i++)dab(x+(X-x)*i/l,y+(Y-y)*i/l,r*(1-.45*i/l),c);
    }
    if(k===3){
      for(let j=0;j<270;j++){
        const x=35+rand()*186,h=26+rand()*187,w=rand()*68-34;
        const c=rand()*75+96;
        line(x,0,x+w*.35,h*.7,1.6,[c*.56,c*.6,c*.26]);
        line(x+w*.35,h*.7,x+w,h,1.15,[c,c*.96,c*.52]);
      }
      continue;
    }
    const wood=[78,65,52],base=k===2?12:84;
    line(128,0,126,base+57,k===1?5:7,wood);
    for(let j=0;j<26;j++){
      const t=j/26,ang=j*2.4,spread=(1-t*.62)*(k===1?70:94);
      const x=128+Math.cos(ang)*spread*(.55+rand()*.45),y=base+25+t*(191-base)+rand()*18;
      line(128,base*.57+t*68,x,y,2.7,wood);
      for(let b=0;b<13;b++){
        const u=x+rand()*40-20,v=y+rand()*35-16;
        line(x,y,u,v,1,wood);
        const value=47+y*.26+rand()*64;
        for(let i=0;i<38;i++){
          const dx=rand()*28-14,dy=rand()*26-13,l=value+dy*1.8+rand()*21;
          dab(u+dx,v+dy,.8+rand()*2.35,[l*(k===1?.62:.79),l,l*(k===1?.58:.39)]);
        }
      }
    }
  }
  const map=new T.DataTexture(a,W,n);map.colorSpace=T.SRGBColorSpace;map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true;map.needsUpdate=true;
  return map;
}
function vegetation(parent,terrain,plants,time){
  const groups=new Map(),rand=random(916);
  const material=new T.MeshLambertMaterial({map:foliage(),side:T.DoubleSide,alphaTest:.36,vertexColors:true});
  material.onBeforeCompile=s=>{
    s.uniforms.windClock=time;
    s.vertexShader="uniform float windClock;\n"+s.vertexShader.replace("#include <begin_vertex>",`
      #include <begin_vertex>
      transformed.x+=.014*position.y*sin(windClock*1.6+instanceMatrix[3].x*.49+position.y);
    `);
  };
  function plant(p){
    const id=Math.floor(p.x/500)+":"+Math.floor(p.z/500)+":"+(p.type===3);
    if(!groups.has(id))groups.set(id,[]);
    groups.get(id).push(p);
  }
  for(const p of plants){
    plant(p);
    if(p.h>3)for(let j=0;j<3;j++){
      const x=p.x+rand()*5-2.5,z=p.z+rand()*5-2.5;
      plant({x,z,y:terrain.sampleHeight(x,z),type:3,h:.45+rand()*.54,tone:rand()});
    }
  }
  const geo=new T.PlaneGeometry(1,1).translate(0,.5,0);
  geo.setAttribute("color",new T.Float32BufferAttribute([1,1,1,1,1,1,.52,.48,.41,.52,.48,.41],3));
  // Each crossed pair shares an atlas tile; transform data stays on the GPU.
  const dummy=new T.Object3D(),batches=[];
  material.onBeforeCompile=windShader(material.onBeforeCompile);
  for(const rows of groups.values()){
    const g=geo.clone(),type=new Float32Array(rows.length*2);
    const o=new T.InstancedMesh(g,material,rows.length*2);
    rows.forEach((p,i)=>{
      dummy.position.set(p.x,p.y-Math.min(.85,p.h*.087),p.z);
      dummy.scale.set(p.h*[.95,.48,1.5,1.8][p.type],p.h,1);
      for(let j=0;j<2;j++){
        dummy.rotation.y=p.tone*tau+j*Math.PI/2;dummy.updateMatrix();
        o.setMatrixAt(i*2+j,dummy.matrix);type[i*2+j]=p.type;
        o.setColorAt(i*2+j,new T.Color(.76+p.tone*.49,.83+p.tone*.22,.65+p.tone*.43));
      }
    });
    g.setAttribute("species",new T.InstancedBufferAttribute(type,1));
    o.computeBoundingSphere();o.receiveShadow=true;parent.add(o);batches.push([o,rows[0].type===3]);
  }
  // Additional nearby stems, branching crowns and feathered contact shadows.
  const trunk=new T.InstancedMesh(new T.CylinderGeometry(.53,1,1,7),new T.MeshStandardMaterial({color:0x584432}),1800);
  const canopyG=geo.clone();
  canopyG.setAttribute("species",new T.InstancedBufferAttribute(new Float32Array(3600).fill(2),1));
  const canopy=new T.InstancedMesh(canopyG,material,3600);
  const shadeMat=new T.MeshBasicMaterial({color:0x202112,transparent:true,depthWrite:false,opacity:.46});
  shadeMat.onBeforeCompile=s=>{
    s.vertexShader="varying vec2 radial;\n"+s.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n radial=uv*2.-1.;");
    s.fragmentShader="varying vec2 radial;\n"+s.fragmentShader.replace("#include <opaque_fragment>","diffuseColor.a*=1.-smoothstep(.12,1.,length(radial));\n#include <opaque_fragment>");
  };
  const shade=new T.InstancedMesh(new T.PlaneGeometry().rotateX(-Math.PI/2),shadeMat,2200);
  for(const obj of [trunk,canopy,shade]){obj.frustumCulled=false;obj.count=0;parent.add(obj);}
  trunk.castShadow=true;
  let last=new T.Vector3(1e5,0,1e5),quality;
  function near(at,q){
    last.copy(at);quality=q;
    trunk.count=canopy.count=shade.count=0;
    const max=q==="low"?50:q==="medium"?82:124;
    for(const p of plants){
      if(p.type===3||(at.x-p.x)**2+(at.z-p.z)**2>max*max)continue;
      const {x,y,z,h,tone}=p;
      const width=h*(p.type===1?.48:.85);
      if(shade.count<2200){
        dummy.position.set(x,y+.05,z);dummy.rotation.set(0,tone,0);dummy.scale.set(width*1.45,1,width*1.3);
        dummy.updateMatrix();shade.setMatrixAt(shade.count++,dummy.matrix);
      }
      if(h<3||trunk.count>=1800||canopy.count>=3594)continue;
      dummy.position.set(x,y+h*.22,z);dummy.rotation.set(0,tone,0);dummy.scale.set(h*.021,h*.58,h*.021);
      dummy.updateMatrix();trunk.setMatrixAt(trunk.count++,dummy.matrix);
      for(let j=0;j<6;j++){
        const a=j*2.4+tone*6;
        dummy.position.set(x+width*.19*Math.cos(a),y+h*(.24+j*.05),z+width*.19*Math.sin(a));
        dummy.rotation.set(.12,a+.8,-.13);dummy.scale.set(width*.54,h*.42,1);dummy.updateMatrix();
        canopy.setMatrixAt(canopy.count++,dummy.matrix);
      }
    }
    for(const o of [trunk,canopy,shade])o.instanceMatrix.needsUpdate=true;
  }
  return (at,q)=>{
    if(at.distanceToSquared(last)>100||quality!==q)near(at,q);
    const range={low:490,medium:830,high:1320,ultra:1830}[q];
    for(const [o,grass] of batches){
      const d=o.boundingSphere.distanceToPoint(at);
      o.visible=grass?q!=="low"&&d<115:d<range;
    }
  };
}
function windShader(base){
  return s=>{
    base(s);
    // Soften the harsh seam between the two sides of each leaf cluster.
    s.fragmentShader=s.fragmentShader.replace("#include <normal_fragment_begin>",`
      #include <normal_fragment_begin>
      normal=normalize(normal*.28+mat3(viewMatrix)*vec3(.08,1.,.06));
    `);
    s.vertexShader="attribute float species;\n"+s.vertexShader.replace("#include <uv_vertex>","#include <uv_vertex>\n vMapUv.x=(species+.008+.984*vMapUv.x)*.25;");
  };
}

// Shared boxes, poles and handrails. Break up the wide yards with region-specific props.
function furnishings(root,terrain,roads,sign){
  const boxes=[],posts=[],dummy=new T.Object3D(),steel=0x495963,wood=0x9b7145,gold=0xf09c24;
  const box=(x,y,z,w,h,d,color,tilt=0)=>boxes.push({x,y,z,w,h,d,color,tilt});
  function pole(x,z,h,r,color){
    posts.push({x,y:terrain.sampleHeight(x,z)+h/2,z,w:r,h,d:r,color});
  }
  for(let i=0;i<10;i++){
    const x=-182+i*60+(i===9?16:0);
    pole(x,2035,7,.13,steel);
    box(x,-28,2035,.23,.18,3,steel);
    box(x,-28.16,2036.2,.72,.2,1.1,0xffedb7);
  }
  // Pedestrian plaza, pedestrian crossing, parking and viewing apron.
  box(20,-35,2000,100,.15,54,0xb2a991);
  box(350,-35,2028,24,.14,25,0xb7a986);
  for(const z of [2041.5,2058.5])box(105,-34.858,z,750,.026,.18,0xd6cdad);
  for(let i=0;i<70;i++)box(-257+i*10,-34.851,2050,4,.018,.14,gold);
  for(let i=0;i<14;i++)box(20,-34.84,2042.2+i*1.2,5,.014,.62,0xdcd8c6);
  // Two timber pergolas frame the lookout without covering the water.
  for(const x of [342,358]){
    for(const d of [-2.3,2.3])for(const z of [2019,2025])pole(x+d,z,3.3,.135,wood);
    for(const d of [-2.3,2.3])box(x+d,-31.7,2022,.22,.24,7.2,wood);
    for(let j=0;j<13;j++)box(x,-31.51,2018.6+j*.56,5.8,.14,.26,wood);
    for(const z of [2021,2024]){
      box(x,-34.49,z,3,.18,.6,wood);
      for(const d of [-1,1])box(x+d,-34.73,z,.18,.54,.32,steel);
    }
  }
  for(const x of [-28,68])for(let i=0;i<6;i++)box(x+i*4,-34.893,2004,.14,.025,7.5,0xe2ca95);
  for(const x of [335,365])for(let j=0;j<3;j++){
    box(x,-34.46,2020+j*6,.62,.12,3.4,wood);
    for(const s of [-1,1])box(x,-34.77,2020+j*6+s,.35,.46,.16,steel);
  }
  for(const cx of [-9,16,41]){
    for(const sx of [-5,5])for(const sz of [-3,3])pole(cx+sx,2008+sz,3.8,.12,steel);
    for(const side of [-1,1])box(cx,-30.92,2008+side*2,12,.24,4.3,0x296368,-side*.21);
    for(const dx of [-3,0,3]){
      box(cx+dx,-34.2,2008,1,.15,4.1,wood);
      for(const s of [-1,1]){
        box(cx+dx+s*.85,-34.54,2008,.45,.13,4.2,wood);
        for(const z of [2006.6,2009.4])box(cx+dx+s*.55,-34.7,z,.15,.59,.13,steel);
      }
    }
  }
  // Rows of windows on the inhabited buildings, sun shades and entrances.
  for(const [x,z,w,h] of [[20,1965,220,12],[-480,1907.5,190,16]]){
    for(let i=0;i<Math.floor(w/5);i++){
      const xx=x-w/2+i*5+2.5;
      box(xx,-35+h*.81,z+.18,3.9,2.1,.35,0x7396aa);
      box(xx,-35+h*.81,z+.41,.14,2.14,.12,steel);
      box(xx,-35+h*.81+1.22,z+.54,4.25,.18,1.14,0xcbd0bb);
    }
  }
  for(const x of [-58,98]){
    pole(x,2013,10,.09,steel);
    for(let j=0;j<14;j++)for(const s of [0,1])box(x+.15+j*.25,-25.65-s*.88,2013+.22*Math.sin(j*.52),.28,.88,.1,s?0xc72726:j<5?0x1c4783:0xffffff);
  }
  for(const x of [-552,-517,-380,-347,552,591,666,716]){
    const z=x<0?1534:665,y=terrain.sampleHeight(x,z);
    for(let i=0;i<3;i++){
      const xx=x+i*7,color=[0xb85a35,0x326078,0x929477][i];
      box(xx,y+1.4,z,6.1,2.8,2.55,color);
      for(let j=-8;j<=8;j++)box(xx+j*.35,y+1.4,z-1.3,.13,2.73,.11,color);
      for(const s of [-1,1])box(xx+s*2.98,y+1.4,z-1.31,.14,2.85,.13,steel);
    }
  }
  // Timber fence on the protected area with a sight line to the water.
  for(const side of [-1,1])for(let i=0;i<=29;i++){
    const x=263+i*6,z=1940+side*75;
    pole(x,z,1.08,.11,wood);
    if(i<29)for(const h of [.46,.91])box(x+3,-35+h,z,6,.12,.11,wood);
  }
  for(const side of [-1,1])for(let i=0;i<25;i++){
    const x=350+side*87,z=1865+i*6;
    pole(x,z,1.08,.11,wood);
    for(const h of [.46,.91])box(x,-35+h,z+3,.11,.12,6,wood);
  }
  for(const [x,z,label] of [[325,2016,"HUMEDAL · NO INGRESAR"],[20,2020,"CASINO  ·  ACCESO"],[-144,2034,"MIRADOR  →"],[420,-517,"ACCESO  ·  N0"]]){
    const y=terrain.sampleHeight(x,z);
    for(const d of [-1.8,1.8])pole(x+d,z,3.25,.08,steel);
    sign(root,label,x,y+2.74,z,0,5.3,"#245240");
  }
  for(const [a,b] of roads){
    const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
    for(let d=37;d<len-36;d+=44){
      for(const side of [-1,1]){
        const x=a.x+(dx*d+side*dz*11.8)/len,z=a.z+(dz*d-side*dx*11.8)/len;
        if(roads.some(([u,v])=>u!==a&&distance(x,z,u,v)<12)||terrain.pitCoordinates(x,z).nd<1.06)continue;
        pole(x,z,1.28,.094,0xdedcca);
        box(x,terrain.sampleHeight(x,z)+1.08,z,.2,.19,.2,gold);
      }
    }
  }
  // Supply line between the workshops and the electrical substation.
  const cables=[];
  for(let j=0;j<=16;j++){
    const x=-520+j*60;
    pole(x,1580,14,.21,wood);
    box(x,-21.7,1580,.32,.28,6.5,steel);
    for(const dz of [-2.8,0,2.8]){
      box(x,-21.25,1580+dz,.17,.67,.17,0x849b93);
      if(j===16)continue;
      for(let s=0;s<10;s++)for(const f of [s/10,(s+1)/10])cables.push(x+60*f,-21-5.4*f*(1-f),1580+dz);
    }
  }
  const wire=new T.BufferGeometry();wire.setAttribute("position",new T.Float32BufferAttribute(cables,3));
  root.add(new T.LineSegments(wire,new T.LineBasicMaterial({color:0x2f3434,transparent:true,opacity:.69})));
  for(const [rows,geometry] of [[boxes,new T.BoxGeometry()],[posts,new T.CylinderGeometry(1,1,1,7)]]){
    const mesh=new T.InstancedMesh(geometry,new T.MeshStandardMaterial(),rows.length);
    rows.forEach(({x,y,z,w,h,d,color,tilt},i)=>{
      dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.x=tilt||0;dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,new T.Color(color));
    });
    mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);
  }
}

function marsh(root,plants,time){
  const shore=new T.CircleGeometry(1,128),p=shore.attributes.position,rand=random(534);
  for(let i=1;i<p.count;i++){
    const t=(i-1)*tau/128,k=.93+.047*Math.cos(t*5)+.024*Math.sin(11*t);
    const x=72*Math.cos(t)*k,z=56*Math.sin(t)*k;
    p.setXYZ(i,x,z,0);
    for(let j=0;j<9;j++){
      const f=1+rand()*.11;
      plants.push({x:350+x*f+rand(),y:-35,z:1940-z*f+rand(),h:1+rand()*1.4,type:3,tone:rand()});
    }
  }
  shore.rotateX(-Math.PI/2);shore.computeBoundingSphere();
  const mat=new T.ShaderMaterial({uniforms:{clock:time,daylight:{value:1}},
    vertexShader:`varying vec3 pt;void main(){pt=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(pt,1.);}`,
    fragmentShader:`varying vec3 pt;uniform float clock,daylight;
    void main(){
      vec3 v=normalize(cameraPosition-pt);
      float wave=.5*sin(pt.x*2.2+pt.z*5.+clock)+.26*sin(pt.x*4.-pt.z*8.+clock*1.6)+.2*sin(pt.z*16.+clock);
      float facing=pow(1.-clamp(v.y+.08*wave,0.,1.),4.);
      vec3 c=mix(vec3(.017,.12,.11),vec3(.27,.47,.61),facing);
      gl_FragColor=vec4((c+.055*wave+.32*smoothstep(.78,.95,wave))*daylight,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
  const pond=new T.Mesh(shore,mat);pond.position.set(350,-34.88,1940);root.add(pond);
  return mat.uniforms.daylight;
}

function parking(root,pickup){
  // Batch matching geometries of the existing service vehicle for parked copies.
  const model=pickup.clone(true),lots=new Map(),unit=new T.Matrix4();
  model.position.set(0,0,0);model.rotation.set(0,0,0);model.updateMatrixWorld(true);
  model.traverse(m=>{
    if(!m.isMesh||!m.visible)return;
    if(!lots.has(m.geometry))lots.set(m.geometry,[]);
    lots.get(m.geometry).push(m);
  });
  const row=new T.Group();root.add(row);
  for(const [g,meshes] of lots){
    const xs=[-26,-22,-14,70,78,82];
    const batch=new T.InstancedMesh(g,new T.MeshStandardMaterial(),meshes.length*xs.length);
    let n=0;
    for(const x of xs)for(const m of meshes){
      const world=unit.makeRotationY(Math.PI).setPosition(x,-34.92,2004);
      batch.setMatrixAt(n,world.multiply(m.matrixWorld));batch.setColorAt(n++,m.material.color);
    }
    batch.castShadow=true;batch.receiveShadow=true;row.add(batch);
  }
  return p=>row.visible=(p.x-20)**2+(p.z-2004)**2<355**2;
}
function wildlife(root,terrain){
  const herd=[],flock=[],pondBirds=[],unit=new T.SphereGeometry(1,10,7);
  const colors=new Map();
  function part(parent,color,x,y,z,w,h,d,angle=0){
    if(!colors.has(color))colors.set(color,new T.MeshStandardMaterial({color,roughness:.85}));
    const o=new T.Mesh(unit,colors.get(color));o.scale.set(w,h,d);o.position.set(x,y,z);o.rotation.z=angle;parent.add(o);o.castShadow=true;return o;
  }
  const fur=0xb77c46,cream=0xeadac1,black=0x211f1a;
  for(const [x,z,scale] of [[274,2009,1],[281,2006,.88],[284,2008,.67],[296,2011,1],[420,2005,.95],[426,2007,.78]]){
    const body=new T.Group(),neck=new T.Group();root.add(body);body.scale.setScalar(scale);
    part(body,fur,0,1,0,.71,.37,.28);
    part(body,cream,0,.84,0,.58,.24,.27);
    part(body,cream,-.65,1.04,0,.24,.09,.1,.31);
    body.add(neck);neck.position.set(.46,1.02,0);
    part(neck,fur,.18,.4,0,.15,.56,.14,-.36);
    part(neck,0x6a5140,.45,.92,0,.24,.14,.14);
    part(neck,black,.64,.88,0,.09,.079,.103);
    const legs=[];
    for(const side of [-1,1]){
      part(neck,fur,.32,1.09,side*.081,.054,.15,.046,.19);
      part(neck,black,.49,.96,side*.125,.03,.03,.025);
      for(const end of [-1,1]){
        const leg=new T.Group();body.add(leg);leg.position.set(end*.42,.97,side*.144);
        part(leg,fur,0,-.25,0,.103,.36,.09);
        part(leg,cream,0,-.68,0,.055,.29,.051);
        part(leg,black,.023,-.935,0,.08,.047,.063);
        legs.push(leg);
      }
    }
    herd.push({body,neck,legs,x,z});
  }
  for(let i=0;i<10;i++){
    const duck=new T.Group();root.add(duck);
    part(duck,0x655f4b,0,0,0,.42,.19,.2);
    part(duck,0x204d40,.27,.22,0,.144,.15,.14);
    part(duck,0xf9b54f,.43,.2,0,.1,.037,.078);pondBirds.push(duck);
  }
  const wingG=new T.BufferGeometry();
  wingG.setAttribute("position",new T.Float32BufferAttribute([0,0,0,0,.19,1.13,-.44,.16,1.68,-.33,.08,.83,-.35,0,0],3));
  wingG.setIndex([0,1,3,1,2,3,0,3,4]);wingG.computeVertexNormals();
  const ink=new T.MeshBasicMaterial({color:0x242627,side:T.DoubleSide});
  for(let i=0;i<24;i++){
    const bird=new T.Group();root.add(bird);part(bird,black,0,0,0,.46,.112,.1);
    for(const side of [-1,1]){const wing=new T.Mesh(wingG,ink);wing.scale.z=side;bird.add(wing);}
    flock.push(bird);
  }
  const bodies=new T.InstancedMesh(unit,new T.MeshStandardMaterial({roughness:.84}),220);
  bodies.frustumCulled=false;bodies.castShadow=true;root.add(bodies);
  // Only the animated transforms are needed from the animals' skeletons.
  for(const o of [...herd.map(h=>h.body),...pondBirds])root.remove(o);
  const submit=m=>{
    if(!m.isMesh)return;
    bodies.setMatrixAt(bodies.count,m.matrixWorld);bodies.setColorAt(bodies.count++,m.material.color);
  };
  return (at,t)=>{
    bodies.count=0;
    herd.forEach(({body,neck,legs,x,z},i)=>{
      body.visible=(at.x-x)**2+(at.z-z)**2<145**2;
      if(!body.visible)return;
      const a=t*.19+i*2.7;
      body.position.set(x+2.4*Math.sin(a),-35,z+1.4*Math.cos(a));
      body.rotation.y=Math.atan2(1.4*Math.sin(a),2.4*Math.cos(a));
      neck.rotation.z=-1.94*Math.max(0,Math.sin(t*.44+i));
      legs.forEach((l,j)=>l.rotation.z=(j===0||j===3?1:-1)*.22*Math.sin(t*4+i));
    });
    pondBirds.forEach((o,i)=>{
      const a=t*.09+i*.63;
      o.visible=Math.hypot(at.x-350,at.z-1940)<230;
      o.position.set(350+31*Math.cos(a),-34.81+.023*Math.sin(t*3+i),1955+23*Math.sin(a));o.rotation.y=-a-Math.PI/2;
    });
    for(const {body} of herd)if(body.visible){body.updateMatrixWorld(true);body.traverse(submit);}
    for(const duck of pondBirds)if(duck.visible){duck.updateMatrixWorld(true);duck.traverse(submit);}
    bodies.instanceMatrix.needsUpdate=true;
    if(bodies.instanceColor)bodies.instanceColor.needsUpdate=true;
    flock.forEach((o,i)=>{
      const [x,z]=[[330,1970],[520,530],[-820,-360],[480,-503],[-350,1490],[1450,815]][i>>2];
      o.visible=Math.hypot(at.x-x,at.z-z)<600;
      if(!o.visible)return;
      const a=t*.094+i*.35;
      o.position.set(x+(76+i)*Math.cos(a),terrain.sampleHeight(x,z)+(i<4?18:49)+6*Math.cos(a*3)+i%4*4,z+86*Math.sin(a));
      o.rotation.y=-a-Math.PI/2;o.rotation.x=.22;
      o.children[1].rotation.x=-(o.children[2].rotation.x=.14+.3*Math.sin(t*4+i)*Math.max(0,Math.sin(a*4)));
    });
  };
}
export function valley(root,terrain,sites,roads,sign,pickup){
  const plants=grovePlan(terrain,sites,roads),clock={value:0};
  const day=marsh(root,plants,clock),updateTrees=vegetation(root,terrain,plants,clock);
  furnishings(root,terrain,roads,sign);
  const animate=wildlife(root,terrain),cars=parking(root,pickup);
  return (dt,camera,q,hour)=>{
    if(!root.visible)return;
    clock.value+=dt;day.value=.08+.92*Math.max(0,Math.min(1,Math.sin((hour-6)*Math.PI/12)*3+.14));
    cars(camera.position);updateTrees(camera.position,q);animate(camera.position,clock.value);
  };
}
