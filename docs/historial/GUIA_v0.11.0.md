# FPGAeduDesign · Guía v0.11.0

## Instalar

Descomprime la entrega. En VS Code, Extensiones → … → Instalar desde VSIX. Elige el archivo Linux x64 o Windows x64 de `instaladores/`, acepta actualizar y ejecuta **Developer: Reload Window**. No necesitas npm para instalar. Para desarrollar con F5: abre `extension/`, ejecuta `npm ci` y `npm run compile`.

## Añadir un proyecto

Pulsa **+ Añadir proyecto** en Proyectos. El selector de VS Code te ofrece tres opciones.

| Opción | Qué hace |
|---|---|
| Crear proyecto vacío | Crea el JSON y las restricciones. Añade después tus archivos desde Sources o Testbenches. |
| Crear proyecto de ejemplo | Crea el ejemplo con Top, controlador y testbench para probar RTL, FSM y Waves. |
| Abrir proyecto existente | Activa el archivo `.lushay.json` que elijas. |

Para crear, elige el lenguaje, la placa y la carpeta madre. Escribe el nombre de la carpeta del proyecto y confirma con Enter. Esc cancela desde cualquier selector antes de confirmar el nombre. Si ya existe ese nombre, el campo te pide otro.

El proyecto aparece activo en la barra lateral. Selecciona cualquier proyecto de la lista para activarlo y continuar en el mismo editor. **Detalles del proyecto HDL** está en el menú contextual del proyecto. Los proyectos abiertos fuera del espacio de trabajo también quedan en la lista para poder volver a ellos.

La creación toma las rutas de herramientas activas. En **Herramientas** puedes elegir PATH, bin o un ejecutable concreto. El proyecto guarda su propia configuración.

## Editar y analizar

- **Sources** y **Testbenches** tienen acciones para crear un archivo o añadir uno existente. Al crear un archivo abre su código listo para editar. Completa la entidad o el módulo y, en un testbench, instancia y conecta el DUT. Quitar del proyecto elimina la referencia y conserva el archivo físico. El orden de Sources es el orden de compilación.
- **Top** muestra la entidad o módulo superior. Puedes cambiarlo desde esa fila o desde el menú contextual de una fuente.
- **Diseño → Analizar RTL** guarda las fuentes y comprueba el Top. Si hay varias candidatas y falta el Top, elige una. Al terminar aparece el esquema RTL. Una entidad VHDL que aún carece de arquitectura puede verse como caja de puertos. Las unidades y FSM se exploran desde Diseño.
- **Diseño → …** agrupa Implementación y Programación. Los pines se editan desde la fila del archivo de restricciones. Los menús de RTL, FSM y Waves conservan los controles de cada visor y su exportación.

## Seleccionar Top y corregir el caso and_gate

La fila **Top** aparece encima de Sources y muestra la entidad actual o **Sin seleccionar**. Haz clic para elegir entre las entidades/módulos declarados y sus archivos. También puedes usar **Seleccionar Top** sobre una fuente; si contiene varias entidades, se ofrece un selector. En Diseño, el icono de Top se ofrece para unidades declaradas, no para FSM ni módulos generados por síntesis.

La primera fuente con una única entidad se establece como Top. Crear otras fuentes conserva esa elección. Con varias candidatas y sin Top válido, analizar/implementar solicita una selección. Si queda una sola entidad y el proyecto aún apunta a un nombre antiguo, se actualiza a la entidad real antes de invocar herramientas. Un paquete VHDL por sí solo no se toma como Top.

En la captura reportada, el compilador buscaba `demo_top` y el diseño se llamaba `and_gate`. En ese proyecto, pulsa **Top → and_gate** y analiza RTL de nuevo. El campo corresponde al nombre de la entidad/módulo, no al nombre del archivo ni de la arquitectura.

## Simular

**Simulación → Configuración** permite elegir el modo, el testbench o el módulo y los tiempos, desde la barra lateral. En Testbench selecciona un archivo y su top de banco; el Top del DUT es una elección distinta. Crear un testbench lo registra y lo deja activo. En Interactivo selecciona el módulo, paso e intervalos. Pulsa **Ejecutar simulación** para abrir Waves. Las simulaciones con resultados aparecen en su sección para volver a abrirlas. Con una única entidad válida, se puede usar como objetivo; los objetivos inexistentes no se conservan por herencia del ejemplo.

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

## Verificación

La carpeta `VALIDACION/` registra las pruebas de creación, cancelación y selección de proyectos sin abrir pestañas, la entrega de resultados después del análisis y la configuración de simulación desde el árbol. Cada VSIX incluye los recursos del visor y las dependencias de su plataforma. Consulta el registro de Windows y Linux para conocer el alcance de la verificación.

## GitHub por versiones

Sube el contenido de `extension/` a la raíz del repositorio, incluida `.github/`. Conserva CHANGELOG, package.json, package-lock y guías; crea un commit y tag `v0.11.0` y conserva los anteriores. Actions genera VSIX por plataforma.
