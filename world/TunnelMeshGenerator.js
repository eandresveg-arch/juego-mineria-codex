import { valueNoise3D } from "../core/noise.js";
import { WORLD_CONFIG } from "../config/worldConfig.js";

/**
 * Generador Procedural de Mallas Subterráneas (Sección nominal 5 × 5 m irregular)
 * - Piso transitable relativamente plano
 * - Cajas laterales aproximadamente verticales con rugosidad 3D real
 * - Corona abovedada irregular con sobreexcavaciones localizadas
 * - Envolvente libre mínima garantizada (>= 4.2 m ancho × >= 4.3 m alto)
 * - Nodos de intersección abiertos (sin tapas internas ni paredes atravesando)
 * - Separación entre geometría visual y segmentos simplificados de colisión
 */
export class TunnelMeshGenerator {
  constructor(geoModel, seed = WORLD_CONFIG.seed) {
    this.geo = geoModel;
    this.seed = seed;
  }

  /**
   * Genera vértices, índices, normales aproximadas, colores por litología/fortificación
   * y cápsulas de colisión simplificadas para un segmento de galería o rampa.
   */
  buildSegmentData(segment, options = {}) {
    const radialSegs = options.radialSegs || 16;
    const stepLen = options.stepLen || 4.0;
    const width = segment.width || 5.0;
    const height = segment.height || 5.0;

    // Resample polyline to uniform spacing for consistent 3D rock roughness
    const samples = this._resamplePolyline(segment.pts, stepLen);
    const ringCount = samples.length;
    const positions = [];
    const colors = [];
    const uvs = [];
    const indices = [];

    let minClearW = Infinity;
    let minClearH = Infinity;
    let maxW = 0;
    let maxH = 0;

    const up = { x: 0, y: 1, z: 0 };

    for (let i = 0; i < ringCount; i++) {
      const p = samples[i];
      const prev = samples[Math.max(0, i - 1)];
      const next = samples[Math.min(ringCount - 1, i + 1)];

      // Tangent vector
      let tx = next.x - prev.x;
      let ty = next.y - prev.y;
      let tz = next.z - prev.z;
      const tLen = Math.hypot(tx, ty, tz) || 1;
      tx /= tLen; ty /= tLen; tz /= tLen;

      // Right vector = cross(tangent, up)
      let rx = tz * up.y - ty * up.z;
      let ry = tx * up.z - tz * up.x;
      let rz = ty * up.x - tx * up.y;
      let rLen = Math.hypot(rx, ry, rz);
      if (rLen < 1e-4) { rx = 1; ry = 0; rz = 0; rLen = 1; }
      rx /= rLen; ry /= rLen; rz /= rLen;

      // Local vertical = cross(tangent, right): positive Y, even on ramps.
      // The opposite cross product had flipped the crown BELOW the floor.
      const ux = ty * rz - tz * ry;
      const uy = tz * rx - tx * rz;
      const uz = tx * ry - ty * rx;

      // Overbreak localized near junctions or fractured rock
      const geoSample = this.geo ? this.geo.sample(p.x, p.y, p.z) : { lithology: "andesita", moisture: 0.3, cuPct: 0.1, fracturing: 0.4 };
      const overbreak = 1.0 + Math.max(0, geoSample.fracturing - 0.55) * 0.22;

      let ringMinX = Infinity, ringMaxX = -Infinity, ringMinY = Infinity, ringMaxY = -Infinity;

      for (let j = 0; j <= radialSegs; j++) {
        const u = j / radialSegs;
        const ang = u * Math.PI * 2;
        const prof = this._sampleArchProfile(ang, width * overbreak, height * overbreak, p, segment.fortType);

        if (prof.x < ringMinX) ringMinX = prof.x;
        if (prof.x > ringMaxX) ringMaxX = prof.x;
        if (prof.y < ringMinY) ringMinY = prof.y;
        if (prof.y > ringMaxY) ringMaxY = prof.y;

        // World position (floor sits at p.y, center at p.y + height * 0.5)
        const localY = prof.y + height * overbreak * 0.5;
        const wx = p.x + rx * prof.x + ux * localY;
        const wy = p.y + ry * prof.x + uy * localY;
        const wz = p.z + rz * prof.x + uz * localY;

        positions.push(wx, wy, wz);
        uvs.push(i * stepLen * 0.25, u * 2.0);

        const col = this._computeVertexColor(geoSample, segment.fortType, prof.y, p);
        colors.push(col[0], col[1], col[2]);
      }

      const rw = ringMaxX - ringMinX;
      const rh = ringMaxY - ringMinY;
      if (rw < minClearW) minClearW = rw;
      if (rh < minClearH) minClearH = rh;
      if (rw > maxW) maxW = rw;
      if (rh > maxH) maxH = rh;
    }

    // Build inward-facing triangles (player is INSIDE the gallery)
    const stride = radialSegs + 1;
    for (let i = 0; i < ringCount - 1; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = i * stride + j;
        const b = (i + 1) * stride + j;
        const c = (i + 1) * stride + (j + 1);
        const d = i * stride + (j + 1);
        // Open ends: no cap triangles -> intersections remain physically open!
        indices.push(a, b, c, a, c, d);
      }
    }

    return {
      segmentId: segment.id,
      levelId: segment.levelId,
      type: segment.type,
      fortType: segment.fortType,
      samples,
      positions: new Float32Array(positions),
      colors: new Float32Array(colors),
      uvs: new Float32Array(uvs),
      indices: new Uint32Array(indices),
      metrics: {
        ringCount,
        triangleCount: indices.length / 3,
        minWidthM: Number(minClearW.toFixed(2)),
        minHeightM: Number(minClearH.toFixed(2)),
        maxWidthM: Number(maxW.toFixed(2)),
        maxHeightM: Number(maxH.toFixed(2)),
      },
    };
  }

  _sampleArchProfile(ang, width, height, p, fortType) {
    const hw = width * 0.5;
    const hh = height * 0.5;
    const c = Math.cos(ang);
    const s = Math.sin(ang);

    let bx, by;
    if (s < -0.45) {
      // Walkable flat floor with subtle gravel undulation
      const t = Math.max(-1, Math.min(1, c / 0.89));
      bx = t * hw;
      by = -hh;
    } else if (s > 0.2) {
      // Irregular arched crown (bóveda minera)
      bx = c * hw;
      by = hh * (0.28 + 0.72 * Math.sin((s - 0.2) / 0.8 * (Math.PI * 0.5)));
    } else {
      // Near-vertical sidewalls (cajas laterales)
      bx = Math.sign(c || 1) * hw;
      by = s * hh * 1.15;
    }

    // 3D procedural rock roughness (real geometry displacement)
    const n1 = valueNoise3D(p.x * 0.28 + c * 1.3, p.y * 0.28 + s * 1.3, p.z * 0.28, this.seed + 501);
    const n2 = valueNoise3D(p.x * 0.75 + c * 2.5, p.y * 0.75 + s * 2.5, p.z * 0.75, this.seed + 709);
    const isFloor = s < -0.45;
    const isShotcrete = fortType === "shotcrete";

    // Keep floor smooth enough for vehicles/player; sidewalls & crown get genuine rock jaggedness
    const amp = isFloor ? 0.05 : (isShotcrete ? 0.14 : 0.34);
    // Outward-biased displacement so the 4.2m × 4.3m clearance envelope is strictly preserved
    const disp = Math.max(-0.18, (n1 * 0.7 + n2 * 0.3) * amp + (isFloor ? 0 : 0.12));

    return {
      x: bx + (isFloor ? 0 : Math.sign(bx || 1) * disp * Math.abs(c)),
      y: by + (isFloor ? disp * 0.4 : disp * Math.max(0, s)),
    };
  }

  _computeVertexColor(geo, fortType, localY, p) {
    // Base color by lithology
    const palette = {
      andesita:     [0.34, 0.32, 0.30],
      granodiorita: [0.43, 0.41, 0.38],
      brecha:       [0.48, 0.34, 0.24],
      sedimentaria: [0.46, 0.40, 0.32],
      intrusivo:    [0.39, 0.33, 0.31],
    };
    let col = [...(palette[geo.lithology] || palette.andesita)];

    // Shotcrete gray mineral coating on crown/upper walls
    if (fortType === "shotcrete" && localY > -1.8) {
      col = [0.46, 0.47, 0.48];
    } else if (fortType === "mixto" && localY > 0.3) {
      col = [col[0] * 0.45 + 0.25, col[1] * 0.45 + 0.26, col[2] * 0.45 + 0.27];
    }

    // Copper mineralization streaks
    if (geo.cuPct > 0.45) {
      col[0] += 0.08;
      col[1] += 0.06;
    }

    // Floor dust / mud darkening + wet-rock darkening near lower walls
    if (localY < -2.0) {
      col = [col[0] * 0.72, col[1] * 0.68, col[2] * 0.62];
    } else if (geo.moisture > 0.45 && localY < -0.4) {
      col = [col[0] * 0.74, col[1] * 0.76, col[2] * 0.80];
    }

    // Micro variation to avoid any uniform plastic look
    const v = 0.90 + 0.10 * valueNoise3D(p.x * 0.4, p.y * 0.4, p.z * 0.4, this.seed + 911);
    return [
      Math.min(1, Math.max(0.05, col[0] * v)),
      Math.min(1, Math.max(0.05, col[1] * v)),
      Math.min(1, Math.max(0.05, col[2] * v)),
    ];
  }

  _resamplePolyline(pts, stepLen) {
    if (!pts || pts.length < 2) return pts || [];
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const dist = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      const steps = Math.max(1, Math.ceil(dist / stepLen));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        out.push({
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
          z: a.z + (b.z - a.z) * t,
        });
      }
    }
    return out;
  }
}
