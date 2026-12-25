import path from "node:path";
import { fileURLToPath } from "node:url";
import { TerrainGenerator } from "./world/TerrainGenerator.js";
import { UndergroundMineGenerator } from "./world/UndergroundMineGenerator.js";
import { GeologicalModel } from "./world/GeologicalModel.js";
import { BlockModel } from "./world/BlockModel.js";
import { ExcavationSystem } from "./world/ExcavationSystem.js";
import { CollisionSystem } from "./world/CollisionSystem.js";
import { SaveSystem } from "./core/SaveSystem.js";
import { WORLD_CONFIG } from "./config/worldConfig.js";
import { validateWorldFull } from "./world/WorldValidator.js";
import { validateMachinery } from "./machinery/EquipmentValidator.js";
import { validateProductiveCycle } from "./production/ProductionValidator.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const tg = new TerrainGenerator();
const geo = new GeologicalModel();
const bm = new BlockModel(geo);
const ug = new UndergroundMineGenerator().generate();
const exc = new ExcavationSystem(bm);
const col = new CollisionSystem(tg, ug, exc, WORLD_CONFIG.infrastructure);
const saveSys = new SaveSystem();

const worldRes = await validateWorldFull(ug, tg, bm, geo);
const taggedWorld = worldRes.checks.map(c => ({
  testType: "Regresión / Simulación",
  ...c,
}));

const machRes = validateMachinery(__dirname, col, exc, saveSys);
const prodRes = validateProductiveCycle(ug, col, exc, saveSys);

const all = [...taggedWorld, ...machRes.checks, ...prodRes.checks];
console.log("=== VALIDACIÓN COMPLETA v4 (MUNDO + SCOOPTRAM LHD V18 + CICLO PRODUCTIVO) ===");
for (const c of all) {
  console.log(`${c.pass ? "[PASS]" : "[FAIL]"} [${c.testType} | ${c.category}] ${c.name} -> ${c.detail}`);
}
const passed = all.filter(c => c.pass).length;
console.log(`RESULTADO AUTOMATIZADO (Node.js): ${passed}/${all.length} PASS`);
if (passed !== all.length) process.exit(1);
