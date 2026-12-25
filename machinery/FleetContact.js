// Separating axes of the two articulated footprints, in metres.
function penetration(a,b){
 let depth=Infinity;
 for(const box of [a,b])for(let k=0;k<2;k++){
   const dx=box[k+1].x-box[k].x,dz=box[k+1].z-box[k].z;
   const project=p=>p.x*dz-p.z*dx;
   const A=a.map(project),B=b.map(project);
   depth=Math.min(depth,(Math.max(...A)-Math.min(...B))/Math.hypot(dx,dz),(Math.max(...B)-Math.min(...A))/Math.hypot(dx,dz));
   if(depth<=0)return 0;
 }
 return depth;
}
function boxes(u,s){
 const {rearCorners:r,frontCorners:f}=u.physics.computeArticulatedEnvelope(s.x,s.z,s.yaw,s.steerAngleRad);
 // Include the hinge gap in both rectangles.
 for(const box of [r,f])for(let i=0;i<2;i++){
   const p=box[i],q=box[3-i],k=.2/Math.hypot(q.x-p.x,q.z-p.z);
   p.x+=(p.x-q.x)*k;p.z+=(p.z-q.z)*k;
 }
 return [r,f];
}
export function contact(u,s,other){
 const b=other.physics.state;
 if(u===other||s.y>=b.y+other.spec.audited.heightM||b.y>=s.y+u.spec.audited.heightM||
 Math.hypot(s.x-b.x,s.z-b.z)>u.spec.audited.lengthM+other.spec.audited.lengthM)return 0;
 const B=boxes(other,b);
 return Math.max(...boxes(u,s).flatMap(a=>B.map(b=>penetration(a,b))));
}
export function drive(u,dt,controls,units){
 const p=u.physics,s=p.state,prev={...s},old=p.clearance;
 p.step(dt,controls);s.contact="";
 for(const other of units){
   const d=contact(u,s,other);
   if(d<.00001||d<=contact(u,prev,other)+1e-8)continue;
   for(const k of ["x","y","z","yaw","steerAngleRad","pitch","wheelSpinRad","distanceTraveledM","inUnderground","laborId","levelId"])s[k]=prev[k];
   s.contact=other.spec.name;s.collided=true;s.speedMs=0;s.steerRateRadS=0;
   s.damagePct=Math.min(100,(s.damagePct||0)+Math.max(0,Math.abs(prev.speedMs)-.7)**2*.42);
   p.clearance={...old,interference:true,interferenceDetail:"Contacto · "+s.contact,passable:false};
   break;
 }
}
