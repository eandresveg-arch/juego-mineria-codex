/**
 * Sistema de Excavación Dinámica Localizada ("Modo Excavación") — v4
 * - Conecta directamente con BlockModel y con MaterialSystem (generación de material fragmentado)
 * - Evita doble contabilización de bloques ya extraídos
 * - Conserva masa, densidad, litología, ley Cu y minerales secundarios (Mo/Au)
 */
import {TerrainGenerator} from "./TerrainGenerator.js";
export class ExcavationSystem {
  constructor(blockModel, onExcavateCallback = null) {
    this.blockModel = blockModel;
    this.terrain=new TerrainGenerator();
    this.onExcavate = onExcavateCallback;
    this.cavities = [];
    this.totalTonnage = 0;
  }

  setOnExcavate(cb) {
    this.onExcavate = cb;
  }

  excavateVolume(x, y, z, radius = 4.2) {
    // Evitar excavar exactamente sobre un bloque ya extraído para no duplicar masa
    const blk = this.blockModel ? this.blockModel.getBlock(x, y, z) : null;
    if (!blk || blk.extracted || !Number.isFinite(radius) || radius<=0 || radius>10 ||
        y>=this.terrain.sampleHeight(x,z) || this.cavities.some(c=>Math.hypot(x-c.x,y-c.y,z-c.z)<c.radius+radius)) {
      return null;
    }

    const id = `EXC-${this.cavities.length + 1}`;
    const density = blk ? blk.density : 2.7;
    // Integrate only solid rock using a regular midpoint grid near surfaces and existing workings.
    let solid=0,total=0;
    const n=16,step=2*radius/n;
    for(let i=0;i<n;i++)for(let k=0;k<n;k++){
      const dx=(i+.5)*step-radius,dz=(k+.5)*step-radius;
      const top=this.terrain.sampleHeight(x+dx,z+dz);
      for(let j=0;j<n;j++){
        const dy=(j+.5)*step-radius;
        if(dx*dx+dy*dy+dz*dz>radius*radius)continue;
        total++;
        if(y+dy<top && y+dy<=0 && y+dy>-1000 && Math.max(Math.abs(x+dx),Math.abs(z+dz))<2500 &&
           !this.isVoid?.(x+dx,y+dy,z+dz))solid++;
      }
    }
    if(!solid)return null;
    const volM3=Number((4/3*Math.PI*radius**3*solid/total).toFixed(2));
    const tonnage = Number((volM3 * density).toFixed(2));
    const cuPct = blk ? blk.cuPct : 0.25;
    const moPpm = blk && blk.moPpm !== undefined ? blk.moPpm : Number((cuPct * 180).toFixed(0));
    const auPpm = blk && blk.auPpm !== undefined ? blk.auPpm : Number((cuPct * 0.22).toFixed(3));

    if (this.blockModel) {
      this.blockModel.setExtracted(x, y, z, true);
    }

    const cavity = {
      id,
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
      z: Number(z.toFixed(2)),
      radius: Number(radius.toFixed(2)),
      volumeM3: volM3,
      density,
      tonnage,
      cuPct,
      secondaryMinerals: { moPpm, auPpm },
      lithology: blk ? blk.lithologyName : "Andesita",
      materialState: "fragmentado",
      materialSpawned: false,
      timestamp: Date.now(),
    };
    this.cavities.push(cavity);
    this.totalTonnage = Number((this.totalTonnage + tonnage).toFixed(2));

    if (typeof this.onExcavate === "function") {
      this.onExcavate(cavity);
      cavity.materialSpawned = true;
    }

    return cavity;
  }

  isInsideExcavatedVolume(x, y, z) {
    for (const c of this.cavities) {
      const dist = Math.hypot(x - c.x, y - c.y, z - c.z);
      if (dist <= c.radius - 0.35) return c;
    }
    return null;
  }

  exportState() {
    return {
      cavities: this.cavities.map(c => ({ ...c })),
      totalTonnage: this.totalTonnage,
    };
  }

  importState(data) {
    if (!data || !Array.isArray(data.cavities)) return;
    this.blockModel?.importModifications([]);
    this.cavities = data.cavities.map(c => ({ ...c }));
    this.totalTonnage = Number(data.totalTonnage || 0);
    if (this.blockModel) {
      for (const c of this.cavities) {
        this.blockModel.setExtracted(c.x, c.y, c.z, true);
      }
    }
  }
}
