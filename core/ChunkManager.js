/**
 * Gestor de Streaming Espacial (Chunks superficiales 250 × 250 m + Sectores subterráneos)
 * Carga y descarga dinámicamente geometría alrededor del jugador/cámara y libera memoria al descargar.
 */
export class ChunkManager {
  constructor(options = {}) {
    this.chunkSize = options.chunkSize || 250; // 250 × 250 m (20 × 20 = 400 chunks posibles en 5×5 km)
    this.loadRadiusChunks = options.loadRadiusChunks || 4;
    this.unloadRadiusChunks = options.unloadRadiusChunks || 6;
    this.loadedSurfaceChunks = new Map();     // key "cx,cz" -> { cx, cz, lod, payload }
    this.loadedUndergroundLevels = new Set(); // "N0", "N-50", ...
    this.onCreateChunk = options.onCreateChunk || null;
    this.onDisposeChunk = options.onDisposeChunk || null;
    this.stats = { loaded: 0, unloaded: 0, activeSurface: 0, activeUG: 0 };
  }

  worldToChunk(x, z) {
    return {
      cx: Math.floor(x / this.chunkSize),
      cz: Math.floor(z / this.chunkSize),
    };
  }

  update(playerX, playerY, playerZ, qualityProfile = "high") {
    const rad = qualityProfile === "low" ? 2 : qualityProfile === "medium" ? 3 : this.loadRadiusChunks;
    const unloadRad = rad + 2;
    const { cx, cz } = this.worldToChunk(playerX, playerZ);
    const maxIdx = Math.floor(2500 / this.chunkSize);

    // 1. Load nearby surface chunks with distance-based LOD
    for (let dx = -rad; dx <= rad; dx++) {
      for (let dz = -rad; dz <= rad; dz++) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < -maxIdx || nx >= maxIdx || nz < -maxIdx || nz >= maxIdx) continue;
        const distChunks = Math.hypot(dx, dz);
        if (distChunks > rad + 0.4) continue;
        const key = `${nx},${nz}`;
        const lod = distChunks <= 1.5 ? 0 : distChunks <= 3.0 ? 1 : 2;
        if (!this.loadedSurfaceChunks.has(key)) {
          const payload = this.onCreateChunk ? this.onCreateChunk(nx, nz, this.chunkSize, lod) : { key, lod };
          this.loadedSurfaceChunks.set(key, { cx: nx, cz: nz, lod, payload });
          this.stats.loaded++;
        }
      }
    }

    // 2. Unload far surface chunks & dispose GPU buffers
    for (const [key, entry] of this.loadedSurfaceChunks.entries()) {
      const distChunks = Math.hypot(entry.cx - cx, entry.cz - cz);
      if (distChunks > unloadRad) {
        if (this.onDisposeChunk) this.onDisposeChunk(entry.payload);
        this.loadedSurfaceChunks.delete(key);
        this.stats.unloaded++;
      }
    }

    // 3. Stream underground levels based on player depth & horizontal proximity
    this.loadedUndergroundLevels.clear();
    const nearUG = Math.hypot(playerX - 1120, playerZ + 1060) < 1200;
    if (nearUG || playerY < -10) {
      const levels = [
        { id: "N0", y: 0 },
        { id: "N-50", y: -50 },
        { id: "N-100", y: -100 },
        { id: "N-150", y: -150 },
        { id: "N-200", y: -200 },
      ];
      for (const lv of levels) {
        if (Math.abs(playerY - lv.y) <= 130) this.loadedUndergroundLevels.add(lv.id);
      }
    }

    this.stats.activeSurface = this.loadedSurfaceChunks.size;
    this.stats.activeUG = this.loadedUndergroundLevels.size;
    return this.stats;
  }

  disposeAll() {
    for (const entry of this.loadedSurfaceChunks.values()) {
      if (this.onDisposeChunk) this.onDisposeChunk(entry.payload);
      this.stats.unloaded++;
    }
    this.loadedSurfaceChunks.clear();
    this.loadedUndergroundLevels.clear();
    this.stats.activeSurface = 0;
    this.stats.activeUG = 0;
  }
}
