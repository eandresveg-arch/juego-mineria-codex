import * as T from "../vendor/three/build/three.module.min.js";
export function weather(scene){
 const drops=new Float32Array(640*6),g=new T.BufferGeometry();
 const attr=new T.BufferAttribute(drops,3).setUsage(T.DynamicDrawUsage);
 g.setAttribute("position",attr);
 const rain=new T.LineSegments(g,new T.LineBasicMaterial({color:0xb5d6ed,opacity:.44,transparent:true,depthWrite:false}));
 rain.visible=false;rain.frustumCulled=false;scene.add(rain);
 return (mode,at,inside,low)=>{
   rain.visible=!inside&&mode===2;
   if(inside||!mode)return;
   scene.background.lerp(new T.Color(0x67788a),mode===2?.48:.22);
   scene.fog.color.copy(scene.background);
   scene.fog.density+=mode===2?.003:.002;
   if(!rain.visible)return;
   const time=performance.now()*.001,count=low?220:640;
   rain.position.copy(at);g.setDrawRange(0,count*2);
   for(let i=0;i<count;i++){
     const j=i*6;
     drops[j]=(i*13.713+time*2)%36-18;
     drops[j+1]=12-(i*7.843+time*15)%22;
     drops[j+2]=(i*19.471)%36-18;
     drops[j+3]=drops[j]+.08;drops[j+4]=drops[j+1]-.6;drops[j+5]=drops[j+2];
   }
   attr.needsUpdate=true;
 };
}
