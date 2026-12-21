# FPGAeduDesign · Guía v0.12.0

## Instalar y abrir

1. Descomprime la entrega y elige el VSIX de tu sistema en `instaladores/`.
2. En VS Code abre **Extensiones → ⋯ → Instalar desde VSIX…** y elige el archivo.
3. Abre el icono de FPGAeduDesign en la barra lateral. Usa **Añadir proyecto HDL** para crear o abrir el proyecto.
4. Elige el **Top** y revisa las rutas de las herramientas en **Herramientas**. La configuración anterior de tu proyecto se puede reutilizar. Para los pasos de alta y selección del Top puedes consultar la [guía de la v0.11.0](GUIA_v0.11.0.md).

## RTL y FSM

- **Analizar RTL** elabora el Top seleccionado. Si su primer análisis manual encuentra una única FSM propia del Top, abre su vista. Si el diseño es jerárquico, **FSM · n** en RTL abre las máquinas encontradas. Si el análisis termina con cero máquinas, FSM indica qué Top se analizó.
- Un clic en la lógica muestra su HDL y resalta las líneas de origen. Esc o un clic en el fondo limpia la selección. Usa doble clic en una instancia para entrar o en un bloque FSM para abrir esa máquina.
- La ruta superior sirve para volver a otro nivel. **Ajustar** centra el esquema. En **⋯** están el zoom exacto, el tamaño original, la fuente del módulo y PNG/SVG. Ctrl+rueda controla el zoom.
- El dibujo usa NOR, NAND y XNOR con burbuja cuando el inversor recibe toda su entrada de una compuerta escalar por una conexión privada. Las señales nombradas, puertos o conexiones reutilizadas conservan su representación explícita. El dibujo se proyecta sobre una copia de los datos del análisis.
- La ubicación del compilador permite saltar a la expresión. Si hay varias ubicaciones verificables, el selector permite elegir. Si la red sintetizada conserva solo la declaración del módulo, se indica como origen aproximado.

## Analizar al guardar

Está activo por defecto para el proyecto actual. El menú **Diseño → ⋯ → Alternar análisis al guardar** cambia el ajuste para ese proyecto en el espacio de trabajo. Selecciona un Top para que Ctrl+S o el autoguardado de una fuente elaboren ese Top. Los guardados seguidos se agrupan y se ejecuta un análisis a la vez.

Si el código contiene un error queda el último diagrama válido con un estado breve y acceso a **Output → FPGAedu HDL**. Al guardar una corrección se actualiza la vista abierta con el módulo y la escala que correspondan a la revisión. Implementar y programar son acciones manuales.

## Waves

En un panel estrecho aparecen las señales, su valor en el cursor activo y los controles de zoom. Al superar los 540 px de ancho de contenido vuelve la depuración. Usa el botón **Depuración** si prefieres el modo simple también en un panel amplio. Las señales, los tiempos A/B, el formato y la escala se conservan al cambiar de modo.

Los controles amplios incluyen flancos de reloj, mediciones A/B y herramientas para editar entradas de una sesión interactiva. La barra lateral **Simulación** elige entre testbench y estímulos interactivos y ejecuta ambos modos. Usa el menú de Waves para exportar la imagen o guardar GHW/VCD.

## Pines e implementación

- Desde una fila de restricciones, pulsa el nombre del puerto o su pin y elige el pad en la placa. Desde la placa, pulsa un pin libre y elige el puerto del Top en el selector junto a la imagen. **Opciones de la asignación** contiene las propiedades eléctricas y la edición manual. Guarda con Ctrl+S.
- En **Diseño**, pulsa **Generar bitstream**. La barra de estado indica la etapa y **Output → FPGAedu HDL** muestra el detalle.
- Con un bitstream vigente, pulsa **Programar FPGA en SRAM**. La barra de estado muestra el porcentaje si el programador lo emite y confirma al finalizar la herramienta. Para persistir tras apagar la placa, usa **⋯ → Programar FPGA en Flash**. El mismo menú permite detectar la placa.

## Código para GitHub

La carpeta `extension/` contiene las fuentes, el historial, ejemplos y verificaciones. `npm ci` instala dependencias y `npm run test:ci` ejecuta las pruebas automatizadas. El ZIP incluye los instaladores Linux x64 y Windows x64 con su SHA-256.
