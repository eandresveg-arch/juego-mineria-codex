# Informe de Estabilización Integral — Minera Cerro Gris 3D (v4.1)

**Fecha:** 2026-12-22  
**Objetivo:** Eliminar dependencias de CDN externos, estabilizar ejecución 100% offline mediante servidor HTTP local, validar parseo real de los 4 `.glb` con `GLTFLoader` local, endurecer el Service Worker, agregar diagnóstico automático de compatibilidad WebGL/GPU y documentar con total honestidad las pruebas ejecutadas vs. las bloqueadas por política de la VM.

---

## 1. Cambios de Estabilización Ejecutados

1. **Dependencias 100% locales (`vendor/three/`, cero CDN):**
   - Integrado **Three.js `0.178.0`** (`three.module.min.js`, `three.core.min.js`), **`GLTFLoader.js`** y **`BufferGeometryUtils.js`** localmente en `vendor/three/`.
   - Corregido el import relativo dentro de `GLTFLoader.js` y `BufferGeometryUtils.js` (`from '../../build/three.module.min.js'`) detectado durante la validación real en Node.js, evitando fallos en navegadores o WebViews estrictos.
   - Verificado `0` referencias a CDN externos en `index.html`, `sw.js` y todos los módulos ES.
2. **Diagnóstico Automático de Compatibilidad Gráfica (`core/GraphicsDiagnostics.js`):**
   - Detecta automáticamente WebGL 2.0 / WebGL 1.0, proveedor y renderizador GPU (`WEBGL_debug_renderer_info`), `MAX_TEXTURE_SIZE`, anisotropía, renderizado por software (`SwiftShader` / `llvmpipe`) y selecciona un perfil de calidad inicial seguro (`low` / `medium` / `high`).
   - Si WebGL no está disponible, muestra el error explícito en pantalla en lugar de fallar silenciosamente.
3. **Service Worker endurecido (`sw.js` v4.1.0):**
   - Caché versionada `minera-cerro-gris-v4.1.0` con limpieza automática en `activate` de cualquier caché previa (`minera-cerro-gris-*`).
   - Estrategia **network-first** (`cache: "no-cache"`) para evitar servir versiones incompatibles tras actualizar el juego, con respaldo offline incluyendo `vendor/three/`.
   - Soporte de bypass limpio mediante `?nosw=1` para depuración y pruebas reproducibles.
4. **Cobertura visual del escenario 3D (`index.html`):**
   - Incorporación explícita en escena de infraestructura superficial, marco estructural del Portal N0, los 10 caserones (`CS-01..CS-10`) y los 4 refugios móviles (`REF-01..REF-04`), además de los 4 `.glb`, acopios fragmentados y zonas de descarga.

---

## 2. Pruebas Unitarias, Integración y Parseo Real `GLTFLoader` (EJECUTADAS — PASS)

### A. Parseo real con Three.js `r178` + `GLTFLoader` local offline (`node verify_gltf_local.mjs`)
- **[PASS]** `assets/machinery/scooptram_lhd_v18.glb` → `93` mallas, `110,264` tris, bbox real `3.16 × 2.88 × 9.92 m`, `102` nodos.
- **[PASS]** `assets/machinery/cargador_frontal_v6.glb` → `88` mallas, `60,860` tris, bbox real `3.54 × 4.52 × 10.18 m`, `97` nodos.
- **[PASS]** `assets/machinery/excavadora_hidraulica_v8_3.glb` → `56` mallas, `75,384` tris, bbox real `3.32 × 5.14 × 8.95 m`, `63` nodos.
- **[PASS]** `assets/machinery/bulldozer_v2.glb` → `62` mallas, `48,180` tris, bbox real `5.14 × 4.24 × 8.25 m`, `68` nodos.

### B. Suite de Pruebas Unitarias, Simulaciones e Integración (`node validate.mjs` — `24/24 PASS`)
- **Pruebas Unitarias (5/5 PASS):** Integridad binaria de los 4 `.glb`, auditoría de 9 nodos críticos del LHD, gálibo 1:1 (`4.85×4.79 m`), excavación→material fragmentado sin doble contabilización y prevención de carga de material inexistente.
- **Simulaciones Automatizadas (5/5 PASS):** Envolvente dinámica 2-chasis en curva N-50 (`10.4 m`, `16.3°`, radio `13.1 m`, barrido `3.63 m`), hidráulica virtual bajo carga (`263–293 bar`, vástago `0.694 m`), bloqueo por gálibo Bulldozer (`0 m/s`), carguío progresivo (`14.00 t`, `ΔAcopio = 14.00 t`, `Cu 1.18%`), física bajo carga (`v_vacío=2.60 m/s > v_cargado=1.62 m/s`) y multitouch simultáneo.
- **Integración y Regresión (14/14 PASS):** Transporte y descarga en `DESCARGA_ENTRENAMIENTO_N50`, balance de masa y conservación de cobre (`782.21 t`, `ΔMasa = 0 t`, `ΔCu = 0 t`), `SaveSystem v4` round-trip sin duplicación y regresión completa v1–v3 (`27` tramos, `61,536` tris, `ChunkManager`).

### C. Servidor HTTP Local Offline (`15/15 PASS`)
- Verificación de respuesta `HTTP 200 OK` sin conexión externa para `index.html`, `manifest.webmanifest`, `sw.js`, `vendor/three/build/three.module.min.js`, `three.core.min.js`, `GLTFLoader.js`, `BufferGeometryUtils.js`, `core/GraphicsDiagnostics.js`, módulos de `machinery/` y `production/`, y los 4 `.glb` binarios.

---

## 3. Limitación Exacta del Entorno para Pruebas en Navegador / WebGL (NO DECLARADAS APROBADAS)

Durante la ejecución de `node browser_verify.mjs` contra `/usr/bin/chromium` (`156.0.8078.114`) dentro de esta VM sandbox ocurrieron dos bloqueos exactos del entorno:

1. **Bloqueo de navegación HTTP local por política de la VM:** al navegar a `http://127.0.0.1:<puerto>/index.html?nosw=1` y `http://localhost:<puerto>/index.html?nosw=1`, Chromium rechazó la petición a nivel de red con **`net::ERR_BLOCKED_BY_ADMINISTRATOR`**.
2. **Bloqueo de renderizado WebGL SwiftShader en headless:** al invocar Chromium con `--use-gl=angle --use-angle=swiftshader --enable-webgl`, el proceso GPU headless quedó suspendido hasta agotar el tiempo límite.

**Consecuencia documentada con transparencia:**
- **NO** se pudieron capturar imágenes reales WebGL desde Chromium dentro de esta VM.
- **NO** se declara aprobado el renderizado WebGL en navegador real, la ausencia de errores de shader/consola en Chrome, el ciclo ejecutado desde clics reales en navegador ni el rendimiento en PC (`60 FPS`) o **Samsung Galaxy S25 Ultra** (`30+ FPS`).

---

## 4. Procedimiento Reproducible de Validación en Navegador Real (PC / Windows / Linux)

El paquete incluye el script automatizado **`browser_verify.mjs`** (Node.js puro, sin instalar Playwright ni Puppeteer) listo para ejecutar en tu PC local con Chrome/Chromium instalado:

```bash
# 1. Validar parseo real de los 4 GLB con Three.js local (offline)
npm run verify:gltf

# 2. Validar pruebas unitarias, simulaciones e integración (24/24 PASS)
npm run validate

# 3. Ejecutar prueba automatizada en Chromium/Chrome real + capturar 7 PNGs reales
#    (superficie, rajo, portal, galerías, caserones, Scooptram y panel de producción)
npm run verify:browser
```

*Nota para Windows:* si tu navegador está en otra ruta, define la variable de entorno `CHROME_PATH` apuntando a `chrome.exe` (por defecto `browser_verify.mjs` busca automáticamente Chrome/Edge/Chromium en rutas estándar de Windows y Linux). Las 7 capturas reales se guardan en `capturas_validacion/`.
