import { fbm2D, ridged2D } from "../core/noise.js";
import { WORLD_CONFIG } from "../config/worldConfig.js";

/**
 * Generador de Terreno 5 × 5 km (Cordillera árida / centro-norte de Chile)
 * Incluye excavación del Rajo Abierto asimétrico con bancos de 15 m y plataformas industriales planas.
 */
export class TerrainGenerator {
  constructor(seed = WORLD_CONFIG.seed) {
    this.seed = seed;
    this.pit = WORLD_CONFIG.openPit;
  }

  sampleHeight(x, z) {
    // Base: cordón montañoso al Norte (-Z) descendiendo suavemente al valle Sur (+Z)
    let h = -22 + ((-z + 2500) / 5000) * 185;

    // Relieve natural (FBM + cordones angulosos tipo precordillera chilena)
    const macro = fbm2D(x * 0.00055, z * 0.00055, 5, 2.02, 0.5, this.seed);
    const ridge = ridged2D(x * 0.00048 + 4.1, z * 0.00048 - 2.3, 4, this.seed + 71);
    const detail = fbm2D(x * 0.0032, z * 0.0032, 3, 2.0, 0.45, this.seed + 211);
    h += macro * 135 + (ridge - 0.35) * 195 + detail * 14;

    // Cerro Gris Norte (-650, -1950) -> cota ~+360 m sobre Nivel 0
    const dPeakN = Math.hypot((x + 650) / 1050, (z + 1950) / 820);
    if (dPeakN < 1.3) h += Math.pow(1 - dPeakN / 1.3, 2) * 210;

    // Macizo Este sobre la mina subterránea (+1200, -1350) -> cobertura sólida sobre Nivel 0
    const dPeakE = Math.hypot((x - 1200) / 980, (z + 1350) / 860);
    if (dPeakE < 1.35) h += Math.pow(1 - dPeakE / 1.35, 1.8) * 185;

    // Quebrada seca cruzando sur-oeste
    const gully = Math.exp(-Math.pow((x + 1280 + Math.sin(z * 0.0014) * 220) / 160, 2));
    h -= gully * 32;

    // Suavizar zona del Barrio Industrial/Cívico (Sur) y Planta (Centro-Este)
    h = this._blendFlatPad(h, x, z, -200, 1750, 760, 560, -35, 260);  // Barrio industrial y cívico
    h = this._blendFlatPad(h, x, z, 860, 580, 920, 420, -18, 220);    // Corredor planta / correas
    h = this._blendFlatPad(h, x, z, 480, -560, 140, 120, 0, 110);     // Plaza Portal Nivel 0

    // Botadero de Estéril Oeste (-1780, +1000)
    const dDump = Math.hypot((x + 1780) / 420, (z - 1000) / 340);
    if (dDump < 1.0) {
      const steps = Math.floor((1 - dDump) * 3.5);
      h = Math.max(h, -42 + steps * 16);
    }

    // Tranque de Relaves Sureste (+1850, +1760)
    const dTail = Math.hypot((x - 1850) / 520, (z - 1760) / 380);
    if (dTail < 1.0) {
      const rim = Math.min(1, dTail / 0.72);
      const target = dTail < 0.72 ? -105 : -105 + (rim - 0.72) * 85;
      h = h * Math.max(0, dTail - 0.78) * 3.5 + target * (1 - Math.max(0, dTail - 0.78) * 3.5);
    }

    // Rajo Abierto Asimétrico Cerro Gris (-820, -480)
    const dx = x - this.pit.centerX;
    const dz = z - this.pit.centerZ;
    // Deformación asimétrica (NO es un cráter circular perfecto)
    const angle = Math.atan2(dz, dx);
    const warp = 1.0 + 0.14 * Math.sin(angle * 2 + 0.6) + 0.08 * Math.cos(angle * 3 - 0.4);
    const nd = Math.hypot(dx / ((this.pit.lengthX * 0.5) * warp), dz / ((this.pit.widthZ * 0.5) * warp));
    if (nd < 1.0) {
      const totalDepth = this.pit.maxDepthM;
      const benchH = this.pit.benchHeightM;
      const rawDrop = Math.pow(1 - nd, 1.08) * totalDepth;
      const benchDrop = Math.floor(rawDrop / benchH) * benchH;
      const frac = (rawDrop % benchH) / benchH;
      const terracedDrop = benchDrop + (frac > 0.68 ? ((frac - 0.68) / 0.32) * benchH : 0);
      const pitY = this.pit.rimOffsetY - terracedDrop;
      h = Math.min(h, pitY);
    }

    return h;
  }

  _blendFlatPad(currentH, x, z, cx, cz, hw, hd, targetY, feather) {
    const dx = Math.max(0, Math.abs(x - cx) - hw);
    const dz = Math.max(0, Math.abs(z - cz) - hd);
    const dist = Math.hypot(dx, dz);
    if (dist >= feather) return currentH;
    const t = dist / feather;
    const smooth = t * t * (3 - 2 * t);
    return targetY * (1 - smooth) + currentH * smooth;
  }

  sampleSlopeAndColor(x, z, h, eps = 6) {
    const hx = this.sampleHeight(x + eps, z) - h;
    const hz = this.sampleHeight(x, z + eps) - h;
    const slope = Math.hypot(hx, hz) / eps; // ~tan(angle)

    // Rajo: tonos roca expuesta, ocre/mineralizado y óxido de cobre
    const ndPit = Math.hypot((x - this.pit.centerX) / 760, (z - this.pit.centerZ) / 610);
    if (ndPit < 0.96) {
      if (ndPit < 0.45 && Math.sin(x * 0.015 + z * 0.012) > 0.1) return [0.58, 0.41, 0.27]; // Mineral oxidado/cobre
      return slope > 0.6 ? [0.44, 0.37, 0.32] : [0.56, 0.47, 0.38];
    }

    // Relaves
    const dTail = Math.hypot((x - 1850) / 480, (z - 1760) / 350);
    if (dTail < 0.72) return [0.16, 0.34, 0.44]; // Laguna aguas claras
    if (dTail < 0.96) return [0.52, 0.50, 0.46]; // Muro arenas

    // Material según pendiente y elevación (cordillera semiárida norte de Chile)
    if (slope > 0.75) return [0.38, 0.34, 0.31];       // Afloramiento rocoso oscuro
    if (h > 220)      return [0.52, 0.46, 0.40];       // Cumbres secas
    if (h < -25)      return [0.60, 0.51, 0.39];       // Valle / sedimento árido
    return [0.54, 0.44, 0.34];                         // Ladera semiárida
  }
}
