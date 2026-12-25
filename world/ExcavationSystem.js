/**
 * Sistema de Excavación Dinámica Localizada ("Modo Excavación") — v4
 * - Conecta directamente con BlockModel y con MaterialSystem (generación de material fragmentado)
 * - Evita doble contabilización de bloques ya extraídos
 * - Conserva masa, densidad, litología, ley Cu y minerales secundarios (Mo/Au)
 */
export class ExcavationSystem {
  constructor(blockModel, onExcavateCallback = null) {
    this.blockModel = blockModel;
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
    if (blk && blk.extracted) {
      return null;
    }

    const id = `EXC-${this.cavities.length + 1}`;
    const density = blk ? blk.density : 2.7;
    const volM3 = Number(((4 / 3) * Math.PI * Math.pow(radius, 3)).toFixed(2));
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
    this.cavities = data.cavities.map(c => ({ ...c }));
    this.totalTonnage = Number(data.totalTonnage || 0);
    if (this.blockModel) {
      for (const c of this.cavities) {
        this.blockModel.setExtracted(c.x, c.y, c.z, true);
      }
    }
  }
}
