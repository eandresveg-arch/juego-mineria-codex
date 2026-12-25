import { WORLD_CONFIG } from "../config/worldConfig.js";
import { valueNoise3D } from "../core/noise.js";

/**
 * Generador de Mina Subterránea Interconectada (Nivel 0 Portal → Nivel -200 m)
 * Conserva íntegramente todas las labores v1/v2/v3 e incorpora en v4:
 * - Sector de Entrenamiento Operativo LHD integrado en Nivel -50 (galería, curva amplia,
 *   intersección reconstruida con sobreancho 6.4 m, rampa corta, estocada estacionamiento,
 *   acopio inicial de material fragmentado y punto de descarga)
 */
export class UndergroundMineGenerator {
  constructor(seed = WORLD_CONFIG.seed) {
    this.seed = seed;
    this.cfg = WORLD_CONFIG.underground;
    this.segments = [];
    this.stopes = [];
    this.alcoves = [];
    this.refuges = [];
    this.maneuverBays = [];
    this.trainingSector = null;
    this.totalLinearMeters = 0;
  }

  generate() {
    this.segments = [];
    this.stopes = [];
    this.alcoves = [];
    this.refuges = [];
    this.maneuverBays = [];

    const p = this.cfg.portal;
    const cx = this.cfg.spiralCenter.x;
    const cz = this.cfg.spiralCenter.z;
    const R = this.cfg.spiralRadiusM;

    // 1. Rampa Principal de Acceso desde Portal (480, 0, -560) hasta espiral
    const portalApproach = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      portalApproach.push({
        x: p.x + (cx - R - p.x) * t,
        y: 0 - 30 * t,
        z: p.z + (cz - p.z) * t,
      });
    }
    this._addSegment("rampa_acceso", "ramp", "N0", portalApproach, this.cfg.rampSectionM.width, this.cfg.rampSectionM.height, "shotcrete");

    // 2. Rampa Helicoidal principal bajando hasta -200 m (pendiente ~11%)
    const spiralPts = [];
    const totalDrop = 170;
    const turns = 1.9;
    const steps = 96;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = Math.PI + t * turns * Math.PI * 2;
      spiralPts.push({
        x: cx + Math.cos(a) * R,
        y: -30 - t * totalDrop,
        z: cz + Math.sin(a) * R,
      });
    }
    this._addSegment("rampa_helicoidal", "ramp", "ALL", spiralPts, this.cfg.rampSectionM.width, this.cfg.rampSectionM.height, "mixto");

    // 3. Galerías horizontales únicas por nivel (circuitos + frentes de expansión)
    const levelConfigs = [
      { id: "N-50",  y: -50,  loopX: 290, loopZ: 170, angle: 0.1,  stopeCount: 1 },
      { id: "N-100", y: -100, loopX: 350, loopZ: 210, angle: -0.15, stopeCount: 3 },
      { id: "N-150", y: -150, loopX: 390, loopZ: 240, angle: 0.08, stopeCount: 4 },
      { id: "N-200", y: -200, loopX: 430, loopZ: 260, angle: -0.06, stopeCount: 2 },
    ];

    const stopeStates = ["en_produccion", "vacio", "mineral_fragmentado", "agotado", "relleno", "futuro"];

    let stopeIdx = 1;
    let refugeIdx = 1;

    levelConfigs.forEach((lv, lIdx) => {
      const t = (-lv.y-30)/totalDrop;
      const k=Math.min(steps-1,Math.floor(t*steps)), f=t*steps-k;
      const a=spiralPts[k],b=spiralPts[k+1];
      const joint={x:a.x+(b.x-a.x)*f,y:lv.y,z:a.z+(b.z-a.z)*f};
      // Drive from the spiral towards its interior, then east to the main drift.
      const radial=Math.atan2(joint.z-cz,joint.x-cx);
      const connector=[joint,{x:cx+Math.cos(radial)*(R-30),y:lv.y,z:cz+Math.sin(radial)*(R-30)},{x:cx+R,y:lv.y,z:cz}];
      this._addSegment(`enlace_${lv.id}`,"ramp",lv.id,connector,8.5,6.2,"shotcrete");
      const basePts = [
        { x: cx + R, y: lv.y, z: cz },
        { x: cx + R + 180, y: lv.y, z: cz },
        { x: cx + R + lv.loopX, y: lv.y, z: cz + Math.sin(lv.angle) * 90 },
      ];
      this._addSegment(`gal_ppal_${lv.id}`, "transport", lv.id, basePts, 8.0, 6.2, lIdx < 2 ? "shotcrete" : "pernos_malla");

      const x0 = cx + R + 140;
      const x1 = cx + R + lv.loopX;
      const z0 = cz - lv.loopZ * 0.5;
      const z1 = cz + lv.loopZ * 0.5;
      // Reconstrucción geométrica localizada de esquinas del circuito con chaflán de 14 m
      // para garantizar radio de giro del LHD (9.895 m) sin interferencia de cajas
      const ch = 22;
      const loopPts = [
        { x: x0 + ch, y: lv.y, z: z0 },
        { x: x1 - ch, y: lv.y, z: z0 },
        { x: x1,      y: lv.y, z: z0 + ch },
        { x: x1,      y: lv.y, z: z1 - ch },
        { x: x1 - ch, y: lv.y, z: z1 },
        { x: x0 + ch, y: lv.y, z: z1 },
        { x: x0,      y: lv.y, z: z1 - ch },
        { x: x0,      y: lv.y, z: z0 + ch },
        { x: x0 + ch, y: lv.y, z: z0 },
      ];
      this._addSegment(`circuito_${lv.id}`, "production", lv.id, loopPts, 7.8, 6.1, "pernos_malla");

      const expPts = [
        { x: x1, y: lv.y, z: cz },
        { x: x1 + 110 + lIdx * 20, y: lv.y, z: cz + (lIdx % 2 === 0 ? -45 : 55) },
      ];
      this._addSegment(`exp_${lv.id}`, "exploration", lv.id, expPts, 7.2, 6.0, "roca_natural");
      const fx=x0+(x1-x0)*.45;
      this._addSegment("avance_"+lv.id,"exploration",lv.id,[{x:fx,y:lv.y,z:z0},{x:fx,y:lv.y,z:z0-86}],8.2,6.3,"roca_natural");

      for (let s = 0; s < lv.stopeCount; s++) {
        const frac = (s + 1) / (lv.stopeCount + 1);
        const sx = x0 + (x1 - x0) * frac;
        const crosscutPts = [
          { x: sx, y: lv.y, z: z0 },
          { x: sx, y: lv.y, z: z1 },
        ];
        this._addSegment(`crucero_${lv.id}_${s + 1}`, "crosscut", lv.id, crosscutPts, 7.2, 6.0, "roca_natural");

        this.stopes.push({
          id: `CS-${String(stopeIdx).padStart(2, "0")}`,
          name: `Caserón ${stopeIdx} (${lv.id})`,
          levelId: lv.id,
          x: sx,
          y: lv.y + 12,
          z: cz + (s % 2 === 0 ? -38 : 38),
          w: 12 + (stopeIdx % 3) * 4,
          l: 28 + (stopeIdx % 4) * 6,
          h: 20 + (stopeIdx % 3) * 6,
          state: stopeStates[(stopeIdx - 1) % stopeStates.length],
        });
        stopeIdx++;
      }

      const alcoveTypes = ["estacionamiento", "electrica", "bombeo", "ventilacion", "mantenimiento"];
      alcoveTypes.forEach((t, aIdx) => {
        const ax = x0 + 20 + aIdx * (x1-x0-40)/4;
        const az = z1 + 26;
        this._addSegment(`estocada_${lv.id}_${t}`,"alcove",lv.id,[{x:ax,y:lv.y,z:z1},{x:ax,y:lv.y,z:az+5}],7.8,6.1,"shotcrete");
        this.alcoves.push({ id: `EST_${lv.id}_${t}`, type: t, levelId: lv.id, x: ax, y: lv.y, z: az });
      });

      this._addSegment(`estocada_refugio_${lv.id}`,"alcove",lv.id,[{x:x0+45,y:lv.y,z:z0},{x:x0+45,y:lv.y,z:z0-34}],7.2,6.0,"shotcrete");
      this.refuges.push({
        id: `REF-${String(refugeIdx).padStart(2, "0")}`,
        code: `R-${refugeIdx}`,
        levelId: lv.id,
        x: x0 + 45,
        y: lv.y,
        z: z0 - 24,
      });
      refugeIdx++;

      // Four clear maneuver chambers per production level, independent of
      // equipment/service niches. A full-width mouth connects to existing haulage.
      this._addManeuverBay(lv.id,"ACCESO",{x:cx+R+30,y:lv.y,z:cz},0,1);
      this._addManeuverBay(lv.id,"NORTE",{x:x0+(x1-x0)*.72,y:lv.y,z:z0},0,-1);
      this._addManeuverBay(lv.id,"ESTE",{x:x1,y:lv.y,z:cz+lv.loopZ*.28},1,0);
      const ea=expPts[0],eb=expPts[1],edx=eb.x-ea.x,edz=eb.z-ea.z,el=Math.hypot(edx,edz);
      this._addManeuverBay(lv.id,"FRENTE",{x:ea.x+edx*.62,y:lv.y,z:ea.z+edz*.62},edz/el,-edx/el);
    });
    // Lay-bys on the access ramp and on the outside of the spiral, avoiding
    // the entrance and level connections. Bay floor matches the ramp at mouth.
    for(const [n,t] of [.40,.75].entries()){
      const k=Math.round(16*t),p=portalApproach[k],dx=portalApproach[k+1].x-portalApproach[k-1].x,dz=portalApproach[k+1].z-portalApproach[k-1].z,l=Math.hypot(dx,dz);
      this._addManeuverBay("N0","RAMPA-"+(n+1),p,-dz/l,dx/l);
    }
    for(const [n,k] of [9,22,36,50,64,79].entries()){
      const p=spiralPts[k],dx=p.x-cx,dz=p.z-cz,l=Math.hypot(dx,dz);
      this._addManeuverBay("ALL","ESPIRAL-"+(n+1),p,dx/l,dz/l);
    }

    // 4. Sector de Entrenamiento Operativo LHD en Nivel -50 (integrado a gal_ppal_N-50)
    // Galería recta + curva amplia + intersección reconstruida (6.4 m) + rampa corta + estocada
    const trY = -50;
    const trPts = [
      { x: cx + R + 82,  y: trY, z: cz },
      { x: cx + R + 105, y: trY, z: cz - 14 },
      { x: cx + R + 118, y: trY, z: cz - 38 },
      { x: cx + R + 118, y: trY, z: cz - 68 },
    ];
    this._addSegment("gal_entrenamiento_N50", "training", "N-50", trPts, 8.0, 6.2, "shotcrete");

    // Intersección reconstruida con sobreancho (6.4 m) hacia estocada de descarga y rampa corta (-7%)
    const trBranch = [
      { x: cx + R + 82,  y: trY,      z: cz },
      { x: cx + R + 92,  y: trY,      z: cz + 18 },
      { x: cx + R + 112, y: trY - 2.2, z: cz + 44 },
    ];
    this._addSegment("rampa_entrenamiento_N50", "training_ramp", "N-50", trBranch, 8.5, 6.2, "shotcrete");

    this.alcoves.push({
      id: "EST_ENTRENAMIENTO_PARKING_N50",
      type: "estacionamiento",
      levelId: "N-50",
      x: cx + R + 22,
      y: trY,
      z: cz + 10,
    });

    this.trainingSector = {
      levelId: "N-50",
      name: "Sector Entrenamiento LHD — Nivel -50",
      parkingPos: { x: cx + R + 30, y: trY, z: cz, yaw: -Math.PI * 0.5 },
      muckPilePos: { x: cx + R + 118, y: trY, z: cz - 62 },
      dumpPointPos: { x: cx + R + 108, y: trY - 1.9, z: cz + 40 },
      intersectionPos: { x: cx + R + 82, y: trY, z: cz },
      markers: [
        { id: "MK-1", label: "1. Estacionamiento LHD", x: cx + R + 30, y: trY, z: cz },
        { id: "MK-2", label: "2. Intersección Ampliada (8.5 m)", x: cx + R + 82, y: trY, z: cz },
        { id: "MK-3", label: "3. Curva Amplia N-50", x: cx + R + 108, y: trY, z: cz - 24 },
        { id: "MK-4", label: "4. Acopio Mineral Fragmentado (180 t)", x: cx + R + 118, y: trY, z: cz - 62 },
        { id: "MK-5", label: "5. Punto Descarga / Transferencia N-50", x: cx + R + 108, y: trY - 1.9, z: cz + 40 },
      ],
    };

    // 5. Chimenea de ventilación vertical conectando N-200 -> Superficie
    const v = this.cfg.ventilationRaise;
    this._addSegment("chimenea_vent", "raise", "ALL", [
      { x: v.x, y: -200, z: v.z },
      { x: v.x, y: 120,  z: v.z },
    ], 5.0, 5.0, "roca_natural");

    this.totalLinearMeters = this.segments.reduce((acc, seg) => acc + seg.lengthM, 0);
    return {
      segments: this.segments,
      stopes: this.stopes,
      alcoves: this.alcoves,
      refuges: this.refuges,
      maneuverBays: this.maneuverBays,
      trainingSector: this.trainingSector,
      totalLinearMeters: Math.round(this.totalLinearMeters),
      totalLinearKm: Number((this.totalLinearMeters / 1000).toFixed(2)),
    };
  }

  _addManeuverBay(levelId,code,mouth,dx,dz){
    const {width,height,length}=this.cfg.maneuverBay, norm=Math.hypot(dx,dz)||1;
    dx/=norm;dz/=norm;
    const end={x:mouth.x+dx*length,y:mouth.y,z:mouth.z+dz*length};
    const id=`maniobra_${levelId}_${code}`;
    this._addSegment(id,"turnout",levelId,[{...mouth},end],width,height,"pernos_malla");
    this.maneuverBays.push({id,levelId,code,mouth:{...mouth},end,dx,dz,width,height,length,
      x:mouth.x+dx*length*.58,y:mouth.y,z:mouth.z+dz*length*.58,
      yaw:Math.atan2(-dx,-dz)});
  }

  _addSegment(id, type, levelId, pts, width, height, fortType) {
    // Keep survey tie-ins, the spiral, portal, training stations and working
    // faces fixed. All consumers (rock, supports, collision, GPS) share the axis.
    if(["exploration","transport","crosscut","production","alcove"].includes(type)){
      const source=pts;
      pts=[source[0]];
      let phase=0;
      for(const ch of id)phase=(phase*31+ch.charCodeAt(0))%997;
      for(let k=1;k<source.length;k++){
        const a=source[k-1],b=source[k],dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz);
        const count=Math.max(1,Math.ceil(L/9));
        const amp=id.startsWith("avance_")?.37:Math.min(type==="alcove"?.44:1.65,L*.016);
        for(let n=1;n<count;n++){
          const f=n/count,t=f*L;
          const wave=.77*Math.sin(t*.063+phase)+.26*Math.sin(t*.142+phase*.7)+.12*Math.cos(t*.21+phase);
          const lock=type==="crosscut"?Math.min(1,Math.max(0,(Math.abs(a.z+dz*f-this.cfg.spiralCenter.z)-68)/15)):1;
          const drift=lock*amp*wave*Math.sin(f*Math.PI)**2;
          pts.push({x:a.x+dx*f+dz/L*drift,y:a.y+(b.y-a.y)*f,z:a.z+dz*f-dx/L*drift});
        }
        pts.push(b);
      }
    }
    let lengthM = 0;
    for (let i = 1; i < pts.length; i++) {
      lengthM += Math.hypot(
        pts[i].x - pts[i - 1].x,
        pts[i].y - pts[i - 1].y,
        pts[i].z - pts[i - 1].z
      );
    }
    this.segments.push({ id, type, levelId, pts, width, height, fortType, lengthM });
  }

  sampleIrregularProfileRadius(angleRad, width = 5.0, height = 5.0, worldPos = { x: 0, y: 0, z: 0 }) {
    const hw = width * 0.5;
    const hh = height * 0.5;
    const cx = Math.cos(angleRad);
    const sy = Math.sin(angleRad);
    let rx, ry;
    if (sy < -0.35) {
      ry = -hh;
      rx = hw * Math.sign(cx);
    } else if (sy > 0.25) {
      rx = hw * cx;
      ry = hh * (0.62 + 0.38 * sy);
    } else {
      rx = hw * Math.sign(cx) * 0.96;
      ry = hh * sy;
    }
    const noise = valueNoise3D(worldPos.x * 0.35 + cx, worldPos.y * 0.35 + sy, worldPos.z * 0.35, this.seed + 303);
    const roughness = sy < -0.35 ? 0.08 : 0.28;
    return {
      dx: rx + cx * noise * roughness,
      dy: ry + sy * noise * roughness,
    };
  }
}
