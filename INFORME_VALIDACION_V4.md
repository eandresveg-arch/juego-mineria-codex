# Informe de Validación — Minera Cerro Gris 3D (v4)

**Fecha:** 2026-12-22  
**Alcance:** Consolidación del **Scooptram LHD V18** como primer equipo completamente operativo dentro de un ciclo productivo completo, ejecución independiente con `GLTFLoader` y conservación de toda la base v1/v2/v3.

---

## 1. Pruebas Unitarias (Node.js — Ejecutadas)
- **[PASS]** Integridad binaria de los 4 `.glb` originales (`scooptram_lhd=8.89 MB`, `cargador_frontal=4.93 MB`, `excavadora_hidraulica=6.08 MB`, `bulldozer=3.90 MB`).
- **[PASS]** Auditoría de nodos y pivotes reales en el chunk JSON de `scooptram_lhd_v18.glb`: verificados los 9 nodos críticos (`Scooptram_LHD_v18`, `Cabina_ROPS`, `Chasis_Delantero`, `Brazos_pivote`, `Balde_pivote`, `Rueda_DI/DD/TI/TD`).
- **[PASS]** Verificación de gálibo 1:1 respecto de galerías mínimas (`4.85 × 4.79 m`): LHD `3.164 × 2.88 × 9.895 m` (apto subterránea) vs Bulldozer `5.14 m` ancho (bloqueado en superficie, sin reescalar).
- **[PASS]** Conexión `ExcavationSystem` → `MaterialSystem` con prevención de doble contabilización: primera excavación produce `602.21 t` (`Cu 1.084%`); intento repetido en el mismo bloque retorna `null`.
- **[PASS]** Prevención de carguío de material inexistente: lejos de acopios, el balde permanece en `0 t` (`isLoading=false`).

## 2. Simulaciones Automatizadas (Node.js — Ejecutadas)
- **[PASS]** Conducción articulada LHD + envolvente dinámica de 2 chasis en curva N-50 (`10.4 m` recorridos, articulación `16.3°`, radio de giro virtual `13.1 m`, ancho barrido `3.63 m`).
- **[PASS]** Sistema hidráulico virtual con extensión de vástagos y consumo energético (`brazo=27.6°`, `vástago=0.694 m`, presión pico simulada `263 bar`, caudal `258 L/min`).
- **[PASS]** Bloqueo de colisión por gálibo para Bulldozer (`5.14 m` detenido a `0 m/s` en galería de `5 m`).
- **[PASS]** Carguío progresivo real en Acopio N-50: balde llega a `14.00 t (100%)`, reducción exacta del acopio `Δ = 14.00 t`, ley conservada `Cu 1.18%`.
- **[PASS]** Física e hidráulica bajo carga + entrada simultánea multitouch: velocidad a `1 s` vacío `2.60 m/s` > cargado `1.62 m/s`, presión pico bajo carga `293 bar`, avance + dirección + brazo + balde ejecutados simultáneamente.

## 3. Pruebas de Integración y Regresión (Node.js — Ejecutadas)
- **[PASS]** Transporte físico y descarga progresiva en `DESCARGA_ENTRENAMIENTO_N50`: `14.00 t` acumuladas (`Cu 1.18%`), `1` ciclo registrado con trazabilidad `ACOPIO_ENTRENAMIENTO_N50 → DESCARGA_ENTRENAMIENTO_N50`.
- **[PASS]** Balance de masa y conservación de cobre contenido: `Entrada = 782.21 t`, `Contabilizado = 782.21 t`, `ΔMasa = 0 t`, `ΔCu = 0 t`.
- **[PASS]** Persistencia `SaveSystem v4` round-trip (cierre y reapertura simulada): `14 t` descargadas restauradas, `1` ciclo, `419.96 L` combustible, configuración táctil restaurada, `ΔMasa = 0 t` (sin duplicación ni pérdida).
- **[PASS]** Regresión completa v1/v2/v3 (`11/11 PASS`): mundo `5.000 × 5.000 m`, reserva `-1.000 m`, `27` tramos (`61,536` tris, `minW=4.95 m`, `minH=4.89 m`), fortificación instanciada, `0` conflictos rajo↔túneles/caserones, tránsito continuo Portal→`-198.2 m` y fondo rajo `-178.3 m`, ingreso a `REF-01`, `ChunkManager 250×250 m` (`61` chunks liberados) y excavación transitable.

## 4. Pruebas en Servidor HTTP Local / Navegador (Entorno VM)
- Verificación de servidor HTTP local (`python3 -m http.server`) sirviendo `index.html`, módulos ES (`./machinery/*`, `./production/*`, `./world/*`), `manifest.webmanifest`, `sw.js` y los 4 archivos `.glb` binarios con HTTP `200 OK` y tamaños íntegros.
- Validación sintáctica y estructural del HTML/JS (`check_web_app.py`).
- *Nota sobre CDN en VM offline:* el entorno de pruebas de la VM no tiene salida a internet hacia `cdn.jsdelivr.net` (Three.js), por lo que el renderizado WebGL completo con `GLTFLoader` en navegador real debe comprobarse en el equipo local del usuario con conexión a internet (o sirviendo Three.js localmente).

## 5. Pruebas Pendientes en Hardware Real (NO declaradas alcanzadas)
- **PC (RTX 3060 / 16 GB RAM):** medición real de `60 FPS` sostenidos con los 4 `.glb` cargados en `Calidad: Alta`.
- **Android (Samsung Galaxy S25 Ultra, horizontal):** medición real de `30+ FPS` sostenidos en `Calidad: Media`, prueba táctil multitouch real con dedos sobre pantalla (conducción + hidráulica simultáneas) y verificación de memoria RAM al cargar los `23.8 MB` de GLB.
- **Inspección visual de renderizado `GLTFLoader`:** confirmación visual en Chrome Desktop y Chrome Android de los materiales/normales de `scooptram_lhd_v18.glb` dentro del Sector Entrenamiento N-50.
