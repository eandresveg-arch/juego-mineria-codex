// X este, -Z norte. La rampa comparte planta entre vueltas, por eso se filtra por cota.
export function mapLevel(p){
  if(!p.inUnderground)return "Superficie";
  if(/^N(0|-50|-100|-150|-200)$/.test(p.levelId))return p.levelId;
  const depth=Math.max(0,Math.min(4,Math.round(-p.y/50)));
  return depth?"N-"+depth*50:"N0";
}

export function installMiniMap({mine,road,routes,materials,sites,player,target=()=>null}){
  const $=id=>document.getElementById(id);
  const btn=$("mini"),canvas=$("mini-plan"),ctx=canvas.getContext("2d"),toggle=$("mini-toggle");
  let zoom=1,heading=false;
  const zoomKey=$("mini-zoom"),rotateKey=$("mini-heading");
  function prefs(){
    zoomKey.textContent="Zoom ×"+zoom;
    rotateKey.textContent=heading?"Rumbo arriba":"Norte arriba";
  }
  try{zoom=Number(localStorage.getItem("cg.zoom"))||1;heading=localStorage.getItem("cg.heading")==="1"}catch{}
  if(![.5,1,2].includes(zoom))zoom=1;
  prefs();
  zoomKey.onclick=()=>{zoom=zoom===2?.5:zoom*2;prefs();try{localStorage.setItem("cg.zoom",zoom)}catch{}};
  rotateKey.onclick=()=>{heading=!heading;prefs();try{localStorage.setItem("cg.heading",heading?"1":"0")}catch{}};
  let guide,path=[],refresh=0,dest;
  let enabled=true,last=-Infinity,size=0,nextLayout=0;
  try{enabled=localStorage.getItem("cg.mini")!=="off"}catch{}
  function sync(){
    btn.hidden=!enabled;
    toggle.textContent="Minimapa · "+(enabled?"Sí":"No");
    toggle.setAttribute("aria-pressed",String(enabled));
    nextLayout=0;
  }
  sync();
  toggle.onclick=()=>{
    enabled=!enabled;sync();
    try{localStorage.setItem("cg.mini",enabled?"on":"off")}catch{}
  };
  btn.onclick=()=>$("btn-world").click();
  function layout(){
    const mobile=document.body.classList.contains("mobile-ui");
    const rect=id=>$(id).getBoundingClientRect();
    const bar=rect(mobile?"mobile-bar":"top-bar");
    let top=bar.bottom+6,left=bar.left;
    for(const id of ["context-banner","machinery-hud","glb-warning-banner"]){
      const r=rect(id);
      if(r.height&&r.left<left+160&&r.top<top+70&&r.bottom>top)top=r.bottom+5;
    }
    const joy=rect("touch-left"),ranges=rect("ranges");
    const limit=joy.height&&$("touch-layer").classList.contains("visible")?Math.min(joy.top,ranges.height&&ranges.left<joy.right?ranges.top:joy.top)-6:window.innerHeight-70;
    const room=limit-top;
    // En horizontal corto se aprovecha el espacio junto al joystick.
    const compact=room<82&&window.innerWidth>540;
    if(compact)left=joy.right+6;
    size=Math.floor(Math.min(mobile?116:174,compact?90:room,window.innerWidth*.29));
    btn.hidden=size<52;
    if(btn.hidden)return;
    Object.assign(btn.style,{left:left+"px",top:top+"px",width:size+"px",height:size+"px"});
    const px=Math.round(size*Math.min(window.devicePixelRatio||1,2));
    if(canvas.width!==px)canvas.width=canvas.height=px;
  }
  window.addEventListener("resize",()=>{nextLayout=0});
  return now=>{
    if(!enabled||now-last<100)return;
    last=now;
    if(now>=nextLayout){layout();nextLayout=now+450}
    if(btn.hidden||!ctx)return;
    const p=player(),level=mapLevel(p),ug=p.inUnderground;
    const range=ug?95:460,scale=80*zoom/range;
    const sn=heading?Math.sin(p.yaw):0,cs=heading?Math.cos(p.yaw):1;
    const X=q=>80+((q.x-p.x)*cs-(q.z-p.z)*sn)*scale,Y=q=>80+((q.x-p.x)*sn+(q.z-p.z)*cs)*scale;
    const factor=canvas.width/160;
    ctx.setTransform(factor,0,0,factor,0,0);
    ctx.clearRect(0,0,160,160);
    ctx.lineCap=ctx.lineJoin="round";
    function line(pts,color,width,ramp=false){
      ctx.beginPath();let active=false;
      for(const q of pts){
        if(ramp&&Math.abs(q.y-p.y)>24){active=false;continue}
        if(active)ctx.lineTo(X(q),Y(q));else ctx.moveTo(X(q),Y(q));
        active=true;
      }
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
    }
    function mark(q,color,symbol){
      const x=X(q),y=Y(q);
      if(Math.hypot(x-80,y-80)>76)return;
      ctx.beginPath();ctx.arc(x,y,7,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();
      ctx.fillStyle="#08131e";ctx.font="bold 11px sans-serif";ctx.textAlign="center";ctx.fillText(symbol,x,y+4);
    }
    if(ug){
      for(const s of mine.segments){
        const ramp=s.type==="ramp";
        if(!ramp&&s.levelId!==level)continue;
        const bay=s.type==="turnout";
        line(s.pts,ramp?"#e1ad61":bay?"#48b9ca":"#8999a7",bay?12:6,ramp);
      }
      for(const r of mine.refuges)if(r.levelId===level)mark(r,"#68e4ac","+");
    }else{
      for(const path of routes)line(path,"#839398",3);
      line(road,"#e1ad61",4);
      for(const d of sites)if(!d.ug)mark(d,"#d5e2ef",({portal:"N0",plant:"P",workshop:"T",dump:"B",mills:"M",fuel:"F",lookout:"V",camp:"K"})[d.id]||"R");
    }
    const goal=target();
    if(goal&&ug){
      guide??=galleryGuide(mine);
      if(goal!==dest||now>=refresh){dest=goal;path=guide(p,goal);refresh=now+500}
      if(path.length)line(path,"#f9e661",3,true);
      if(Math.abs(p.y-goal.y)<15)mark(goal,"#fff49a","◎");
    }
    for(const q of materials.piles.values())if(q.levelId===level&&q.remainingTonnes>.01)mark(q,"#ffc063","C");
    for(const q of materials.dumpZones.values())if(q.levelId===level)mark(q,"#79e7a6","D");
    ctx.save();ctx.translate(80,80);ctx.rotate(heading?0:-p.yaw);
    ctx.beginPath();ctx.moveTo(0,-12);ctx.lineTo(8,9);ctx.lineTo(0,5);ctx.lineTo(-8,9);ctx.closePath();
    ctx.strokeStyle="#03101b";ctx.lineWidth=3;ctx.stroke();ctx.fillStyle="#55e6ff";ctx.fill();ctx.restore();
    ctx.textAlign="center";ctx.font="bold 14px sans-serif";ctx.fillStyle="#fff";
    for(const [label,y] of [ [heading?String((Math.round(-p.yaw*180/Math.PI)%360+360)%360)+"°":"N",19],[ug?level:"SUP",150]]){
      ctx.strokeStyle="#091320";ctx.lineWidth=4;ctx.strokeText(label,80,y);ctx.fillText(label,80,y);
    }
  };
}

// Build a centreline graph once. Links need both horizontal and vertical proximity,
// so a route cannot jump from one turn of the spiral to a different elevation.
export function galleryGuide(mine){
  const nodes=[],grid=new Map(),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  for(const seg of mine.segments){
    if(seg.type==="raise")continue;
    let last;
    for(let i=1;i<seg.pts.length;i++){
      const a=seg.pts[i-1],b=seg.pts[i],n=Math.max(1,Math.ceil(dist(a,b)/3));
      for(let j=i===1?0:1;j<=n;j++){
        const p={x:a.x+(b.x-a.x)*j/n,y:a.y+(b.y-a.y)*j/n,z:a.z+(b.z-a.z)*j/n,links:[],seg};
        const link=q=>{p.links.push(q);q.links.push(p)};
        if(last)link(last);
        const x=Math.floor(p.x/5),z=Math.floor(p.z/5);
        for(let u=x-1;u<=x+1;u++)for(let v=z-1;v<=z+1;v++)
          for(const q of grid.get(u+","+v)||[])
            if(q.seg!==seg&&Math.abs(p.y-q.y)<1.5&&dist(p,q)<4.5)link(q);
        const k=x+","+z;if(!grid.has(k))grid.set(k,[]);
        grid.get(k).push(p);nodes.push(p);last=p;
      }
    }
  }
  function nearest(p){
    let min=Infinity,near;
    for(const q of nodes){
      const d=(q.x-p.x)**2+(q.z-p.z)**2+4*(q.y-p.y)**2;
      if(d<min){min=d;near=q}
    }
    return near;
  }
  let end;
  return (p,target)=>{
    const a=nearest(p),b=nearest(target);
    if(!a||!b)return [];
    if(end!==b){
      end=b;
      for(const n of nodes){n.cost=Infinity;n.next=null}
      b.cost=0;
      const queue=[b];
      for(let i=0;i<queue.length;i++){
        const u=queue[i];
        for(const v of u.links){
          const cost=u.cost+dist(u,v);
          if(cost+.0001<v.cost){v.cost=cost;v.next=u;queue.push(v)}
        }
      }
    }
    if(!Number.isFinite(a.cost))return [];
    const path=[p];for(let n=a;n;n=n.next)path.push(n);
    path.push(target);return path;
  };
}
