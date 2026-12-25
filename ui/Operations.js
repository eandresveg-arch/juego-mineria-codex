import {stages} from "../production/Development.js";
const $=id=>document.getElementById(id);
const money=n=>"US$ "+n.toLocaleString("es-CL",{maximumFractionDigits:0});
const parts={relay:"Relé",filter:"Filtro",seal:"Sellos"};
export function mountOperations({ops,manager,plant,notify,go,close,focus,report,materials}){
 let timer=0;
 const active=()=>manager.getActiveUnit();
 function message(text){$("op-msg").textContent=text}
 function run(){
   if(ops.job.active)return message("Trabajo en curso");
   if(ops.job.rounds>=5)return message("Elige otro nivel para continuar.");
   if(ops.fault?.id===ops.task[1])return message("Repara el equipo asignado antes de continuar.");
   if(!go())return message("El equipo solicitado está ocupado.");
   const error=ops.start(active());
   if(error)return message(error);
   message("");close();notify(ops.face.levelId+" · "+ops.task[0]);draw();
 }
 $("dispatch").onclick=run;
 $("op-mode").onclick=()=>{
   ops.mode=({auto:"assisted",assisted:"manual",manual:"auto"})[ops.mode];
   draw();
 };
 $("op-level").onclick=()=>{
   if(ops.job.active)return message("Termina la tarea en curso para cambiar de nivel.");
   ops.index=(ops.index+1)%ops.faces.length;message("");draw();
 };
 $("op-rate").onclick=()=>{ops.rate=ops.rate===1?5:ops.rate===5?10:1;draw()};
 $("op-guide").onclick=()=>{focus(ops.face);message("Guía amarilla hasta el acceso al frente "+ops.face.levelId)};
 $("op-challenge").onclick=()=>{
   if(ops.job.active||ops.fault)return message("Finaliza la operación o diagnóstico actual.");
   if(active().spec.id==="pickup")return message("Elige un equipo hidráulico para el desafío.");
   ops.challenge(active());message("Caso abierto · compara los instrumentos y repara con motor apagado y PARK.");draw();
 };
 for(const key of Object.keys(parts))$("op-"+key).onclick=()=>{
   const previous=ops.bonus;message(ops.repair(active(),key));plant().cash+=ops.bonus-previous;draw();
 };
 $("op-stock").onclick=()=>{
   if(plant().balance<110)return message("Saldo insuficiente para reponer el kit.");
   ops.expenses+=110;plant().maintenance+=110;
   for(const key in parts)ops.parts[key]++;message("Kit recibido · 3 repuestos");draw();
 };
 $("op-test").onclick=()=>{
   const f=ops.fault;
   if(!f||f.id!==active().spec.id)return message("Abre un caso o selecciona el equipo afectado.");
   message(f.key==="relay"?"Multímetro · salida intermitente, señal con 5 s de retraso":f.key==="filter"?"Manómetros · presión diferencial del filtro elevada":"Prueba de retención · caída de presión con el distribuidor en neutro");
 };
 function draw(){
   const u=active(),j=ops.job,p=plant(),a=ops.task;
   const fleet=[...manager.units.values()],finished=j.rounds===5;
   const left=ops.pile(j)?.remainingTonnes||0;
   const progress=j.phase===5?1-(left+(j.cargo?.tonnes||0))/Math.max(1,ops.pile(j)?.initialTonnes||1):Math.min(1,j.seconds/a[2]);
   $("op-rate").textContent="Acarreo ×"+ops.rate;
   $("op-mode").textContent=({auto:"Automático",assisted:"Asistido",manual:"Manual"})[ops.mode];
   const cue=j.active?ops.guidance(u):"";
   const suffix=cue|| (ops.waiting?"Paso ocupado · despeja la vía":j.phase===5?(left+(j.cargo?.tonnes||0)).toFixed(1)+" t pendientes":Math.ceil(a[2]-j.seconds)+" s");
   $("op-level").textContent=ops.face.levelId+" ⇄";
   $("op-head").textContent=finished?"Contrato completado":(j.phase+1)+"/"+stages.length+" · "+a[0];
   $("op-done").textContent=j.rounds+"/5 avances · "+j.delivered.toFixed(1)+" t despachadas";
   $("op-progress").value=finished?1:(j.phase+progress)/stages.length;
   $("dispatch").disabled=finished||j.active;
   $("dispatch").textContent=finished?"Finalizado":j.active?suffix:"Despachar · "+manager.getUnit(a[1]).spec.name;
   $("op-stats").textContent=ops.rank+"  ·  "+ops.completed+"/20 avances  ·  "+ops.repairs+" reparaciones  ·  "+ops.badges.length+"/3 especialidades · "+money(p.balance)+" netos";
   const dt=Math.max(1,ops.elapsed),fuel=fleet.reduce((n,q)=>n+(q.physics.state.fuelConsumedL||0),0);
   $("op-metrics").textContent=ops.hauled.toFixed(1)+" t totales · "+ops.dispatched.toFixed(1)+" t contratadas · Flota "+fleet.filter(q=>q.physics.state.engineOn).length+"/"+fleet.length+" en marcha · "+fuel.toFixed(1)+" L consumidos · "+report.stats.tonnesPerHour.toFixed(1)+" t/h manuales · "+ops.state.reduce((s,q)=>s+q.trips,0)+" viajes automáticos · "+(100*(1-ops.downtime/dt)).toFixed(1)+" % del turno sin falla de práctica · "+ops.finds.length+"/3 hallazgos";
   $("op-case").textContent=ops.fault?"Caso activo · "+manager.getUnit(ops.fault.id).spec.name:"Sin falla de práctica · "+u.spec.name;
   for(const key in parts)$("op-"+key).textContent=parts[key]+" × "+ops.parts[key];
   $("op-units").textContent=fleet.map(q=>{
     const s=q.physics.state;
     return q.spec.name+" · "+s.levelId+" · "+(ops.fault?.id===q.spec.id?"FALLA":s.engineOn?"ON":"OFF")+" · "+Math.round(s.fuelLiters)+" L · X "+Math.round(s.x)+"  Z "+Math.round(s.z);
   }).join("\n");
   const strip=$("work-status");
   strip.hidden=!j.active&&!u.spec.service;
   strip.textContent=j.active?ops.face.levelId+" · "+a[0]+" · "+suffix:finished?"Contrato terminado · cambiar nivel":ops.face.levelId+" · "+a[0]+" ›";
 }
 $("work-status").onclick=()=>$("btn-world").click();
 return {draw,run,tick(dt){
   timer-=dt;
   if(timer<=0){timer=.33;if(ops.job.active||active().spec.service||!$("work-status").hidden||$("modal-world").classList.contains("open"))draw()}
 }};
}
