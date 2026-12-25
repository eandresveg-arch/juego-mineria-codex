/**
 * Sistema de Colisiones Físicas y Transitabilidad (Superficie + Subterránea + Refugios + Excavación Dinámica)
 * Expone rawHalfWidth y rawHeight reales por tramo para que EquipmentPhysics evalúe
 * la envolvente dinámica articulada del Scooptram LHD (3.164 × 2.88 × 9.895 m).
 */
export class CollisionSystem {
  constructor(terrainGen, ugData, excavationSystem = null, infraList = []) {
    this.terrain = terrainGen;
    this.ug = ugData;
    this.excavation = excavationSystem;
    this.infra = infraList;
    this.playerRadius = 0.65;
    this.playerEyeHeight = 1.75;
    this.refugeDoorsOpen = new Map();
  }

  setRefugeDoor(refugeId, open) {
    this.refugeDoorsOpen.set(refugeId, Boolean(open));
  }

  findNearestUndergroundEnvelope(x, y, z) {
    let best = null;
    let bestDist = Infinity;

    for (const seg of this.ug.segments) {
      if (seg.type === "raise") continue;
      const pts = seg.pts;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
        const lenSq = abx * abx + aby * aby + abz * abz || 1;
        let t = ((x - a.x) * abx + (y - a.y) * aby + (z - a.z) * abz) / lenSq;
        t = Math.max(0, Math.min(1, t));
        const px = a.x + abx * t;
        const py = a.y + aby * t;
        const pz = a.z + abz * t;

        const horizDist = Math.hypot(x - px, z - pz);
        const vertDiff = Math.abs(y - (py + this.playerEyeHeight));
        const score = horizDist + vertDiff * 0.65;
        if (score < bestDist) {
          bestDist = score;
          const rawW = seg.width || 5.0;
          const rawH = seg.height || 5.0;
          best = {
            kind: "tunnel",
            id: seg.id,
            levelId: seg.levelId,
            floorY: py,
            centerX: px,
            centerZ: pz,
            horizDist,
            rawHalfWidth: rawW * 0.5,
            rawHeight: rawH,
            halfWidth: rawW * 0.5 - this.playerRadius,
            ceilingY: py + rawH - 0.35,
          };
        }
      }
    }

    for (const alc of this.ug.alcoves) {
      const d = Math.hypot(x - alc.x, z - alc.z);
      if (d < 8.5 && Math.abs(y - (alc.y + this.playerEyeHeight)) < 5.0) {
        if (d < bestDist) {
          bestDist = d;
          best = {
            kind: "alcove",
            id: alc.id,
            levelId: alc.levelId,
            floorY: alc.y,
            centerX: alc.x,
            centerZ: alc.z,
            horizDist: d,
            rawHalfWidth: 7.0,
            rawHeight: 5.0,
            halfWidth: 6.5,
            ceilingY: alc.y + 4.8,
          };
        }
      }
    }

    for (const ref of this.ug.refuges) {
      const d = Math.hypot(x - ref.x, z - ref.z);
      if (d < 9.0 && Math.abs(y - (ref.y + this.playerEyeHeight)) < 4.5) {
        const open = this.refugeDoorsOpen.get(ref.id) !== false;
        if (open && (d < bestDist || (Math.abs(x-ref.x)<1.5 && Math.abs(z-ref.z)<3.4))) {
          bestDist = d;
          best = {
            kind: "refuge",
            id: ref.id,
            levelId: ref.levelId,
            floorY: ref.y + 0.35,
            centerX: ref.x,
            centerZ: ref.z,
            horizDist: d,
            rawHalfWidth: 5.0,
            rawHeight: 3.6,
            halfWidth: 4.5,
            ceilingY: ref.y + 3.2,
          };
        }
      }
    }

    if (this.excavation) {
      const cav = this.excavation.isInsideExcavatedVolume(x, y, z);
      if (cav) {
        return {
          kind: "excavated",
          id: cav.id,
          levelId: "Excavación Dinámica",
          floorY: cav.y - cav.radius * 0.55,
          centerX: cav.x,
          centerZ: cav.z,
          horizDist: 0,
          rawHalfWidth: cav.radius,
          rawHeight: cav.radius * 1.4,
          halfWidth: cav.radius - 0.5,
          ceilingY: cav.y + cav.radius * 0.7,
        };
      }
    }

    return best;
  }

  resolvePlayerStep(pos, nextPos, isUndergroundMode = false) {
    const surfaceY = this.terrain.sampleHeight(nextPos.x, nextPos.z);
    const env = this.findNearestUndergroundEnvelope(nextPos.x, nextPos.y, nextPos.z);
    const inUG = isUndergroundMode || (env && env.horizDist <= env.halfWidth + 2.2 && nextPos.y < surfaceY - 2.0);

    if (inUG && env) {
      let rx = nextPos.x;
      let rz = nextPos.z;
      if (env.horizDist > env.halfWidth && env.horizDist > 0.001) {
        const scale = env.halfWidth / env.horizDist;
        rx = env.centerX + (nextPos.x - env.centerX) * scale;
        rz = env.centerZ + (nextPos.z - env.centerZ) * scale;
      }
      const ry = Math.min(env.ceilingY, env.floorY + this.playerEyeHeight);
      return {
        x: rx,
        y: ry,
        z: rz,
        grounded: true,
        zoneKind: env.kind,
        laborId: env.id,
        levelId: env.levelId,
        collidedWall: env.horizDist > env.halfWidth,
      };
    }

    let sx = Math.max(-2485, Math.min(2485, nextPos.x));
    let sz = Math.max(-2485, Math.min(2485, nextPos.z));
    let collidedBuilding = false;
    for (const b of this.infra) {
      if (b.w && b.d && b.type !== "dump") {
        const hw = b.w * 0.5 + this.playerRadius;
        const hd = b.d * 0.5 + this.playerRadius;
        if (Math.abs(sx - b.x) < hw && Math.abs(sz - b.z) < hd) {
          sx = pos.x;
          sz = pos.z;
          collidedBuilding = true;
          break;
        }
      }
    }

    const groundY = this.terrain.sampleHeight(sx, sz);
    return {
      x: sx,
      y: groundY + this.playerEyeHeight,
      z: sz,
      grounded: true,
      zoneKind: "surface",
      laborId: "Superficie",
      levelId: "Superficie",
      collidedWall: collidedBuilding,
    };
  }
}
