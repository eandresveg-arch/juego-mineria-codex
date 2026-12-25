const APP_VERSION = "13.0.0";
const CACHE_NAME = `minera-cerro-gris-v${APP_VERSION}`;
const CACHE_PREFIX = "minera-cerro-gris-";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./world/IndustrialScene.js",
  "./world/ShiftScene.js",
  "./machinery/Powertrain.js",
  "./machinery/Haulage.js",
  "./ui/DualSense.js",
  "./ui/MiniMap.js",
  "./ui/Operations.js",
  "./world/Atmosphere.js",
  "./machinery/FleetContact.js",
  "./machinery/ServiceFleet.js",
  "./world/WorkScene.js",
  "./production/Development.js",
  "./production/Plant.js",
  "./assets/machinery/scooptram_lhd_v18.glb",
  "./assets/machinery/cargador_frontal_v6.glb",
  "./assets/machinery/excavadora_hidraulica_v8_3.glb",
  "./assets/machinery/bulldozer_v2.glb",
  "./ui/mobile.css",
  "./ui/mobile.js",
  "./assets/audio/diesel_idle.mp3",
  "./assets/audio/diesel_work.mp3",
  "./assets/audio/hydraulic.mp3",
  "./assets/audio/reverse.mp3",
  "./assets/audio/ventilation.mp3",
  "./assets/audio/rolling.mp3",
  "./assets/audio/rock_dump.mp3",
  "./vendor/three/build/three.module.min.js",
  "./vendor/three/build/three.core.min.js",
  "./vendor/three/addons/loaders/GLTFLoader.js",
  "./vendor/three/addons/utils/BufferGeometryUtils.js",
  "./config/worldConfig.js",
  "./core/noise.js",
  "./core/GraphicsDiagnostics.js",
  "./core/SaveSystem.js",
  "./core/AudioManager.js",
  "./core/ChunkManager.js",
  "./world/GeologicalModel.js",
  "./world/BlockModel.js",
  "./world/TerrainGenerator.js",
  "./world/MineVisuals.js",
  "./world/Graphics.js",
  "./world/Valley.js",
  "./world/ContinuousMine.js",
  "./world/TunnelSurfaceMaterials.js",
  "./world/UndergroundMineGenerator.js",
  "./world/TunnelMeshGenerator.js",
  "./world/TunnelRenderGeometry.js",
  "./world/FortificationAndServices.js",
  "./world/ExcavationSystem.js",
  "./world/CollisionSystem.js",
  "./machinery/EquipmentRegistry.js",
  "./machinery/HydraulicAnimationController.js",
  "./machinery/EquipmentPhysics.js",
  "./machinery/EquipmentManager.js",
  "./production/MaterialSystem.js",
  "./production/LoadingAndDumpingSystem.js",
  "./production/MassBalanceAndProduction.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  // Elimina cualquier caché de versiones anteriores incompatibles
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
  if (event.data && event.data.type === "CLEAR_CACHES") {
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX)).map((k) => caches.delete(k)))
    );
  }
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Network-first para evitar servir versiones antiguas tras actualizar el juego
  event.respondWith(
    fetch(event.request, { cache: "no-cache" })
      .then((res) => {
        if (res && res.status === 200) {
          // GLB preinstalados con la versión.
          if (!url.pathname.endsWith(".glb")) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
          }
        }
        return res;
      })
      .catch(async () => (await caches.match(event.request,{ignoreSearch:true})) || (event.request.mode==="navigate"?await caches.match("./index.html"):null) || Response.error())
  );
});
