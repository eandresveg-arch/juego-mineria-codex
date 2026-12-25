import assert from "node:assert/strict";
import {installMiniMap,mapLevel} from "./ui/MiniMap.js";
const labels=[],angles=[],nodes={};
let clicks=0,top=246;
const ctx=new Proxy({fillText:(str)=>labels.push(str),rotate:a=>angles.push(a)},{get:(o,k)=>o[k]||(()=>{})});
globalThis.window={innerWidth:810,innerHeight:360,devicePixelRatio:3,addEventListener(){}};
const classList={contains:k=>["mobile-ui","visible"].includes(k)};
globalThis.document={body:{classList},getElementById:id=>nodes[id]??={
  classList,style:{},setAttribute(){},click(){clicks++},getContext:()=>ctx,
  getBoundingClientRect:()=>id==="mobile-bar"?{bottom:43,left:7}:id==="touch-left"?{height:200,top,right:145}:{height:0}
}};
const p={x:0,z:0,y:-50,yaw:1,levelId:"N-50",inUnderground:true};
const point={x:22,z:0,levelId:"N-50"};
const draw=installMiniMap({mine:{segments:[],refuges:[point]},road:[],routes:[],sites:[{x:60,z:0,id:"plant"}],
  materials:{piles:[{...point,remainingTonnes:12}],dumpZones:[point]},player:()=>p});
draw(0);assert.deepEqual(labels,["+","C","D","N","N-50"]);assert.equal(angles[0],-1);
assert.equal(nodes["mini-plan"].width,232);
draw(50);assert.equal(angles.length,1);
for(const depth of [0,50,100,150,200])assert.equal(mapLevel({...p,levelId:"ALL",y:-depth}),depth?"N-"+depth:"N0");
top=100;labels.length=0;p.inUnderground=false;draw(500);
assert.deepEqual(labels,["P","N","SUP"]);assert.ok(parseFloat(nodes.mini.style.left)>145);
nodes.mini.onclick();assert.equal(clicks,1);nodes["mini-toggle"].onclick();assert.equal(nodes.mini.hidden,true);
console.log("PASS nivel, rampa, orientación, símbolos, escala, frecuencia, joystick, apertura y ocultación");
