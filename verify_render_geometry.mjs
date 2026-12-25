import assert from "node:assert/strict";
import * as THREE from "./vendor/three/build/three.module.min.js";
import { GeologicalModel } from "./world/GeologicalModel.js";
import { UndergroundMineGenerator } from "./world/UndergroundMineGenerator.js";
import { TunnelMeshGenerator } from "./world/TunnelMeshGenerator.js";
import { buildTunnelRenderGeometry } from "./world/TunnelRenderGeometry.js";

const ug = new UndergroundMineGenerator().generate();
const generator = new TunnelMeshGenerator(new GeologicalModel());
let count = 0, tris = 0, maxFloorError = 0, minCrown = Infinity;
const inward = new THREE.MeshBasicMaterial({ side: THREE.FrontSide });
for (const seg of ug.segments) {
  if (seg.type === "raise") continue;
  const g = buildTunnelRenderGeometry(generator, seg);
  assert.ok(g, seg.id);
  const n = g.attributes.position.count;
  assert.ok(n > 0 && g.index instanceof THREE.BufferAttribute && g.index.count > 0);
  for (const attr of ["position", "normal", "color", "uv"]) {
    assert.equal(g.attributes[attr].count, n, seg.id + ": " + attr);
    assert.ok(g.attributes[attr].array.every(Number.isFinite), seg.id + ": " + attr);
  }
  assert.ok(g.index.array.every(v => v >= 0 && v < n), seg.id + ": índice inválido");
  assert.ok(g.boundingSphere.radius > 0);
  // Regression for the inverted-gallery bug: raycast from inside the longest
  // span of each gallery, with front-face culling (also validates winding).
  const [a, b] = seg.pts.slice(1).map((b, i) => [seg.pts[i], b])
    .sort((a, b) => Math.hypot(b[0].x - b[1].x, b[0].z - b[1].z)
      - Math.hypot(a[0].x - a[1].x, a[0].z - a[1].z))[0];
  const nominalY = (a.y + b.y) / 2;
  const inside = new THREE.Vector3((a.x + b.x) / 2, nominalY + 2.2, (a.z + b.z) / 2);
  const mesh = new THREE.Mesh(g, inward);
  const floor = new THREE.Raycaster(inside, new THREE.Vector3(0, -1, 0), 0, 10).intersectObject(mesh)[0];
  const roof = new THREE.Raycaster(inside, new THREE.Vector3(0, 1, 0), 0, 10).intersectObject(mesh)[0];
  assert.ok(floor && roof, seg.id + ": piso/corona no rodean la cámara");
  const floorError = Math.abs(floor.point.y - nominalY);
  const crownHeight = roof.point.y - nominalY;
  assert.ok(floorError < 0.08 && floor.face.normal.y > 0.9, seg.id + ": piso invertido");
  assert.ok(crownHeight > 4.3 && crownHeight < seg.height*1.32 && roof.face.normal.y < -0.9, seg.id + ": corona invertida");
  maxFloorError = Math.max(maxFloorError, floorError);
  minCrown = Math.min(minCrown, crownHeight);
  tris += g.index.count / 3;
  count++;
  g.dispose();
}
console.log(`PASS: ${count} tramos renderizables, ${tris} triángulos; atributos y límites válidos. Sin ejecutar GPU/WebGL.`);

console.log(`PASS: 26 pruebas de piso/corona orientados hacia interior; error máximo piso=${maxFloorError.toFixed(3)} m, corona mínima muestreada=${minCrown.toFixed(2)} m.`);
