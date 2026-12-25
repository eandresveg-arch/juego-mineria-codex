// Closed mass ledger. Dump zones store cumulative deliveries, never add outputs twice.
const bin=()=>({t:0,cu:0});
function transfer(a,b,limit){
  const t=Math.min(a.t,limit);
  if(t<=0)return;
  const cu=a.cu*t/a.t;
  a.t-=t;a.cu-=cu;b.t+=t;b.cu+=cu;
}
export class Plant {
  constructor(saved){
    Object.assign(this,{running:true,received:bin(),rom:bin(),crushed:bin(),ground:bin(),
      hour:9,mode:1,crusher:true,mill:true,cells:true,recycled:0,concentrate:bin(),tailings:bin(),sold:bin(),cash:0,water:0,power:0,finds:[],fuelCost:0,maintenance:0,shift:1,startT:0,startCu:0},saved);
  }
  step(dt,zones){
    this.hour=(this.hour+dt/90)%24;
    // Automatic dispatch from underground transfer stations and pit to ROM.
    let t=0,cu=0;
    for(const z of zones.values())if(z.expectedType==='mineral'){
      t+=z.oreTonnes;cu+=z.oreCu??(z.totalTonnes?z.cuTonnes*z.oreTonnes/z.totalTonnes:0);
    }
    if(t>this.received.t){
      this.rom.t+=t-this.received.t;this.rom.cu+=cu-this.received.cu;
      this.received={t,cu};
    }
    if(!this.running)return;
    const feed=bin();
    const rate=[.72,1,1.22][this.mode];
    if(this.cells)transfer(this.ground,feed,dt*.6*rate);
    const metal=feed.cu*[.92,.88,.82][this.mode],product=Math.min(feed.t,metal/.25);
    this.concentrate.t+=product;this.concentrate.cu+=metal;
    this.tailings.t+=feed.t-product;this.tailings.cu+=feed.cu-metal;
    this.recycled+=feed.t*.28;
    this.water+=feed.t*.52;this.power+=feed.t*[22,19,17][this.mode];
    if(this.mill)transfer(this.crushed,this.ground,Math.max(0,Math.min(dt*.7*rate,120-this.ground.t)));
    if(this.crusher)transfer(this.rom,this.crushed,Math.max(0,Math.min(dt*.85*rate,180-this.crushed.t)));
  }
  finishShift(total){
    if(total-this.startT<150||this.sold.cu-this.startCu<.75)return false;
    this.startT=total;this.startCu=this.sold.cu;this.shift++;this.cash+=500;return true;
  }
  sell(){
    this.cash+=this.concentrate.cu*8000;
    transfer(this.concentrate,this.sold,Infinity);
  }
  get balance(){return this.cash-this.power*.12-this.water*.8-this.fuelCost-this.maintenance}
  get inventory(){return [this.rom,this.crushed,this.ground,this.concentrate,this.tailings,this.sold]}
  error(key){return this.received[key]-this.inventory.reduce((a,b)=>a+b[key],0)}
}
export function alignZones(m,ug){
  const old=m.dumpZones.get("EST_ACOPIO_N100"),target=m.dumpZones.get("TRANSFER_N-100");
  if(old&&target){
    for(const key of ["totalTonnes","oreTonnes","wasteTonnes","cuTonnes","transfersCount"])target[key]+=old[key];
    target.weightedCuPct=target.totalTonnes?target.cuTonnes*100/target.totalTonnes:0;
    for(const [k,v] of Object.entries(old.lithologyBreakdown))target.lithologyBreakdown[k]=(target.lithologyBreakdown[k]||0)+v;
    delete target.oreCu;
    m.dumpZones.delete(old.id);
  }
  for(const z of m.dumpZones.values()){
    z.oreCu??=z.totalTonnes?z.cuTonnes*z.oreTonnes/z.totalTonnes:0;
    if(z.id==="TRANSFER_N-100"){
      const p=ug.alcoves.find(a=>a.levelId==="N-100"&&a.type==="estacionamiento");
      Object.assign(z,{x:p.x,y:p.y,z:p.z,radiusM:8});
    }
  }
}
