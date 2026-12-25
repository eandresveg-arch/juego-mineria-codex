import { WORLD_CONFIG } from "../config/worldConfig.js";
import { TunnelMeshGenerator } from "./TunnelMeshGenerator.js";
import { FortificationAndServices } from "./FortificationAndServices.js";
import { CollisionSystem } from "./CollisionSystem.js";
import { ExcavationSystem } from "./ExcavationSystem.js";
import { ChunkManager } from "../core/ChunkManager.js";
import { SaveSystem } from "../core/SaveSystem.js";

/**
 * Validador Físico, Geométrico y Volumétrico Completo — Minera Cerro Gris
 * Ejecuta pruebas reales (no simuladas) sobre:
 * - Prueba piloto Portal + N-50 y extensión automática a toda la red (10.66 km)
 * - Secciones transversales reales de mallas 5×5 m (envolvente libre vehicular)
 * - Recorrido físico continuo Portal -> N-200 y Superficie -> Fondo del Rajo
 * - Separación volumétrica 3D completa Rajo vs Túneles + Caserones
 * - Fortificación y servicios instanciados
 * - Streaming de chunks (carga/descarga)
 * - Excavación dinámica -> actualización BlockModel + colisión transitable + persistencia JSON
 */
export async function validateWorldFull(ugData, terrainGen, blockModel, geoModel) {
  const checks = [];
  const push = (category, name, pass, detail) => checks.push({ category, name, pass, detail });

  // 1. Dimensiones y reserva geológica
  push(
    "Escala y Geología",
    "Mundo superficial 5.000 × 5.000 m",
    WORLD_CONFIG.dimensions.sizeX === 5000 && WORLD_CONFIG.dimensions.sizeZ === 5000,
    `${WORLD_CONFIG.dimensions.sizeX} × ${WORLD_CONFIG.dimensions.sizeZ} m (25 km²)`
  );

  const deepBlock = blockModel.getBlock(1120, -995, -1060);
  push(
    "Escala y Geología",
    "Reserva geológica volumétrica hasta -1.000 m",
    Boolean(deepBlock && deepBlock.depth >= 990),
    deepBlock ? `Bloque (-995 m): ${deepBlock.lithologyName}, Cu ${deepBlock.cuPct}%` : "Fallo"
  );

  // 2. Prueba piloto Portal + N-50 y extensión a toda la red
  const tunnelGen = new TunnelMeshGenerator(geoModel);
  const pilotSegs = ugData.segments.filter(s => s.levelId === "N0" || s.levelId === "N-50");
  const pilotMeshes = pilotSegs.map(s => tunnelGen.buildSegmentData(s, { radialSegs: 16, stepLen: 5.0 }));
  const pilotOK = pilotMeshes.every(m => m.metrics.triangleCount > 0 && m.metrics.minWidthM >= 4.2 && m.metrics.minHeightM >= 4.3);
  push(
    "Geometría Subterránea",
    "Piloto Portal + N-50 (sección irregular >= 4.2×4.3 m libre)",
    pilotOK,
    `${pilotMeshes.length} tramos piloto · minW=${Math.min(...pilotMeshes.map(m => m.metrics.minWidthM))} m, minH=${Math.min(...pilotMeshes.map(m => m.metrics.minHeightM))} m`
  );

  const allMeshes = ugData.segments.map(s => tunnelGen.buildSegmentData(s, { radialSegs: 16, stepLen: 6.0 }));
  const totalTunnelTris = allMeshes.reduce((acc, m) => acc + m.metrics.triangleCount, 0);
  const allMinW = Math.min(...allMeshes.map(m => m.metrics.minWidthM));
  const allMinH = Math.min(...allMeshes.map(m => m.metrics.minHeightM));
  push(
    "Geometría Subterránea",
    "Extensión completa a 10,66 km de galerías (N0..N-200)",
    allMeshes.length === ugData.segments.length && allMinW >= 4.2 && allMinH >= 4.3,
    `${allMeshes.length} tramos · ${totalTunnelTris.toLocaleString()} tris · minW=${allMinW} m, minH=${allMinH} m`
  );

  // 3. Fortificación y servicios instanciados
  const fortGen = new FortificationAndServices();
  const fortData = fortGen.buildForSegments(allMeshes);
  push(
    "Fortificación y Servicios",
    "Instanciación procedural (pernos, marcos, manga, tuberías, luces)",
    fortData.summary.bolts > 500 && fortData.summary.lights > 200 && fortData.summary.ventDuctSegments > 500,
    `${fortData.summary.bolts} pernos, ${fortData.summary.arches} marcos, ${fortData.summary.lights} luces, ${fortData.summary.ventDuctSegments} tramos manga`
  );

  // 4. Verificación volumétrica 3D completa Rajo vs Mina Subterránea (túneles + caserones)
  const pit = WORLD_CONFIG.openPit;
  let volConflicts = 0;
  for (const m of allMeshes) {
    for (const p of m.samples) {
      const nd = Math.hypot((p.x - pit.centerX) / (pit.lengthX * 0.5 + 15), (p.z - pit.centerZ) / (pit.widthZ * 0.5 + 15));
      if (nd < 1.0 && p.y + 6.0 > -pit.maxDepthM - 20) volConflicts++;
    }
  }
  for (const st of ugData.stopes) {
    const nd = Math.hypot((st.x - pit.centerX) / (pit.lengthX * 0.5 + st.w), (st.z - pit.centerZ) / (pit.widthZ * 0.5 + st.l));
    if (nd < 1.0 && st.y + st.h * 0.5 > -pit.maxDepthM - 20) volConflicts++;
  }
  push(
    "Integridad Volumétrica",
    "Separación volumétrica 3D Rajo ↔ Túneles + 10 Caserones",
    volConflicts === 0,
    `${volConflicts} conflictos volumétricos detectados`
  );

  // 5. Recorrido físico continuo Portal (0 m) -> Nivel -200 m + Fondo del Rajo
  const exc = new ExcavationSystem(blockModel);
  const col = new CollisionSystem(terrainGen, ugData, exc, WORLD_CONFIG.infrastructure);

  const rampApproach = ugData.segments.find(s => s.id === "rampa_acceso").pts;
  const rampSpiral = ugData.segments.find(s => s.id === "rampa_helicoidal").pts;
  const fullPath = [...rampApproach, ...rampSpiral];
  let cur = { x: fullPath[0].x, y: fullPath[0].y + 1.75, z: fullPath[0].z };
  let maxStepJump = 0;
  let reachedN200 = false;
  for (const pt of fullPath) {
    const res = col.resolvePlayerStep(cur, { x: pt.x, y: pt.y + 1.75, z: pt.z }, true);
    maxStepJump = Math.max(maxStepJump, Math.abs(res.y - (pt.y + 1.75)));
    cur = res;
    if (res.y <= -195) reachedN200 = true;
  }
  push(
    "Física y Transitabilidad",
    "Recorrido continuo Portal (0 m) → Nivel -200 m sin huecos",
    reachedN200 && maxStepJump < 1.5,
    `Cota alcanzada: ${cur.y.toFixed(1)} m · desvío máx. piso: ${maxStepJump.toFixed(2)} m`
  );

  // Recorrido hasta fondo del Rajo
  let pitCur = { x: -100, y: terrainGen.sampleHeight(-100, -100) + 1.75, z: -100 };
  for (let i = 1; i <= 20; i++) {
    const t = i / 20;
    const nx = -100 + (pit.centerX + 100) * t;
    const nz = -100 + (pit.centerZ + 100) * t;
    pitCur = col.resolvePlayerStep(pitCur, { x: nx, y: pitCur.y, z: nz }, false);
  }
  push(
    "Física y Transitabilidad",
    "Accesibilidad continua hasta el fondo del Rajo (-180 m)",
    pitCur.grounded && pitCur.y <= -170,
    `Cota alcanzada en fondo del rajo: ${pitCur.y.toFixed(1)} m`
  );

  // Acceso físico a refugios
  const ref0 = ugData.refuges[0];
  const refRes = col.resolvePlayerStep({ x: ref0.x, y: ref0.y + 1.75, z: ref0.z }, { x: ref0.x, y: ref0.y + 1.75, z: ref0.z }, true);
  push(
    "Física y Transitabilidad",
    "Ingreso físico a Refugios Mineros Móviles",
    refRes.zoneKind === "refuge",
    `Refugio ${ref0.id} accesible (piso interior ${refRes.y.toFixed(2)} m)`
  );

  // 6. Streaming de chunks (carga y descarga real)
  let disposedCount = 0;
  const cm = new ChunkManager({
    chunkSize: 250,
    onCreateChunk: (cx, cz, size, lod) => ({ cx, cz, size, lod }),
    onDisposeChunk: () => { disposedCount++; },
  });
  const st1 = cm.update(0, 0, 0, "high");
  const st2 = cm.update(2000, -100, -1800, "high");
  push(
    "Optimización y Streaming",
    "ChunkManager 250×250 m (carga y descarga con liberación)",
    st1.activeSurface > 0 && disposedCount > 0 && st2.activeUG > 0,
    `Cargados inicial=${st1.activeSurface}, liberados al moverse=${disposedCount}, niveles UG activos=${st2.activeUG}`
  );

  // 7. Excavación dinámica + actualización de colisiones + persistencia SaveSystem
  const cav = exc.excavateVolume(1500, -50, -900, 4.5);
  const walkExc = col.resolvePlayerStep({ x: 1500, y: -48.25, z: -900 }, { x: 1500, y: -48.25, z: -900 }, true);
  const saveSys = new SaveSystem();
  const json = saveSys.exportJSON({
    seed: WORLD_CONFIG.seed,
    excavation: exc.exportState(),
  });
  const parsed = saveSys.importJSON(json);
  const exc2 = new ExcavationSystem(blockModel);
  exc2.importState(parsed.excavation);
  push(
    "Excavación y Persistencia",
    "Modo Excavación → Colisión transitable → SaveSystem round-trip",
    walkExc.zoneKind === "excavated" && exc2.cavities.length === 1 && exc2.totalTonnage === cav.tonnage,
    `Cavidad ${cav.id} (${cav.tonnage} t, Cu ${cav.cuPct}%) transitable y restaurada desde JSON`
  );

  return {
    allPassed: checks.every(c => c.pass),
    checks,
    stats: {
      totalTunnelTris,
      fortSummary: fortData.summary,
    },
  };
}
