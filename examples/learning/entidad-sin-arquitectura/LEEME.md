# De la entidad a la arquitectura

1. Abre `caja_and.fpgaedudesign.json` con FPGAedu: HDL Workbench. Verás una caja con las entradas a/b y la salida y. Todavía no hay una implementación.
2. Pulsa Analizar RTL o haz doble clic: se indica que falta una arquitectura.
3. Renombra `caja_and_arch.vhd.example` a `caja_and_arch.vhd` y añádelo después de `caja_and.vhd` en includedFiles del JSON.
4. Guarda, analiza y haz doble clic en la caja. La arquitectura implementa la salida con una compuerta AND.
5. Usa Vista → Interfaz para volver al contrato de puertos y Vista → Arquitectura para explorar su implementación.

El ejercicio no incluye un testbench ni asignaciones físicas. Puedes añadirlos como siguientes pasos. La placa del perfil es Tang Nano 9K; configura sus pines antes de construir para hardware.
