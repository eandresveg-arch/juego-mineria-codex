import { valueNoise3D } from "../core/noise.js";
import { WORLD_CONFIG } from "../config/worldConfig.js";

/**
 * Modelo Geológico Volumétrico Determinista (0 a -1,000 m de profundidad)
 * Simula pórfido cuprífero con zonas oxidadas, sulfuradas, alteración y litologías típicas de Chile.
 */
export const LITHOLOGIES = [
  { id: "andesita",     name: "Andesita",          density: 2.74, hardness: 0.72, color: "#6e655e" },
  { id: "granodiorita", name: "Granodiorita",      density: 2.68, hardness: 0.78, color: "#8c857d" },
  { id: "brecha",       name: "Brecha Hidrotermal",density: 2.62, hardness: 0.65, color: "#9c6d4d" },
  { id: "sedimentaria", name: "Roca Sedimentaria", density: 2.48, hardness: 0.48, color: "#a58e6f" },
  { id: "intrusivo",    name: "Intrusivo Porfírico",density: 2.71, hardness: 0.82, color: "#7f6a64" },
];

export class GeologicalModel {
  constructor(seed = WORLD_CONFIG.seed) {
    this.seed = seed;
  }

  sample(x, y, z) {
    const depth = Math.max(0, -y);
    const nLith = valueNoise3D(x * 0.0014, y * 0.0022, z * 0.0014, this.seed + 11);
    const nAlt  = valueNoise3D(x * 0.0026, y * 0.0031, z * 0.0026, this.seed + 43);
    const nFrac = valueNoise3D(x * 0.0055, y * 0.0055, z * 0.0055, this.seed + 89);

    // Pórfido Cu principal inclinado bajo la mina subterránea (+1120, -1060)
    const dxUG = (x - (1180 + depth * 0.18)) / 430;
    const dzUG = (z + 1060) / 390;
    const oreUG = Math.max(0, 1.0 - Math.hypot(dxUG, dzUG));

    // Cuerpo secundario superficial bajo el Rajo (-820, -480)
    const dxPit = (x + 820) / 560;
    const dzPit = (z + 480) / 480;
    const orePit = depth < 380 ? Math.max(0, 1.0 - Math.hypot(dxPit, dzPit)) * (1 - depth / 420) : 0;

    const oreBodyFactor = Math.max(oreUG, orePit);
    const cuGradePct = Math.max(0, (oreBodyFactor * 1.45 + nAlt * 0.28) * (oreBodyFactor > 0.2 ? 1 : 0.08));

    let lith;
    if (oreBodyFactor > 0.62) lith = LITHOLOGIES[2]; // Brecha hidrotermal
    else if (nLith > 0.35)    lith = LITHOLOGIES[4]; // Intrusivo porfírico
    else if (nLith > -0.1)    lith = LITHOLOGIES[1]; // Granodiorita
    else if (nLith > -0.45)   lith = LITHOLOGIES[0]; // Andesita
    else                      lith = LITHOLOGIES[3]; // Sedimentaria

    const zone =
      cuGradePct < 0.22 ? "esteril" :
      depth < 140 ? "oxidado" : "sulfurado";

    const fracturing = Math.min(1, Math.max(0, 0.42 + nFrac * 0.4 + (Math.abs(nAlt) > 0.6 ? 0.18 : 0)));
    const moisture   = Math.min(1, Math.max(0, (depth / 1000) * 0.65 + (fracturing - 0.3) * 0.35));

    return {
      x, y, z, depth,
      lithology: lith.id,
      lithologyName: lith.name,
      density: lith.density,
      hardness: lith.hardness,
      cuPct: Number(cuGradePct.toFixed(3)),
      auGpt: Number((cuGradePct * 0.28).toFixed(3)),
      moPct: Number((cuGradePct * 0.035).toFixed(4)),
      zone,
      fracturing: Number(fracturing.toFixed(2)),
      moisture: Number(moisture.toFixed(2)),
      excavationResistance: Number((lith.hardness * (1.15 - fracturing * 0.45)).toFixed(2)),
      virtualValueUsdT: Number((cuGradePct * 82.0).toFixed(2)),
    };
  }
}
