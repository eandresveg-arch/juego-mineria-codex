/**
 * Sistema Hidráulico Virtual + Controlador de Animación de Componentes (v4)
 * AVISO: Todos los valores hidráulicos (presión, caudal, temperatura, potencia)
 * corresponden a una simulación de videojuego configurable y NO a especificaciones reales de fabricante.
 *
 * Incluye:
 * - Levante/descenso de brazos, recogida/volteo de balde, demanda por articulación central
 * - Extensión virtual de vástagos (cilindros de levante, volteo y dirección)
 * - Respuesta realista bajo carga (payloadRatio frena ligeramente levante y eleva presión/consumo)
 * - Arquitectura preparada para desgaste, fugas internas, pérdida de rendimiento y fallas virtuales
 */
export class HydraulicAnimationController {
  constructor(spec) {
    this.spec = spec;
    this.actuators = {};
    for (const act of spec.actuators || []) {
      this.actuators[act.id] = {
        ...act,
        value: 0,
        target: 0,
        velocity: 0,
        rodExtensionM: 0, // Extensión visual del vástago en metros
      };
    }

    // Estado hidráulico virtual (simulado — NO especificación OEM)
    this.hydraulics = {
      isSimulated: true,
      pumpPressureBar: 0,
      flowLpm: 0,
      oilTempC: 32,
      loadFactor: 0,
      powerKw: 0,
      energyKwh: 0,
      steerCylinderExtM: 0,
      boomCylinderExtM: 0,
      bucketCylinderExtM: 0,
    };

    // Arquitectura de degradación y fallas mecánicas futuras
    this.degradation = {
      filterPct:0,
      wearPct: 0,             // 0..100%
      internalLeakRate: 0.0,  // 0..0.45 (pérdida de caudal por fuga interna)
      efficiencyFactor: 1.0,  // 1.0 = óptimo, disminuye con desgaste/temperatura
      activeFaults: [],       // ej. ["OVERHEAT_OIL", "INTERNAL_LEAK", "LOW_PRESSURE"]
    };
  }

  command(actuatorId, deltaInput, dt) {
    const a = this.actuators[actuatorId];
    if (!a) return;
    a.target = Math.max(a.minRad, Math.min(a.maxRad, a.target + deltaInput * a.speedRadS * dt));
  }

  setTarget(actuatorId, radians) {
    const a = this.actuators[actuatorId];
    if (!a) return;
    a.target = Math.max(a.minRad, Math.min(a.maxRad, radians));
  }

  /**
   * Inyecta o limpia una falla virtual (preparado para futura mecánica de mantenimiento).
   */
  setFault(faultCode, active = true) {
    const idx = this.degradation.activeFaults.indexOf(faultCode);
    if (active && idx === -1) this.degradation.activeFaults.push(faultCode);
    else if (!active && idx >= 0) this.degradation.activeFaults.splice(idx, 1);
  }

  /**
   * Actualiza actuadores, extensión de vástagos y telemetría hidráulica virtual.
   * @param {number} dt Paso de tiempo (s)
   * @param {boolean} engineOn Motor encendido
   * @param {number} rpmNormalized RPM normalizadas (0..1)
   * @param {number} payloadRatio Fracción de carga del balde (0..1)
   * @param {number} steerRateRadS Velocidad angular de articulación central (rad/s)
   */
  update(dt, engineOn, rpmNormalized = 0.25, payloadRatio = 0, steerRateRadS = 0) {
    const leakPenalty = Math.max(0.38,1-this.degradation.internalLeakRate-.004*(this.degradation.filterPct||0));
    const wearPenalty = Math.max(0.65, 1.0 - this.degradation.wearPct * 0.003);
    const fault=this.caseFault;
    const eff=(this.defect==="pump"?.43:this.defect==="filter"?.65:1)*leakPenalty*wearPenalty*(fault?.key==="filter"?.53:fault?.key==="seal"?.72:1);
    const pending=Object.values(this.actuators).some(a=>Math.abs(a.target-a.value)>.001);
    let lag=false;
    if(fault?.key==="relay"){
      if(!engineOn||!pending)fault.delay=0;
      else if(fault.delay<5){fault.delay+=dt;lag=true}
    }
    this.degradation.efficiencyFactor = Number(eff.toFixed(3));

    // Respuesta bajo carga: con balde lleno el levante es hasta ~28% más lento
    const loadSpeedFactor = 1.0 - Math.min(1, Math.max(0, payloadRatio)) * 0.28;

    let totalDemand = 0;
    let liftingUnderLoad = 0;

    for (const a of Object.values(this.actuators)) {
      if (!engineOn) {
        a.velocity = 0;
        continue;
      }
      if(lag||(this.defect==="valve"&&a.id==="bucket")){a.velocity=0;continue}
      if((fault?.key==="seal"||this.defect==="seal")&&Math.abs(a.target-a.value)<.001&&a.value>0){
        a.target=Math.max(0,a.value-dt*.035);
      }
      const err = a.target - a.value;
      const isLift = a.id === "boom" && err > 0;
      const speedMod = (0.55 + rpmNormalized * 0.65) * eff * (isLift ? loadSpeedFactor : 1.0);
      const maxStep = a.speedRadS * dt * speedMod;
      const step = Math.max(-maxStep, Math.min(maxStep, err));
      a.value += step;
      a.velocity = dt > 0 ? step / dt : 0;
      const normVel = Math.abs(a.velocity) / (a.speedRadS || 1);
      totalDemand += normVel;
      if (isLift) liftingUnderLoad += normVel * payloadRatio;

      // Extensión virtual del vástago proporcional al recorrido normalizado (0..0.95 m)
      const span = Math.max(0.01, a.maxRad - a.minRad);
      const frac = (a.value - a.minRad) / span;
      a.rodExtensionM = Number((frac * (a.id === "boom" ? 0.92 : 0.68)).toFixed(3));
    }

    // Demanda hidráulica por articulación central
    const steerDemand = Math.min(1, Math.abs(steerRateRadS) * 0.9);
    totalDemand += steerDemand * 0.65;

    // Actualización de vástagos consolidados
    this.hydraulics.boomCylinderExtM = this.actuators.boom ? this.actuators.boom.rodExtensionM : 0;
    this.hydraulics.bucketCylinderExtM = this.actuators.bucket ? this.actuators.bucket.rodExtensionM : 0;
    this.hydraulics.steerCylinderExtM = Number((steerRateRadS * 0.18).toFixed(3));

    if (!engineOn) {
      this.hydraulics.pumpPressureBar = Number(Math.max(0, this.hydraulics.pumpPressureBar - 85 * dt).toFixed(1));
      this.hydraulics.flowLpm = 0;
      this.hydraulics.oilTempC = Number(Math.max(24, this.hydraulics.oilTempC - 0.8 * dt).toFixed(1));
      this.hydraulics.loadFactor = 0;
      this.hydraulics.powerKw = 0;
    } else {
      const clampedDemand = Math.min(1.25, totalDemand);
      const payloadPressBoost = payloadRatio * 42 + liftingUnderLoad * 55;
      const faultPressFactor = this.degradation.activeFaults.includes("LOW_PRESSURE") ? 0.6 : 1.0;

      // Presión simulada: 38 bar standby -> hasta ~295 bar bajo carga alta
      const targetP = (38 + clampedDemand * 205 + payloadPressBoost) * eff * faultPressFactor;
      const nextP = this.hydraulics.pumpPressureBar + (targetP - this.hydraulics.pumpPressureBar) * Math.min(1, dt * 6.5);
      this.hydraulics.pumpPressureBar = Number(nextP.toFixed(1));

      // Caudal simulado (L/min)
      const flow = (42 + clampedDemand * 195 * (0.65 + rpmNormalized * 0.5)) * eff;
      this.hydraulics.flowLpm = Number(flow.toFixed(1));

      // Factor de carga y potencia hidráulica simulada: P(kW) = (bar * L/min) / 600
      this.hydraulics.loadFactor = Number(Math.min(1, clampedDemand * 0.72 + payloadRatio * 0.28).toFixed(2));
      const powerKw = (this.hydraulics.pumpPressureBar * this.hydraulics.flowLpm) / 600;
      this.hydraulics.powerKw = Number(powerKw.toFixed(1));
      this.hydraulics.energyKwh = Number((this.hydraulics.energyKwh + (powerKw * dt) / 3600).toFixed(4));

      // Temperatura virtual del aceite (°C)
      const targetTemp = 52+(this.defect==="filter"?35:0) + .14*(this.degradation.filterPct||0) + this.hydraulics.loadFactor * 30 + (1 - eff) * 18;
      const nextTemp = this.hydraulics.oilTempC + (targetTemp - this.hydraulics.oilTempC) * Math.min(1, dt * 0.18);
      this.hydraulics.oilTempC = nextTemp;

      // Desgaste progresivo mínimo por uso acumulado
      this.degradation.wearPct = Number(
        Math.min(100, this.degradation.wearPct + (clampedDemand + payloadRatio * 0.35) * dt * 0.00018).toFixed(4)
      );
    }
  }

  applyToObject3D(rootObj) {
    if (!rootObj) return;
    for (const a of Object.values(this.actuators)) {
      const node = rootObj.getObjectByName ? rootObj.getObjectByName(a.node) : null;
      if (!node) continue;
      if (a.axis === "x") node.rotation.x = a.value;
      else if (a.axis === "y") node.rotation.y = a.value;
      else if (a.axis === "z") node.rotation.z = a.value;
    }
    // Animar vástagos visuales opcionales si existen en la jerarquía provisional o auxiliar
    if (rootObj.getObjectByName) {
      const boomRod = rootObj.getObjectByName("Vastago_Levante");
      if (boomRod) boomRod.scale.y = 1 + this.hydraulics.boomCylinderExtM * 0.45;
      const bucketRod = rootObj.getObjectByName("Vastago_Volteo");
      if (bucketRod) bucketRod.scale.z = 1 + this.hydraulics.bucketCylinderExtM * 0.4;
    }
  }

  exportState() {
    const values = {};
    for (const [k, a] of Object.entries(this.actuators)) {
      values[k] = Number(a.value.toFixed(4));
    }
    return {
      values,
      hydraulics: { ...this.hydraulics },
      degradation: {
        ...this.degradation,
        activeFaults: [...this.degradation.activeFaults],
      },
    };
  }

  importState(data) {
    if (!data) return;
    if (data.values) {
      for (const [k, v] of Object.entries(data.values)) {
        if (this.actuators[k]) {
          this.actuators[k].value = Number(v);
          this.actuators[k].target = Number(v);
        }
      }
    }
    if (data.hydraulics) Object.assign(this.hydraulics, data.hydraulics);
    if (data.degradation) {
      Object.assign(this.degradation, data.degradation);
      if (Array.isArray(data.degradation.activeFaults)) {
        this.degradation.activeFaults = [...data.degradation.activeFaults];
      }
    }
  }
}
