import * as THREE from "../vendor/three/build/three.module.min.js";

/** Construye la geometría renderizable a partir del mismo generador que valida el mundo. */
export function buildTunnelRenderGeometry(generator, segment, options = {}) {
  const data = generator.buildSegmentData(segment, options);
  if (!data.positions.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(data.positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(data.uvs, 2));
  geometry.setAttribute("color", new THREE.BufferAttribute(data.colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(data.indices, 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
