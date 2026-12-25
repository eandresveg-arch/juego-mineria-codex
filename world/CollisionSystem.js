/**
 * Sistema de Colisiones Físicas y Transitabilidad (Superficie + Subterránea + Refugios + Excavación Dinámica)
 * Expone rawHalfWidth y rawHeight reales por tramo para que EquipmentPhysics evalúe
 * la envolvente dinámica articulada del Scooptram LHD (3.164 × 2.88 × 9.895 m).
 */
export class CollisionSystem {
  constructor(terrainGen, ugData, excavationSystem = null, infraList = []) {
    this.terrain = terrainGen;
    this.ug = ugData;
    this.excavation = excavationSystem;
    this.infra = infraList;
    this.playerRadius = 0.65;
    this.playerEyeHeight = 1.75;
    this.refugeDoorsOpen = new Map();
    // Broad phase: index passages with their actual width, including 26 m bays.
    this._edges=[];this._edgeGrid=new Map();this._cell=32;
    for(const seg of ugData.segments){
      if(seg.type==="raise")continue;
      const closed=seg.pts.length>2&&Math.hypot(seg.pts[0].x-seg.pts.at(-1).x,seg.pts[0].z-seg.pts.at(-1).z)<.02;
      const r=(seg.width||5)*.5+8;
      for(let i=1;i<seg.pts.length;i++){
        const a=seg.pts[i-1],b=seg.pts[i],edge={seg,a,b,first:i===1&&!closed&&seg.type!=="ramp"&&!seg.id.startsWith("gal_ppal_"),last:i===seg.pts.length-1&&!closed&&seg.type!=="ramp"};
        this._edges.push(edge);
        for(let gx=Math.floor((Math.min(a.x,b.x)-r)/this._cell);gx<=Math.floor((Math.max(a.x,b.x)+r)/this._cell);gx++)for(let gz=Math.floor((Math.min(a.z,b.z)-r)/this._cell);gz<=Math.floor((Math.max(a.z,b.z)+r)/this._cell);gz++){
          const key=gx+","+gz;if(!this._edgeGrid.has(key))this._edgeGrid.set(key,[]);this._edgeGrid.get(key).push(edge);
        }
      }
    }
  }

  setRefugeDoor(refugeId, open) {
    this.refugeDoorsOpen.set(refugeId, Boolean(open));
  }

  portalPosition(x,z){
    const {a,b}=this._edges[0],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
    return {along:((x-a.x)*dx+(z-a.z)*dz)/len,side:Math.abs((x-a.x)*dz-(z-a.z)*dx)/len};
  }

  findNearestUndergroundEnvelope(x, y, z) {
    let best=null,bestScore=Infinity,bestVert=Infinity,bestInside=false;
    const local=this._edgeGrid.get(Math.floor(x/this._cell)+","+Math.floor(z/this._cell));
    const edges=local?.length?local:this._edges;
    for(const {seg,a,b,first,last} of edges){
      const dx=b.x-a.x,dz=b.z-a.z,dy=b.y-a.y,len2=dx*dx+dz*dz;
      if(len2<.0001)continue;
      const len=Math.sqrt(len2),u=((x-a.x)*dx+(z-a.z)*dz)/len2,t=Math.max(0,Math.min(1,u));
      // The access ramp is straight. Only the span under the vehicle sets its floor.
      if(seg.id==="rampa_acceso"&&((u<0&&a!==seg.pts[0])||(u>1&&b!==seg.pts.at(-1))))continue;
      const px=a.x+dx*t,py=a.y+dy*t,pz=a.z+dz*t;
      const horizDist=Math.hypot(x-px,z-pz),vert=Math.abs(y-(py+this.playerEyeHeight));
      const hw=(seg.width||5)*.5,h=seg.height||5;
      let margin=hw-horizDist;
      // A dead-end is capped at its designed heading, not a semicircular
      // collision buffer beyond the visibly excavated face.
      if(first)margin=Math.min(margin,u*len);
      if(last)margin=Math.min(margin,(1-u)*len);
      if(seg.id==="rampa_acceso"&&a===this._edges[0].a&&u<0&&u*len>-18)margin=hw-Math.abs((x-a.x)*dz-(z-a.z)*dx)/len;
      const containing=margin>=-.035&&vert<3.5;
      const score=containing?(vert*3.8+horizDist*.12-margin*.84):horizDist+vert*.85+Math.max(0,-margin)*.7;
      // When two passages intersect, prefer a containing void over a narrow
      // nearest centerline; preserve vertical separation between levels.
      const better=containing!==bestInside?containing:
        containing&&Math.abs(vert-bestVert)>1.15?vert<bestVert:score<bestScore;
      if(!best||better){
        bestInside=containing;bestScore=score;bestVert=vert;
        best={kind:"tunnel",id:seg.id,levelId:seg.levelId,floorY:py,centerX:px,centerZ:pz,horizDist,
          rawHalfWidth:hw,rawHeight:h,halfWidth:hw-this.playerRadius,ceilingY:py+h-.35,
          wallMarginM:margin,verticalDiff:vert,turnout:seg.type==="turnout"};
      }
    }

    // Service niches now have real tunnel meshes; their labels are no longer
    // invisible circular driveable volumes. Refuges retain player interaction.
    let bestDist=best?best.horizDist:Infinity;
    for (const ref of this.ug.refuges) {
      const d = Math.hypot(x - ref.x, z - ref.z);
      if (d < 9.0 && Math.abs(y - (ref.y + this.playerEyeHeight)) < 4.5) {
        const open = this.refugeDoorsOpen.get(ref.id) !== false;
        if (open && Math.abs(x-ref.x)<1.5 && Math.abs(z-ref.z)<3.4) {
          bestDist = d;
          best = {
            kind: "refuge",
            id: ref.id,
            levelId: ref.levelId,
            floorY: ref.y + 0.35,
            centerX: ref.x,
            centerZ: ref.z,
            horizDist: d,
            rawHalfWidth: 5.0,
            rawHeight: 3.6,
            halfWidth: 4.5,
            ceilingY: ref.y + 3.2,
          };
        }
      }
    }

    if (this.excavation) {
      const cav = this.excavation.isInsideExcavatedVolume(x, y, z);
      if(cav?.underground){
        const dist=Math.hypot(x-cav.x,z-cav.z);
        const hw=Math.sqrt(Math.max(0,cav.radius**2-1.8**2));
        if(!bestInside||hw-dist>best.wallMarginM){
          const crown=Math.sqrt(Math.max(0,cav.radius**2-dist**2));
          return {kind:"excavated",id:cav.id,levelId:cav.levelId||best?.levelId,
            floorY:cav.y-1.8,ceilingY:cav.y+crown,rawHeight:1.8+crown,
            centerX:cav.x,centerZ:cav.z,horizDist:dist,rawHalfWidth:hw,
            halfWidth:hw-this.playerRadius,wallMarginM:hw-dist};
        }
      }else if (cav) {
        return {
          kind: "excavated",
          id: cav.id,
          levelId: "Excavación Dinámica",
          floorY: cav.y - cav.radius * 0.55,
          centerX: cav.x,
          centerZ: cav.z,
          horizDist: 0,
          rawHalfWidth: cav.radius,
          rawHeight: cav.radius * 1.4,
          halfWidth: cav.radius - 0.5,
          ceilingY: cav.y + cav.radius * 0.7,
        };
      }
    }

    return best;
  }

  resolvePlayerStep(pos, nextPos, isUndergroundMode = false) {
    const surfaceY = this.terrain.sampleHeight(nextPos.x, nextPos.z);
    const env = this.findNearestUndergroundEnvelope(nextPos.x, nextPos.y, nextPos.z);
    const portal=this.portalPosition(nextPos.x,nextPos.z);
    const inUG=env?.id==="rampa_acceso"&&portal.along<16
      ?portal.along>=0&&(isUndergroundMode||portal.side<env.halfWidth)
      :isUndergroundMode||(env&&env.horizDist<=env.halfWidth+2.2&&nextPos.y<surfaceY-2);

    if (inUG && env) {
      let rx = nextPos.x;
      let rz = nextPos.z;
      if (env.horizDist > env.halfWidth && env.horizDist > 0.001) {
        const scale = env.halfWidth / env.horizDist;
        rx = env.centerX + (nextPos.x - env.centerX) * scale;
        rz = env.centerZ + (nextPos.z - env.centerZ) * scale;
      }
      if(env.wallMarginM!==undefined&&env.wallMarginM<-.05&&env.horizDist<=env.rawHalfWidth){
        rx=pos.x;rz=pos.z;
      }
      const ry = Math.min(env.ceilingY, env.floorY + this.playerEyeHeight);
      return {
        x: rx,
        y: ry,
        z: rz,
        grounded: true,
        zoneKind: env.kind,
        laborId: env.id,
        levelId: env.levelId,
        collidedWall: env.horizDist > env.halfWidth || (env.wallMarginM!==undefined&&env.wallMarginM<0),
      };
    }

    let sx = Math.max(-2485, Math.min(2485, nextPos.x));
    let sz = Math.max(-2485, Math.min(2485, nextPos.z));
    let collidedBuilding = false;
    for (const b of this.infra) {
      if (b.w && b.d && b.type !== "dump") {
        const hw = b.w * 0.5 + this.playerRadius;
        const hd = b.d * 0.5 + this.playerRadius;
        if (Math.abs(sx - b.x) < hw && Math.abs(sz - b.z) < hd) {
          sx = pos.x;
          sz = pos.z;
          collidedBuilding = true;
          break;
        }
      }
    }

    const groundY = this.terrain.sampleHeight(sx, sz);
    return {
      x: sx,
      y: groundY + this.playerEyeHeight,
      z: sz,
      grounded: true,
      zoneKind: "surface",
      laborId: "Superficie",
      levelId: "Superficie",
      collidedWall: collidedBuilding,
    };
  }
}
