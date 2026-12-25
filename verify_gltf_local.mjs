import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "./vendor/three/build/three.module.min.js";
import { GLTFLoader } from "./vendor/three/addons/loaders/GLTFLoader.js";
import { EQUIPMENT_CATALOG } from "./machinery/EquipmentRegistry.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Prueba REAL de parseo con Three.js 0.178.0 + GLTFLoader local (sin CDN)
 * sobre los 4 archivos .glb originales en disco.
 */
async function parseGlbWithThree(filePath) {
  const buf = fs.readFileSync(filePath);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const loader = new GLTFLoader();
  return new Promise((resolve, reject) => {
    loader.parse(ab, "", (gltf) => resolve(gltf), (err) => reject(err));
  });
}

async function main() {
  console.log(`=== PRUEBA REAL THREE.JS ${THREE.REVISION} + GLTFLOADER LOCAL (OFFLINE) ===`);
  let allOk = true;
  for (const spec of EQUIPMENT_CATALOG) {
    const full = path.join(__dirname, spec.file);
    try {
      const gltf = await parseGlbWithThree(full);
      let meshes = 0;
      let tris = 0;
      const nodeNames = [];
      gltf.scene.traverse((obj) => {
        if (obj.name) nodeNames.push(obj.name);
        if (obj.isMesh && obj.geometry) {
          meshes++;
          const g = obj.geometry;
          tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
        }
      });
      const box = new THREE.Box3().setFromObject(gltf.scene);
      const size = new THREE.Vector3();
      box.getSize(size);
      console.log(
        `[PASS] ${spec.file} -> meshes=${meshes}, tris=${Math.round(tris)}, bbox=${size.x.toFixed(2)}×${size.y.toFixed(2)}×${size.z.toFixed(2)} m, nodos=${nodeNames.length}`
      );
    } catch (err) {
      allOk = false;
      console.error(`[FAIL] ${spec.file} -> ${err?.message || err}`);
    }
  }
  if (!allOk) process.exit(1);
}

main();
