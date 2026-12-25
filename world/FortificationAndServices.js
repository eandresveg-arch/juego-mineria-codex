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
            x: mid.x - rx * 1.65,
            y: mid.y + 4.25,
            z: mid.z - rz * 1.65,
            len,
            yaw,
            pitch: Math.asin(Math.max(-1, Math.min(1, ty))),
          });
        }

        // 2. Utility pipes & power tray (right wall, y = 2.2..3.1 m)
        if (this.config.enablePipes && seg.type !== "exploration") {
          waterPipes.push({ x: mid.x + rx * 2.25, y: mid.y + 2.25, z: mid.z + rz * 2.25, len, yaw });
          airPipes.push({   x: mid.x + rx * 2.25, y: mid.y + 2.65, z: mid.z + rz * 2.25, len, yaw });
          powerTrays.push({ x: mid.x + rx * 2.20, y: mid.y + 3.15, z: mid.z + rz * 2.20, len, yaw });
        }

        accDist += len;

        // 3. Rock bolts + faceplates (pernos + planchuelas)
        if (this.config.enableBolts && seg.fortType !== "roca_natural" && accDist >= nextBolt) {
          nextBolt += this.config.boltSpacingM;
          // 3 bolts across the crown arch
          [-1.7, 0, 1.7].forEach((offset, idx) => {
            const by = idx === 1 ? 4.85 : 4.25;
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
          arches.push({ x: b.x, y: b.y, z: b.z, yaw });
        }

        // 5. Industrial LED luminaires along crown
        if (this.config.enableLights && accDist >= nextLight) {
          nextLight += this.config.lightSpacingM;
          lights.push({ x: b.x + rx * 0.75, y: b.y + 4.55, z: b.z + rz * 0.75, levelId: seg.levelId });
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
