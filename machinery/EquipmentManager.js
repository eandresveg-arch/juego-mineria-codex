import {drive} from "./FleetContact.js";
import { EQUIPMENT_CATALOG } from "./EquipmentRegistry.js";
import { EquipmentPhysics } from "./EquipmentPhysics.js";
import { HydraulicAnimationController } from "./HydraulicAnimationController.js";

/**
 * Gestor Universal de Flota Operable (EquipmentManager — v4)
 * Administra los 4 equipos GLB, entrada/salida, cámaras (exterior/cabina/balde/inspección),
 * luces, alarma retroceso, hidráulica acoplada a carga real y persistencia completa.
 */
export class EquipmentManager {
  constructor(collisionSystem, excavationSystem = null) {
    this.collision = collisionSystem;
    this.excavation = excavationSystem;
    this.units = new Map();
    this.activeEquipmentId = null;
    this.activeCameraMode = "exterior"; // exterior | interior | bucket | inspection

    for (const spec of EQUIPMENT_CATALOG) {
      this.units.set(spec.id, {
        spec,
        physics: new EquipmentPhysics(spec, collisionSystem),
        hydraulics: new HydraulicAnimationController(spec),
        object3D: null,
        loadStatus: "pending", // pending | loaded_glb | provisional_error
        loadError: null,
      });
    }
  }

  getUnit(id) {
    return this.units.get(id) || null;
  }

  getActiveUnit() {
    return this.activeEquipmentId ? this.units.get(this.activeEquipmentId) : null;
  }

  attachObject3D(id, object3D, loadStatus = "loaded_glb", loadError = null) {
    const u = this.units.get(id);
    if (!u) return;
    u.object3D = object3D;
    u.loadStatus = loadStatus;
    u.loadError = loadError;
    u.physics.applyToObject3D(object3D);
    u.hydraulics.applyToObject3D(object3D);
  }

  enterNearest(playerPos, maxDistM = 16) {
    let best = null, bd = Infinity;
    for (const u of this.units.values()) {
      const s = u.physics.state;
      const d = Math.hypot(playerPos.x - s.x, playerPos.y - (s.y + 1.5), playerPos.z - s.z);
      if (d < bd && d <= maxDistM) { bd = d; best = u; }
    }
    if (!best) return null;
    this.activeEquipmentId = best.spec.id;
    return best;
  }

  selectEquipment(id) {
    if (!this.units.has(id)) return null;
    this.activeEquipmentId = id;
    return this.units.get(id);
  }

  exitEquipment() {
    const u = this.getActiveUnit();
    this.activeEquipmentId = null;
    if (!u) return null;
    const s = u.physics.state;
    return {
      x: s.x - Math.cos(s.yaw) * 3.2,
      y: s.y + 1.75,
      z: s.z + Math.sin(s.yaw) * 3.2,
    };
  }

  cycleCameraMode() {
    const order = ["exterior", "interior", "bucket", "inspection"];
    const idx = (order.indexOf(this.activeCameraMode) + 1) % order.length;
    this.activeCameraMode = order[idx];
    return this.activeCameraMode;
  }

  excavateWithActiveEquipment() {
    const u = this.getActiveUnit();
    if (!u || !this.excavation) return null;
    const s = u.physics.state;
    if(!s.engineOn||u.spec.id==="bulldozer"||Math.abs(s.speedMs)>1)return null;
    const reach = u.spec.audited.lengthM * 0.55;
    const tx = s.x - Math.sin(s.yaw) * reach;
    const ty = s.inUnderground?s.y+1.8:this.collision.terrain.sampleHeight(tx,s.z-Math.cos(s.yaw)*reach)-1.6;
    const tz = s.z - Math.cos(s.yaw) * reach;
    if(s.inUnderground){
      for(let i=0;i<=4;i+=.5){
        const x=tx-Math.sin(s.yaw)*i,z=tz-Math.cos(s.yaw)*i;
        if(!this.excavation.isVoid?.(x,ty,z))return this.excavation.excavateVolume(x,ty,z,4.2,s.levelId||"Subterránea");
      }
      return null;
    }
    return this.excavation.excavateVolume(tx,ty,tz,4.2);
  }

  update(dt, controls = {}) {
    for (const [id, u] of this.units.entries()) {
      const isActive = id === this.activeEquipmentId;
      if(isActive)drive(u,dt,controls,this.units.values());else u.physics.step(dt,{});
      if (isActive && controls.actuators) {
        for (const [aid, val] of Object.entries(controls.actuators)) {
          if (val) u.hydraulics.command(aid, val, dt);
        }
      }
      const rpmNorm = Math.min(1, Math.max(0, (u.physics.state.rpm - 700) / 1400));
      const payloadRatio = u.physics.getPayloadRatio();
      u.hydraulics.update(dt, u.physics.state.engineOn, rpmNorm, payloadRatio, u.physics.state.steerRateRadS);

      if (u.object3D) {
        u.physics.applyToObject3D(u.object3D);
        u.hydraulics.applyToObject3D(u.object3D);
      }
    }
  }

  exportSaveState() {
    const fleet = {};
    for (const [id, u] of this.units.entries()) {
      fleet[id] = {
        physics: { ...u.physics.state },
        hydraulics: u.hydraulics.exportState(),
      };
    }
    return {
      activeEquipmentId: this.activeEquipmentId,
      activeCameraMode: this.activeCameraMode,
      fleet,
    };
  }

  importSaveState(data) {
    if (!data) return;
    this.activeEquipmentId = data.activeEquipmentId || null;
    this.activeCameraMode = data.activeCameraMode || "exterior";
    if (data.fleet) {
      for (const [id, saved] of Object.entries(data.fleet)) {
        const u = this.units.get(id);
        if (!u) continue;
        if (saved.physics) Object.assign(u.physics.state, saved.physics);
        if (saved.hydraulics) u.hydraulics.importState(saved.hydraulics);
      }
    }
  }
}
