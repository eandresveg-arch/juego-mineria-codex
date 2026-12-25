import { ORE_CUTOFF_CU_PCT } from "./MaterialSystem.js";

/**
 * Contabilidad Minera Virtual (Balance de Masa) + Panel de Producción (v4)
 * - Verifica conservación estricta de masa y cobre contenido en todo el ciclo productivo:
 *   (Semilla Inicial + Excavado) == (Fragmentado Disponible + En Balde + Descargado en Stockpiles)
 * - Registra KPIs reales de producción: t acumuladas, t/h, ciclos, tiempo medio de ciclo,
 *   distancia, operación vs detenido, combustible, ley media transportada e historial completo.
 */
export class MassBalanceAndProduction {
  constructor(materialSystem, loadingSystem) {
    this.material = materialSystem;
    this.loading = loadingSystem;

    this.cycleActive = false;
    this.currentCycleTimeS = 0;
    this.currentCycleOrigin = null;

    this.stats = {
      fleetSeconds:0,loadedTkm:0,
      cycleCount: 0,
      accumulatedHauledTonnes: 0,
      accumulatedHauledCuTonnes: 0,
      accumulatedOreTonnes: 0,
      accumulatedWasteTonnes: 0,
      totalCycleTimeS: 0,
      avgCycleTimeS: 0,
      avgHauledCuPct: 0,
      tonnesPerHour: 0,
      productivityTkmH: 0,
    };

    this.history = []; // { cycleNo, timestamp, originId, destinationId, tonnes, lithology, cuPct, isOre, cycleTimeS }
  }

  notifyLoadingStarted(originId) {
    if (!this.cycleActive) {
      this.cycleActive = true;
      this.currentCycleTimeS = 0;
      this.currentCycleOrigin = originId;
    }
  }

  step(dt, unit) {
    if (this.cycleActive) {
      this.currentCycleTimeS += dt;
    }
    if (unit) {
      const s=unit.physics.state;
      this.stats.fleetSeconds+=dt;
      const opHours=Math.max(1,this.stats.fleetSeconds)/3600;
      if(this.lastUnit===unit)this.stats.loadedTkm+=Math.max(0,s.distanceTraveledM-this.lastDistance)*(s.payloadKg||0)/1e6;
      this.lastUnit=unit;this.lastDistance=s.distanceTraveledM;
      this.stats.tonnesPerHour = Number((this.stats.accumulatedHauledTonnes / opHours).toFixed(1));
      this.stats.productivityTkmH=Number((this.stats.loadedTkm/opHours).toFixed(2));
    }
  }

  recordCompletedDump(evt) {
    const cycleTimeS = Math.max(1, Number(this.currentCycleTimeS.toFixed(1)));
    this.stats.cycleCount += 1;
    this.stats.accumulatedHauledTonnes = Number((this.stats.accumulatedHauledTonnes + evt.tonnes).toFixed(3));
    this.stats.accumulatedHauledCuTonnes += (evt.tonnes * evt.cuPct) / 100;
    if (evt.cuPct >= ORE_CUTOFF_CU_PCT) {
      this.stats.accumulatedOreTonnes = Number((this.stats.accumulatedOreTonnes + evt.tonnes).toFixed(3));
    } else {
      this.stats.accumulatedWasteTonnes = Number((this.stats.accumulatedWasteTonnes + evt.tonnes).toFixed(3));
    }
    this.stats.totalCycleTimeS = Number((this.stats.totalCycleTimeS + cycleTimeS).toFixed(1));
    this.stats.avgCycleTimeS = Number((this.stats.totalCycleTimeS / this.stats.cycleCount).toFixed(1));
    this.stats.avgHauledCuPct =
      this.stats.accumulatedHauledTonnes > 0
        ? Number(((this.stats.accumulatedHauledCuTonnes / this.stats.accumulatedHauledTonnes) * 100).toFixed(3))
        : 0;

    const record = {
      cycleNo: this.stats.cycleCount,
      timestamp: new Date().toISOString(),
      originId: evt.originId || this.currentCycleOrigin || "N-50",
      destinationId: evt.destinationId || "DESCARGA",
      tonnes: evt.tonnes,
      lithology: evt.lithology,
      cuPct: evt.cuPct,
      isOre: evt.cuPct >= ORE_CUTOFF_CU_PCT,
      cycleTimeS,
    };
    this.history.push(record);

    this.cycleActive = false;
    this.currentCycleTimeS = 0;
    this.currentCycleOrigin = null;
    return record;
  }

  /**
   * Calcula el balance de masa instantáneo y el error de conservación (debe ser ~0.000 t).
   */
  getMassBalance() {
    const mat = this.material.getTotals();
    const buckets = this.loadingSystems ? [...this.loadingSystems.values()].map(l=>l.bucket) : [this.loading.bucket];
    if(this.transit)buckets.push(this.transit);
    const inBucketT = buckets.reduce((sum,b)=>sum+b.tonnes,0);
    const inBucketCuT = buckets.reduce((sum,b)=>sum+b.cuTonnes,0);

    const totalInputTonnes = mat.initialSeededTonnes + mat.excavatedTonnes;
    const totalAccountedTonnes = mat.availableTonnes + inBucketT + mat.dumpedTonnes;
    const massErrorTonnes = Math.abs(totalInputTonnes - totalAccountedTonnes);

    const totalInputCuTonnes = mat.initialSeededCuTonnes + mat.excavatedCuTonnes;
    const totalAccountedCuTonnes = mat.availableCuTonnes + inBucketCuT + mat.dumpedCuTonnes;
    const cuErrorTonnes = Math.abs(totalInputCuTonnes - totalAccountedCuTonnes);

    const weightedSystemCuPct = totalAccountedTonnes > 0 ? (totalAccountedCuTonnes / totalAccountedTonnes) * 100 : 0;

    return {
      initialSeededTonnes: Number(mat.initialSeededTonnes.toFixed(2)),
      excavatedTonnes: Number(mat.excavatedTonnes.toFixed(2)),
      availableFragmentedTonnes: Number(mat.availableTonnes.toFixed(2)),
      loadedInBucketTonnes: Number(inBucketT.toFixed(2)),
      transportedAndDumpedTonnes: Number(mat.dumpedTonnes.toFixed(2)),
      oreTonnes: Number(mat.dumpedOreTonnes.toFixed(2)),
      wasteTonnes: Number(mat.dumpedWasteTonnes.toFixed(2)),
      weightedAvgCuPct: Number(weightedSystemCuPct.toFixed(3)),
      containedCuTonnes: Number(totalAccountedCuTonnes.toFixed(4)),
      massErrorTonnes: Number(massErrorTonnes.toFixed(5)),
      cuErrorTonnes: Number(cuErrorTonnes.toFixed(6)),
      isConserved: massErrorTonnes < 0.02 && cuErrorTonnes < 0.002,
    };
  }

  getProductionReport(unit = null) {
    const s = unit ? unit.physics.state : {};
    return {
      ...this.stats,
      currentCycleTimeS: Number(this.currentCycleTimeS.toFixed(1)),
      distanceTraveledM: Number((s.distanceTraveledM || 0).toFixed(1)),
      operatingTimeS: Number((s.operatingTimeS || 0).toFixed(1)),
      idleTimeS: Number((s.idleTimeS || 0).toFixed(1)),
      fuelConsumedL: Number((s.fuelConsumedL || 0).toFixed(2)),
      history: this.history.slice(),
      massBalance: this.getMassBalance(),
    };
  }

  exportState() {
    return {
      cycleActive: this.cycleActive,
      currentCycleTimeS: this.currentCycleTimeS,
      currentCycleOrigin: this.currentCycleOrigin,
      stats: { ...this.stats },
      history: this.history.map(h => ({ ...h })),
    };
  }

  importState(data) {
    if (!data) return;
    this.cycleActive = Boolean(data.cycleActive);
    this.currentCycleTimeS = Number(data.currentCycleTimeS || 0);
    this.currentCycleOrigin = data.currentCycleOrigin || null;
    this.lastUnit=null;
    if (data.stats) Object.assign(this.stats,{fleetSeconds:data.stats.totalCycleTimeS||0,loadedTkm:0},data.stats);
    if (Array.isArray(data.history)) {
      this.history = data.history.map(h => ({ ...h }));
    }
  }
}
