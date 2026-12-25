# Registro de Cambios (CHANGELOG) — Minera Cerro Gris 3D

## [4.1.4] — Sonido interactivo
- Mezclador de efectos locales: motor diésel al ralentí y revolucionado, hidráulica, alarma de retroceso, ventilación, rodada y roca.
- El audio se inicia mediante interacción del usuario y responde a RPM, demanda hidráulica, velocidad, transferencia real de material y cámara.
- Control de silencio y volumen persistentes; diagnóstico de pistas y suspensión en segundo plano.
- Sin banda sonora ni anuncios; efectos originales de audio generativo, no grabaciones OEM.

## [4.1.3] — Interfaz móvil adaptativa
- Barra compacta, menú plegable, pantalla completa, instrumentos ampliables y mandos reubicados por orientación.
- Dirección táctil proporcional al tamaño real, botones de estado y liberación segura de entradas al perder foco.
- La simulación 3D, el mapa, los cuatro GLB y la física se mantienen sin modificación.
- Vista de comprobación de interfaz independiente de WebGL (`?uiPreview=1`).

## [4.1.2] — 2026-12-24 (Corrección de galerías invertidas)
- Corregida la base vertical de la malla: piso a su cota nominal, corona por encima y normales interiores.
- Cámara exterior/de inspección restringida por raycast contra roca y gálibo de navegación, sin mover físicamente el LHD.
- Verificación geométrica con rayos arriba/abajo en 26 galerías; 24 pruebas de regresión y 4 modelos GLB aprobados.
- Pendiente: inspección WebGL en dispositivo real; las intersecciones aún no son una unión booleana integral.

## [4.1.0] — 2026-12-22 (Fase de Estabilización Integral Offline)
### Estabilizado y Corregido
- **Zero CDN externos:** Integración local de Three.js `0.178.0` (`three.module.min.js`, `three.core.min.js`), `GLTFLoader.js` y `BufferGeometryUtils.js` en `vendor/three/`.
- **Fix de imports relativos en `vendor/three/addons/`:** Reemplazado import bare `'three'` por `'../../build/three.module.min.js'` para compatibilidad offline total en navegadores, WebViews y Node.js.
- **Diagnóstico automático WebGL/GPU (`core/GraphicsDiagnostics.js`):** Detección de WebGL2/1, GPU, `MAX_TEXTURE_SIZE`, renderizador por software y perfil de calidad seguro.
- **Service Worker endurecido (`sw.js` v4.1.0):** Limpieza automática de cachés anteriores, estrategia network-first y bypass `?nosw=1`.
- **Escenario 3D completo:** Renderizado explícito de infraestructura superficial, Portal N0, los 10 caserones y los 4 refugios móviles junto con las galerías y los 4 `.glb`.
- **Scripts de validación reproducible:** `verify_gltf_local.mjs` (parseo real offline de los 4 `.glb` con `GLTFLoader`), `browser_verify.mjs` (verificación CDP en Chrome/Chromium local + 7 capturas PNG) e `INFORME_ESTABILIZACION_V4_1.md`.

## [4.0.0] — 2026-12-22 (Ciclo Productivo Scooptram LHD V18 + App Independiente)
- Ciclo productivo completo (`MaterialSystem`, `LoadingAndDumpingSystem`, `MassBalanceAndProduction`), envolvente articulada 2-chasis, Sector Entrenamiento N-50, multitouch Android, `SaveSystem v4` (`24/24 PASS`).

## [3.0.0] — Integración de 4 GLB y Arquitectura Universal de Maquinaria (`17/17 PASS`)
## [2.0.0] — Entorno Subterráneo Transitable 10.66 km (`11/11 PASS`)
## [1.0.0] — Mundo Base 5×5×1 km (`8/8 PASS`)
