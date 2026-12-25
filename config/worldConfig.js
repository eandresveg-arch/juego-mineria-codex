/**
 * Minera Cerro Gris — Configuración Central del Mundo 3D (Escala 1:1)
 * Convención de ejes Three.js: +X Este | -Z Norte | +Z Sur | +Y Elevación relativa al Nivel 0 (Portal)
 */
export const WORLD_CONFIG = {
  seed: 20261222,
  name: "Minera Cerro Gris",
  dimensions: {
    sizeX: 5000,         // m (-2500..+2500)
    sizeZ: 5000,         // m (-2500..+2500)
    halfX: 2500,
    halfZ: 2500,
    areaKm2: 25,
    geologyDepthM: 1000, // -1000 m bajo cota de referencia 0
    volumeKm3: 25,
    referenceDatumMsnm: 2200, // Nivel 0 = 2,200 msnm (Portal)
  },
  chunking: {
    surfaceChunkSize: 500,   // 10 × 10 chunks superficiales
    undergroundSectorSize: 250,
    lodDistances: [400, 1100, 2200, 4500],
  },
  openPit: {
    centerX: -820,
    centerZ: -480,
    lengthX: 1500,        // m aproximado
    widthZ: 1200,         // m aproximado
    maxDepthM: 210,       // 180..250 m
    benchHeightM: 15,
    rampWidthM: 28,       // 25..35 m
    rampGradePct: 10,
    rimOffsetY: 30,       // borde aprox. +30 m sobre Nivel 0
  },
  underground: {
    portal: { x: 480, y: 0, z: -560 },
    rampSectionM: { width: 8.0, height: 6.2 },
    transportSectionM: { width: 8.0, height: 6.2 },
    productionSectionM: { width: 7.2, height: 6.0 },
    maneuverBay: { width: 26, height: 6.4, length: 36 },
    rampGradePct: 11.0,   // 10..12%
    developedDepthM: 200,
    levels: [
      { id: "N0",   depthY: 0,    name: "Nivel 0 (Portal)",        role: "Acceso superficial y ventilación" },
      { id: "N-50", depthY: -50,  name: "Nivel -50",               role: "Desarrollo inicial y servicios" },
      { id: "N-100",depthY: -100, name: "Nivel -100",              role: "Producción y mantenimiento" },
      { id: "N-150",depthY: -150, name: "Nivel -150",              role: "Explotación de caserones" },
      { id: "N-200",depthY: -200, name: "Nivel -200",              role: "Producción y expansión futura" },
    ],
    targetLinearKmMin: 8.0,
    targetLinearKmMax: 14.5,
    spiralCenter: { x: 1120, z: -1060 },
    spiralRadiusM: 145,
    ventilationRaise: { x: 1420, z: -1550, radiusM: 2.5 },
  },
  blockModel: {
    blockSizeM: 10,       // 10 × 10 × 10 m -> 25M bloques nominales
    nx: 500,
    ny: 100,
    nz: 500,
  },
  qualityProfiles: {
    low:    { pixelRatio: 0.85, shadows: false, terrainSegs: 64,  viewDist: 2200, instancingScale: 0.35 },
    medium: { pixelRatio: 1.0,  shadows: true,  terrainSegs: 96,  viewDist: 3200, instancingScale: 0.65 },
    high:   { pixelRatio: 1.35, shadows: true,  terrainSegs: 128, viewDist: 4400, instancingScale: 1.0 },
    ultra:  { pixelRatio: 2.0,  shadows: true,  terrainSegs: 160, viewDist: 6500, instancingScale: 1.0 },
  },
  infrastructure: [
    { id: "chancador",     name: "Chancador Primario",         x: 140,   z: 410,  w: 140, d: 110, h: 36, color: 0x38bdf8 },
    { id: "acopio",        name: "Acopio Grueso (Stockpile)",  x: 620,   z: 520,  r: 95,  h: 44,  color: 0x7c6f64, type: "cone" },
    { id: "chancado2",     name: "Chancado Sec. y Harneros",   x: 1080,  z: 640,  w: 160, d: 110, h: 32, color: 0x0284c7 },
    { id: "concentradora", name: "Planta Concentradora",       x: 1540,  z: 790,  w: 260, d: 165, h: 38, color: 0x0369a1 },
    { id: "taller",        name: "Truck Shop / Taller Pesado", x: -480,  z: 1420, w: 220, d: 120, h: 24, color: 0x34d399 },
    { id: "combustible",   name: "Estación Combustible",       x: -30,   z: 1460, w: 120, d: 85,  h: 12, color: 0x10b981 },
    { id: "oficinas",      name: "Oficinas y Control",         x: -480,  z: 1860, w: 190, d: 95,  h: 16, color: 0x22c55e },
    { id: "campamento",    name: "Campamento y Casino",        x: 20,    z: 1900, w: 220, d: 130, h: 12, color: 0x16a34a },
    { id: "subestacion",   name: "Subestación 110 kV",         x: 520,   z: 1660, w: 135, d: 105, h: 18, color: 0xfbbf24 },
    { id: "agua",          name: "Estanques Agua Industrial",  x: 1020,  z: 1320, w: 110, d: 90,  h: 18, color: 0x0ea5e9 },
    { id: "garita",        name: "Garita Acceso / Spawn",      x: -200,  z: 2260, w: 70,  d: 45,  h: 9,  color: 0x34d399 },
    { id: "polvorin",      name: "Polvorín Aislado",           x: -2020, z: 2040, w: 95,  d: 75,  h: 10, color: 0xf87171 },
    { id: "helipuerto",    name: "Helipuerto Emergencia",      x: -740,  z: 1860, r: 28,  h: 1.5, color: 0x94a3b8, type: "pad" },
    { id: "botadero",      name: "Botadero Estéril Oeste",     x: -1780, z: 1000, w: 680, d: 520, h: 48, color: 0x8b6f4e, type: "dump" },
    { id: "relaves",       name: "Tranque de Relaves Sureste", x: 1850,  z: 1760, r: 440, h: 18, color: 0x1d4e68, type: "pond" },
  ],
};
