# FPGAeduDesign · Señales y simulación · v0.4.0

Esta versión mantiene el RTL Clásico legible y añade dos modos de simulación con un selector de señales común. Los controles siguen la fuente, tamaño y colores de interfaz de VS Code; las señales y sus valores siguen la fuente y tamaño del editor. Los cambios de tema o tamaño actualizan la vista sin volver a simular.

## Actualizar

Instala el `.vsix` de `instaladores/` correspondiente a `linux-x64` o `win32-x64` mediante Extensions → `…` → Install from VSIX. Actualiza la misma extensión `fpgaedudesign.lushay-code-vhdl`. No se necesita Node/npm para usar el instalador. Reinicia la extensión cuando VS Code lo indique.

Abre la carpeta de tu proyecto y ejecuta **FPGAedu: HDL Workbench**. Conserva tus fuentes en el editor nativo, a la izquierda, y el Workbench a la derecha.

En **Herramientas**, deja PATH automático si tus programas están en `/usr/bin` y ese directorio pertenece al PATH de VS Code. También puedes indicar `/usr/bin` como Directorio bin o configurar ejecutables individuales. El flujo de bitstream heredado sigue requiriendo Directorio bin. La extensión no instala OSS CAD Suite ni modifica tus herramientas.

## Modo Archivo testbench

En **Ondas → Archivo testbench**:

1. Utiliza el archivo declarado en el proyecto o pulsa **Elegir archivo…**.
2. Si el archivo contiene varias entidades/módulos, selecciona el superior desde el menú nativo de VS Code.
3. **Abrir código** abre el testbench en el editor. **Ejecutar testbench** compila las fuentes y los archivos de apoyo declarados y ejecuta el superior elegido. La selección queda guardada para el espacio de trabajo; no reescribe tu `.lushay.json`.
4. Recorre la traza con el cursor A, Cambio, Flanco ↑ y Reproducir. En este modo todas las señales son de lectura: los estímulos vienen del archivo.

`simulation.stopTime` en el proyecto limita la ejecución, además de las terminaciones y aserciones que contenga el banco de pruebas. En Verilog/SystemVerilog, el testbench debe generar `wave.vcd` mediante `$dumpfile("wave.vcd")` y `$dumpvars`.

## Modo Estímulos interactivos

En **Ondas → Estímulos interactivos**:

1. Selecciona una entidad/módulo de las fuentes y pulsa **Preparar módulo**. Se descubre y valida su interfaz usando el frontend HDL real, sin necesitar un archivo testbench escrito por ti.
2. La plantilla inicial alterna `clk`/`clock` y crea un pulso para nombres habituales de reset; los valores son visibles y editables. Los genéricos/parámetros del diseño usan sus valores por defecto.
3. Haz clic o arrastra sobre una **entrada** de un bit. Alternar, 0 y 1 definen el valor que dibujas. El motor genera un testbench temporal, lo ejecuta con GHDL o Icarus y actualiza la respuesta.
4. Para un bus, escribe un valor decimal sin signo, `0x…` o `0b…` y haz clic/arrastra en sus intervalos. **Reloj** o **Pulso** aplica un patrón a la entrada de un bit seleccionada.
5. Ajusta Paso (ns) e Intervalos para cambiar la duración. Acercar, Alejar, Ajustar y Ventana permiten editar intervalos pequeños y navegar la traza.
6. **Cancelar** detiene la ejecución y las actualizaciones en cola sin borrar los estímulos. Salidas e internas permanecen de lectura. Si cambias entradas mientras se ejecuta el simulador, la siguiente ejecución utiliza los estímulos más recientes. Los resultados de revisiones anteriores no sustituyen la respuesta actual. Mientras se calcula, las salidas se muestran como pendientes.

La interacción consiste en simulaciones automáticas y acotadas tras editar los estímulos, como el flujo de Module Debugger de Lushay. No es una conexión a una FPGA física ni una sesión del simulador pausada con breakpoints. La latencia depende del diseño y de tus herramientas.

La sesión admite hasta 64 puertos, 128 bits por puerto, 2048 bits totales y 512 intervalos. VHDL admite `std_logic`, `std_ulogic`, `bit`, sus vectores y `unsigned`/`signed`; Verilog/SystemVerilog usa entradas/salidas digitales elaborables por Yosys. Para records, enteros, inout, interfaces especiales o parámetros de simulación personalizados, utiliza un archivo testbench. Los buses se editan y muestran como patrones binarios; la presentación decimal es sin signo.

Los estímulos de la última sesión se guardan en `.fpgaedu_hdl/interactive-inputs.json`. Al preparar el mismo módulo se restauran si siguen siendo compatibles con sus puertos. Cambiar las fuentes invalida las trazas anteriores y requiere preparar de nuevo el módulo. Quitar una señal del visor no elimina sus estímulos.

## Seleccionar señales

Despliega **Señales** para abrir el navegador:

- **Jerarquía** limita la lista a un ámbito; Todo el diseño permite buscar en todas las rutas.
- **Buscar** filtra por nombre o ruta. La tabla muestra nombre, bits y tipo: E (entrada editable), S (salida), I (interna/lectura).
- Marca señales y pulsa **Añadir** o **Insertar debajo** de la seleccionada. Se evitan duplicados y se admiten hasta 48 señales visibles.
- Haz clic en el nombre de una onda para seleccionarla; ↑, ↓ y **Quitar señal** cambian su orden o visibilidad. No vuelven a simular ni cambian entradas, cursores o resultados.
- Cambiar entre modos conserva la selección y el cursor de cada uno. El panel Herramientas no reemplaza la vista ni reinicia la sesión.

## GHW y VCD

Para **VHDL**, GHDL genera `wave.ghw` como resultado principal y `wave.vcd` como copia digital para el visor integrado. **Guardar ondas** exporta el GHW completo, que conserva los tipos VHDL no representables en VCD. Si el testbench solo tiene tipos sin representación digital VCD, se conserva el GHW y se indica que debe abrirse en un visor compatible.

Para **Verilog/SystemVerilog**, el resultado principal es `wave.vcd`. El visor no convierte X/Z en ceros. La lista digital se limita a 200 señales y 200000 eventos; un VCD mayor de 25 MiB solicita reducir la simulación.

## Primera prueba recomendada

Abre `extension/examples/interactive/demo-vhdl/` y ejecuta **FPGAedu: HDL Workbench**:

1. En Archivo testbench, ejecuta `gate_tb`: debe aparecer `PASS: entradas, bus y registro`.
2. En Estímulos interactivos, prepara `gate_demo`.
3. En un intervalo, pon `a=1` y `b=1`; `and_out` debe tomar 1. Cambia una entrada a 0 y debe tomar 0.
4. Selecciona `bus_in`, escribe `0x5` y haz clic en un intervalo; `bus_out` debe tomar `0xA`.
5. Añade una señal de `fpgaedu_dut` desde Jerarquía y comprueba Añadir/Insertar/Quitar. Cambia de modo y abre Herramientas para verificar que cada sesión conserva su selección.

Hay ejemplos equivalentes para Verilog y SystemVerilog. Estos ejemplos prueban simulación; antes de programarlos en una placa es necesario asignar sus puertos a pines apropiados.

## Fork y pruebas

El contenido de `extension/` es el que debes llevar a la raíz de tu fork, incluyendo `.github/`. No subas `node_modules/`, los instaladores ni los resultados `.fpgaedu_hdl/`.

Para desarrollar: `npm ci`, `npm run compile` y F5. Pruebas sin herramientas externas: `npm run test:ci`. Pruebas de los dos modos con herramientas reales: configura `HDL_INTERACTIVE_BIN` al directorio que contiene GHDL, Yosys, iverilog y vvp, y ejecuta `npm run test:interactive`. El workflow Verify HDL examples incorpora estas pruebas.

Consulta `VERIFICACION/V0.4.0/RESULTADOS.md` para el alcance y la evidencia de esta entrega. Las pruebas reales de esta versión se hicieron en Linux; Windows está empaquetado e inspeccionado. No se ha programado una FPGA física.

Referencias: [GHDL](https://ghdl.github.io/ghdl/using/Simulation.html), [Lushay Module Debugger](https://learn.lushaylabs.com/vscode-extension/), [temas de webviews de VS Code](https://code.visualstudio.com/api/extension-guides/webview).
