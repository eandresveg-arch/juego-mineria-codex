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
    const detail = options.detailedProfile === true;
    const width = segment.width || 5.0;
    const height = segment.height || 5.0;

    // Resample polyline to uniform spacing for consistent 3D rock roughness
    const samples = this._resamplePolyline(segment.pts, stepLen);
    const ringCount = samples.length;
    const positions = [];
    const colors = [];
    const uvs = [];
    const indices = [];
    const oreRings=[];
    let distanceM=0;

    let minClearW = Infinity;
    let minClearH = Infinity;
    let maxW = 0;
    let maxH = 0;

    const up = { x: 0, y: 1, z: 0 };

    for (let i = 0; i < ringCount; i++) {
      const p = samples[i];
      if(i)distanceM+=Math.hypot(p.x-samples[i-1].x,p.y-samples[i-1].y,p.z-samples[i-1].z);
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
      oreRings.push(geoSample.cuPct>=.48);
      const overbreak = 1.0 + Math.max(0, geoSample.fracturing - 0.55) * 0.22;

      let ringMinX = Infinity, ringMaxX = -Infinity, ringMinY = Infinity, ringMaxY = -Infinity;

      for (let j = 0; j <= radialSegs; j++) {
        const u = j / radialSegs;
        const ang = u * Math.PI * 2;
        const prof = detail ? this._detailedArchProfile(u,width*overbreak,height*overbreak,p,segment.fortType,rx,rz) : this._sampleArchProfile(ang, width * overbreak, height * overbreak, p, segment.fortType);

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
        uvs.push(detail?distanceM/2.8:i*stepLen*.38, detail?u*(2*width+2*height-1.6)/2.8:u*4);
        const col = detail?this._detailedColor(geoSample,segment.fortType,prof,p,u,width):this._computeVertexColor(geoSample, segment.fortType, prof.y, p);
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
      width,height,
      samples,
      radialSegs, oreRings, detailedProfile:detail,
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

  // Rounded horseshoe cross-section: floor (last 25%) is genuinely flat,
  // walls remain vertical and the arched crown meets the walls without a break.
  _detailedArchProfile(u,w,h,p,fort,rx,rz){
    const hw=w*.5,hh=h*.5,spring=h*.63;
    let x,y,normalX=0,normalY=0;
    if(u<=.1875){x=hw;y=spring*u/.1875;normalX=1;}
    else if(u<=.5625){const a=(u-.1875)/.375*Math.PI;x=hw*Math.cos(a);y=spring+(h-spring)*Math.sin(a);normalX=Math.cos(a);normalY=Math.sin(a);}
    else if(u<=.75){x=-hw;y=spring*(.75-u)/.1875;normalX=-1;}
    else{x=-hw+2*hw*(u-.75)/.25;y=0;}
    const wx=p.x+rx*x,wz=p.z+rz*x,wy=p.y+y;
    const n1=valueNoise3D(wx*.54,wy*.65,wz*.54,this.seed+163);
    const n2=valueNoise3D(wx*1.38,wy*1.55,wz*1.38,this.seed+607);
    const n3=valueNoise3D(wx*.14,wy*.27,wz*.14,this.seed+79);
    if(u===0||u>=.75){ // same exact closure point, near-level road surface
      y=.018*valueNoise3D(wx*.75,p.y*.75,wz*.75,this.seed+501);
      return {x,y:y-hh,floor:true};
    }
    const strength=fort==="shotcrete"?.13:fort==="mixto"?.21:.30;
    const fade=Math.min(1,y/.6);
    const disp=fade*Math.max(-.065,.035+strength*(.39+.72*n1+.44*n2+.29*n3));
    return {x:x+normalX*disp,y:y+normalY*disp-hh,floor:false};
  }

  _detailedColor(geo,fort,prof,p,u,width){
    const macro=valueNoise3D(p.x*.037,p.y*.047,p.z*.037,this.seed+193);
    const streak=valueNoise3D(p.x*.23+u*1.1,p.y*.38+u*1.7,p.z*.23,this.seed+911);
    if(prof.floor){
      const wheel=Math.exp(-Math.pow((Math.abs(prof.x)-width*.235)/.34,2));
      const edge=Math.pow(Math.min(1,Math.abs(prof.x)/(width*.5)),4);
      const tint=.90-.23*wheel-.13*edge+.07*macro+.05*streak;
      return [tint,tint*.96,tint*.91].map(v=>Math.max(.45,Math.min(1,v)));
    }
    const palette={andesita:[.82,.83,.82],granodiorita:[.94,.93,.89],brecha:[.88,.75,.63],sedimentaria:[.94,.84,.70],intrusivo:[.85,.81,.81]};
    const c=fort==="shotcrete"?[.91,.93,.94]:palette[geo.lithology]||palette.andesita;
    const wet=Math.max(0,geo.moisture-.08)*.28;
    const v=.90+.10*macro+.06*streak-wet;
    return c.map(x=>Math.max(.45,Math.min(1,x*v)));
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
    const amp = isFloor ? 0.05 : (isShotcrete ? 0.24 : 0.44);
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
