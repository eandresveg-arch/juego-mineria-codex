import { WORLD_CONFIG } from "../config/worldConfig.js";
import { GeologicalModel } from "./GeologicalModel.js";

/**
 * Modelo de Bloques Disperso (10 × 10 × 10 m -> 25 millones nominales)
 * No instancia bloques en escena; resuelve consultas y guarda únicamente bloques modificados/extraídos.
 */
export class BlockModel {
  constructor(geoModel = new GeologicalModel()) {
    this.geo = geoModel;
    this.blockSize = WORLD_CONFIG.blockModel.blockSizeM;
    this.modifiedBlocks = new Map(); // key: "ix,iy,iz" -> { extracted: bool, backfilled: bool }
  }

  _key(ix, iy, iz) {
    return `${ix},${iy},${iz}`;
  }

  worldToIndex(x, y, z) {
    return {
      ix: Math.floor((x + WORLD_CONFIG.dimensions.halfX) / this.blockSize),
      iy: Math.floor((-y) / this.blockSize), // 0..99 (-1000 m)
      iz: Math.floor((z + WORLD_CONFIG.dimensions.halfZ) / this.blockSize),
    };
  }

  getBlock(x, y, z) {
    const { ix, iy, iz } = this.worldToIndex(x, y, z);
    if (![x,y,z].every(Number.isFinite) || ix<0 || iz<0 || ix>=WORLD_CONFIG.blockModel.nx || iz>=WORLD_CONFIG.blockModel.nz || iy < 0 || iy >= WORLD_CONFIG.blockModel.ny) return null;
    const sample = this.geo.sample(x, y, z);
    const state = this.modifiedBlocks.get(this._key(ix, iy, iz)) || { extracted: false, backfilled: false };
    const volumeM3 = this.blockSize ** 3;
    return {
      ix, iy, iz,
      ...sample,
      extracted: state.extracted,
      backfilled: state.backfilled,
      tonnageVirtual: Number((volumeM3 * sample.density).toFixed(1)),
    };
  }

  setExtracted(x, y, z, extracted = true) {
    const { ix, iy, iz } = this.worldToIndex(x, y, z);
    this.modifiedBlocks.set(this._key(ix, iy, iz), { extracted, backfilled: false });
  }

  exportModifications() {
    return Array.from(this.modifiedBlocks.entries());
  }

  importModifications(entries) {
    this.modifiedBlocks = new Map(entries || []);
  }
}
