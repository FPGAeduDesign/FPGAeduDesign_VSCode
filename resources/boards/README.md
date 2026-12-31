# Placas descritas por datos

Cada carpeta es una placa; su nombre es el identificador que se guarda en el proyecto (`board`).

1. Copia `explorer-edge-9k-v1` con un nombre nuevo (incluye la versión: `...-v2`).
2. Edita `board.json`: chip, reloj, periféricos, pines, voltaje de cada pin y zonas sobre la foto.
3. Reemplaza las fotos (`views`). Las zonas son `[x, y, ancho, alto]` en píxeles de cada foto.
4. Añade el identificador a la lista `board` de `fpgaedudesign.schema.json`.
5. Ejecuta `npm run test:ci`: comprueba fotos, zonas y voltajes.

Por ahora solo familia Gowin. El periférico `clock` y el periférico `leds` son obligatorios.

- `vectors`: nombre base de un puerto de varios bits y sus sinónimos, para la asignación automática.
- `aliases`: otros nombres que puede tener un puerto de un bit.
- `programmer`: perfil de openFPGALoader (`-b`). Si la placa tiene su propio programador, usa `cable` (`-c`), por ejemplo `ft2232`.
- `unusedPins`: pull que reciben los pines que el diseño no usa, y los que se dejan como están.
- `dualPurpose`: pines de configuración que las herramientas deben habilitar como entrada/salida.
