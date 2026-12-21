# FPGAeduDesign · v0.5.2

## Instalar y empezar

1. En VS Code abre **Extensiones → … → Instalar desde VSIX** y elige el instalador de tu sistema en `instaladores/`.
2. Ejecuta **Developer: Reload Window** si VS Code lo solicita. La identidad sigue siendo `fpgaedudesign.lushay-code-vhdl`; esta versión actualiza la anterior.
3. Abre tu proyecto `.lushay.json` con **FPGAedu: HDL Workbench**. Conserva tus rutas de Herramientas. Puedes usar `/usr/bin` o buscar por PATH; OSS CAD Suite no es obligatorio.
4. Pulsa **Analizar RTL** y usa los accesos RTL/FSM/Ondas de la barra superior de VS Code.

Para desarrollar desde el código fuente: abre la carpeta `extension`, ejecuta `npm ci` y `npm run compile`, y pulsa F5. No hace falta instalar dependencias de Node para usar el VSIX. Yosys, GHDL/Icarus y las herramientas de placa siguen siendo ejecutables externos.

## Tema claro y selección

Botones, listas y campos usan las parejas de fondo y texto del tema de VS Code. Se corrigieron también los controles deshabilitados y el estado activo. La tipografía sigue la configuración de interfaz y editor del usuario.

Al seleccionar una compuerta o un estado aparecen un contorno y un halo azules; una transición resalta su curva y su etiqueta. Hay un destello breve que respeta la preferencia de movimiento reducido. El resaltado funciona aunque el tema use un borde de enfoque transparente.

Las nuevas paletas A/B/C son propuestas en imágenes, dentro de `previews/`. La extensión conserva por ahora su paleta Clásico legible. Las imágenes comparan el mismo circuito real y la misma FSM en claro y oscuro; no representan circuitos distintos.

## Ajustar la FSM

Las FSM pequeñas curvan sus transiciones hacia el exterior, con carriles separados para direcciones opuestas. Se conservan las condiciones completas en el inspector y las referencias al código.

1. Pulsa **Editar disposición**.
2. Arrastra un estado para moverlo con sus conexiones.
3. Selecciona una transición y arrastra el círculo de control para cambiar su curvatura.
4. Arrastra el texto de una transición para ubicar su etiqueta.
5. Pulsa otra vez **Editar disposición** para volver a seleccionar y navegar al HDL. **Ver en código** también funciona mientras editas la disposición.

Los ajustes modifican únicamente el dibujo. No añaden ni eliminan estados o transiciones y no cambian las condiciones ni el HDL. Se guardan en el estado local del visor para el proyecto y la misma revisión de fuentes. Una revisión nueva usa su propia disposición. **Restablecer** recupera la distribución automática; **Ajustar y centrar** solo cambia la vista. Se conservan como máximo 20 disposiciones.

En FSM de más de seis estados se mantiene el enrutamiento automático con esquinas redondeadas; al mover una conexión, esta pasa a ser una curva ajustable.

## Zoom y regla temporal

- **Ctrl + rueda** acerca o aleja RTL, FSM y ondas alrededor de la posición del puntero. En macOS también se admite Cmd + rueda.
- Los botones +/− y Ajustar siguen disponibles. En ondas, Mayús + rueda desplaza el intervalo y la herramienta Mano permite arrastrarlo.
- **Guías** muestra u oculta líneas verticales de división y separadores horizontales. La regla y sus marcas siguen visibles aunque ocultes las guías.
- El zoom y las guías son cambios de presentación: no modifican estímulos ni vuelven a simular. Los cursores A/B permanecen en su tiempo.

## Guardar imágenes y ondas

Pulsa **Exportar imagen** en RTL/FSM o **Imagen** en Ondas. Elige SVG o PNG y después el destino en el diálogo de VS Code. También existe **FPGAedu: Exportar vista como imagen** en la paleta de comandos y en el menú del editor.

- **RTL/FSM:** exporta el diagrama completo con su disposición actual y sus colores resueltos. La selección queda visible; los controles de arrastre se ocultan en la imagen.
- **Ondas:** exporta las señales añadidas, el intervalo temporal visible, los formatos por señal y los cursores.
- **SVG:** vectorial, adecuado para ampliar o editar después.
- **PNG:** rasterizado hasta 2×, con límites de 8192 px por lado y 16 millones de píxeles. Para diagramas muy grandes, SVG conserva la nitidez.

**Guardar ondas** conserva su función original: exporta el archivo de simulación GHW para VHDL o VCD para Verilog/SystemVerilog. La exportación de imágenes corresponde al visor integrado de la extensión. GTKWave externo conserva sus propios controles.

## Comprobaciones de esta entrega

- Compilación TypeScript correcta; 35 pruebas automatizadas pasan y una integración de placa está omitida por requerir su entorno.
- Pruebas del visor en Chromium con datos de GHDL/Yosys: selección, navegación al HDL, jerarquía, arrastre de estados/curvas/etiquetas, restauración, zoom en las tres vistas y exportaciones PNG/SVG.
- Revisión de temas claro/oscuro y anchos de 320 a 1024 px. Los seis controles comprobados en el tema claro de prueba superan 4.5:1 de contraste de texto.
- Los dos VSIX se inspeccionaron para verificar recursos, dependencias y binarios nativos del sistema correspondiente.
- Linux: herramientas y visor probados. Windows: instalador empaquetado e inspeccionado; no se ejecutó VS Code en Windows en esta entrega. No se probó programación física de una placa.

Esta entrega se centra en la presentación y el manejo de diagramas. Conserva los motores de simulación y el flujo de construcción de la versión anterior.
