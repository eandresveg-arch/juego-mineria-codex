import {desert,water as ripple} from "./Graphics.js";
import {continuousMine,indexMine,tileDistance} from "./ContinuousMine.js";
import * as THREE from "../vendor/three/build/three.module.min.js";
import { TunnelMeshGenerator } from "./TunnelMeshGenerator.js";
import { FortificationAndServices } from "./FortificationAndServices.js";
import { createTunnelMaterials,finishRock } from "./TunnelSurfaceMaterials.js";

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const hash=(x,y)=>{let n=Math.imul(x+137,374761393)+Math.imul(y+119,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;};
const noise=(x,y,n)=>{x=((x%n)+n)%n;y=((y%n)+n)%n;const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,a=u*u*(3-2*u),b=v*v*(3-2*v);return (1-b)*((1-a)*hash(i,j)+a*hash((i+1)%n,j))+b*((1-a)*hash(i,(j+1)%n)+a*hash((i+1)%n,(j+1)%n));};
export function rockTextures(){
  const n=256,h=new Float32Array(n*n),pixels=new Uint8Array(n*n*4),normal=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++) for(let x=0;x<n;x++){
    const u=x/n,v=y/n;
    const broad=noise(u*5,v*5,5),medium=noise(u*17,v*17,17),fine=noise(u*57,v*57,57);
    const fissure=Math.pow(1-Math.abs(noise(u*9+medium*.85,v*9,9)*2-1),18);
    h[y*n+x]=.38*broad+.32*medium+.19*fine+.11*hash(x,y)-.19*fissure;
    const c=clamp(129+broad*54+medium*44+fine*24-fissure*43+hash(x,y)*11,55,250),i=(y*n+x)*4;
    pixels.set([c,c*.965,c*.91,255],i);
  }
  for(let y=0;y<n;y++) for(let x=0;x<n;x++){
    const i=(y*n+x)*4,dx=(h[y*n+(x+1)%n]-h[y*n+(x+n-1)%n])*3,dy=(h[((y+1)%n)*n+x]-h[((y+n-1)%n)*n+x])*3,l=Math.hypot(dx,dy,1);
    normal.set([128-127*dx/l,128-127*dy/l,128+127/l,255],i);
  }
  const tex=(p,color)=>{const t=new THREE.DataTexture(p,n,n);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace;t.needsUpdate=true;return t;};
  return {map:tex(pixels,true),normalMap:tex(normal,false)};
}
const mat=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.83,...extra});
function box(parent,w,h,d,x,y,z,m,yaw=0){
  const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.rotation.y=yaw;parent.add(o);return o;
}
function cyl(parent,r,h,x,y,z,m,r2=r){
  const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r2,h,20),m);o.position.set(x,y,z);parent.add(o);return o;
}
export function sign(parent,label,x,y,z,yaw=0,width=2.4,bg="#253d31"){
  if(typeof document==="undefined")return;
  const c=document.createElement("canvas");c.width=512;c.height=128;const ctx=c.getContext("2d");
  ctx.fillStyle=bg;ctx.fillRect(0,0,512,128);ctx.strokeStyle="#e5dfc9";ctx.lineWidth=8;ctx.strokeRect(7,7,498,114);ctx.fillStyle="#f4f4e9";ctx.font="bold 43px Arial";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(label,256,64,470);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
  const plane=new THREE.PlaneGeometry(width,width/4),ink=new THREE.MeshBasicMaterial({map:t});
  for(const side of [1,-1]){
    const o=new THREE.Mesh(plane,ink);
    o.position.set(x+side*.009*Math.sin(yaw),y,z+side*.009*Math.cos(yaw));
    o.rotation.y=yaw+(side<0?Math.PI:0);parent.add(o);
  }
}
export function terrainPatch(terrain,x0,z0,size,n){
  const p=[],c=[],uv=[],ix=[];
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const x=x0+i*size/n,z=z0+j*size/n,y=terrain.sampleHeight(x,z),col=terrain.sampleSlopeAndColor(x,z,y,5);
    p.push(x,y,z);c.push(...col);uv.push(x/14,z/14);
  }
  // The grid diagonal at x-z=1040 is the vertical brow of the portal.
  // Duplicate its upper edge so no ground triangle cuts through the opening.
  const lip=new Map();
  function upper(k){
    if(lip.has(k))return lip.get(k);
    const x=p[k*3],z=p[k*3+2],id=p.length/3;
    p.push(x,terrain.sampleHeight(x+.06,z),z);uv.push(x/14,z/14);
    c.push(...c.slice(k*3,k*3+3));lip.set(k,id);return id;
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const a=j*(n+1)+i,b=a+n+1,x=p[a*3],z=p[a*3+2];
    if(Math.abs(x-480)<=30&&Math.abs(z+560)<=30&&x-z===1040){
      ix.push(a,b,b+1,upper(a),upper(b+1),a+1);
    }else if(Math.abs(x-480)<=30&&Math.abs(z+560)<=30&&x-z===1040+size/n){
      ix.push(a,upper(b),a+1,a+1,upper(b),b+1);
    }else ix.push(a,b,a+1,a+1,b,b+1);
  }
  const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(p,3));g.setAttribute("color",new THREE.Float32BufferAttribute(c,3));g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();return g;
}
function pathStrip(parent,points,width,m,terrain){
  const p=[],uv=[],idx=[];
  for(let i=0;i<points.length;i++){
    const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)],d=Math.hypot(b.x-a.x,b.z-a.z)||1;
    const rx=(b.z-a.z)/d,rz=-(b.x-a.x)/d;
    for(const s of [-1,1]){const x=points[i].x+rx*width*s/2,z=points[i].z+rz*width*s/2;p.push(x,terrain.sampleHeight(x,z)+.12,z);uv.push(s,i*.4);}
    if(i){let k=i*2;idx.push(k-2,k-1,k,k-1,k+1,k);}
  }
  const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(p,3));g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();parent.add(new THREE.Mesh(g,m));
}
function route(a,b,step=12){const n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/step);return Array.from({length:n+1},(_,i)=>({x:a.x+(b.x-a.x)*i/n,z:a.z+(b.z-a.z)*i/n}));}
// Square the apron to the brow. A skewed strip samples the roof on one side.
export function approach(a,b){
  if(a.x!==480||a.z!==-560)return route(a,b);
  const bend={x:460,z:-540};
  return route(a,bend).concat(route(bend,b).slice(1));
}
function batch(parent,geometry,material,items,configure){
  if(!items.length)return;const o=new THREE.InstancedMesh(geometry,material,items.length),d=new THREE.Object3D();
  for(let i=0;i<items.length;i++){d.position.set(0,0,0);d.rotation.set(0,0,0);d.scale.set(1,1,1);configure(d,items[i]);d.updateMatrix();o.setMatrixAt(i,d.matrix);}
  o.computeBoundingSphere();parent.add(o);return o;
}
function surfaceScene(terrain,cfg,texture){
  const root=new THREE.Group(),terrainMat=mat(0xffffff,{vertexColors:true,...texture,normalScale:new THREE.Vector2(.17,.17)});
  desert(terrainMat);
  const patches=[];
  for(let z=-2500;z<2500;z+=250)for(let x=-2500;x<2500;x+=250){
    const pit=terrain.pitCoordinates(x+125,z+125).nd,nearPortal=Math.hypot(x+125-480,z+125+560)<320;
    const n=pit<1.38?50:nearPortal?50:10;
    const mesh=new THREE.Mesh(terrainPatch(terrain,x,z,250,n),terrainMat);
    root.add(mesh);patches.push({x,z,n,mesh});
  }
  root.refreshCuts=cuts=>{
    const old=terrain.benchCuts||[];
    terrain.benchCuts=cuts.filter(c=>!c.underground&&terrain.pitCoordinates(c.x,c.z).nd<1);
    for(const {mesh,x,z,n} of patches){
      const touches=c=>Math.abs(c.x-x-125)<125+c.radius*1.8&&Math.abs(c.z-z-125)<125+c.radius*1.8;
      const active=terrain.benchCuts.some(touches);
      if(!active&&!old.some(touches))continue;
      const before=mesh.geometry;
      mesh.geometry=terrainPatch(terrain,x,z,250,n);
      before.dispose();
    }
  };
  const roadMat=mat(0x8c8170,{map:texture.map,side:THREE.DoubleSide,roughness:1});
  roadMat.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace("#include <map_fragment>",`
      vec2 r=vMapUv;
      float wheel=abs(abs(r.x)-.23);
      float tread=1.-smoothstep(.025,.07+fwidth(r.x),wheel);
      float mark=.14+.075*sin(r.y*260.+abs(r.x)*32.)*(1.-smoothstep(.004,.02,fwidth(r.y)));
      diffuseColor.rgb*=mix(vec3(.56),texture2D(map,r*vec2(2.1,4.)).rgb,.62)*(1.-tread*mark);
    `);
  };
  const road=terrain.getPitRoadPoints();
  pathStrip(root,road,25,roadMat,terrain);
  const berms=road.filter((_,i)=>i%2===0).map((p,i)=>{const k=i*2,prev=road[Math.max(0,k-1)],next=road[Math.min(road.length-1,k+1)],dx=next.x-prev.x,dz=next.z-prev.z,d=Math.hypot(dx,dz)||1;const x=p.x+dz/d*15,z=p.z-dx/d*15;return {x,z,y:terrain.sampleHeight(x,z),a:Math.atan2(dx,dz)};});
  const stone=new THREE.DodecahedronGeometry(1),ochre=mat(0x907765,{map:texture.map});
  batch(root,stone,ochre,berms,(d,p)=>{d.position.set(p.x,p.y+.22,p.z);d.scale.set(1.65,1.42,7);d.rotation.y=p.a;});
  const talus=berms.flatMap((p,i)=>Array.from({length:7},(_,j)=>{
    const across=hash(i,j)*3.6-1.8,along=hash(i+42,j)*14-7;
    const x=p.x+Math.cos(p.a)*across+Math.sin(p.a)*along,z=p.z-Math.sin(p.a)*across+Math.cos(p.a)*along;
    return {x,z,y:terrain.sampleHeight(x,z),r:.18+hash(i+80,j)*.61};
  }));
  batch(root,stone,ochre,talus,(d,p)=>{d.position.set(p.x,p.y,p.z);d.scale.set(p.r*1.4,p.r,p.r);d.rotation.set(p.r,p.x,p.z);});
  const routes=surfaceRoutes(road);
  routes.forEach(([a,b])=>pathStrip(root,approach(a,b),18,roadMat,terrain));
  const metal=mat(0x65767c,{metalness:.5}),roof=mat(0x3d5760),concrete=mat(0xbcb6aa,{...texture,normalScale:new THREE.Vector2(.24,.24)}),dark=mat(0x1e292b),yellow=mat(0xd4a13e),water=mat(0x346775,{roughness:.25,metalness:.15});
  for(const b of cfg.infrastructure){
    const y=terrain.sampleHeight(b.x,b.z),h=b.h||12;
    if(b.type==="dump")continue;
    if(b.type==="cone"){
      const pile=new THREE.CylinderGeometry(b.r*.65,b.r,h,72,14);
      const v=pile.attributes.position;
      for(let i=0;i<v.count;i++){
        const x=v.getX(i),z=v.getZ(i),alt=v.getY(i);
        const d=1+.034*Math.sin(x*.39+z*.27)+.018*Math.sin(x*1.53+alt*.21-z);
        v.setXYZ(i,x*d,alt+Math.min(1,(alt+h/2)*.18)*Math.sin(.38*x+.27*z),z*d);
      }
      pile.computeVertexNormals();
      const rock=mat(0x926748,{...texture});desert(rock);
      const stack=new THREE.Mesh(pile,rock);stack.position.set(b.x,y+h/2,b.z);stack.castShadow=true;root.add(stack);continue;
    }
    if(b.type==="pond"){cyl(root,b.r*.75,1,b.x,-104,b.z,water);continue;}
    if(b.type==="pad"){cyl(root,b.r,1,b.x,y+.5,b.z,concrete);continue;}
    if(!b.w)continue;
    box(root,b.w+5,.8,b.d+5,b.x,y+.4,b.z,concrete);
    if(["agua","combustible"].includes(b.id)){
      for(let i=-1;i<=1;i++){cyl(root,b.w/7,h,b.x+i*b.w/3,y+h/2,b.z,metal);cyl(root,b.w/7+1,1,b.x+i*b.w/3,y+h+.5,b.z,roof);}
    }else{
      box(root,b.w,h,b.d,b.x,y+h/2,b.z,metal);
      box(root,b.w+3,2,b.d+3,b.x,y+h+1,b.z,roof);
      for(let i=0;i<5;i++){const x=b.x-b.w*.4+i*b.w*.2;box(root,b.w*.15,h*.6,.8,x,y+h*.34,b.z+b.d/2+.5,dark);box(root,1.2,h+1,2,x-b.w*.085,y+h/2,b.z+b.d/2+1,yellow);}
      if(b.id.includes("chanc")||b.id==="concentradora") for(let i=0;i<3;i++){cyl(root,5,13,b.x-b.w*.3+i*b.w*.3,y+h+7,b.z,metal,7);}
    }
    sign(root,b.name,b.x,y+h+4,b.z+b.d/2+.9,0,Math.min(32,b.w*.4));
  }
  // Correas transportadoras con torres y banda elevada.
  for(const [a,b] of routes.slice(1,3)){
    const pts=route(a,b,28);
    for(let i=0;i<pts.length;i++){
      const p=pts[i],y=terrain.sampleHeight(p.x,p.z);
      box(root,2,12,2,p.x,y+6,p.z,metal);
      if(i){const q=pts[i-1],len=Math.hypot(p.x-q.x,p.z-q.z),yaw=Math.atan2(p.x-q.x,p.z-q.z);box(root,5,2,len,(p.x+q.x)/2,(y+terrain.sampleHeight(q.x,q.z))/2+12,(p.z+q.z)/2,dark,yaw);}
    }
  }
  const portal=cfg.underground.portal,p=new THREE.Group();p.position.set(portal.x,portal.y,portal.z);p.rotation.y=-Math.PI/4;
  // Wing walls, lintel and a sloped apron bridging the surface-net edge.
  for(const side of [-1,1])box(p,25,7.5,.5,side*17.65,3.72,0,concrete);
  const apron=box(p,8.15,.16,3,0,-.127,-1.2,concrete);
  apron.rotation.x=-Math.atan(30/Math.hypot(495,500));
  box(p,1.2,7,4,-4.65,3.5,0,concrete);box(p,1.2,7,4,4.65,3.5,0,concrete);box(p,10.5,1.25,4,0,6.95,0,concrete);sign(p,"CERRO GRIS · PORTAL N0",0,6.95,2.06,0,8);for(const side of [-1,1]){
    for(let i=0;i<7;i++)box(p,.24,.4,.08,side*4.61,1+i*.45,2.06,i%2?dark:yellow);
    for(let i=0;i<6;i++)box(p,.44,7.35,.6,side*(6+i*4),3.65,.4,concrete);
    box(p,1.06,1.55,.49,side*7,1.5,.52,metal);
    box(p,.9,1.32,.06,side*7,1.5,.79,yellow);
    sign(p,"ALTA TENSIÓN",side*7,1.6,.84,0,.8,"#992813");
  }
  root.add(p);
  return root;
}
// Spatial index for junction opening. Triangles wholly inside another nominal void are culled.
function voidIndex(segments){
  const grid=new Map(),size=12,key=(x,z)=>Math.floor(x/size)+","+Math.floor(z/size);
  for(const s of segments)if(s.type!=="raise")for(let i=1;i<s.pts.length;i++){
    const a=s.pts[i-1],b=s.pts[i],r=s.width/2+.3,e={a,b,s};
    for(let x=Math.floor((Math.min(a.x,b.x)-r)/size);x<=Math.floor((Math.max(a.x,b.x)+r)/size);x++)for(let z=Math.floor((Math.min(a.z,b.z)-r)/size);z<=Math.floor((Math.max(a.z,b.z)+r)/size);z++){const k=x+","+z;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(e);}
  }
  return (x,y,z,id,endpoint=false)=>{
    for(const {a,b,s} of grid.get(key(x,z))||[]){
      if(s.id===id)continue;
      const dx=b.x-a.x,dz=b.z-a.z,den=dx*dx+dz*dz;if(den<.001)continue;
      const t=((x-a.x)*dx+(z-a.z)*dz)/den;
      if(t<-.01||t>1.01)continue;
      const f=clamp(t,0,1),d=Math.hypot(x-a.x-dx*f,z-a.z-dz*f),h=y-a.y-(b.y-a.y)*f;
      const hw=s.width*.5;
      const roof=s.height*(.63+.37*Math.sqrt(Math.max(0,1-(d/hw)**2)));
      if(d<hw-.035&&h>(endpoint?-.2:.045)&&h<roof-.035)return true;
    }return false;
  };
}
function undergroundScene(ug,geo,surfaces,stream){
  const root=new THREE.Group(),groups=new Map(),lights=[],tunnelMeshes=[];
  const groupFor=(x,y,z)=>{const k=[Math.floor(x/250),Math.round(y/50),Math.floor(z/250)].join(",");if(!groups.has(k)){const g=new THREE.Group();g.userData.center=new THREE.Vector3((Math.floor(x/250)+.5)*250,Math.round(y/50)*50,(Math.floor(z/250)+.5)*250);groups.set(k,g);root.add(g);}return groups.get(k);};
  const gen=new TunnelMeshGenerator(geo),inside=voidIndex(ug.segments);
  const duct=surfaces.duct,steel=mat(0x5e6667,{metalness:.55}),blue=mat(0x275b78),red=mat(0x924335),glow=mat(0xeee4ca,{emissive:0xcfc4a3,emissiveIntensity:1.4}),yellow=mat(0xc3a02e),panel=mat(0x353c3b);
  const pipeGeo=new THREE.CylinderGeometry(1,1,1,10);pipeGeo.rotateX(Math.PI/2);
  const arc=new THREE.TorusGeometry(2.28,.075,5,24,Math.PI);arc.scale(1,.80,1);arc.translate(0,3.15,0);
  const ductBandGeo=new THREE.TorusGeometry(.342,.019,4,12),bandMat=mat(0x776d41,{metalness:.36});
  const gravelGeo=new THREE.DodecahedronGeometry(1,0);
  const gravelMat=surfaces.rock.clone();gravelMat.vertexColors=false;gravelMat.color.setHex(0x99958a);
  const puddleGeo=new THREE.CircleGeometry(1,15);const pp=puddleGeo.attributes.position;
  for(let i=1;i<pp.count;i++){const f=.75+.25*hash(i%15,3);pp.setXYZ(i,pp.getX(i)*f,pp.getY(i)*f,0);}puddleGeo.rotateX(-Math.PI/2);
  const puddleMat=mat(0x393a35,{roughness:.23,metalness:.13,transparent:true,opacity:.62,depthWrite:false,side:THREE.DoubleSide});
  const details=[];
  ripple(puddleMat);
  // Each gallery uses detailed vertex displacement; service instances are grouped by gallery.
  for(const s of ug.segments){
    if(s.type==="raise")continue;
    const data={...s,samples:gen._resamplePolyline(s.pts,1.5)};
    // Use the coarser services sampling independent of the finer tunnel wall mesh.
    const servicesData={...data,samples:gen._resamplePolyline(s.pts,3)};
    const sv=new FortificationAndServices({lightSpacingM:16,archSpacingM:12,boltSpacingM:4}).buildForSegments([servicesData]);
    const valid=a=>a.filter(p=>!inside(p.x,p.y,p.z,s.id));
    const intact=sv.arches.filter(p=>[-1,1].every(side=>{
      const d=side*p.width*.46;
      return !inside(p.x+Math.cos(p.yaw)*d,p.y+2.4,p.z-Math.sin(p.yaw)*d,s.id);
    }));
    const pipe=(arr,r,m,yOffset=0)=>batch(root,pipeGeo,m,valid(arr),(d,p)=>{d.position.set(p.x,p.y+yOffset,p.z);d.rotation.order="YXZ";d.rotation.set(-(p.pitch||0),p.yaw,0);d.scale.set(r,r,p.len+.04);});
    pipe(sv.ventDucts,.33,duct,-.47);pipe(sv.waterPipes,.062,blue);pipe(sv.airPipes,.052,red);pipe(sv.powerTrays,.054,steel);
    const bands=valid(sv.ventDucts).filter((_,i)=>i%2===0);
    batch(root,ductBandGeo,bandMat,bands,(d,p)=>{d.position.set(p.x,p.y-.47,p.z);d.rotation.order="YXZ";d.rotation.set(-(p.pitch||0),p.yaw,0);});
    // Fine rubble stays within the last 30 cm of the road edge; no obstacle
    // is added to the vehicle collision envelope.
    const stones=[],puddles=[];
    for(let i=2;i<data.samples.length-1;i+=4){
      const p=data.samples[i],a=data.samples[i-1],b=data.samples[i+1],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1;
      const rx=dz/len,rz=-dx/len,yaw=Math.atan2(dx,dz),pitch=Math.atan2(b.y-a.y,len);
      for(const side of [-1,1]){
        const off=side*(s.width*.5-.13-hash(i,side+7)*.15),x=p.x+rx*off,z=p.z+rz*off;
        if(!inside(x,p.y+.1,z,s.id)&&hash(i,side+Math.round(p.x))>.25){
          const seed=Math.floor(p.x*9+p.z*13+side);
          const count=1+Math.floor(5*hash(seed,i));
          for(let k=0;k<count;k++){
            const drift=(hash(seed,k+3)-.5)*2.6;
            const scale=(k?.04:.09)+(k?.12:.21)*hash(seed,k+7);
            stones.push({x:x+dx/len*drift,y:p.y+drift*Math.sin(pitch),z:z+dz/len*drift,yaw,scale,r:hash(seed,k+19)});
          }
        }
      }
      const wet=geo.sample(p.x,p.y,p.z).moisture;
      if(hash(i,Math.round(p.z))>.88-Math.min(.14,wet*.30)){
        const side=hash(i,19)>.5?1:-1,off=side*(s.width*.5-.59),x=p.x+rx*off,z=p.z+rz*off;
        if(!inside(x,p.y+.08,z,s.id))puddles.push({x,y:p.y+.047,z,yaw,pitch,scale:.4+hash(i,23)*.35});
      }
    }
    const rubble=batch(root,gravelGeo,gravelMat,stones,(d,p)=>{d.position.set(p.x,p.y+p.scale*.25,p.z);d.rotation.set(p.r*4,p.yaw,p.r*2);d.scale.set(p.scale*1.3,p.scale*.6,p.scale);});
    const wetPatches=batch(root,puddleGeo,puddleMat,puddles,(d,p)=>{d.position.set(p.x,p.y,p.z);d.rotation.order="YXZ";d.rotation.set(-p.pitch,p.yaw,0);d.scale.set(p.scale,1,p.scale*1.9);});
    if(rubble)details.push(rubble);if(wetPatches)details.push(wetPatches);
    batch(root,arc,steel,valid(intact),(d,p)=>{d.position.set(p.x,p.y,p.z);d.rotation.y=p.yaw;d.scale.set(p.width/5,p.height/5,1);});
    const arches=valid(intact);
    const supports=arches.flatMap(p=>[-1,1].map(sign=>({...p,offset:sign*2.28*p.width/5})));
    batch(root,new THREE.BoxGeometry(.16,1,.16),steel,supports,(d,p)=>{
      const h=3.15*p.height/5;
      d.position.set(p.x+Math.cos(p.yaw)*p.offset,p.y+h*.5,p.z-Math.sin(p.yaw)*p.offset);
      d.scale.y=h;d.rotation.y=p.yaw;
    });
    const rods=[...valid(sv.bolts),...valid(sv.lights)];
    batch(root,new THREE.BoxGeometry(.038,1.55,.038),steel,rods,(d,p)=>{d.position.set(p.x,p.y+.59,p.z)});
    batch(root,new THREE.BoxGeometry(.18,.06,.18),steel,valid(sv.bolts),(d,p)=>{d.position.set(p.x,p.y-.12,p.z);});
    const fixtures=valid(sv.lights);lights.push(...fixtures);
    batch(root,new THREE.BoxGeometry(.42,.12,.85),glow,fixtures,(d,p)=>{d.position.set(p.x,p.y-.2,p.z);});
  }
  const flood=ug.stopes.map(s=>({x:s.x,y:s.y+s.h*.36,z:s.z,stope:true}));
  lights.push(...flood);
  batch(root,new THREE.BoxGeometry(.95,.24,.55),glow,flood,(d,p)=>d.position.set(p.x,p.y,p.z));
  batch(root,new THREE.CylinderGeometry(.06,.06,1,6),steel,flood,(d,p)=>{
    const h=ug.stopes[flood.indexOf(p)].h*.22;d.position.set(p.x,p.y+h/2,p.z);d.scale.y=h;
  });
  for(const m of [surfaces.shotcrete,surfaces.mesh,surfaces.rock,surfaces.ore,surfaces.floor])finishRock(m,surfaces.rock.map);
  let tiles=indexMine(ug,geo,[]),last=null;
  const loaded=new Set();
  function remove(i){
    const m=tunnelMeshes[i];root.remove(m);m.geometry.dispose();tunnelMeshes.splice(i,1);
  }
  function ensure(p,force=false){
    if(!force&&last&&Math.hypot(last.x-p.x,last.y-p.y,last.z-p.z)<9)return;
    last={x:p.x,y:p.y,z:p.z};
    const pending=[];
    for(const t of tiles.values()){
      const d=stream?tileDistance(t,p,3.0):0;
      if(d<140&&!loaded.has(t.key)){pending.push(t);loaded.add(t.key);}
      if(d>185)loaded.delete(t.key);
    }
    for(let i=tunnelMeshes.length-1;i>=0;i--)if(!loaded.has(tunnelMeshes[i].userData.key))remove(i);
    if(pending.length)for(const m of continuousMine(ug,geo,surfaces,pending)){root.add(m);tunnelMeshes.push(m);}
  }
  function rebuild(cavities,changed){
    if(!changed.length)return;
    const touched=t=>changed.some(c=>tileDistance(t,c)<c.radius+5);
    for(const t of tiles.values())if(touched(t))loaded.delete(t.key);
    tiles=indexMine(ug,geo,cavities);
    for(let i=tunnelMeshes.length-1;i>=0;i--)if(!loaded.has(tunnelMeshes[i].userData.key))remove(i);
    ensure(last||ug.trainingSector.parkingPos,true);
  }
  ensure(ug.trainingSector.parkingPos);
  for(const st of ug.stopes){
    sign(root,st.id+" · CASERÓN",st.x+st.w*.35,st.y-st.h/2+2.7,st.z,Math.PI/2,2);
  }
  for(const r of ug.refuges){
    const g=groupFor(r.x,r.y,r.z),x=r.x,y=r.y,z=r.z;
    box(g,3.15,.18,7.1,x,y+.09,z,steel);box(g,3.15,.18,7.1,x,y+2.64,z,yellow);
    box(g,.13,2.52,7.1,x-1.51,y+1.35,z,yellow);box(g,.13,2.52,7.1,x+1.51,y+1.35,z,yellow);
    box(g,3.15,2.52,.13,x,y+1.35,z-3.49,yellow);
    box(g,.91,2.52,.13,x-1.12,y+1.35,z+3.49,panel);box(g,.91,2.52,.13,x+1.12,y+1.35,z+3.49,panel);
    box(g,1.35,.37,.13,x,y+2.45,z+3.49,yellow);box(g,.15,1.94,1.22,x+1.17,y+1.05,z+4.09,steel);
    for(const side of [-1,1])box(g,.43,.42,4.8,x+side*1.15,y+.51,z-.45,steel);
    box(g,.6,1.5,.6,x,y+.82,z-2.9,panel);box(g,.85,.09,1.5,x,y+2.45,z,glow);
    box(g,1.4,.6,.15,x+.62,y+1.75,z+3.72,steel);box(g,.2,.18,.2,x+1.1,y+2.83,z+3,glow);
    sign(g,r.id+" · REFUGIO",x,y+2.39,z+3.78,0,2.8,"#17573b");
  }
  for(const a of ug.alcoves){
    const g=groupFor(a.x,a.y,a.z);
    if(a.type!=="estacionamiento"){box(g,1.1,1.8,2.6,a.x+1.25,a.y+.9,a.z, a.type==="electrica"?yellow:steel);for(let i=0;i<3;i++)box(g,.15,.18,.16,a.x+.66,a.y+1.4,a.z-.6+i*.5,glow);}
    sign(g,a.type.toUpperCase(),a.x,a.y+3.3,a.z-2,0,2.4);
  }
  for(const b of ug.maneuverBays||[]){
    const yaw=Math.atan2(-b.dx,-b.dz),rx=b.dz,rz=-b.dx;
    // Signage is overhead/near the walls, not in the vehicle swept area.
    sign(root,"ESTOCADA DE GIRO · "+b.width+" m",b.mouth.x+b.dx*3,b.mouth.y+4.9,b.mouth.z+b.dz*3,yaw,5.1,"#17424f");
    sign(root,"GIRO 180° · MANTENER LIBRE",b.end.x-b.dx*.2,b.end.y+3.5,b.end.z-b.dz*.2,yaw,5.4,"#17424f");
    // Small yellow reflectors along each side, no objects in the driving area.
    const ref=[];for(const signSide of [-1,1])for(let t=8;t<b.length-2;t+=7)ref.push({x:b.mouth.x+b.dx*t+rx*signSide*(b.width/2-.21),y:b.y+1,z:b.mouth.z+b.dz*t+rz*signSide*(b.width/2-.21)});
    batch(root,new THREE.BoxGeometry(.10,.20,.10),new THREE.MeshBasicMaterial({color:0xf6c54f}),ref,(d,p)=>d.position.set(p.x,p.y,p.z));
  }
  for(const s of ug.segments.filter(x=>x.id.startsWith("enlace_"))){const p=s.pts.at(-1);sign(root,s.levelId,p.x,p.y+3.6,p.z+1.8,0,2.5);}
  for(const mk of ug.trainingSector.markers){sign(root,mk.id+" · "+mk.label.split(". ").at(-1).split(" (")[0],mk.x,mk.y+2.8,mk.z+2,0,2.4);}
  return {root,ensure,rebuild,tunnelMeshes,lights,groups,details,materials:surfaces};
}
export function buildMineVisuals(scene,terrain,ug,geo,cfg,stream=false){
  const textures=rockTextures(),surface=surfaceScene(terrain,cfg,textures),underground=undergroundScene(ug,geo,createTunnelMaterials(512),stream);
  scene.add(surface,underground.root);
  const lamps=Array.from({length:5},()=>{const l=new THREE.PointLight(0xe8e6d9,0,19,2);scene.add(l);return l;});
  const fittings=[];
  underground.root.traverse(o=>{
    if(o.isInstancedMesh)fittings.push([o,o.boundingSphere]);
    else if(o.isMesh&&!underground.tunnelMeshes.includes(o)){
      o.geometry.computeBoundingSphere();
      const sphere=o.geometry.boundingSphere.clone();
      o.updateMatrix();sphere.applyMatrix4(o.matrix);fittings.push([o,sphere]);
    }
  });
  let ticks=0;const lastLight=new THREE.Vector3(1e5,1e5,1e5);
  return {surface,underground,tunnelMeshes:underground.tunnelMeshes,update(s,camera){
    const inside=s.inUnderground;surface.visible=!inside||Math.hypot(s.x-cfg.underground.portal.x,s.z-cfg.underground.portal.z)<35;
    underground.root.visible=inside||Math.hypot(s.x-cfg.underground.portal.x,s.z-cfg.underground.portal.z)<40;
    if(underground.root.visible){
      underground.ensure(camera.position);
      for(const [o,b] of fittings)o.visible=b.distanceToPoint(camera.position)<98;
    }
    if(!inside){ticks=0;lamps.forEach(l=>l.intensity=0);
      if(underground.root.visible)for(const mesh of underground.tunnelMeshes)mesh.visible=mesh.geometry.boundingSphere.distanceToPoint(camera.position)<90;
      return;}
    // Limit the actual rendered tunnel geometry to nearby chunks (fog hides the transition).
    for(const mesh of underground.tunnelMeshes)mesh.visible=mesh.geometry.boundingSphere.distanceToPoint(camera.position)<101;
    if(++ticks%5===1||lastLight.distanceTo(camera.position)>4){
      lastLight.copy(camera.position);
      const near=underground.lights.map(p=>[p,Math.hypot(p.x-camera.position.x,p.y-camera.position.y,p.z-camera.position.z)]).filter(v=>v[1]<32).sort((a,b)=>a[1]-b[1]);
      lamps.forEach((l,i)=>{if(!near[i]){l.intensity=0;return;}const p=near[i][0];l.position.set(p.x,p.y-1.04,p.z);l.intensity=p.stope?630:31;l.distance=p.stope?47:19;l.color.setHex(p.stope?0xffdda6:0xe8e6d9);});
    }
  }};
}

export function surfaceRoutes(road){return [[road[0],{x:140,z:410}],[{x:140,z:410},{x:620,z:520}],[{x:620,z:520},{x:1540,z:790}],[{x:480,z:-560},{x:140,z:410}],[{x:140,z:410},{x:-480,z:1420}],[{x:-480,z:1505},{x:-640,z:1505}],[{x:-640,z:1505},{x:-1620,z:910}],[{x:-1620,z:910},{x:-1620,z:860}],[{x:-480,z:1420},{x:-200,z:2260}],
  [{x:-270,z:2050},{x:480,z:2050}],[{x:-480,z:1505},{x:-30,z:1505}]];}
