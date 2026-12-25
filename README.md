# Minera Cerro Gris 3D — Simulador Minero de Mundo Abierto (v4.1.1 — parche de integración gráfica)

Aplicación web independiente (**100% offline** una vez descargada: **Three.js `0.178.0` + `GLTFLoader` integrados localmente en `vendor/three/`**, cero CDN externos), a escala real **1:1** (`5.000 × 5.000 × 1.000 m`), con el **Scooptram LHD V18** operativo en un ciclo productivo completo.

## Cómo Ejecutar Sin Conexión a Internet

> **Importante:** Ejecuta siempre mediante servidor HTTP local (nunca doble clic directo a `index.html` por restricciones CORS de `file://`).

### 1. Windows (1 clic)
Haz doble clic en **`start_windows.bat`**. Levanta un servidor HTTP local en `http://localhost:8080/index.html` y abre tu navegador automáticamente.

### 2. Android / Samsung Galaxy S25 Ultra (Termux)
```bash
chmod +x start_android_termux.sh
./start_android_termux.sh
```
Abre **Chrome** en orientación horizontal en `http://127.0.0.1:8080/index.html`. Para depurar sin Service Worker usa `?nosw=1`.

### 3. GitHub Pages / PWA
Sube el contenido de `minera_cerro_gris_world/` a un repositorio de GitHub y activa **Settings → Pages → Branch: `main` / `/ (root)`**. Incluye `.nojekyll`, `manifest.webmanifest` y `sw.js` (`v4.1.0`, network-first con limpieza automática de cachés obsoletas).

## Validación Reproducible

```bash
# Parseo real de los 4 GLB con Three.js 0.178.0 + GLTFLoader local (offline)
npm run verify:gltf

# Pruebas unitarias, simulaciones e integración (24/24 PASS)
npm run validate

# Verificación automatizada en Chrome/Chromium real + 7 capturas PNG
npm run verify:browser
```
Consulta `INFORME_ESTABILIZACION_V4_1.md` para el detalle completo de pruebas ejecutadas vs. pendientes en navegador/hardware real.

## Auditoría independiente
Consulta AUDITORIA_V4_1_1.md. Ejecuta npm run verify:geometry para probar el constructor real de mallas del visor. Render WebGL y jugabilidad en hardware real aún pendientes.
