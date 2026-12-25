/**
 * Sistema de Material Fragmentado y Acopios (MaterialSystem — v4)
 * - Conecta directamente con ExcavationSystem para convertir cada excavación en un acopio fragmentado
 * - Conserva estrictamente masa (t), volumen (m³), densidad, litología, ley Cu (%) y minerales secundarios (Mo/Au)
 * - Impide doble contabilización y creación/desaparición arbitraria de masa
 * - Administra puntos de descarga subterráneos y superficiales (stockpiles de mineral y estéril)
 */
export const ORE_CUTOFF_CU_PCT = 0.30;

export class MaterialSystem {
  constructor(trainingSector = null) {
    this.piles = new Map();      // pileId -> MuckPile
    this.dumpZones = new Map();  // zoneId -> DumpZone
    this.nextPileSeq = 1;
    this.initialSeededTonnes = 0;
    this.initialSeededCuTonnes = 0;
    this.excavatedTonnes = 0;
    this.excavatedCuTonnes = 0;

    this._initDefaultDumpZones(trainingSector);
    if (trainingSector) {
      this.seedTrainingMuckPile(trainingSector);
    }
  }

  _initDefaultDumpZones(trainingSector) {
    const trDump = trainingSector?.dumpPointPos || { x: 1168, y: -51.9, z: -980 };
    const zones = [
      {
        id: "DESCARGA_ENTRENAMIENTO_N50",
        name: "Punto de Transferencia N-50 (Entrenamiento)",
        kind: "transfer_point",
        expectedType: "mineral",
        levelId: "N-50",
        x: trDump.x,
        y: trDump.y,
        z: trDump.z,
        radiusM: 7.5,
      },
      {
        id: "EST_ACOPIO_N50",
        name: "Estocada de Acopio Mineral N-50",
        kind: "underground_alcove",
        expectedType: "mineral",
        levelId: "N-50",
        x: 1260,
        y: -50,
        z: -909,
        radiusM: 8.0,
      },
      {
        id: "EST_ACOPIO_N100",
        name: "Estocada de Transferencia N-100",
        kind: "underground_alcove",
        expectedType: "mineral",
        levelId: "N-100",
        x: 1260,
        y: -100,
        z: -889,
        radiusM: 8.0,
      },
      {
        id: "STOCKPILE_MINERAL_SUP",
        name: "Stockpile de Mineral (Chancado Superficie)",
        kind: "surface_ore_stockpile",
        expectedType: "mineral",
        levelId: "Superficie",
        x: 520,
        y: -18,
        z: 580,
        radiusM: 18.0,
      },
      {
        id: "BOTADERO_ESTERIL_SUP",
        name: "Stockpile / Botadero de Estéril Oeste",
        kind: "surface_waste_dump",
        expectedType: "esteril",
        levelId: "Superficie",
        x: -1620,
        y: 6,
        z: 860,
        radiusM: 22.0,
      },
    ];

    for (const z of zones) {
      this.dumpZones.set(z.id, {
        ...z,
        totalTonnes: 0,
        oreTonnes: 0,
        wasteTonnes: 0,
        cuTonnes: 0,
        weightedCuPct: 0,
        moPpmWeighted: 0,
        auPpmWeighted: 0,
        lithologyBreakdown: {},
        transfersCount: 0,
      });
    }
  }

  seedPile(id,pos,tonnes,cuPct,levelId) {
    if(this.piles.has(id))return this.piles.get(id);
    const pile={id,sourceId:"SEED_"+id,label:id.replaceAll("_"," "),levelId,x:pos.x,y:pos.y,z:pos.z,density:2.75,swellFactor:1.35,initialTonnes:tonnes,remainingTonnes:tonnes,remainingVolumeM3:tonnes/2.75*1.35,lithology:"Andesita",cuPct,secondaryMinerals:{moPpm:150,auPpm:.15},state:"fragmentado",isOre:cuPct>=ORE_CUTOFF_CU_PCT,isSeeded:true};
    this.piles.set(id,pile);this.initialSeededTonnes+=tonnes;this.initialSeededCuTonnes+=tonnes*cuPct/100;return pile;
  }

  addDumpZone(id,name,pos,levelId,radiusM=8,expectedType="mineral"){
    if(this.dumpZones.has(id))return this.dumpZones.get(id);
    const zone={id,name,kind:"transfer_point",expectedType,levelId,x:pos.x,y:pos.y,z:pos.z,radiusM,totalTonnes:0,oreTonnes:0,wasteTonnes:0,cuTonnes:0,weightedCuPct:0,moPpmWeighted:0,auPpmWeighted:0,lithologyBreakdown:{},transfersCount:0};
    this.dumpZones.set(id,zone);return zone;
  }

  seedTrainingMuckPile(trainingSector) {
    const pos = trainingSector.muckPilePos;
    const id = "ACOPIO_ENTRENAMIENTO_N50";
    if (this.piles.has(id)) return this.piles.get(id);

    const tonnes = 180.0;
    const density = 2.75;
    const cuPct = 1.18;
    const pile = {
      id,
      sourceId: "TR_SEED_N50",
      label: "Acopio Mineral Fragmentado N-50",
      levelId: "N-50",
      x: pos.x,
      y: pos.y,
      z: pos.z,
      density,
      swellFactor: 1.35, // Esponjamiento roca tronada
      initialTonnes: tonnes,
      remainingTonnes: tonnes,
      remainingVolumeM3: Number(((tonnes / density) * 1.35).toFixed(2)),
      lithology: "Pórfido Cuprífero",
      cuPct,
      secondaryMinerals: { moPpm: 215, auPpm: 0.28 },
      state: "fragmentado",
      isOre: cuPct >= ORE_CUTOFF_CU_PCT,
      isSeeded: true,
    };
    this.piles.set(id, pile);
    this.initialSeededTonnes += tonnes;
    this.initialSeededCuTonnes += (tonnes * cuPct) / 100;
    return pile;
  }

  /**
   * Crea un acopio fragmentado a partir de una cavidad de ExcavationSystem.
   * Evita duplicar si ya existe un acopio para esa cavity.id.
   */
  spawnFromExcavation(cavity) {
    if (!cavity || cavity.tonnage <= 0) return null;
    for (const p of this.piles.values()) {
      if (p.sourceId === cavity.id) return p; // Anti-duplicación
    }

    const id = `PILE-${this.nextPileSeq++}`;
    const density = cavity.density || 2.7;
    const tonnes = Number(cavity.tonnage);
    const cuPct = Number(cavity.cuPct || 0);
    const pile = {
      id,
      sourceId: cavity.id,
      label: `Fragmentado ${cavity.id} (${cavity.lithology})`,
      levelId: cavity.y < -20 ? `N-${Math.round(Math.abs(cavity.y) / 50) * 50}` : "Superficie",
      x: cavity.x,
      y: cavity.y - Math.min(1.5, cavity.radius * 0.35),
      z: cavity.z,
      density,
      swellFactor: 1.35,
      initialTonnes: tonnes,
      remainingTonnes: tonnes,
      remainingVolumeM3: Number(((tonnes / density) * 1.35).toFixed(2)),
      lithology: cavity.lithology || "Andesita",
      cuPct,
      secondaryMinerals: cavity.secondaryMinerals || { moPpm: 120, auPpm: 0.12 },
      state: "fragmentado",
      isOre: cuPct >= ORE_CUTOFF_CU_PCT,
      isSeeded: false,
    };
    this.piles.set(id, pile);
    this.excavatedTonnes = Number((this.excavatedTonnes + tonnes).toFixed(4));
    this.excavatedCuTonnes += (tonnes * cuPct) / 100;
    return pile;
  }

  findNearestPile(x, y, z, maxDistM = 6.5) {
    let best = null;
    let bestD = Infinity;
    for (const p of this.piles.values()) {
      if (p.remainingTonnes <= 0.001) continue;
      const d = Math.hypot(x - p.x, (y - p.y) * 0.6, z - p.z);
      if (d <= maxDistM && d < bestD) {
        bestD = d;
        best = { pile: p, distM: Number(d.toFixed(2)) };
      }
    }
    return best;
  }

  findNearestDumpZone(x, y, z) {
    let best = null;
    let bestD = Infinity;
    for (const zObj of this.dumpZones.values()) {
      const d = Math.hypot(x - zObj.x, (y - zObj.y) * 0.5, z - zObj.z);
      if (d <= zObj.radiusM && d < bestD) {
        bestD = d;
        best = { zone: zObj, distM: Number(d.toFixed(2)) };
      }
    }
    return best;
  }

  /**
   * Extrae masa atómicamente de un acopio (nunca extrae más de lo existente).
   */
  extractFromPile(pileId, requestedTonnes) {
    const p = this.piles.get(pileId);
    if (!p || p.remainingTonnes <= 0 || requestedTonnes <= 0) return null;

    const takenTonnes = Math.min(p.remainingTonnes, requestedTonnes);
    p.remainingTonnes = Math.max(0, Number((p.remainingTonnes - takenTonnes).toFixed(4)));
    p.remainingVolumeM3 = Number(((p.remainingTonnes / p.density) * p.swellFactor).toFixed(3));

    const takenVolumeM3 = (takenTonnes / p.density) * p.swellFactor;
    return {
      pileId: p.id,
      sourceId: p.sourceId,
      tonnes: takenTonnes,
      volumeM3: takenVolumeM3,
      density: p.density,
      lithology: p.lithology,
      cuPct: p.cuPct,
      secondaryMinerals: { ...p.secondaryMinerals },
      isOre: p.isOre,
    };
  }

  /**
   * Deposita masa en una zona de descarga oficial conservando exactamente masa y ley ponderada.
   */
  accepts(zone,cuPct){
    return zone && (zone.expectedType==="mixto" || zone.expectedType===(cuPct>=ORE_CUTOFF_CU_PCT?"mineral":"esteril"));
  }
  depositToDumpZone(zoneId, payloadChunk) {
    const z = this.dumpZones.get(zoneId);
    if (!z || !payloadChunk || !this.accepts(z,payloadChunk.cuPct) || payloadChunk.tonnes <= 0) return null;

    const t = payloadChunk.tonnes;
    const cuT = (t * payloadChunk.cuPct) / 100;
    const prevT = z.totalTonnes;
    const newT = prevT + t;

    z.totalTonnes = Number(newT.toFixed(4));
    z.cuTonnes += cuT;
    if(payloadChunk.cuPct>=ORE_CUTOFF_CU_PCT)z.oreCu=(z.oreCu||0)+cuT;
    z.weightedCuPct = newT > 0 ? Number(((z.cuTonnes / newT) * 100).toFixed(3)) : 0;

    if (payloadChunk.cuPct >= ORE_CUTOFF_CU_PCT) {
      z.oreTonnes = Number((z.oreTonnes + t).toFixed(4));
    } else {
      z.wasteTonnes = Number((z.wasteTonnes + t).toFixed(4));
    }

    const mo = payloadChunk.secondaryMinerals?.moPpm || 0;
    const au = payloadChunk.secondaryMinerals?.auPpm || 0;
    z.moPpmWeighted = newT > 0 ? Number(((z.moPpmWeighted * prevT + mo * t) / newT).toFixed(1)) : 0;
    z.auPpmWeighted = newT > 0 ? Number(((z.auPpmWeighted * prevT + au * t) / newT).toFixed(3)) : 0;

    const lith = payloadChunk.lithology || "Mixto";
    z.lithologyBreakdown[lith] = Number(((z.lithologyBreakdown[lith] || 0) + t).toFixed(3));
    z.transfersCount += 1;
    return z;
  }

  getTotals() {
    let availableTonnes = 0;
    let availableCuTonnes = 0;
    for (const p of this.piles.values()) {
      availableTonnes += p.remainingTonnes;
      availableCuTonnes += (p.remainingTonnes * p.cuPct) / 100;
    }

    let dumpedTonnes = 0;
    let dumpedOreTonnes = 0;
    let dumpedWasteTonnes = 0;
    let dumpedCuTonnes = 0;
    for (const z of this.dumpZones.values()) {
      dumpedTonnes += z.totalTonnes;
      dumpedOreTonnes += z.oreTonnes;
      dumpedWasteTonnes += z.wasteTonnes;
      dumpedCuTonnes += z.cuTonnes;
    }

    return {
      initialSeededTonnes: this.initialSeededTonnes,
      initialSeededCuTonnes: this.initialSeededCuTonnes,
      excavatedTonnes: this.excavatedTonnes,
      excavatedCuTonnes: this.excavatedCuTonnes,
      availableTonnes,
      availableCuTonnes,
      dumpedTonnes,
      dumpedOreTonnes,
      dumpedWasteTonnes,
      dumpedCuTonnes,
    };
  }

  exportState() {
    return {
      nextPileSeq: this.nextPileSeq,
      initialSeededTonnes: this.initialSeededTonnes,
      initialSeededCuTonnes: this.initialSeededCuTonnes,
      excavatedTonnes: this.excavatedTonnes,
      excavatedCuTonnes: this.excavatedCuTonnes,
      piles: Array.from(this.piles.values()).map(p => ({ ...p, secondaryMinerals: { ...p.secondaryMinerals } })),
      dumpZones: Array.from(this.dumpZones.values()).map(z => ({
        ...z,
        lithologyBreakdown: { ...z.lithologyBreakdown },
      })),
    };
  }

  importState(data) {
    if (!data) return;
    this.nextPileSeq = data.nextPileSeq || 1;
    this.initialSeededTonnes = Number(data.initialSeededTonnes || 0);
    this.initialSeededCuTonnes = Number(data.initialSeededCuTonnes || 0);
    this.excavatedTonnes = Number(data.excavatedTonnes || 0);
    this.excavatedCuTonnes = Number(data.excavatedCuTonnes || 0);

    if (Array.isArray(data.piles)) {
      this.piles.clear();
      for (const p of data.piles) {
        this.piles.set(p.id, { ...p, secondaryMinerals: { ...(p.secondaryMinerals || {}) } });
      }
    }
    if (Array.isArray(data.dumpZones)) {
      this.dumpZones.clear();
      for (const z of data.dumpZones) {
        this.dumpZones.set(z.id, { ...z, lithologyBreakdown: { ...(z.lithologyBreakdown || {}) } });
      }
    }
  }
}
