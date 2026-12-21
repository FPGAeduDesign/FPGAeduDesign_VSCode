# FPGAeduDesign · Clásico legible · v0.3.0

Primera integración del diseño visual elegido sobre el código instalable v0.2.0.

## Qué incorpora

- Código en el editor nativo de VS Code, a la izquierda; Workbench a la derecha.
- Fuente, tamaño, tema, resaltado y funciones del editor configurados por VS Code. La extensión no impone una fuente ni instala tipografías.
- Valores por defecto para VHDL, Verilog y SystemVerilog: cuatro espacios, espacios en lugar de tabuladores y guías de indentación. Los ajustes del usuario siguen teniendo prioridad.
- Esquemático generado de la netlist real de Yosys mediante netlistsvg: símbolos AND/OR/NOT, multiplexores, comparadores y registros con marca de reloj. Las instancias y celdas sin símbolo específico permanecen identificadas por su tipo.
- Colores suaves para lógica, registros, puertos y constantes, adaptados al tema de VS Code.
- Zoom, Ajustar, 1:1, selección de celda en el dibujo o mediante la lista y detalle del número de bits en sus puertos.
- Seleccionar una celda con atributo `src` válido abre y selecciona su origen en el editor. Si GHDL/Yosys no conserva esa posición, se indica y se puede usar **Ver fuente del módulo**. No se inventan correspondencias.
- Herramientas en panel lateral: PATH automático, directorio bin y rutas individuales. Guardar usa los ajustes del espacio de trabajo y conserva pestaña, traza, señales y cursor.
- Logo original de FPGAeduDesign integrado en la cabecera y el icono del paquete.

## Instalación y primera prueba

1. Instala el VSIX correspondiente de `instaladores/` mediante Extensions → `…` → **Install from VSIX**. Reinicia la extensión cuando VS Code lo indique. No necesitas Node ni npm para usar ese instalador.
2. Abre la carpeta de tu proyecto HDL. Para la primera prueba también puedes abrir `extension/examples/hdl/demo-vhdl/`.
3. Ejecuta **FPGAedu: HDL Workbench** desde `Ctrl+Shift+P`. Para crear un proyecto nuevo utiliza **FPGAedu: Crear proyecto HDL**.
4. Abre **Herramientas**. Si tus ejecutables están en `/usr/bin` y ese directorio está en PATH, selecciona **PATH del sistema · automático**, deja las rutas individuales vacías y guarda. También puedes elegir **Directorio bin** e indicar `/usr/bin`.
   Para **Generar bitstream**, el flujo de placa heredado requiere **Directorio bin**; puedes usar `/usr/bin` y las rutas individuales necesarias. No exige OSS CAD Suite.
5. Pulsa **Analizar RTL**. Cambia del módulo `demo_top` al módulo `controller…` para ver su lógica interna.
6. Selecciona una compuerta. Comprueba su tipo y sus puertos. Usa **Ver fuente del módulo** para navegar al archivo HDL; **Ver en código** estará disponible solo cuando la netlist conserve una posición de origen.
7. Prueba **FSM**, **Ondas** y el panel de herramientas. El testbench de ejemplo comprueba 24 flancos.

## Código y ajustes

Los valores por defecto de indentación se aportan mediante `contributes.configurationDefaults`. Si tu proyecto o tu usuario ya tiene otra configuración para el lenguaje, revisa `editor.tabSize`, `editor.insertSpaces`, `editor.guides.indentation` y `editor.guides.highlightActiveIndentation` en VS Code. Esta entrega no reformatea ni sobrescribe tus fuentes existentes.

## Alcance de esta primera integración

Esta versión implementa el RTL clásico y su relación con el editor. Conserva el motor de simulación de v0.2: ejecuta el testbench y permite inspeccionar una traza VCD terminada. La edición de estímulos 0/1 con recompilación automática y el flujo GHW nativo de las propuestas interactivas todavía no están implementados en este paquete. Tampoco se incorpora una tabla de verdad de demostración al esquema de un proyecto real.

Los esquemas representan el RTL elaborado, no el resultado físico de place & route. Los nombres de estados se conservan según lo que Yosys exporta.

## Continuar en tu fork

Copia el contenido de `extension/` a la raíz de tu fork, incluidos `.github/`, `package.json`, `package-lock.json`, `resources/`, `src/` y `tests/`. Conserva tus proyectos en carpetas aparte y revisa el diff antes del commit. El workflow **Build VSIX** instala las dependencias fijadas con `npm ci`, compila, prueba y empaqueta para Linux y Windows. No subas `node_modules/` ni `instaladores/` al repositorio.

Para desarrollar: abre `extension/`, ejecuta `npm ci`, después `npm run compile` y finalmente F5. Para usar la extensión instalada abre la carpeta del proyecto HDL.

## Verificación

Consulta `VERIFICACION/V0.3.0/RESULTADOS.md`. Se comprobó compilación TypeScript, pruebas de regresión, renderizado de una netlist real guardada y funcionamiento de la interfaz. Los binarios HDL y una FPGA física no estuvieron disponibles para repetir aquí la síntesis y simulación completas. La ejecución del Extension Host y de las herramientas de tu sistema se debe comprobar en tu equipo. Windows está empaquetado e inspeccionado, sin ejecución de su Extension Host en esta máquina.

Referencias de implementación: https://github.com/nturley/netlistsvg y https://code.visualstudio.com/api/extension-guides/webview.
