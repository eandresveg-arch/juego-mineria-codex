// Original, deterministic PBR surfaces for the underground mine.
// Tileable in both directions, no network requests or external asset dependencies.
import * as THREE from "../vendor/three/build/three.module.min.js";
import { hash2 } from "../core/noise.js";

const sat=x=>Math.max(0,Math.min(1,x));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t);};
const mod=(x,n)=>((x%n)+n)%n;
const fract=x=>x-Math.floor(x);
const gridDistance=x=>Math.min(fract(x),1-fract(x));
function tileNoise(u,v,n,seed){
  const x=u*n,y=v*n,i=Math.floor(x),j=Math.floor(y),a=fract(x),b=fract(y),s=a*a*(3-2*a),t=b*b*(3-2*b);
  return mix(mix(hash2(mod(i,n),mod(j,n),seed),hash2(mod(i+1,n),mod(j,n),seed),s),
    mix(hash2(mod(i,n),mod(j+1,n),seed),hash2(mod(i+1,n),mod(j+1,n),seed),s),t);
}
function sites(n,seed){
  const x=new Float32Array(n*n),y=new Float32Array(n*n),t=new Float32Array(n*n);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=j*n+i;x[k]=.12+.76*hash2(i,j,seed);y[k]=.12+.76*hash2(i,j,seed+17);t[k]=hash2(i,j,seed+91);
  }
  return {n,x,y,t};
}
// Periodic cellular distance used for angular fractured plates and stone fragments.
function cell(u,v,grid){
  const {n,x,y,t}=grid,px=u*n,py=v*n,ix=Math.floor(px),iy=Math.floor(py);
  let d1=Infinity,d2=Infinity,tone=.5;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
    const a=ix+i,b=iy+j,k=mod(b,n)*n+mod(a,n);
    const dx=px-a-x[k],dy=py-b-y[k],d=dx*dx+dy*dy;
    if(d<d1){d2=d1;d1=d;tone=t[k];}else if(d<d2)d2=d;
  }
  return [Math.sqrt(d1),Math.sqrt(d2)-Math.sqrt(d1),tone];
}
const kinds=["rock","ore","shotcrete","mesh","floor","duct"];
export const TUNNEL_MATERIAL_KINDS=Object.freeze([...kinds]);

// Each set has albedo, tangent-space normal and packed AO/roughness/metalness.
// The same fields drive color and relief: cracks, grains and veins line up physically.
export function generateTunnelTextureFields(size=512){
  if(!Number.isInteger(size)||size<32||size>1024)throw new Error("Invalid texture resolution");
  const count=size*size,sets=Object.fromEntries(kinds.map(k=>[k,{size,albedo:new Uint8Array(count*4),normal:new Uint8Array(count*4),orm:new Uint8Array(count*4),height:new Float32Array(count)}]));
  const large=sites(8,2407),medium=sites(23,12011),tiny=sites(63,9401);
  function write(kind,i,r,g,b,h,ao,rough,metal=0){
    const d=sets[kind],k=i*4;
    d.albedo[k]=Math.round(sat(r/255)*255);d.albedo[k+1]=Math.round(sat(g/255)*255);d.albedo[k+2]=Math.round(sat(b/255)*255);d.albedo[k+3]=255;
    d.height[i]=h;
    d.orm[k]=Math.round(sat(ao)*255);d.orm[k+1]=Math.round(sat(rough)*255);d.orm[k+2]=Math.round(sat(metal)*255);d.orm[k+3]=255;
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=y*size+x,u=x/size,v=y/size;
    const macro=tileNoise(u,v,4,99),warp=tileNoise(u,v,13,180),fine=tileNoise(u,v,46,336),micro=hash2(x,y,1055);
    const [d,edge,face]=cell(u+(warp-.5)*.058+(macro-.5)*.032,v+(fine-.5)*.028+(macro-.5)*.045,large);
    const [md,me,mface]=cell(u+(macro-.5)*.013,v+(warp-.5)*.013,medium);
    const [gd,ge,gface]=cell(u,v,tiny);
    // Long discontinuous joints, finer angular breakage and mineral grains.
    const exposed=smooth(.23,.71,tileNoise(u,v,9,184)+.12*(face-.5));
    const joint=(1-smooth(.014,.078,edge))*(.20+.80*exposed);
    const fissure=(1-smooth(.009,.061,me))*smooth(.35,.77,warp);
    const fractureLine=1-smooth(.03,.125,Math.abs(Math.sin(2*Math.PI*(2*u+5*v+macro*.81+warp*.23))));
    const brokenSeam=fractureLine*smooth(.49,.76,tileNoise(u,v,5,197));
    const stratum=Math.pow(.5+.5*Math.sin(2*Math.PI*(3*u+7*v+warp*.74)),15)*smooth(.36,.74,macro);
    const ledge=smooth(.015,.20,edge)*(1-d*.73)*(.54+.46*exposed);
    const quartz=joint*smooth(.59,.84,face)*smooth(.34,.75,fine);
    const oxide=smooth(.46,.78,tileNoise(u,v,7,652))*smooth(.29,.72,fine);
    const wet=smooth(.57,.80,tileNoise(u,v,9,664))*smooth(.37,.78,tileNoise(u,v,3,665));
    const coarse=(face-.5)*31*exposed+(mface-.5)*23+(macro-.5)*47+(warp-.5)*25+(fine-.5)*19+(micro-.5)*17;
    const shade=130+coarse-36*joint-24*fissure-19*stratum-27*wet+33*quartz-26*brokenSeam;
    const rockH=.25*ledge+.14*(1-md*.75)+.12*fine+.075*warp+.038*micro-.16*joint-.08*fissure-.07*stratum+.07*quartz-.105*brokenSeam;
    const ao=1-.44*joint-.19*fissure-.12*wet;
    write("rock",i,shade+17*oxide,shade-3+5*oxide,shade-11-7*oxide,rockH,ao,.88-.39*wet);
    const mineral=smooth(.64,.87,tileNoise(u,v,11,556))*smooth(.42,.78,fine);
    const sulfide=smooth(.72,.9,gface)*smooth(.1,.29,.45-gd);
    const oreShade=shade-6+27*quartz+12*sulfide;
    write("ore",i,oreShade+25*oxide-19*mineral,oreShade-5+19*mineral,oreShade-10+8*mineral,rockH+.025*sulfide,ao,.84-.39*wet-.09*sulfide,.12*sulfide);
    // Sprayed concrete: aggregate, pitting, stains and longitudinal seepage marks.
    const pits=(1-smooth(.075,.29,gd))*smooth(.72,.92,gface)*smooth(.24,.77,fine);
    const aggregate=smooth(.07,.34,ge)*smooth(.50,.90,gface);
    const streak=smooth(.62,.86,tileNoise(u*3,v,19,894))*smooth(.4,.75,macro);
    const cement=151+(macro-.5)*45+(warp-.5)*26+(fine-.5)*27+(micro-.5)*19-55*pits+13*aggregate-35*streak-26*wet;
    const cementH=.13*macro+.085*fine+.045*micro+.075*aggregate-.12*pits-.04*streak;
    write("shotcrete",i,cement+3,cement+2,cement-4,cementH,1-.35*pits-.12*streak,.94-.35*wet);
    // Welded support mesh, over rough blasted rock. Texture-integrated wire
    // retains the rock behind its openings; separate 3D bolts are rendered too.
    // 18 mm of visible wire per 0.18 m cell in this surface's UV scale.
    const wire=Math.max(1-smooth(.018,.052,gridDistance(u*16)),1-smooth(.018,.052,gridDistance(v*16)));
    const rust=smooth(.45,.78,tileNoise(u,v,8,777)),steel=105+30*fine+15*micro;
    write("mesh",i,mix(shade+10*oxide,steel+33*rust,wire),mix(shade-4,steel-9*rust,wire),mix(shade-11,steel-24*rust,wire),rockH+.105*wire,ao,mix(.9-.3*wet,.49+.28*rust,wire),wire*(.64-.38*rust));
    // Roadbed: angular gravel on compacted dust; irregular dark wet areas.
    const pebble=smooth(.02,.18,ge)*smooth(.68,.93,gface)*smooth(.26,.69,fine);
    const largeGravel=smooth(.06,.27,me)*smooth(.70,.94,mface)*smooth(.44,.78,warp)*.87;
    const mud=smooth(.36,.79,tileNoise(u*2,v,6,693))*smooth(.35,.8,macro);
    const dirt=119+(macro-.5)*34+(warp-.5)*24+(fine-.5)*31+29*pebble+26*largeGravel-45*mud+(micro-.5)*24;
    const floorH=.08*macro+.07*fine+.06*pebble+.06*largeGravel+.018*micro-.045*mud;
    write("floor",i,dirt+14,dirt+3,dirt-13,floorH,1-.27*pebble-.17*mud,.95-.55*mud);
    // Coated fabric: fine weave and circumferential seams, with mineral dust.
    const seam=1-smooth(.012,.047,gridDistance(v*6));
    const weave=.5+.5*Math.sin(u*Math.PI*2*77)*Math.sin(v*Math.PI*2*53);
    const cloth=195-35*wet-22*streak-13*seam+(fine-.5)*13;
    write("duct",i,cloth+29,cloth+6,cloth-68,.08*fine+.02*weave+.08*seam,1-.12*seam,.83-.17*wet);
  }
  for(const kind of kinds){
    const d=sets[kind],strength=kind==="rock"||kind==="ore"||kind==="mesh"?5.5:kind==="shotcrete"?4.3:kind==="floor"?3.5:3;
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const i=y*size+x,k=i*4;
      const dx=(d.height[y*size+mod(x+1,size)]-d.height[y*size+mod(x-1,size)])*strength;
      const dy=(d.height[mod(y+1,size)*size+x]-d.height[mod(y-1,size)*size+x])*strength;
      const length=Math.hypot(dx,dy,1);
      d.normal[k]=Math.round(127.5*(1-dx/length));d.normal[k+1]=Math.round(127.5*(1-dy/length));d.normal[k+2]=Math.round(127.5*(1+1/length));d.normal[k+3]=255;
    }
  }
  return sets;
}
function texture(data,size,srgb=false){
  const t=new THREE.DataTexture(data,size,size,THREE.RGBAFormat,THREE.UnsignedByteType);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;
  t.generateMipmaps=true;t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;t.anisotropy=4;t.needsUpdate=true;
  return t;
}
export function createTunnelMaterials(size=512){
  const fields=generateTunnelTextureFields(size),materials={};
  for(const kind of kinds){
    const d=fields[kind],map=texture(d.albedo,size,true),normalMap=texture(d.normal,size),orm=texture(d.orm,size);
    const config={color:0xffffff,map,normalMap,roughnessMap:orm,aoMap:orm,metalnessMap:orm,roughness:1,
      metalness:kind==="mesh"||kind==="ore"?1:0,aoMapIntensity:.85,normalScale:new THREE.Vector2(1,1),
      vertexColors:kind!=="duct",side:THREE.DoubleSide};
    materials[kind]=new THREE.MeshStandardMaterial(config);
    materials[kind].name="Tunnel_"+kind;materials[kind].userData.textureSize=size;
  }
  return materials;
}

// World-space projections share scale and phase across all tile boundaries.
// The material clones used on props keep their own local UVs.
// Shared 4 MiB single-channel detail field. Derive fine mineral grain and roughness
// without duplicating the six complete sets of base, normal and ORM textures.
let grain;
export function grainMap(){
 if(grain)return grain;
 const size=2048,data=new Uint8Array(size*size);
 let seed=90122;
 for(let i=0;i<data.length;i++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   const x=i&2047,y=i>>11;
   data[i]=Math.min(255,Math.max(0,(seed>>>25)+63+((x*9+y*23)&63)-32));
 }
 grain=new THREE.DataTexture(data,size,size,THREE.RedFormat);
 grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.generateMipmaps=true;
 grain.minFilter=THREE.LinearMipmapLinearFilter;grain.magFilter=THREE.LinearFilter;grain.needsUpdate=true;
 return grain;
}
export function finishRock(material,base){
  material.customProgramCacheKey=()=>"cerro-gris-rock-11";
  material.onBeforeCompile=shader=>{
    shader.uniforms.cgGrain={value:grainMap()};
    shader.uniforms.cgBase={value:base};
    const varyings="varying float cgMix; varying vec3 cgPos; varying vec3 cgN;\n";
    shader.vertexShader="attribute float cgFade;\n"+varyings+shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\n cgMix=cgFade; cgPos=position/2.8; cgN=normal;");
    shader.fragmentShader="uniform sampler2D cgGrain; uniform sampler2D cgBase;\n"+varyings+shader.fragmentShader.replace("#include <map_fragment>",`
      vec3 cgWeights=abs(normalize(cgN));
      cgWeights*=cgWeights;
      cgWeights*=cgWeights;
      cgWeights/=max(dot(cgWeights,vec3(1.)),0.001);
      vec3 cgColor=texture2D(map,cgPos.zy).rgb*cgWeights.x+
                   texture2D(map,cgPos.xz).rgb*cgWeights.y+
                   texture2D(map,cgPos.xy).rgb*cgWeights.z;
      vec3 cgStone=texture2D(cgBase,cgPos.zy).rgb*cgWeights.x+
                   texture2D(cgBase,cgPos.xz).rgb*cgWeights.y+
                   texture2D(cgBase,cgPos.xy).rgb*cgWeights.z;
      // Two intersecting joint sets, dark fractures and local oxidation.
      vec3 wp=cgPos*2.8;
      float warp=sin(dot(wp,vec3(.31,.49,-.28)))+.21*sin(dot(wp,vec3(2.1,1.4,1.8)));
      float beds=dot(wp,vec3(.53,1.68,-.8))+.44*warp;
      float cracks=min(abs(sin(beds)),abs(cos(dot(wp,vec3(1.32,-.94,1.88))+.37*warp)));
      float aa=max(fwidth(cracks),.007);
      float fracture=(1.-smoothstep(.008,.038+aa,cracks))*(1.-smoothstep(.08,.45,aa));
      float oxide=smoothstep(.47,1.,sin(beds*.31+warp)*cos(wp.z*.17+wp.x*.22));
      vec3 strata=mix(vec3(1.),vec3(1.28,.81,.59),oxide)*(1.+.15*sin(2.*beds)-.55*fracture);
      // Remnants of parallel perimeter boreholes in occasional exposed rock.
      float sideAxis=abs(cgN.x)>abs(cgN.z)?wp.z:wp.x;
      vec2 cut=vec2(sideAxis,wp.y);
      vec2 drill=vec2(fract(cut.x/1.24)-.5,fract((cut.y+.14*warp)/3.8)-.5)*vec2(1.24,3.8);
      float hole=length(drill);
      float remnant=(1.-smoothstep(.029,.049+fwidth(hole),hole))*(1.-smoothstep(.018,.082,fwidth(hole)));
      strata*=1.-.83*remnant*smoothstep(.72,.93,sin(sideAxis*.16+wp.y*.05))*(1.-abs(cgN.y));
      float rockFade=1.-smoothstep(.38,.76,cgN.y);
      // Second projection at a different angle and scale breaks up tiling.
      vec2 cgDetailUV=vec2(dot(wp,vec3(.65,.27,.53)),dot(wp,vec3(-.45,.62,.25)));
      vec3 cgDetail=texture2D(cgBase,cgDetailUV*1.73).rgb;
      float cgVein=abs(sin(beds*.31+warp*.29+wp.x*.043));
      float cgSilt=1.-smoothstep(.0,.057+fwidth(cgVein),cgVein);
      float cgWet=smoothstep(.32,.93,sin(wp.x*.48+wp.z*.17+warp*.2)*cos(wp.z*.19-wp.y*.23));
      vec3 finish=mix(vec3(.85),vec3(1.22),clamp(cgDetail*3.4,0.,1.));
      float grainValue=texture2D(cgGrain,cgDetailUV*.115).r-.5;
      float mineral=texture2D(cgGrain,cgDetailUV*.41).r-.5;
      finish*=1.+grainValue*.59+mineral*.33;
      finish*=1.-.28*fracture*rockFade;
      finish*=mix(vec3(1.),vec3(.72,.83,.88),smoothstep(.48,.97,cos(beds*.19+warp*.54))*rockFade);
      float film=smoothstep(.78,.98,cgN.y)*smoothstep(.74,.94,sin(wp.x*.88+warp*.5)*cos(wp.z*.64+warp*.23));
      cgWet=max(cgWet,film);
      vec3 cgAlbedo=mix(cgStone,cgColor,smoothstep(0.,1.,cgMix));
      diffuseColor.rgb*=cgAlbedo*mix(vec3(1.),strata,rockFade)*finish*(1.-.28*cgWet);
      diffuseColor.rgb+=vec3(.102,.092,.075)*cgSilt*rockFade;
    `).replace("#include <roughnessmap_fragment>",`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(clamp(roughnessFactor+grainValue*.22,.18,1.),.16,cgWet*.87);
    `).replace("#include <normal_fragment_maps>",`
      vec2 cgX=texture2D(normalMap,cgPos.zy).xy*2.-1.;
      vec2 cgY=texture2D(normalMap,cgPos.xz).xy*2.-1.;
      vec2 cgZ=texture2D(normalMap,cgPos.xy).xy*2.-1.;
      vec3 cgBump=vec3(0.,cgX.y,cgX.x)*cgWeights.x+
                  vec3(cgY.x,0.,cgY.y)*cgWeights.y+
                  vec3(cgZ,0.)*cgWeights.z;
      vec3 cgView=mat3(viewMatrix)*cgBump;
      normal=normalize(normal+(cgView-normal*dot(normal,cgView))*normalScale.x*(.47+.74*cgMix));
    `);
  };
}
