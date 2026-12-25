# Cerro Gris 6.0 · Guía de operación

Entra en Mapa y flota para elegir entre seis vehículos. Los traslados rápidos siguen disponibles en modo libre. Guarda manualmente antes de cerrar. Se admite la partida de la versión 5.0.2 y se unifican los dos puntos antiguos de N-100.

## Mando de PS5

Conecta el DualSense por Bluetooth o USB. Abre el juego en Chrome, pulsa y suelta un botón y centra los sticks. El navegador debe reconocer el esquema estándar de Gamepad API. Usa un toque para iniciar si el navegador requiere interacción para el audio.

| Control | Acción |
|---|---|
| ✕ | Entrar, arrancar y liberar PARK, aceptar en menús |
| ○ / □ / △ | PARK / marcha / cámara |
| R2 y L2 | Acelerador y freno proporcionales |
| Stick izquierdo / derecho | Conducción o caminar / brazo y balde |
| L1 y R1 | Cargar y descargar |
| Cruceta ↑ ↓ ← → | Motor, luces, excavar, siguiente vehículo |
| L3 / R3 | Explorar a pie / cambiar banco de la excavadora |
| Options / Crear | Mapa y flota / producción |

En los paneles se navega con la cruceta, ✕ selecciona y ○ cierra. Suelta los mandos al cambiar entre pantallas. No se implementan gatillos adaptativos ni vibración.

## Ciclo

En N-50 busca el acopio MK-4, carga y descarga en MK-5. Para cargar un camión, déjalo con PARK y tolva baja, selecciona el cargador, acerca el balde a la parte trasera y mantén Vaciar. Como alternativa de juego, los camiones pueden recibir material directamente junto a un acopio. Detén el camión en destino, mantén Vaciar y luego baja la tolva con el stick derecho. La descarga de estéril corresponde al botadero.

Producción permite detener el circuito y vender concentrado. Las transferencias de mineral alimentan automáticamente el ROM. Los registros de descarga son acumulativos. La planta lleva un balance interno separado para evitar contar dos veces la misma masa. La ley, las tarifas, el rendimiento y el consumo son parámetros ficticios. El bono por turno exige transportar 150 t y vender 0,75 t de cobre contenido. En el taller y combustible se requiere motor apagado y PARK.

## Verificación

Ejecutar node validate.mjs y los archivos verify_*.mjs. Las pruebas de mando usan entradas sintéticas. La reconstrucción geométrica de excavaciones, el despacho de tráfico autónomo y la interacción física con todos los servicios siguen pendientes.
