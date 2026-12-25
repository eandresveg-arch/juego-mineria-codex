# v5.0.2 — Sobreancho y maniobras LHD

- Galerías principales y rampas de 8 × 6,2 m; galerías productivas de 7,2–7,8 m, enlaces y descarga hasta 8,5 m. Chaflanes ampliados de 14 a 22 m.
- 24 nuevas estocadas de maniobra: 16 en los cuatro niveles y 8 en accesos/rampa helicoidal. Cámara de 26 m de ancho, 36 m de largo y 6,4 m de alto.
- Red de 13,11 km, 79 tramos incluidos raise. Señalización de giro, acceso rápido a cámaras de cada nivel y mapa con identificación de estocadas.
- Colisiones usan unión de las envolventes, índice espacial y límites de frentes. Fortificación, portal y servicios escalados a la nueva sección. Se mantienen posiciones originales de producción y otros activos.
- Prueba nueva: 24 giros completos del LHD sin colisiones, holgura mínima medida de 5,35 m durante maniobras ensayadas y 72 rayos de entrada sin obstrucción en las 24 bocas. Prueba CPU; no es una validación geotécnica ni visual en teléfono.
- Se corrigió la referencia de aceleración vacía/cargada: ambas pruebas parten de una posición real y comparten los mismos pasos de simulación.

# v5.0.1 — Materiales subterráneos y detalle de galerías

- Seis materiales PBR procedurales locales de 512 × 512: roca tronada, mineralizada, shotcrete, malla electrosoldada, piso minero y manga textil. Color, normal y mapa empaquetado AO/rugosidad/metalness; variaciones litológicas y humedad.
- Piso separado con huellas de ruedas, barro, escurrimientos y grava. Más detalle geométrico (32 vértices por anillo, muestreo longitudinal a 1,5 m), sección abovedada continua, UV en metros y caras de frente con UV planar.
- 207 bloques de malla para culling por distancia; servicios a resolución independiente, escombros y charcos instanciados, bandas de manga e iluminación subterranea reajustada.
- Se conservan las coordenadas, niveles, accesos, colisiones simplificadas, maquinaria, producción y compatibilidad de guardado v5.0.0.
- Validación CPU: `node verify_tunnel_textures.mjs` más regresiones previas. No constituye una prueba de rendimiento ni de acabado visual WebGL en teléfono.

# v5.0.0 — Operación integrada

- Rajo con bancos de 15 m, rampa continua de 28 m y fondo de producción. Malla adaptativa de 5 m en el rajo y caminos sobre el terreno.
- 55 tramos / 12,32 km, conexiones en los cuatro niveles, 24 accesos de servicios/refugio, roca con textura y normales multiescala, fortificación y servicios instanciados.
- Caserones irregulares, refugios con interior simple, infraestructura de planta, taller, correas y estanques; iluminación diferenciada UG/superficie.
- Mapa y navegación rápida, exploración a pie, flota original de cuatro GLB operables con hidráulica específica, acopios, transferencia, objetivos de toneladas y guardado de inventarios independientes.
- Sonidos locales de v4.1.4 conservados. La excavación continúa usando el modelo volumétrico simplificado existente; no hay unión booleana exacta ni circuito metalúrgico industrial.
- Validaciones CPU: node validate.mjs, verify_world_v5.mjs, verify_render_geometry.mjs, verify_gltf_local.mjs, verify_audio.mjs. FPS y aspecto final WebGL requieren dispositivo real.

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
