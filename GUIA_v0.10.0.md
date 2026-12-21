# FPGAeduDesign · Guía v0.10.0

## Instalar

Descomprime la entrega. En VS Code, Extensiones → … → Instalar desde VSIX. Elige el archivo Linux x64 o Windows x64 de `instaladores/`, acepta actualizar y ejecuta **Developer: Reload Window**. No necesitas npm para instalar. Para desarrollar con F5: abre `extension/`, ejecuta `npm ci` y `npm run compile`.

## Crear desde cero

1. En la barra FPGAeduDesign → Proyectos, pulsa **Crear proyecto HDL**.
2. Deja **Vacío · crear mis propios archivos**, elige nombre, lenguaje y carpeta de destino. **Ejemplo** crea de forma explícita los archivos controller/demo_top/demo_tb del ejemplo clásico.
3. Elige la placa. En Vacío las restricciones empiezan sin asignaciones; seleccionarlas no añade fuentes de ejemplo.
4. Elige PATH automático, bin o ajusta después ejecutables individuales en Herramientas. Revisa el resumen y crea.

Se crea una carpeta nueva y se mantiene la ventana actual. La extensión vuelve al árbol del nuevo proyecto. No se añade ni reemplaza la carpeta del workspace, y no se ejecuta Abrir carpeta. Esto funciona también con una ventana sin carpeta abierta; la gestión del proyecto se realiza desde el árbol de FPGAeduDesign.

Un proyecto vacío contiene su `.lushay.json`, un archivo de restricciones vacío y `.gitignore`. `includedFiles` y `testBenches` empiezan como listas vacías y Top queda pendiente. Los archivos vecinos no se incorporan automáticamente. Los proyectos antiguos que declaren `includedFiles: "all"` mantienen ese comportamiento explícito hasta que edites su lista.

## Crear o incorporar archivos desde el árbol

| Lugar | Crear | Incorporar existente | Otras acciones |
|---|---|---|---|
| Sources | Crear archivo HDL | Añadir archivo existente | Orden de compilación; quitar referencia; seleccionar Top desde una fuente |
| Testbenches | Crear testbench | Añadir testbench existente | Usar como testbench activo; quitar referencia |
| Proyecto | Crear archivo HDL o testbench | Desde sus grupos | Elegir Top |
| Pines, señales, herramientas | No se ofrece crear HDL | No se ofrece incorporar HDL | Solo sus acciones propias |

Pasa el ratón por Sources/Testbenches para ver los iconos o utiliza el menú contextual. **Crear** pide un nombre como `and_gate.vhd`; utiliza la extensión del lenguaje del proyecto. Se crea en la carpeta física del proyecto y se añade solo ese archivo a su grupo virtual. Se abre en el editor nativo de VS Code. Si existe, se rechaza la creación y se conserva su contenido.

La fuente nueva contiene una entidad/módulo y arquitectura/cuerpo mínimos, que debes completar. El testbench contiene una estructura inicial con final de simulación: declara sus señales e instancia/conecta el DUT antes de esperar resultados del circuito. No genera conexiones ni estímulos a partir de puertos que aún no hayas definido.

Sources y Testbenches son grupos virtuales, no carpetas físicas. Quitar una referencia no elimina el archivo del disco. Puedes quitar todas las fuentes y regresar a un proyecto vacío. El orden de Sources es el orden de compilación; coloca paquetes y dependencias VHDL antes de sus usuarios.

## Seleccionar Top y corregir el caso and_gate

La fila **Top** aparece encima de Sources y muestra la entidad actual o **Sin seleccionar**. Haz clic para elegir entre las entidades/módulos declarados y sus archivos. También puedes usar **Seleccionar Top** sobre una fuente; si contiene varias entidades, se ofrece un selector. En Diseño, el icono de Top se ofrece para unidades declaradas, no para FSM ni módulos generados por síntesis.

La primera fuente con una única entidad se establece como Top. Crear otras fuentes conserva esa elección. Con varias candidatas y sin Top válido, analizar/implementar solicita una selección. Si queda una sola entidad y el proyecto aún apunta a un nombre antiguo, se actualiza a la entidad real antes de invocar herramientas. Un paquete VHDL por sí solo no se toma como Top.

En la captura reportada, el compilador buscaba `demo_top` y el diseño se llamaba `and_gate`. En ese proyecto, pulsa **Top → and_gate** y analiza RTL de nuevo. El campo corresponde al nombre de la entidad/módulo, no al nombre del archivo ni de la arquitectura.

## Simular

**Simulación → Configuración → Modo** permite elegir Testbench o Interactivo. En Testbench selecciona un archivo y su top de banco; el Top del DUT es una elección distinta. Crear un testbench lo registra y lo deja activo. En Interactivo selecciona el módulo, paso e intervalos y ejecuta. Con una única entidad válida, se puede usar como objetivo; los objetivos inexistentes no se conservan por herencia del ejemplo.

La selección de señales sigue en el árbol Señales. Añadir/quitar señales conserva cursores y zoom y no ejecuta otra simulación. Solo se dibujan estímulos sobre entradas. Los generadores de reloj/pulso requieren entradas de un bit. Se mantienen flancos ↑/↓ independientes, indicador A/B, navegación del cursor activo, Δt, ajuste A–B, formatos por señal/todas y Ctrl+rueda.

## Guías y estados en Waves

Las guías del área de ondas son verticales en divisiones principales de tiempo. La regla superior conserva marcas menores. El espaciado se adapta al zoom; no hay cuadrícula horizontal. Un relleno tenue utiliza el color de la señal durante sus intervalos conocidos en 1. X/Z no reciben ese relleno.

Abre desde **Proyectos → Abrir proyecto HDL** uno de estos archivos de la entrega:

| Lenguaje | Proyecto |
|---|---|
| VHDL | `extension/examples/hdl/states/vhdl/states-vhdl.lushay.json` |
| Verilog | `extension/examples/hdl/states/verilog/states-verilog.lushay.json` |
| SystemVerilog | `extension/examples/hdl/states/systemverilog/states-systemverilog.lushay.json` |

Ejecuta el testbench y muestra `state_view`. Con formato **Auto** o **Estados** verás **uno → dos → tres**. Selecciona Bin o Hex para comprobar la codificación real 00/01/10. Los tres testbenches verifican estado y LED durante diez flancos.

El proyecto declara las etiquetas de presentación:

```json
"waveformStates": {
    "state_view": {
        "00": "uno",
        "01": "dos",
        "10": "tres"
    }
}
```

Puedes usar una ruta completa sin rango, como `states_tb.dut.state_view`, en vez del nombre final. La ruta completa tiene prioridad; úsala si varias instancias tienen codificaciones diferentes. La anchura de los códigos debe coincidir con la señal. Sin mapa, Auto conserva la presentación numérica. Estados no convierte X/Z en valores conocidos.

En VHDL el ejemplo usa un enum nativo y un espejo digital `state_view`; GHDL guarda el GHW original. El visor integrado emplea su representación digital, no un lector universal de enums GHW. Verilog usa parámetros y un registro; SystemVerilog usa typedef enum. Las etiquetas no se adivinan de la codificación de Yosys. Los ejemplos son para simulación y requieren asignar sus puertos antes de implementar sobre una placa.

## Herramientas y vistas

Las rutas guardadas desde Herramientas se conservan en `toolchain` del proyecto. PATH funciona con herramientas en `/usr/bin`; bin puede apuntar a otra carpeta y una ruta individual tiene prioridad. Los proyectos antiguos sin ese campo heredan la configuración del workspace hasta guardar sus herramientas. El cambio de búsqueda no necesita recargar la ventana, conserva el diseño/sesión y deja obsoleto un bitstream generado con otras herramientas.

Proyecto sigue siendo una ficha de propiedades y orden de compilación. La barra lateral gestiona archivos y ejecución. RTL clásico, jerarquía, FSM con curvas/edición/latido/enlaces, exportación y el editor de pines se conservan. Pines ofrece Ajustar y escalas fijas 50/75/100/150/200 %; 100 % = 1:1. Guarda restricciones con Ctrl+S.

## Verificación y límites

La entrega incluye resultados de pruebas automatizadas, revisión de navegador claro/oscuro y simulaciones reales de estados y RTL con GHDL/Yosys/Icarus en los tres lenguajes. También se comprueba el reloj completo y una salida secuencial en simulaciones interactivas de 64 intervalos × 10 ns. Se inspeccionan los VSIX Linux/Windows y se comparan sus recursos con el código fuente. Las acciones de ventana/árbol se prueban con adaptadores de la API de VS Code; no se ejecutó una sesión gráfica nativa de Windows ni programación sobre FPGA física.

Siguen pendientes las sesiones completas guardables, generación automática de testbench a partir de todos los puertos, grupos virtuales personalizados, proyectos mixtos y lectura integrada completa de tipos GHW. Consulta `PENDIENTES.md`.

Referencias sobre formatos: [GHDL, opciones de simulación](https://ghdl.github.io/ghdl/using/Simulation.html) y [GTKWave, formatos Enum y filtros de traducción](https://gtkwave.github.io/gtkwave/ui/menu.html).

## GitHub por versiones

Sube el contenido de `extension/` a la raíz del repositorio, incluida `.github/`. Conserva CHANGELOG, package.json, package-lock y guías; crea un commit y tag `v0.10.0` y conserva los anteriores. Actions genera VSIX por plataforma. No se publica ni se sube nada al repositorio de forma automática desde esta entrega.
