# Auditoría independiente — parche de arranque v4.1.1

Fuente: ZIP Google Drive v4.1 (4.585.087 bytes), MD5 a730de6369b9b7c87e1397950e76815f.
Original preservado. No se modificaron los cuatro archivos GLB.

## Error reproducido y corregido
index.html invocaba buildSegmentGeometry() inexistente. El método real es buildSegmentData().
Además, la salida no incluye normales; los índices Uint32Array requerían un BufferAttribute.
El módulo compartido world/TunnelRenderGeometry.js construye atributos position/uv/color, índices válidos, normales y límites con Three.js r178. El visor usa este módulo y el modelo geológico real. Se actualizó la versión de caché del Service Worker.

## Pruebas realizadas
- validate.mjs: 24/24 PASS antes y después del parche.
- verify_gltf_local.mjs: 4/4 PASS antes y después del parche.
- verify_render_geometry.mjs: 26 tramos (sin chimeneas), 85.792 triángulos, atributos finitos y todos los índices en rango. Utiliza exactamente la misma función que el visor actualizado.
- Chromium/WebGL: NO ejecutado. El lanzador del entorno carece del ejecutable /usr/lib/chromium/chromium. No se verificaron FPS ni capturas ni jugabilidad final.
- Longitud actual del trazado: 10,737 km (10,74 redondeados); el informe anterior indicaba 10,66 km.

## Deficiencias no corregidas en este parche
1. index.html no usa ChunkManager ni FortificationAndServices. Las pruebas de módulos no comprueban que los elementos se rendericen. El terreno y las galerías se crean de una sola vez.
2. ExcavationSystem registra esferas y acopios, pero el callback de la interfaz no reconstruye las mallas de roca ni elimina sus caras. Colisiones y geometría no comparten una representación consistente.
3. Prueba adicional de doble extracción: dos centros x=9,9 y x=10,1 m, y=-50 m, z=0 m, radio=4,2 m generan 841,02 t cada uno (1.682,04 t en total), aun con superposición casi completa. Marcar el bloque del centro no controla la unión de los volúmenes excavados ni la roca previamente retirada.
4. Caserones son cajas BackSide con aristas; refugios son cajas sólidas. No hay interiores accesibles ni reconstrucción de intersecciones real.
5. El rajo es un heightfield de terrazas sin camino en espiral independiente. La validación desciende por una trayectoria recta mediante resolver posición, sin comprobar pendientes transitables. Terreno visual: 140 divisiones por eje, 35,7 m entre muestras, insuficiente para representar bancos/rampas detalladamente.
6. El visor selecciona únicamente LHD y carece de modo de jugador a pie. Prueba UI de producción posiciona directamente el vehículo junto al acopio y descarga; no acredita viaje completo real.
7. Service Worker excluye GLB de caché; el servidor HTTP local funciona sin internet, pero no está garantizado reabrir PWA sin servidor.
8. Pruebas táctiles Node ejercitan entradas simultáneas del controlador, no eventos multitáctiles de hardware.

## Siguiente paso
Probar este parche en navegador y corregir primero las divergencias entre representación visual, física y geología. No incorporar equipos nuevos hasta verificar el recorrido completo.
