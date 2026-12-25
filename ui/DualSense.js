// Standard Gamepad API layout, including DualSense over USB and Bluetooth.
const axis=(v=0,d=.14)=>Math.sign(v)*Math.max(0,Math.min(1,(Math.abs(v)-d)/(1-d)));
export class DualSense {
  last=[]; id=null; armed=false;
  read(pads,enabled=true,powershift=false){
    const p=Array.from(pads||[]).find(x=>x&&x.connected!==false&&x.mapping==='standard');
    const out={gas:0,brake:0,steer:0,boom:0,bucket:0,load:false,dump:false,events:[],connected:!!p};
    const id=p?p.index+'-'+p.id:null;
    if(id!==this.id){
      if(this.id!==null)out.events.push('disconnect');
      if(p)out.events.push('connect');
      this.id=id;this.armed=false;this.last=[];
    }
    if(!p)return out;
    const down=Array.from(p.buttons,b=>b.pressed||b.value>.55);
    const a=p.axes,gas=axis(p.buttons[7]?.value,.06),brake=axis(p.buttons[6]?.value,.06);
    if(!enabled)this.armed=false;
    if(!this.armed){
      this.armed=enabled&&!down.some(Boolean)&&!gas&&!brake&&![0,1,2,3].some(i=>axis(a[i]));
      this.last=down;return out;
    }
    const names=['confirm','park','gear','cam',null,null,null,null,'production','map','walk','bank','ignition','lights','excavate','fleet'];
    if(powershift&&down[11]){
      names[11]=null;names[14]="rangeDown";names[15]="rangeUp";names[12]="rangeAuto";
    }
    names.forEach((name,i)=>{if(name&&down[i]&&!this.last[i])out.events.push(name)});
    this.last=down;
    return Object.assign(out,{gas,brake,steer:-axis(a[0]),walk:-axis(a[1]),boom:-axis(a[3]),bucket:-axis(a[2]),load:down[4],dump:down[5]});
  }
}
