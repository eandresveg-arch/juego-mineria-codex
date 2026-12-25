export const stages=[
 ["Inspección y marcación","pickup",3],["Perforación doble","jumbo",10],
 ["Tronadura virtual a distancia","pickup",3],["Ventilación","pickup",12],
 ["Acuñadura","scaler",6],["Retiro de marina","pickup",0],
 ["Instalación de pernos","bolter",6],["Proyección de shotcrete","shotcrete",8],
 ["Extensión de servicios","pickup",4]
];
export function workFaces(ug){
 return ug.segments.filter(s=>s.id.startsWith("avance_")).map(s=>({...s.pts.at(-1),levelId:s.levelId}));
}
export function setupTransfers(m,faces){
 for(const f of faces)for(const type of ["mineral","esteril"]){
   const id=f.levelId+"_"+type;
   if(!m.dumpZones.has(id))m.addDumpZone(id,"Desarrollo "+f.levelId+" · "+type,{x:f.x,y:f.y,z:f.z+(type==="mineral"?60:39)},f.levelId,7,type);
 }
}
const initial=()=>({phase:0,rounds:0,seconds:0,active:false,source:null,cargo:null,position:0,delivered:0,trips:0});
export class Development{
 constructor(faces,material,excavation,production){
   Object.assign(this,{faces,material,excavation,production});
   this.restore();
 }
 restore(saved){
   this.state=this.faces.map((_,i)=>({...initial(),...saved?.state?.[i]}));
   this.index=saved?.index||0;
   this.mode=["manual","assisted","auto"].includes(saved?.mode)?saved.mode:"auto";
   this.badges=saved?.badges||["relay","filter","seal"].slice(0,Math.min(3,saved?.repairs||0));
   this.bonus=saved?.bonus||0;
   this.expenses=saved?.expenses||0;
   this.elapsed=saved?.elapsed||0;
   this.parts={filter:3,seal:2,relay:2,...saved?.parts};
   this.fault=saved?.fault||null;
   this.repairs=saved?.repairs||0;
   this.finds=saved?.finds||[];this.archive=!!saved?.archive;
   this.downtime=saved?.downtime||0;
   this.rate=[1,5,10].includes(saved?.rate)?saved.rate:1;this.waiting=false;
   this.syncCargo();
 }
 save(){
   const {index,state,bonus,expenses,elapsed,parts,fault,repairs,finds,downtime,rate,mode,badges,archive}=this;
   return structuredClone({index,state,bonus,expenses,elapsed,parts,fault,repairs,finds,downtime,rate,mode,badges,archive});
 }
 syncCargo(){
   const b=this.production.transit={tonnes:0,cuTonnes:0};
   for(const {cargo} of this.state)if(cargo){b.tonnes+=cargo.tonnes;b.cuTonnes+=cargo.tonnes*cargo.cuPct/100}
 }
 get face(){return this.faces[this.index]}
 get job(){return this.state[this.index]}
 get task(){return stages[this.job.phase]}
 get completed(){return this.state.reduce((sum,r)=>sum+r.rounds,0)}
 get dispatched(){return this.state.reduce((t,j)=>t+j.delivered,0)}
 get hauled(){return this.production.stats.accumulatedHauledTonnes+this.dispatched}
 get rank(){
   const n=this.completed;
   if(n>=16&&this.hauled>=5000&&this.badges.length===3)return "Administrador";
   if(n>=10&&this.hauled>=2500&&this.badges.length>=2)return "Supervisor";
   if(n>=5&&this.hauled>=1000&&this.badges.length>=1)return "Jefe de turno";
   return n>=1?"Especialista":"Operador";
 }
 get control(){
   if(![1,4,6,7].includes(this.job.phase)||this.mode==="auto")return null;
   const k=Math.min(3,Math.floor(this.job.seconds*4/this.task[2]));
   const left=[.08,.26,.18,.04][k];
   const right=(this.job.phase===1?[.26,.08,.20,.05]:[-.15,.17,-.08,.04])[k];
   return {k,left,right};
 }
 guidance(unit){
   const t=this.control;if(!t)return "";
   const a=unit.hydraulics.actuators;
   const cue=(q,v)=>Math.abs(q-v)<.055?"✓":q>v?"▲":"▼";
   return (t.k+1)+"/4 · "+(this.job.phase===1?"Izq.":"Brazo")+" "+cue(t.left,a.boom?.value||0)+(this.mode==="manual"?" · "+(this.job.phase===1?"Der.":"Giro")+" "+cue(t.right,a.bucket?.value||0):"");
 }
 get target(){
   const {phase,rounds}=this.job,f=this.face;
   return {...f,z:f.z+([2,3,5].includes(phase)?76:phase===0?7:11)-([2,3,5].includes(phase)?0:4.4*rounds),yaw:0};
 }
 pile(j){return j.source&&[...this.material.piles.values()].find(p=>p.sourceId===j.source)}
 check(unit){
   const j=this.job,p=unit.physics.state,q=this.target;
   if(j.rounds>=5)return "Contrato de este nivel completado";
   if(this.fault?.id===unit.spec.id)return "Diagnostica la falla en Taller";
   if(unit.spec.id!==this.task[1])return "Despacha el equipo indicado";
   if(!p.inUnderground||Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)>2.3||Math.cos(p.yaw)<.96)return "Vuelve a la posición de trabajo";
   if(!p.engineOn||!p.parkingBrake||Math.abs(p.speedMs)>.05)return "Activa MOTOR y PARK";
   return "";
 }
 start(unit){
   if(this.job.active)return "Trabajo en curso";
   const issue=this.check(unit);if(issue)return issue;
   this.job.active=true;return "";
 }
 step(dt,unit,events){
   this.elapsed+=dt;if(this.fault)this.downtime+=dt;
   const j=this.job,f=this.face;
   this.waiting=false;
   if(!j.active)return;
   if(![3,5].includes(j.phase)&&(!unit||this.check(unit))){j.active=false;events.notify("Trabajo pausado · vuelve a despachar");return}
   const ctl=this.control;
   if(ctl){
     const a=unit.hydraulics.actuators;
     if(this.mode==="assisted")unit.hydraulics.setTarget("bucket",ctl.right);
     if(Math.abs(a.boom.value-ctl.left)>=.055||Math.abs(a.bucket.value-ctl.right)>=.055)return;
   }
   j.seconds+=dt;
   if(j.phase===5){
     const pile=this.pile(j);
     if(!pile){j.active=false;events.notify("Acopio no encontrado");return}
     const goal=pile.isOre?60:39;
     const start=-4.4*j.rounds+6;
     const player=events.position?.();
     const step=dt*this.rate;
     if(player&&Math.abs(player.x-f.x)<3.5&&Math.abs(player.y-f.y)<5){
       const delta=player.z-(f.z+j.position);
       if(Math.abs(delta)<11+Math.min(step*5,Math.abs((j.cargo?goal:start)-j.position))&&delta*(j.cargo?1:-1)>=0){
         this.waiting=true;return;
       }
     }
     if(!j.cargo&&pile.remainingTonnes>0){
       j.position=Math.max(start,j.position-step*5);
       if(j.position>start)return;
       j.cargo=this.material.extractFromPile(pile.id,30);this.syncCargo();return;
     }
     if(j.cargo){
       j.position=Math.min(goal,j.position+step*4);
       if(j.position<goal)return;
       const zone=f.levelId+"_"+(j.cargo.isOre?"mineral":"esteril");
       if(!this.material.depositToDumpZone(zone,j.cargo)){j.active=false;events.notify("Revisa la transferencia");return}
       j.trips++;j.delivered+=j.cargo.tonnes;this.expenses+=j.cargo.tonnes*1.2;
       this.production.stats.loadedTkm+=j.cargo.tonnes*(goal-start)/1000;
       j.cargo=null;this.syncCargo();
       if(pile.remainingTonnes>0)return;
     }
   }else{
     if(!ctl&&[1,4,6,7].includes(j.phase)){
       const t=j.seconds/this.task[2],h=unit.hydraulics;
       h.setTarget("boom",.14-.14*Math.cos(4*Math.PI*t));
       h.setTarget("bucket",j.phase===1?.14+.14*Math.cos(4*Math.PI*t):.22*Math.sin(4*Math.PI*t));
     }
     if(j.seconds<this.task[2])return;
   }
   if(j.phase===2){
     const cut=this.excavation.excavateVolume(f.x,f.y+1.8,f.z-.65-j.rounds*4.4,4.2,f.levelId);
     if(!cut){j.active=false;j.seconds=0;events.notify("Frente sin roca disponible. Revisa las excavaciones previas.");return}
     cut.contract=true;j.source=cut.id;events.rebuild(cut);
   }
   if(j.phase===5&&j.cargo)return;
   j.phase++;j.seconds=0;j.active=j.phase===3;
   if(j.phase===5)j.position=6-j.rounds*4.4;
   if(j.phase===stages.length){
     j.phase=0;j.rounds++;this.bonus+=1200;j.source=null;
     events.notify("Avance aceptado · bono US$ 1.200");return;
   }
   events.notify(this.task[0]+(j.active?" en curso":" · abre Operaciones"));
 }
 challenge(unit){
   if(this.fault)return;
   this.fault={id:unit.spec.id,key:["relay","filter","seal"][this.repairs%3],delay:0};
 }
 repair(unit,key){
   if(!this.fault||this.fault.id!==unit.spec.id)return "Selecciona el equipo en falla";
   const s=unit.physics.state;
   if(s.engineOn||!s.parkingBrake||Math.abs(s.speedMs)>.05)return "Apaga el motor y aplica PARK";
   if(key!==this.fault.key)return "La lectura no coincide con esa pieza";
   if(!this.parts[key])return "Compra un repuesto";
   this.parts[key]--;this.fault=null;this.repairs++;
   if(this.badges.includes(key))return "Práctica completada · especialidad ya acreditada";
   this.badges.push(key);this.bonus+=180;return "Especialidad acreditada · US$ 180";
 }
}
