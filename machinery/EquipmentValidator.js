import fs from "node:fs";
import path from "node:path";
import { EQUIPMENT_CATALOG } from "./EquipmentRegistry.js";
import { EquipmentManager } from "./EquipmentManager.js";

/**
 * Lee el chunk JSON interno de un archivo binario .glb real para auditar nodos y pivotes.
 */
function parseGlbJsonChunk(filePath) {
  const buf = fs.readFileSync(filePath);
  const magic = buf.subarray(0, 4).toString("utf8");
  if (magic !== "glTF") return null;
  const jsonLen = buf.readUInt32LE(12);
  const jsonText = buf.subarray(20, 20 + jsonLen).toString("utf8");
  return { sizeBytes: buf.length, json: JSON.parse(jsonText) };
}

/**
 * Validador Independiente de Maquinaria GLB + Física Articulada + Gálibo + Hidráulica (v4)
 */
export function validateMachinery(baseDir, collisionSystem, excavationSystem, saveSystem) {
  const checks = [];
  const push = (testType, name, pass, detail) =>
    checks.push({ testType, category: "Maquinaria GLB", name, pass, detail });

  // 1. Prueba Unitaria: Existencia, integridad binaria y nodos reales de los 4 GLB
  let allGlbOk = true;
  let lhdNodesOk = false;
  const sizes = [];
  for (const spec of EQUIPMENT_CATALOG) {
    const full = path.join(baseDir, spec.file);
    if (!fs.existsSync(full)) {
      allGlbOk = false;
      sizes.push(`${spec.id}: FALTA`);
      continue;
    }
    const parsed = parseGlbJsonChunk(full);
    if (!parsed || parsed.sizeBytes < 1000000) {
      allGlbOk = false;
      sizes.push(`${spec.id}: CORRUPTO`);
      continue;
    }
    sizes.push(`${spec.id}=${(parsed.sizeBytes / 1048576).toFixed(2)} MB`);
    if (spec.id === "scooptram_lhd") {
      const names = new Set((parsed.json.nodes || []).map(n => n.name));
      const required = [
        "Scooptram_LHD_v18",
        "Cabina_ROPS",
        "Chasis_Delantero",
        "Brazos_pivote",
        "Balde_pivote",
        "Rueda_DI",
        "Rueda_DD",
        "Rueda_TI",
        "Rueda_TD",
      ];
      lhdNodesOk = required.every(r => names.has(r));
    }
  }
  push("Prueba Unitaria", "Integridad binaria de los 4 GLB originales", allGlbOk, sizes.join(" | "));
  push(
    "Prueba Unitaria",
    "Auditoría de nodos y pivotes reales de scooptram_lhd_v18.glb",
    lhdNodesOk,
    "Verificados 9 nodos críticos (Chasis_Delantero, Brazos_pivote, Balde_pivote, 4 ruedas, Cabina_ROPS)"
  );

  // 2. Prueba Unitaria: Gálibo 1:1 respecto de galerías 4.85×4.79 m mín.
  const lhdSpec = EQUIPMENT_CATALOG.find(e => e.id === "scooptram_lhd");
  const bullSpec = EQUIPMENT_CATALOG.find(e => e.id === "bulldozer");
  push(
    "Prueba Unitaria",
    "Verificación de gálibo 1:1 y autorización de equipos UG",
    lhdSpec.audited.widthM < 4.5 && lhdSpec.audited.heightM < 4.0 && lhdSpec.audited.undergroundCompatible && !bullSpec.audited.undergroundCompatible,
    `LHD ${lhdSpec.audited.widthM}×${lhdSpec.audited.heightM}×${lhdSpec.audited.lengthM} m (APTO UG) | Bulldozer ${bullSpec.audited.widthM} m ancho (SOLO SUPERFICIE)`
  );

  // 3. Simulación Automatizada: Envolvente dinámica articulada en curva e intersección N-50
  const mgr = new EquipmentManager(collisionSystem, excavationSystem);
  const lhd = mgr.selectEquipment("scooptram_lhd");
  lhd.physics.toggleIgnition();
  lhd.physics.toggleParkingBrake();
  // Colocar en galería recta de entrenamiento N-50 y conducir hacia la curva e intersección
  const start=collisionSystem.ug.trainingSector.parkingPos;
  Object.assign(lhd.physics.state,start);
  lhd.physics.state.yaw = -Math.PI * 0.5;
  lhd.physics.state.inUnderground = true;

  const x0 = lhd.physics.state.x;
  let peakPress = 0, peakFlow = 0, minTurnRadius = Infinity, maxSweptW = 0;
  for (let i = 0; i < 60; i++) {
    const st = i > 30 ? 0.42 : 0.0;
    const act = i < 25 ? { boom: 0.7, bucket: -0.4 } : {};
    mgr.update(0.05, { throttle: 1.0, steer: st, actuators: act });
    peakPress = Math.max(peakPress, lhd.hydraulics.hydraulics.pumpPressureBar);
    peakFlow = Math.max(peakFlow, lhd.hydraulics.hydraulics.flowLpm);
    if (isFinite(lhd.physics.clearance.virtualTurnRadiusM)) {
      minTurnRadius = Math.min(minTurnRadius, lhd.physics.clearance.virtualTurnRadiusM);
    }
    maxSweptW = Math.max(maxSweptW, lhd.physics.clearance.sweptWidthM);
  }
  const movedM = Math.hypot(lhd.physics.state.x - x0, lhd.physics.state.z - start.z);
  const wheelSpin = Math.abs(lhd.physics.state.wheelSpinRad);
  const steerRad = Math.abs(lhd.physics.state.steerAngleRad);
  const envOk = lhd.physics.clearance.rearCorners.length === 4 && lhd.physics.clearance.frontCorners.length === 4;

  push(
    "Simulación Automatizada",
    "Conducción articulada LHD + envolvente dinámica 2-chasis en curva N-50",
    movedM > 5.0 && wheelSpin > 5.0 && steerRad > 0.15 && envOk && maxSweptW > lhdSpec.audited.widthM,
    `Recorrido=${movedM.toFixed(1)} m · Articulación=${(steerRad * 57.3).toFixed(1)}° · Radio giro=${minTurnRadius.toFixed(1)} m · Ancho barrido=${maxSweptW.toFixed(2)} m`
  );

  // 4. Simulación Automatizada: Sistema hidráulico virtual (actuadores + vástagos + energía)
  const boomVal = lhd.hydraulics.actuators.boom.value;
  const rodExt = lhd.hydraulics.hydraulics.boomCylinderExtM;
  push(
    "Simulación Automatizada",
    "Sistema hidráulico virtual, vástagos y consumo energético",
    boomVal > 0.2 && peakPress > 120 && rodExt > 0.2 && lhd.hydraulics.hydraulics.energyKwh > 0,
    `Brazo=${(boomVal * 57.3).toFixed(1)}° · Vástago=${rodExt} m · Presión pico=${peakPress.toFixed(0)} bar (sim.) · Caudal=${peakFlow.toFixed(0)} L/min`
  );

  // 5. Simulación Automatizada: Restricción de acceso subterráneo (Bulldozer solo superficie)
  const bull = mgr.selectEquipment("bulldozer");
  bull.physics.state.x = 1280; bull.physics.state.y = -50; bull.physics.state.z = -1060;
  bull.physics.state.inUnderground = true;
  bull.physics.toggleIgnition();
  bull.physics.toggleParkingBrake();
  mgr.update(0.1, { throttle: 1.0 });
  push(
    "Simulación Automatizada",
    "Restricción de acceso subterráneo (Bulldozer solo superficie)",
    bull.physics.state.collided && bull.physics.state.speedMs === 0,
    `Colisión activada=${bull.physics.state.collided} · Velocidad detenida=${bull.physics.state.speedMs} m/s`
  );

  return {
    allPassed: checks.every(c => c.pass),
    checks,
  };
}
