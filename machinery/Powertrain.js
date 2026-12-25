// Simulation parameters, not a manufacturer service specification.
export const failures={
 pump:["Bomba hidráulica",950,"Caudal bajo incluso a régimen alto"],
 seal:["Sellos del levante",240,"Brazo desciende sin mando"],
 filter:["Filtro hidráulico",85,"Retorno restringido y aceite caliente"],
 fuel:["Filtro diésel",65,"Caída de régimen al acelerar"],
 alternator:["Alternador",420,"Voltaje de carga insuficiente"],
 tire:["Neumático",620,"Desvío a la izquierda y patinaje"],
 clutch:["Embrague de caja",780,"Acople lento y temperatura alta"],
 valve:["Solenoide",155,"Balde sin respuesta"],
 radiator:["Radiador",345,"Refrigerante sobre temperatura"]
};
export function resetDrive(s){
 Object.assign(s,{coolant:32,transmission:32,battery:100,volts:25.2,defect:"",slip:0,derate:1,engagement:1,lastRatio:0,serviceSeconds:0,inspected:false});
}
export function simulateDrive(s,dt,gas,load,speed,ratio){
 if(s.battery==null)resetDrive(s);
 const f=s.defect;
 if(s.battery<=0)s.engineOn=false;
 const run=s.engineOn,drive=run&&!s.parkingBrake;
 const demand=drive?Math.abs(gas):0;
 if(s.lastRatio&&s.lastRatio!==s.range&&drive)s.engagement=0;
 s.lastRatio=s.range;
 s.engagement=Math.min(1,s.engagement+dt/(f==="clutch"?1.25:.24));
 s.volts=run&&f!=="alternator"?27.8:21.6+3.6*s.battery/100;
 s.battery=Math.min(100,Math.max(0,s.battery+dt*(run?(f==="alternator"?-.6:1):0)));
 const converter=demand*Math.max(0,1-speed/Math.max(.1,ratio));
 s.coolant+=((run?76+11*demand+8*load+(f==="radiator"?45:0):28)-s.coolant)*Math.min(1,dt/24);
 s.transmission+=((run?62+20*demand+23*converter+11*load+(f==="clutch"?58:0):28)-s.transmission)*Math.min(1,dt/32);
 s.slip=Math.max(0,demand*(1+load*.32)+(s.wetRoad&&!s.inUnderground?.28:0)+(f==="tire"?.55:0)-1.15)*.55;
 s.derate=(s.coolant>103||s.transmission>116?.55:1)*(f==="fuel"?.54:1);
 if(run)s.serviceSeconds+=dt;
 return (1+.16*converter)*(.15+.85*s.engagement)*(1-s.slip)*s.derate;
}
export function workshop(u,p,part,mobile=false){
 const s=u.physics.state;
 if(!s.defect)return "Sin avería pendiente";
 if(s.engineOn||!s.parkingBrake||Math.abs(s.speedMs)>.05)return "Apaga el motor y aplica PARK";
 if(!part){s.inspected=true;return failures[s.defect][2]}
 if(!s.inspected)return "Realiza el diagnóstico primero";
 if(part!==s.defect)return "El repuesto no corresponde al síntoma";
 if(!mobile&&Math.hypot(s.x+480,s.z-1505)>20)return "Traslada el Scoop al taller";
 const [name,cost]=failures[part];
 p.maintenance+=cost+(mobile?350:0);resetDrive(s);
 return name+" reparado · US$ "+(cost+(mobile?350:0));
}
