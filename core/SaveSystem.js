/**
 * Sistema de Guardado Persistente v4 (IndexedDB + fallback localStorage + Export/Import JSON)
 * Conserva sin duplicar ni perder masa:
 * - Posición, orientación, motor, horómetro, combustible, brazos y balde del Scooptram y flota
 * - Material dentro del balde (tonelaje, ley Cu, litología, origen)
 * - Excavaciones dinámicas, acopios fragmentados y zonas de descarga/stockpiles
 * - Balance de masa, producción acumulada e historial de ciclos
 * - Configuración de calidad gráfica y controles táctiles Android
 */
export class SaveSystem {
  constructor(dbName = "MineraCerroGrisDB", storeName = "saves") {
    this.dbName = dbName;
    this.storeName = storeName;
    this.fallbackKey = "minera_cerro_gris_save_v4";
    this.version = 4;
  }

  async _openDB() {
    if (typeof indexedDB === "undefined") return null;
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(this.dbName, 2);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(this.storeName)) {
            db.createObjectStore(this.storeName);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  buildSnapshot({
    player = null,
    machinery = null,
    excavation = null,
    material = null,
    loading = null,
    production = null,
    controlsConfig = null,
    graphicsQuality = "medium",
  } = {}) {
    return {
      version: this.version,
      savedAt: new Date().toISOString(),
      player,
      machinery: machinery ? machinery.exportSaveState() : null,
      excavation: excavation ? excavation.exportState() : null,
      material: material ? material.exportState() : null,
      loading: loading ? loading.exportState() : null,
      production: production ? production.exportState() : null,
      controlsConfig,
      graphicsQuality,
    };
  }

  restoreSnapshot(snapshot, { machinery, excavation, material, loading, production } = {}) {
    if (!snapshot || typeof snapshot !== "object") return false;
    if (excavation && snapshot.excavation) excavation.importState(snapshot.excavation);
    if (material && snapshot.material) material.importState(snapshot.material);
    if (loading && snapshot.loading) loading.importState(snapshot.loading);
    if (production && snapshot.production) production.importState(snapshot.production);
    if (machinery && snapshot.machinery) machinery.importSaveState(snapshot.machinery);
    return true;
  }

  async save(slot = "autosave", payload = {}) {
    const record = {
      version: this.version,
      savedAt: new Date().toISOString(),
      ...payload,
    };
    const db = await this._openDB();
    let stored=false;
    if (db) {
      stored=await new Promise((resolve) => {
        const tx = db.transaction(this.storeName, "readwrite");
        tx.objectStore(this.storeName).put(record, slot);
        tx.oncomplete = () => resolve(true);
        tx.onerror = tx.onabort = () => resolve(false);
      });
    }
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(`${this.fallbackKey}_${slot}`, JSON.stringify(record));stored=true;
      }
    } catch {
      // Entorno sin localStorage disponible
    }
    if(!stored)throw new Error("Sin almacenamiento disponible");
    return record;
  }

  async load(slot = "autosave") {
    const db = await this._openDB();
    if (db) {
      const fromDB = await new Promise((resolve) => {
        const tx = db.transaction(this.storeName, "readonly");
        const req = tx.objectStore(this.storeName).get(slot);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
      if (fromDB) return fromDB;
    }
    try {
      if (typeof localStorage !== "undefined") {
        const raw = localStorage.getItem(`${this.fallbackKey}_${slot}`);
        return raw ? JSON.parse(raw) : null;
      }
    } catch {
      return null;
    }
    return null;
  }

  exportJSON(payload) {
    return JSON.stringify({ version: this.version, savedAt: new Date().toISOString(), ...payload }, null, 2);
  }

  importJSON(jsonString) {
    const parsed = JSON.parse(jsonString);
    if (!parsed || typeof parsed !== "object") throw new Error("JSON de partida inválido");
    return parsed;
  }
}
