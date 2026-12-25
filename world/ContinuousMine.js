import * as T from "../vendor/three/build/three.module.min.js";

// Surface nets over a sparse, world-aligned field. Every grid edge belongs
// to exactly one tile. A halo supplies identical vertices on either side.
const step=.75,N=40,H=24,pad=4,S=N+2*pad,Y=H+2*pad,Z=S*Y,size=Z*S;
const offsets=[0,1,S,1+S,Z,Z+1,Z+S,Z+S+1];
const edges=[];
for(let a=0;a<8;a++)for(const bit of [1,2,4])if(!(a&bit))edges.push([a,a|bit]);
const axes=[[1,S,Z],[S,Z,1],[Z,1,S]];
const xyz=i=>[i&1,(i>>1)&1,i>>2];
const corners=offsets.map((_,i)=>xyz(i));
const shift=[.173,.321,.273];
const grid=(x,i)=>Math.floor((x-shift[i])/step);
const world=(x,i)=>x*step+shift[i];
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export function indexMine(ug,geo,cavities){
  const tiles=new Map();
  function register(e,x,y,z,X,B,W){
    const lo=[x,y,z].map((v,i)=>grid(v-2,i)),hi=[X,B,W].map((v,i)=>grid(v+2,i));
    for(let a=Math.floor((lo[0]-pad)/N);a<=Math.floor((hi[0]+pad)/N);a++)
    for(let b=Math.floor((lo[1]-pad)/H);b<=Math.floor((hi[1]+pad)/H);b++)
    for(let c=Math.floor((lo[2]-pad)/N);c<=Math.floor((hi[2]+pad)/N);c++){
      const key=[a,b,c].join('/');
      if(!tiles.has(key))tiles.set(key,{key,base:[a*N-pad,b*H-pad,c*N-pad],parts:[]});
      tiles.get(key).parts.push({e,lo,hi});
    }
  }
  for(const s of ug.segments){
    if(s.type==='raise')continue;
    const pts=s.pts,closed=pts.length>2&&Math.hypot(pts[0].x-pts.at(-1).x,pts[0].z-pts.at(-1).z)<.01;
    for(let i=1;i<pts.length;i++){
      const a=pts[i-1],b=pts[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
      if(!len)continue;
      const r=s.width/2+.13,h=s.height+.07,parts=Math.ceil(len/15);
      const e={a,dx:dx/len,dz:dz/len,len,slope:(b.y-a.y)/len,r,h,
        first:i===1&&!closed&&(s.type!=="ramp"||s.id==="rampa_acceso")&&!s.id.startsWith("gal_ppal_"),last:i===pts.length-1&&!closed&&s.type!=="ramp",portal:s.id==="rampa_acceso"&&i===1};
      for(let k=0;k<parts;k++){
        const u=k/parts,v=(k+1)/parts;
        const x=a.x+dx*u,z=a.z+dz*u,y=a.y+(b.y-a.y)*u,X=a.x+dx*v,W=a.z+dz*v,B=a.y+(b.y-a.y)*v;
        const mat=s.fortType==="shotcrete"?0:s.fortType==="pernos_malla"?2:geo.sample(x,y,z).cuPct>=.48?3:4;
        register({...e,mat},Math.min(x,X)-r,Math.min(y,B)-2,Math.min(z,W)-r,Math.max(x,X)+r,Math.max(y,B)+h+2,Math.max(z,W)+r);
      }
    }
  }
  for(const st of ug.stopes){
    const {x,y,z}=st,rx=st.w*.55,rz=st.l*.55,ry=st.h*.54;
    register({x,y,z,rx,ry,rz,floor:y-12,mat:3},x-rx,y-ry,z-rz,x+rx,y+ry,z+rz);
  }
  for(const {x,y,z,radius:r} of cavities)register({x,y,z,rx:r,ry:r,rz:r,floor:y-1.8,mat:4},x-r,y-r,z-r,x+r,y+r,z+r);
  return tiles;
}
function raster(tile,F,M){
  F.fill(-3);M.fill(0);
  const [ox,oy,oz]=tile.base;
  for(const {e,lo,hi} of tile.parts){
    const x0=Math.max(0,lo[0]-ox),x1=Math.min(S-1,hi[0]-ox),z0=Math.max(0,lo[2]-oz),z1=Math.min(S-1,hi[2]-oz),y0=Math.max(0,lo[1]-oy),y1=Math.min(Y-1,hi[1]-oy);
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
      const wx=world(ox+x,0),wz=world(oz+z,2);
      let wall,top,floor,ellipse;
      if(e.a){
        const dx=wx-e.a.x,dz=wz-e.a.z,t=dx*e.dx+dz*e.dz;
        const side=Math.abs(dx*e.dz-dz*e.dx);
        const over=t<0&&!e.first?-t:t>e.len&&!e.last?t-e.len:0;
        const d=over?Math.sqrt(side*side+over*over):side;
        wall=Math.min(e.r-d,e.first?t:Infinity,e.last?e.len-t:Infinity);
        if(wall< -2.3)continue;
        floor=e.a.y+clamp(t,0,e.len)*e.slope;
        top=floor+e.h*(.63+.37*Math.sqrt(Math.max(0,1-(d/e.r)**2)));
      }else ellipse=1-((wx-e.x)/e.rx)**2-((wz-e.z)/e.rz)**2;
      for(let y=y0;y<=y1;y++){
        const wy=world(oy+y,1),j=x+y*S+z*Z;
        let f=e.a?Math.min(wall,wy-floor,top-wy):(ellipse-((wy-e.y)/e.ry)**2)*Math.min(e.rx,e.ry,e.rz)*.55;
        if(!e.a)f=Math.min(f,wy-e.floor);
        if(f>F[j]){F[j]=f;M[j]=e.mat;}
      }
    }
  }
}
// Positive inside. Smooth the union, preserving the original clearance at mouths.
function relax(A,B){
  for(let z=1;z<S-1;z++)for(let y=1;y<Y-1;y++)for(let x=1;x<S-1;x++){
    const j=x+y*S+z*Z,q=A[j],avg=(A[j-1]+A[j+1]+A[j-S]+A[j+S]+A[j-Z]+A[j+Z])/6;
    B[j]=q+clamp((avg-q)*.78,-.084,.24);
  }
}
// World-space blast profile. Recess the rock outside the designed gauge.
// The same field and gradient are evaluated at both copies of a seam.
export function overbreak(x,y,z){
  const a=x*.326+z*.191+y*.48,b=z*.483-x*.223-y*.29;
  const fold=Math.sin(a)+.75*Math.sin(b)+.42*Math.cos(.71*x+.43*z+.92*y);
  const joint=Math.abs(Math.sin(1.68*y+.53*x-.8*z+.48*Math.sin(b)));
  const split=Math.abs(Math.cos(1.32*x+1.88*z-.94*y+fold*.33));
  const chip=Math.sin(x*2.45-y*2.13+z*.85)*Math.cos(z*2.64+x*.88+y*1.42);
  const slab=clamp((.34-joint)*3,0,1)*clamp((split-.32)*2,0,1);
  return .112+.13*slab+.29*clamp(.48+fold*.42,0,1)+.192*(1-joint)+.143*(1-split)+.112*chip;
}
export function continuousMine(ug,geo,surfaces,tiles=indexMine(ug,geo,[])){
  const F=new Float32Array(size),B=new Float32Array(size),M=new Uint8Array(size),ids=new Int32Array(size);
  const mats=[surfaces.shotcrete,surfaces.floor,surfaces.mesh,surfaces.ore,surfaces.rock],result=[];
  for(const tile of tiles.values()){
    const [ox,oy,oz]=tile.base;
    raster(tile,F,M);relax(F,B);relax(B,F);
    const verts=[],norm=[],types=[],borders=[],fade=[],indices=mats.map(()=>[]),pos=[],uv=[],colors=[],normals=[],lookup=[];
    ids.fill(-1);
    for(let z=pad-1;z<N+pad;z++)for(let y=pad-1;y<H+pad;y++)for(let x=pad-1;x<N+pad;x++){
      const j=x+y*S+z*Z,inside=F[j]>0;
      let mask=0;
      for(let k=0;k<8;k++)if(F[j+offsets[k]]>0)mask|=1<<k;
      if(!mask||mask===255)continue;
      let vx=0,vy=0,vz=0,count=0,best=-Infinity,mat=0;
      for(const [a,b] of edges){
        const u=F[j+offsets[a]],v=F[j+offsets[b]];
        if((u>0)===(v>0))continue;
        const t=clamp(u/(u-v),.001,.999),A=corners[a],D=corners[b];
        vx+=A[0]+t*(D[0]-A[0]);vy+=A[1]+t*(D[1]-A[1]);vz+=A[2]+t*(D[2]-A[2]);count++;
        if(Math.max(u,v)>best){best=Math.max(u,v);mat=M[j+offsets[u>v?a:b]];}
      }
      const wx=world(ox+x+vx/count,0),wy=world(oy+y+vy/count,1),wz=world(oz+z+vz/count,2);
      const gx=F[j+1]+F[j+1+S]+F[j+1+Z]+F[j+1+S+Z]-F[j]-F[j+S]-F[j+Z]-F[j+S+Z];
      const gy=F[j+S]+F[j+1+S]+F[j+S+Z]+F[j+1+S+Z]-F[j]-F[j+1]-F[j+Z]-F[j+1+Z];
      const gz=F[j+Z]+F[j+1+Z]+F[j+S+Z]+F[j+1+S+Z]-F[j]-F[j+1]-F[j+S]-F[j+1+S];
      const l=Math.sqrt(gx*gx+gy*gy+gz*gz)||1,nx=gx/l,ny=gy/l,nz=gz/l;
      // Variable fallout follows dipping rock bands. Only displace away from the drivable gauge.
      const band=.5+.5*Math.sin(wx*.09+wz*.128+wy*.443+.84*Math.sin(wz*.16-wx*.074));
      const unlined=mat===0?.38+band*.34:.74+band*band*.86;
      const gain=unlined*clamp(1-ny*1.55,0,1)*clamp((Math.hypot(wx-480,wz+560)-5)/8,0,1);
      const rough=gain?gain*overbreak(wx,wy,wz):0;
      let u=nx,v=ny,w=nz;
      if(gain){
        const eps=.075;
        const dx=(overbreak(wx+eps,wy,wz)*gain-rough)/eps;
        const dy=(overbreak(wx,wy+eps,wz)*gain-rough)/eps;
        const dz=(overbreak(wx,wy,wz+eps)*gain-rough)/eps;
        const dot=dx*nx+dy*ny+dz*nz;
        u+=dx-nx*dot;v+=dy-ny*dot;w+=dz-nz*dot;
        const inv=1/Math.hypot(u,v,w);u*=inv;v*=inv;w*=inv;
      }
      // Sample neighboring solid/void cells, also beyond the tile boundary.
      // A shared stone band softens the transition between different linings.
      let mixed=false;
      for(const off of [0,1,S,Z,S+1,Z+1,S+Z,S+Z+1]){
        const q=j+off;
        for(const stride of [1,-1,S,-S,Z,-Z]){
          if(F[q+stride]>-.7&&M[q+stride]!==mat){mixed=true;break;}
        }
        if(mixed)break;
      }
      borders.push(mixed?0:clamp((Math.abs(ny-.69)-.18)*7,0,1));
      ids[j]=types.length;verts.push(wx-nx*rough,wy-ny*rough,wz-nz*rough);norm.push(u,v,w);types.push(mat);
      if(x<pad||y<pad||z<pad)continue;
      for(const [stride,u,v] of axes){
        if((F[j+stride]>0)===inside)continue;
        const a=ids[j],b=ids[j-u],c=ids[j-u-v],d=ids[j-v];
        if(Math.min(b,c,d)<0)throw Error("Missing shared cell");
        const h=ug.segments[0].pts[0];
        if(Math.hypot(wx-h.x,wz-h.z)<6&&(wx-h.x)*.704-(wz-h.z)*.71<.32)continue;
        const face=ny>.69?1:types[a],projection=face===1?1:Math.abs(ny)>Math.max(Math.abs(nx),Math.abs(nz))?1:Math.abs(nx)>Math.abs(nz)?0:2;
        const quad=[];
        for(const id of [a,b,c,d]){
          const key=id*3+projection;
          if(lookup[key]===undefined){
            const i=id*3,X=verts[i],W=verts[i+1],D=verts[i+2];
            fade.push(borders[id]);lookup[key]=pos.length/3;pos.push(X,W,D);normals.push(norm[i],norm[i+1],norm[i+2]);
            uv.push((projection===0?D:X)/2.8,(projection===1?D:W)/2.8);
            const tint=.85+.09*Math.sin(X*.176+D*.143+W*.32)+.055*Math.cos(W*2.4+D*.24)-.18*Math.max(0,-norm[i+1]);
            // Distinct strata by elevation. Fade cool alteration into deep iron staining.
            const deep=clamp((-W-65)/125,0,1),wet=clamp(.6+.46*Math.sin(X*.17+D*.12+W*.021),0,1);
            colors.push(tint*(.89+deep*.24),tint*(.98-.095*deep),tint*(1.05-deep*.3-.06*wet));
          }
          quad.push(lookup[key]);
        }
        const [A,C,D,E]=quad;
        if(inside)indices[face].push(A,E,D,A,D,C);else indices[face].push(A,C,D,A,D,E);
      }
    }
    if(!pos.length)continue;
    const g=new T.BufferGeometry();
    for(const [key,array,k] of [['position',pos,3],['normal',normals,3],['uv',uv,2],['color',colors,3],['cgFade',fade,1]])g.setAttribute(key,new T.Float32BufferAttribute(array,k));
    const all=[];indices.forEach((arr,i)=>{if(arr.length){g.addGroup(all.length,arr.length,i);for(const n of arr)all.push(n)}});
    g.setIndex(all);g.computeBoundingSphere();
    const mesh=new T.Mesh(g,mats);mesh.receiveShadow=true;mesh.castShadow=true;mesh.name="UG/"+tile.key;mesh.userData.key=tile.key;result.push(mesh);
  }
  return result;
}

export function tileDistance(tile,p,verticalScale=1){
  const [x,y,z]=tile.base;
  return Math.hypot(Math.max(0,Math.abs(p.x-world(x+pad+N/2,0))-N*step/2),
    verticalScale*Math.max(0,Math.abs(p.y-world(y+pad+H/2,1))-H*step/2),
    Math.max(0,Math.abs(p.z-world(z+pad+N/2,2))-N*step/2));
}
