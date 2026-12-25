import assert from "node:assert/strict";
import * as THREE from "./vendor/three/build/three.module.min.js";
import { GeologicalModel } from "./world/GeologicalModel.js";
import { UndergroundMineGenerator } from "./world/UndergroundMineGenerator.js";
import { TunnelMeshGenerator } from "./world/TunnelMeshGenerator.js";
import { buildTunnelRenderGeometry } from "./world/TunnelRenderGeometry.js";

const ug = new UndergroundMineGenerator().generate();
const generator = new TunnelMeshGenerator(new GeologicalModel());
let count = 0, tris = 0;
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
  tris += g.index.count / 3;
  count++;
  g.dispose();
}
console.log(`PASS: ${count} tramos renderizables, ${tris} triángulos; atributos y límites válidos. Sin ejecutar GPU/WebGL.`);
