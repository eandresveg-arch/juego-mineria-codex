/**
 * Generador Procedural de Fortificación y Servicios Mineros (Instanciable)
 * Produce arreglos compactos de instancias (posición + tangente + tipo) para evitar miles de objetos individuales.
 * - Fortificación: pernos + planchuelas, malla electrosoldada, marcos metálicos, cables
 * - Servicios: manga de ventilación amarilla (corona izq.), tuberías agua/aire y bandeja eléctrica (caja der.), luminarias LED y cunetas
 */
export class FortificationAndServices {
  constructor(options = {}) {
    this.config = {
      enableBolts: true,
      enableArches: true,
      enableMesh: true,
      enableVentDuct: true,
      enablePipes: true,
      enableLights: true,
      boltSpacingM: 6.0,
      archSpacingM: 18.0,
      lightSpacingM: 28.0,
      ...options,
    };
  }

  buildForSegments(segmentMeshList) {
    const bolts = [];
    const arches = [];
    const ventDucts = [];
    const waterPipes = [];
    const airPipes = [];
    const powerTrays = [];
    const lights = [];

    for (const seg of segmentMeshList) {
      if (seg.type === "raise") continue;
      const pts = seg.samples;
      if (!pts || pts.length < 2) continue;

      const hw=(seg.width||5.2)*.5,h=seg.height||5;
      const wall=hw-.18,ductX=hw*.63;
      const roofY=x=>h*(.63+.37*Math.sqrt(Math.max(0,1-(x/hw)**2)));
      let accDist = 0;
      let nextBolt = 3.0;
      let nextArch = 9.0;
      let nextLight = 10.0;

      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
        const len = Math.hypot(dx, dy, dz) || 1;
        const tx = dx / len, ty = dy / len, tz = dz / len;
        // Right horizontal vector
        let rx = tz, rz = -tx;
        const rLen = Math.hypot(rx, rz) || 1;
        rx /= rLen; rz /= rLen;

        const mid = { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5, z: (a.z + b.z) * 0.5 };
        const yaw = Math.atan2(tx, tz);

        // 1. Ventilation flexible duct (upper-left crown, outside 4.2m vehicle clearance)
        if (this.config.enableVentDuct && (seg.type === "ramp" || seg.type === "transport" || seg.type === "production")) {
          ventDucts.push({
            x: mid.x - rx * ductX,
            y: mid.y + roofY(ductX)-.46,
            z: mid.z - rz * ductX,
            len,
            yaw,
            pitch: Math.asin(Math.max(-1, Math.min(1, ty))),
          });
        }

        // 2. Utility pipes & power tray (right wall, y = 2.2..3.1 m)
        if (this.config.enablePipes && seg.type !== "exploration") {
          waterPipes.push({ x: mid.x + rx * wall, y: mid.y + 2.25, z: mid.z + rz * wall, len, yaw });
          airPipes.push({   x: mid.x + rx * wall, y: mid.y + 2.65, z: mid.z + rz * wall, len, yaw });
          powerTrays.push({ x: mid.x + rx * (wall-.05), y: mid.y + 3.15, z: mid.z + rz * (wall-.05), len, yaw });
        }

        accDist += len;

        // 3. Rock bolts + faceplates (pernos + planchuelas)
        if (this.config.enableBolts && seg.fortType !== "roca_natural" && accDist >= nextBolt) {
          nextBolt += this.config.boltSpacingM;
          // 3 bolts across the crown arch
          (seg.type==="turnout"?[-.82,-.55,-.27,0,.27,.55,.82]:[-.67,0,.67]).map(v=>v*hw).forEach((offset, idx) => {
            const by = roofY(Math.abs(offset))-.07;
            bolts.push({
              x: b.x + rx * offset,
              y: b.y + by,
              z: b.z + rz * offset,
              nx: -rx * offset * 0.4,
              ny: -1,
              nz: -rz * offset * 0.4,
            });
          });
        }

        // 4. Steel arches (marcos metálicos) in ramps and high-stress zones
        if (this.config.enableArches && (seg.type === "ramp" || seg.fortType === "shotcrete") && accDist >= nextArch) {
          nextArch += this.config.archSpacingM;
          arches.push({ x: b.x, y: b.y, z: b.z, yaw, width:hw*2,height:h });
        }

        // 5. Industrial LED luminaires along crown
        if (this.config.enableLights && accDist >= nextLight) {
          nextLight += this.config.lightSpacingM;
          for(const off of seg.type==="turnout"?[-hw*.55,0,hw*.55]:[hw*.33])lights.push({x:b.x+rx*off,y:b.y+roofY(Math.abs(off))-.36,z:b.z+rz*off,levelId:seg.levelId});
        }
      }
    }

    return {
      bolts,
      arches,
      ventDucts,
      waterPipes,
      airPipes,
      powerTrays,
      lights,
      summary: {
        bolts: bolts.length,
        arches: arches.length,
        ventDuctSegments: ventDucts.length,
        pipeSegments: waterPipes.length + airPipes.length + powerTrays.length,
        lights: lights.length,
      },
    };
  }
}
