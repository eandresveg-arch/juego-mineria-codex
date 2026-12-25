import { MaterialSystem } from "./MaterialSystem.js";
import { LoadingAndDumpingSystem } from "./LoadingAndDumpingSystem.js";
import { MassBalanceAndProduction } from "./MassBalanceAndProduction.js";
import { EquipmentManager } from "../machinery/EquipmentManager.js";

/**
 * Validador del Ciclo Productivo Completo v4 (Pruebas Unitarias, Simulaciones e Integración)
 * Verifica:
 * - Conexión Excavación -> Material Fragmentado sin doble contabilización
 * - Carguío progresivo real en N-50 + impedimento de cargar material inexistente
 * - Variación física por carga (aceleración vacío vs cargado) e hidráulica bajo carga
 * - Transporte físico y descarga progresiva en Punto de Transferencia N-50
 * - Balance de masa y conservación de ley de cobre (error ~0.000 t)
 * - Persistencia SaveSystem v4 sin duplicar ni perder masa al reabrir
 * - Entrada simultánea multitouch (conducción + hidráulica en el mismo tick)
 */
export function validateProductiveCycle(ugData, collisionSystem, excavationSystem, saveSystem) {
  const checks = [];
  const push = (testType, name, pass, detail) =>
    checks.push({ testType, category: "Ciclo Productivo", name, pass, detail });

  // Instanciar subsistemas integrados
  const material = new MaterialSystem(ugData.trainingSector);
  const loading = new LoadingAndDumpingSystem(material, null);
  const production = new MassBalanceAndProduction(material, loading);
  loading.production = production;

  const mgr = new EquipmentManager(collisionSystem, excavationSystem);
  const lhd = mgr.selectEquipment("scooptram_lhd");

  // 1. Prueba Unitaria: Excavación -> Material Fragmentado + Anti-duplicación
  excavationSystem.setOnExcavate((cav) => material.spawnFromExcavation(cav));
  const cav1 = excavationSystem.excavateVolume(1245, -50, -965, 3.8);
  const cavDup = excavationSystem.excavateVolume(1245, -50, -965, 3.8); // mismo bloque: debe ser null
  const pileCountAfter = material.piles.size;
  push(
    "Prueba Unitaria",
    "Excavación -> Material fragmentado sin doble contabilización",
    Boolean(cav1 && cav1.tonnage > 50) && cavDup === null && pileCountAfter >= 2,
    `Cavidad ${cav1?.id} (${cav1?.tonnage} t, Cu ${cav1?.cuPct}%) | Re-excavación bloqueada=${cavDup === null} | Acopios=${pileCountAfter}`
  );

  // 2. Prueba Unitaria: Prohibición de cargar material inexistente
  Object.assign(lhd.physics.state,ugData.trainingSector.parkingPos,{pitch:0,steerAngleRad:0});
  lhd.physics.state.inUnderground = true;
  lhd.physics.toggleIgnition();
  lhd.physics.toggleParkingBrake();
  loading.update(lhd, 1.0, { loadActive: true });
  push(
    "Prueba Unitaria",
    "Prevención de carguío de material inexistente",
    loading.bucket.tonnes === 0 && !loading.bucket.isLoading,
    `Lejos de acopios: balde=${loading.bucket.tonnes} t, isLoading=${loading.bucket.isLoading}`
  );

  // 3. Simulación Automatizada: Aceleración vacío (referencia) vs cargado
  lhd.physics.state.speedMs = 0;
  lhd.physics.state.yaw = -Math.PI * 0.5; // +X por galería de entrenamiento N-50
  for(let i=0;i<20;i++)mgr.update(.05,{throttle:1,steer:.28});
  const speedEmpty1s = lhd.physics.state.speedMs;

  // 4. Simulación Automatizada: Acercamiento a acopio N-50 y carguío progresivo real
  const pilePos = ugData.trainingSector.muckPilePos;
  lhd.physics.state.x = pilePos.x;
  lhd.physics.state.y = pilePos.y;
  lhd.physics.state.z = pilePos.z + 5.6; // punta del balde (-Z) dentro del acopio
  lhd.physics.state.yaw = 0;
  lhd.physics.state.speedMs = 0;

  const pileBefore = material.piles.get("ACOPIO_ENTRENAMIENTO_N50").remainingTonnes;
  for (let i = 0; i < 60; i++) {
    mgr.update(0.05, { throttle: 0, steer: 0, actuators: { bucket: 0.4 } });
    loading.update(lhd, 0.05, { loadActive: true });
    production.step(0.05, lhd);
  }
  const pileAfter = material.piles.get("ACOPIO_ENTRENAMIENTO_N50").remainingTonnes;
  const loadedT = loading.bucket.tonnes;
  const loadedCu = loading.bucket.cuPct;
  const pileDiff = Number((pileBefore - pileAfter).toFixed(4));

  push(
    "Simulación Automatizada",
    "Carguío progresivo real en Acopio N-50 (reducción acopio = masa balde)",
    loadedT >= 13.5 && Math.abs(pileDiff - loadedT) < 0.01 && Math.abs(loadedCu - 1.18) < 0.01,
    `Balde=${loadedT.toFixed(2)} t (${loading.bucket.fillPct}%) · ΔAcopio=${pileDiff.toFixed(2)} t · Ley Cu=${loadedCu}%`
  );

  // 5. Simulación Automatizada: Variación de comportamiento físico e hidráulico bajo carga + multitouch simultáneo
  Object.assign(lhd.physics.state,ugData.trainingSector.parkingPos,{pitch:0,steerAngleRad:0});
  lhd.physics.state.yaw = -Math.PI * 0.5;
  lhd.physics.state.speedMs = 0;
  // Conducción + articulación + levante de brazo simultáneos (simula multitouch)
  let peakLoadedPressure = 0;
  for (let i = 0; i < 20; i++) {
    mgr.update(0.05, { throttle: 1.0, steer: 0.28, actuators: { boom: 0.7, bucket: 0.2 } });
    peakLoadedPressure = Math.max(peakLoadedPressure, lhd.hydraulics.hydraulics.pumpPressureBar);
  }
  const speedLoaded1s = lhd.physics.state.speedMs;
  const multiSimultaneousOk =
    speedLoaded1s > 0.5 &&
    Math.abs(lhd.physics.state.steerAngleRad) > 0.1 &&
    lhd.hydraulics.actuators.boom.value > 0.15;

  push(
    "Simulación Automatizada",
    "Física bajo carga + Hidráulica bajo carga + Multitouch simultáneo",
    speedLoaded1s < speedEmpty1s && peakLoadedPressure > 180 && multiSimultaneousOk,
    `v_vacío(1s)=${speedEmpty1s.toFixed(2)} m/s > v_cargado(1s)=${speedLoaded1s.toFixed(2)} m/s · P_hid=${peakLoadedPressure.toFixed(0)} bar · Multitouch OK`
  );

  // 6. Prueba de Integración: Transporte y descarga progresiva en Punto de Transferencia N-50
  const dumpPos = ugData.trainingSector.dumpPointPos;
  lhd.physics.state.x = dumpPos.x;
  lhd.physics.state.y = dumpPos.y;
  lhd.physics.state.z = dumpPos.z + 4.8;
  lhd.physics.state.yaw = 0;
  lhd.physics.state.speedMs = 0;

  for (let i = 0; i < 60; i++) {
    mgr.update(0.05, { throttle: 0, steer: 0, actuators: { bucket: -0.9 } });
    loading.update(lhd, 0.05, { dumpActive: true });
    production.step(0.05, lhd);
  }
  const dumpZone = material.dumpZones.get("DESCARGA_ENTRENAMIENTO_N50");
  const report = production.getProductionReport(lhd);
  push(
    "Prueba de Integración",
    "Transporte y descarga progresiva en Punto de Transferencia N-50",
    loading.bucket.tonnes === 0 && dumpZone.totalTonnes >= 13.5 && report.cycleCount === 1,
    `Descargado=${dumpZone.totalTonnes.toFixed(2)} t (Cu ${dumpZone.weightedCuPct}%) · Ciclos=${report.cycleCount} · Origen=${report.history[0]?.originId}`
  );

  // 7. Prueba de Integración: Balance de Masa y Conservación de Ley de Cobre
  const mb = production.getMassBalance();
  push(
    "Prueba de Integración",
    "Balance de masa y conservación de cobre contenido",
    mb.isConserved && mb.massErrorTonnes < 0.01 && mb.cuErrorTonnes < 0.001,
    `Entrada=${(mb.initialSeededTonnes + mb.excavatedTonnes).toFixed(2)} t | Contabilizado=${(mb.availableFragmentedTonnes + mb.loadedInBucketTonnes + mb.transportedAndDumpedTonnes).toFixed(2)} t | ΔMasa=${mb.massErrorTonnes} t | ΔCu=${mb.cuErrorTonnes} t`
  );

  // 8. Prueba de Integración: SaveSystem v4 round-trip sin duplicación ni pérdida al cerrar y reabrir
  const snap = saveSystem.buildSnapshot({
    player: { x: 1085, y: -48.25, z: -1020 },
    machinery: mgr,
    excavation: excavationSystem,
    material,
    loading,
    production,
    controlsConfig: { sensitivity: 1.15, scale: 1.0, opacity: 0.85, offsetY: 16 },
    graphicsQuality: "medium",
  });
  const jsonStr = saveSystem.exportJSON(snap);
  const parsed = saveSystem.importJSON(jsonStr);

  // Simular reinicio completo desde cero y restauración
  const mat2 = new MaterialSystem(ugData.trainingSector);
  const load2 = new LoadingAndDumpingSystem(mat2, null);
  const prod2 = new MassBalanceAndProduction(mat2, load2);
  load2.production = prod2;
  const mgr2 = new EquipmentManager(collisionSystem, excavationSystem);
  saveSystem.restoreSnapshot(parsed, {
    machinery: mgr2,
    excavation: excavationSystem,
    material: mat2,
    loading: load2,
    production: prod2,
  });

  const mb2 = prod2.getMassBalance();
  const lhd2 = mgr2.getUnit("scooptram_lhd");
  const saveOk =
    mb2.isConserved &&
    Math.abs(mb2.transportedAndDumpedTonnes - mb.transportedAndDumpedTonnes) < 0.001 &&
    Math.abs(mb2.availableFragmentedTonnes - mb.availableFragmentedTonnes) < 0.001 &&
    prod2.stats.cycleCount === report.cycleCount &&
    Math.abs(lhd2.physics.state.fuelLiters - lhd.physics.state.fuelLiters) < 0.001 &&
    parsed.controlsConfig.sensitivity === 1.15;

  push(
    "Prueba de Integración",
    "Persistencia SaveSystem v4 (reapertura sin duplicar ni perder masa)",
    saveOk,
    `Descargado restaurado=${mb2.transportedAndDumpedTonnes} t · Ciclos=${prod2.stats.cycleCount} · Combustible=${lhd2.physics.state.fuelLiters.toFixed(2)} L · ΔMasa=${mb2.massErrorTonnes} t`
  );

  return {
    allPassed: checks.every(c => c.pass),
    checks,
    summaryReport: report,
  };
}
