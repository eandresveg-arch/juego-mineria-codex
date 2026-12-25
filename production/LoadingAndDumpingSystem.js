/**
 * Sistema Funcional de Carguío y Descarga del Scooptram LHD (LoadingAndDumpingSystem — v4)
 * - Detecta proximidad real entre la punta del balde y acopios fragmentados existentes
 * - Llenado progresivo ligado 100% a los datos reales de MaterialSystem (nunca carga material inexistente)
 * - Conserva litología, ley Cu ponderada y minerales secundarios dentro del balde
 * - Actualiza la masa virtual del vehículo (EquipmentPhysics.setPayloadKg)
 * - Descarga progresiva en zonas de descarga subterráneas y superficiales, registrando origen y destino
 */
export class LoadingAndDumpingSystem {
  constructor(materialSystem, productionTracker = null, config = {}) {
    this.material = materialSystem;
    this.production = productionTracker;
    this.config = {
      maxCapacityTonnes: config.maxCapacityTonnes || 14.0,
      maxVolumeM3: config.maxVolumeM3 || 7.0,
      loadRateTps: config.loadRateTps || 4.8,    // t/s al cargar progresivamente
      dumpRateTps: config.dumpRateTps || 6.5,    // t/s al descargar progresivamente
      loadReachM: config.loadReachM || 6.2,
    };

    // Estado real del material dentro del balde
    this.bucket = {
      tonnes: 0,
      volumeM3: 0,
      fillPct: 0,
      cuTonnes: 0,
      cuPct: 0,
      lithology: "Vacío",
      secondaryMinerals: { moPpm: 0, auPpm: 0 },
      originPileId: null,
      originLevelId: null,
      isLoading: false,
      isDumping: false,
      nearbyPileId: null,
      nearbyDumpZoneId: null,
      statusMessage: "Balde vacío",
    };

    this._activeDumpAccTonnes = 0;
    this._activeDumpCuTonnes = 0;
    this._activeDumpZoneId = null;
    this._activeDumpOrigin = null;
    this._activeDumpLithology = null;
  }

  getBucketTipWorld(unit) {
    const s = unit.physics.state;
    if(unit.spec?.id==="excavadora_hidraulica"){
      const yaw=s.yaw+(unit.hydraulics.actuators.turret?.value||0);
      const boom=unit.hydraulics.actuators.boom?.value||0,stick=unit.hydraulics.actuators.stick?.value||0;
      const reach=4.8+Math.sin(stick)*1.2;
      return {x:s.x-Math.sin(yaw)*reach,y:s.y+.5+Math.max(0,boom*3),z:s.z-Math.cos(yaw)*reach};
    }
    const geom = unit.physics.computeArticulatedEnvelope(s.x, s.z, s.yaw, s.steerAngleRad);
    const boomRad = unit.hydraulics.actuators.boom ? unit.hydraulics.actuators.boom.value : 0;
    return {
      x: geom.bucketTip.x,
      y: s.y + 0.5 + Math.max(0, boomRad * 2.2),
      z: geom.bucketTip.z,
    };
  }

  /**
   * Actualiza detección de acopios/zonas y ejecuta carguío o descarga progresiva.
   * @param {object} unit Unidad activa de EquipmentManager (Scooptram LHD)
   * @param {number} dt Paso de tiempo (s)
   * @param {object} actions { loadActive: boolean, dumpActive: boolean }
   */
  update(unit, dt, actions = {}) {
    if (!unit) return this.bucket;

    const tip = this.getBucketTipWorld(unit);
    const nearPile = this.material.findNearestPile(tip.x, tip.y, tip.z, this.config.loadReachM);
    const nearDump = this.material.findNearestDumpZone(tip.x, tip.y, tip.z);

    this.bucket.nearbyPileId = nearPile ? nearPile.pile.id : null;
    this.bucket.nearbyDumpZoneId = nearDump ? nearDump.zone.id : null;
    this.bucket.isLoading = false;
    this.bucket.isDumping = false;

    if(!unit.physics.state.engineOn){
      if(this._activeDumpAccTonnes)this._flushDumpEvent(unit);
      this.bucket.statusMessage="Motor apagado · enciende para operar";return this.bucket;
    }
    const bucketAngle = unit.hydraulics.actuators.bucket ? unit.hydraulics.actuators.bucket.value : 0;
    const boomAngle = unit.hydraulics.actuators.boom ? unit.hydraulics.actuators.boom.value : 0;

    // 1. CARGUÍO PROGRESIVO (requiere acopio real con masa disponible y balde con espacio)
    const wantsLoad = Boolean(actions.loadActive) || (nearPile && boomAngle <= 0.18 && bucketAngle > 0.18 && Math.abs(unit.physics.state.speedMs) > 0.2);
    if (wantsLoad && !actions.dumpActive && nearPile) {
      const remCapT = Math.max(0, this.config.maxCapacityTonnes - this.bucket.tonnes);
      const remCapV = Math.max(0, this.config.maxVolumeM3 - this.bucket.volumeM3);
      if (remCapT > 0.01 && remCapV > 0.01 && nearPile.pile.remainingTonnes > 0.001) {
        const reqT = Math.min(remCapT, remCapV*nearPile.pile.density/nearPile.pile.swellFactor, this.config.loadRateTps * dt);
        const extracted = this.material.extractFromPile(nearPile.pile.id, reqT);
        if (extracted && extracted.tonnes > 0) {
          this._addChunkToBucket(extracted, nearPile.pile.levelId);
          this.bucket.isLoading = true;
          this.bucket.statusMessage = `Cargando ${nearPile.pile.lithology} (${this.bucket.fillPct.toFixed(0)}%)`;
          if (this.production) {
            this.production.notifyLoadingStarted(nearPile.pile.id, extracted.tonnes);
          }
        }
      } else if (remCapT <= 0.01 || remCapV <= 0.01) {
        this.bucket.statusMessage = "Balde lleno (100%) — Listo para transporte";
      }
    }

    // 2. DESCARGA PROGRESIVA (en zona de descarga cuando se acciona descarga o se voltea el balde)
    const wantsDump = Boolean(actions.dumpActive) || (nearDump && bucketAngle < -0.35);
    if (wantsDump && nearDump && this.bucket.tonnes > 0.001) {
      if(!this.material.accepts(nearDump.zone,this.bucket.cuTonnes*100/this.bucket.tonnes)){
        this.bucket.statusMessage="Destino incompatible · requiere "+nearDump.zone.expectedType;
        return this.bucket;
      }
      const dumpT = Math.min(this.bucket.tonnes, this.config.dumpRateTps * dt);
      const chunk = this._removeChunkFromBucket(dumpT);
      if (chunk && chunk.tonnes > 0) {
        this.material.depositToDumpZone(nearDump.zone.id, chunk);
        this.bucket.isDumping = true;
        this.bucket.statusMessage = `Descargando en ${nearDump.zone.name}`;

        this._activeDumpAccTonnes += chunk.tonnes;
        this._activeDumpCuTonnes += (chunk.tonnes * chunk.cuPct) / 100;
        this._activeDumpZoneId = nearDump.zone.id;
        this._activeDumpOrigin = chunk.originPileId || "Desconocido";
        this._activeDumpLithology = chunk.lithology;

        // Si terminó de vaciar el balde, cerrar registro del ciclo de descarga
        if (this.bucket.tonnes <= 0.005) {
          this._flushDumpEvent(unit);
        }
      }
    } else if (this._activeDumpAccTonnes > 0.05 && (!wantsDump || !nearDump)) {
      // Cerrar descarga parcial cuando el operador deja de descargar
      this._flushDumpEvent(unit);
    }

    if (!this.bucket.isLoading && !this.bucket.isDumping) {
      if (this.bucket.tonnes > 0.01) {
        this.bucket.statusMessage = nearDump
          ? `En ${nearDump.zone.name} — Listo para descargar`
          : `Transportando ${this.bucket.tonnes.toFixed(1)} t (${this.bucket.lithology}, Cu ${this.bucket.cuPct.toFixed(2)}%)`;
      } else {
        this.bucket.statusMessage = nearPile
          ? `Acopio ${nearPile.pile.id} (${nearPile.pile.remainingTonnes.toFixed(1)} t) al alcance`
          : "Balde vacío";
      }
    }

    // Actualizar masa virtual del vehículo en EquipmentPhysics
    unit.physics.setPayloadKg(this.bucket.tonnes * 1000);
    return this.bucket;
  }

  _addChunkToBucket(chunk, levelId) {
    const prevT = this.bucket.tonnes;
    const newT = prevT + chunk.tonnes;
    this.bucket.tonnes = Number(newT.toFixed(4));
    this.bucket.volumeM3 = Number((this.bucket.volumeM3 + chunk.volumeM3).toFixed(4));
    this.bucket.cuTonnes += (chunk.tonnes * chunk.cuPct) / 100;
    this.bucket.cuPct = newT > 0 ? Number(((this.bucket.cuTonnes / newT) * 100).toFixed(3)) : 0;

    const mo = chunk.secondaryMinerals?.moPpm || 0;
    const au = chunk.secondaryMinerals?.auPpm || 0;
    this.bucket.secondaryMinerals.moPpm = newT > 0 ? Number(((this.bucket.secondaryMinerals.moPpm * prevT + mo * chunk.tonnes) / newT).toFixed(1)) : 0;
    this.bucket.secondaryMinerals.auPpm = newT > 0 ? Number(((this.bucket.secondaryMinerals.auPpm * prevT + au * chunk.tonnes) / newT).toFixed(3)) : 0;

    this.bucket.lithology = chunk.lithology;
    this.bucket.originPileId = chunk.pileId;
    this.bucket.originLevelId = levelId || "N-50";
    this.bucket.fillPct = Number(Math.min(100, (this.bucket.tonnes / this.config.maxCapacityTonnes) * 100).toFixed(1));
  }

  _removeChunkFromBucket(amountTonnes) {
    const t = Math.min(this.bucket.tonnes, amountTonnes);
    if (t <= 0) return null;

    const frac = this.bucket.tonnes > 0 ? t / this.bucket.tonnes : 1;
    const removedCuT = this.bucket.cuTonnes * frac;
    const removedVol = this.bucket.volumeM3 * frac;
    const cuPct = t > 0 ? (removedCuT / t) * 100 : 0;

    const chunk = {
      tonnes: t,
      volumeM3: removedVol,
      cuPct,
      lithology: this.bucket.lithology,
      secondaryMinerals: { ...this.bucket.secondaryMinerals },
      originPileId: this.bucket.originPileId,
    };

    this.bucket.tonnes = Math.max(0, Number((this.bucket.tonnes - t).toFixed(4)));
    this.bucket.volumeM3 = Math.max(0, Number((this.bucket.volumeM3 - removedVol).toFixed(4)));
    this.bucket.cuTonnes = Math.max(0, this.bucket.cuTonnes - removedCuT);

    if (this.bucket.tonnes <= 0.001) {
      this.bucket.tonnes = 0;
      this.bucket.volumeM3 = 0;
      this.bucket.cuTonnes = 0;
      this.bucket.cuPct = 0;
      this.bucket.fillPct = 0;
      this.bucket.lithology = "Vacío";
      this.bucket.secondaryMinerals = { moPpm: 0, auPpm: 0 };
      this.bucket.originPileId = null;
    } else {
      this.bucket.cuPct = Number(((this.bucket.cuTonnes / this.bucket.tonnes) * 100).toFixed(3));
      this.bucket.fillPct = Number(Math.min(100, (this.bucket.tonnes / this.config.maxCapacityTonnes) * 100).toFixed(1));
    }
    return chunk;
  }

  _flushDumpEvent(unit) {
    if (this._activeDumpAccTonnes <= 0.001) return;
    const avgCu = (this._activeDumpCuTonnes / this._activeDumpAccTonnes) * 100;
    if (this.production) {
      this.production.recordCompletedDump({
        originId: this._activeDumpOrigin,
        destinationId: this._activeDumpZoneId,
        tonnes: Number(this._activeDumpAccTonnes.toFixed(3)),
        cuPct: Number(avgCu.toFixed(3)),
        lithology: this._activeDumpLithology || "Mineral",
        distanceM: unit.physics.state.distanceTraveledM,
        fuelConsumedL: unit.physics.state.fuelConsumedL,
      });
    }
    this._activeDumpAccTonnes = 0;
    this._activeDumpCuTonnes = 0;
    this._activeDumpZoneId = null;
  }

  exportState() {
    return {
      pendingDump:{tonnes:this._activeDumpAccTonnes,cuTonnes:this._activeDumpCuTonnes,zoneId:this._activeDumpZoneId,origin:this._activeDumpOrigin,lithology:this._activeDumpLithology},
      bucket: {
        ...this.bucket,
        secondaryMinerals: { ...this.bucket.secondaryMinerals },
      },
    };
  }

  importState(data) {
    if (!data || !data.bucket) return;
    Object.assign(this.bucket, data.bucket);
    const p=data.pendingDump||{};this._activeDumpAccTonnes=p.tonnes||0;this._activeDumpCuTonnes=p.cuTonnes||0;this._activeDumpZoneId=p.zoneId||null;this._activeDumpOrigin=p.origin||null;this._activeDumpLithology=p.lithology||null;
    if (data.bucket.secondaryMinerals) {
      this.bucket.secondaryMinerals = { ...data.bucket.secondaryMinerals };
    }
  }
}
