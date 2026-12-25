# Cerro Gris 7.0 · Galerías y cruces

El trazado conserva los sectores, coordenadas y mandos de 6.0. Una superficie continua conecta galerías, estocadas, caserones y excavaciones subterráneas nuevas. La apertura exterior del portal es intencional. La chimenea conserva su representación separada.

El acabado combina texturas proyectadas desde tres ejes, transiciones de roca entre revestimientos y normales compartidas entre sectores. La aplicación crea sectores cercanos a la cámara y libera los lejanos. Ultra aumenta la resolución interna hasta 8,5 millones de píxeles. Media mantiene un límite de 3,2 millones para celulares.

En N-50, sigue la galería desde el estacionamiento hasta MK-2. Comprueba el encuentro de las dos ramas con la galería principal. En Mapa y flota elige Giro Norte para revisar la unión ancha y la corona. Las partidas de 6.0 conservan su inventario. Solo las excavaciones nuevas identificadas como subterráneas se reconstruyen sobre la malla. Los cortes de superficie no deforman el rajo.

Ejecuta node verify_corners.mjs para comprobar bordes compartidos, visibilidad interior, carga por proximidad y restauración de un frente. Los rayos parten dentro de las labores, a 1,5 m de sus extremos. Las pruebas geométricas no miden FPS ni reemplazan una inspección con GPU.
