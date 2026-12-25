/**
 * Registro e Interfaz de Importación Futura de Maquinaria GLB (Escala 1:1)
 * Preparado para montar los 4 modelos aprobados + 4 pendientes en la siguiente fase
 * sin modificar la arquitectura del mundo ni las colisiones.
 */
export const GLB_EQUIPMENT_REGISTRY = [
  {
    id: "excavadora_hidraulica",
    file: "excavadora_hidraulica_v8_3.glb",
    status: "aprobado_pendiente_integracion",
    scale: 1.0,
    spawn: { x: -920, y: -180, z: -490, yaw: 0.4 },
    collider: { type: "box", size: [4.2, 4.1, 11.5] },
    movableJoints: ["Torreta_Giro", "Pluma_Boom", "Brazo_Stick", "Balde"],
  },
  {
    id: "cargador_frontal",
    file: "cargador_frontal_v6.glb",
    status: "aprobado_pendiente_integracion",
    scale: 1.0,
    spawn: { x: 520, y: -18, z: 620, yaw: -0.6 },
    collider: { type: "articulated", front: [3.6, 3.9, 5.4], rear: [3.6, 3.9, 5.2] },
    movableJoints: ["Articulacion_Central", "Brazos_Levante", "Balde_Cargador"],
  },
  {
    id: "scooptram_lhd",
    file: "scooptram_lhd_v18.glb",
    status: "aprobado_pendiente_integracion",
    scale: 1.0,
    spawn: { x: 1460, y: -100, z: -1060, yaw: 1.57 },
    collider: { type: "articulated", front: [2.8, 2.55, 5.2], rear: [2.8, 2.55, 5.1] },
    movableJoints: ["Articulacion_Central", "Boom_LHD", "Balde_J"],
  },
  {
    id: "bulldozer",
    file: "bulldozer_v2.glb",
    status: "en_revision_pendiente_integracion",
    scale: 1.0,
    spawn: { x: -1620, y: 6, z: 860, yaw: 0.9 },
    collider: { type: "box", size: [4.94, 4.24, 8.1] },
    movableJoints: ["Hoja_10SU", "Ripper_Trasero", "Oruga_Izq", "Oruga_Der"],
  },
];

export class GlbEquipmentAdapter {
  constructor(registry = GLB_EQUIPMENT_REGISTRY) {
    this.registry = new Map(registry.map(item => [item.id, { ...item }]));
    this.mountedInstances = new Map();
  }

  getSpec(id) {
    return this.registry.get(id) || null;
  }

  registerReplacement(id, newFile, overrides = {}) {
    const prev = this.registry.get(id) || { id, scale: 1.0 };
    const updated = { ...prev, ...overrides, file: newFile };
    this.registry.set(id, updated);
    return updated;
  }

  /**
   * Hook listo para conectar GLTFLoader en la próxima iteración.
   */
  async mountWithLoader(id, gltfLoader, basePath = "./assets/machinery/") {
    const spec = this.getSpec(id);
    if (!spec) throw new Error(`Equipo no registrado: ${id}`);
    const gltf = await gltfLoader.loadAsync(basePath + spec.file);
    gltf.scene.scale.setScalar(spec.scale);
    gltf.scene.position.set(spec.spawn.x, spec.spawn.y, spec.spawn.z);
    gltf.scene.rotation.y = spec.spawn.yaw;
    this.mountedInstances.set(id, { spec, root: gltf.scene });
    return gltf.scene;
  }
}
