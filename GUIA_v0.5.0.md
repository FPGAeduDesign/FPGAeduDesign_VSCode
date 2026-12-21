# FPGAeduDesign · Nativo compacto · 0.5.0

## Instalar o actualizar

En `instaladores/`, elige el VSIX de Linux x64 o Windows x64. En VS Code: Extensions → `…` → Install from VSIX. Actualiza la misma extensión `fpgaedudesign.lushay-code-vhdl` y recarga la ventana cuando VS Code lo indique. Para usar el instalador no necesitas instalar Node ni npm.

Abre la carpeta de tu proyecto y ejecuta **FPGAedu: HDL Workbench**. El código permanece en el editor nativo a la izquierda y el Workbench a la derecha. El tema, los menús, los tamaños y la fuente siguen los de VS Code. HDL conserva cuatro espacios y guías de indentación como valores por defecto.

La barra del título del Workbench añade accesos nativos a RTL, FSM, Ondas, Placa y pines y Herramientas. **Proyecto** está plegado inicialmente; dentro están Nuevo/Abrir y las fuentes.

## RTL: top e interior de los módulos

1. Abre `examples/hdl/demo-vhdl/` y pulsa **Analizar RTL**.
2. Se muestra `demo_top` con sus conexiones y la instancia `u_controller`.
3. Haz doble clic en el bloque `u_controller`, o selecciónalo y pulsa **Entrar al módulo**.
4. Se muestran las compuertas y registros internos. La ruta superior conserva la instancia por la que entraste.
5. **Volver**, un segmento de la ruta o **Top estructural** permiten subir de nivel. El selector Módulo también permite abrir uno directamente.
6. **Ajustar** centra y encuadra el esquema; 1:1 y el zoom permiten ver detalles.

Se conserva el skin Clásico legible de 0.4.0 y las conexiones reales de Yosys. No se sustituye por el pequeño RTL ilustrativo usado en las propuestas. Las instancias de módulos siguen siendo bloques en su nivel superior; entrar abre el esquema de ese módulo. Instancias que comparten la misma especialización comparten esquema interno. Un bloque primitivo o una caja negra sin definición no tiene una lógica interna que abrir. No es una vista física de placement/routing ni expansión de todos los bloques en un solo lienzo.

## FSM y código

**FSM** presenta un diagrama centrado con uniones curvas. Clic en un estado selecciona su rama original cuando existe una referencia verificada. Clic en una unión muestra las condiciones completas agrupadas y selecciona las líneas disponibles. El selector bajo el diagrama ofrece la misma navegación con teclado. La tabla conserva los patrones KISS2 completos.

Los nombres y codificaciones proceden del análisis real: no se asigna IDLE/ACTIVE/PAUSE por el orden de aparición de los estados. En el frontend GHDL hacia Verilog se aprovechan los comentarios de posición que GHDL emite; los archivos temporales no se ofrecen como si fueran tus fuentes. Cuando una referencia no existe o es ambigua, se muestra la fuente del módulo/registro y se informa de que no hay una posición exacta. Guarda y vuelve a analizar si cambias las fuentes.

Los resúmenes con `…` en las uniones se despliegan al seleccionar. `¬` significa negación, `∧` conjunción y `∨` alternativa. Los límites del detector de FSM de Yosys siguen vigentes; un diseño combinacional no genera una FSM.

## Placa y pines: imagen interactiva

1. En **Pines**, pulsa **Abrir editor visual de pines**. También puedes abrir el `.cst` directamente con el editor de restricciones.
2. Selecciona una fila existente, o añade una señal/plantilla.
3. En su panel de edición, pulsa **Seleccionar pin en la placa**.
4. Se abre la imagen original del perfil Lushay con sus puntos seleccionables. Un clic asigna el pin a esa fila; los pines ya usados y el seleccionado tienen indicadores.
5. Ajusta la señal, estándar IO, resistencias y demás opciones según tu placa. **Elegir puerto del top** recupera los puertos analizados o usa Yosys/GHDL desde PATH/bin.
6. Guarda con **Ctrl+S**. **Ver archivo** abre el texto y la flecha superior vuelve al Workbench conservando las ondas y mediciones.

Se mantiene el editor de Lushay para CST, PCF y LPF, con nueve imágenes de perfiles. Su selector de placa cambia el perfil visual y las plantillas; la placa que usa la compilación se define en `board` del `.lushay.json`, seleccionado en el asistente. Al reutilizar un proyecto con otra placa, actualiza ambos y revisa las asignaciones: no se reasignan pines automáticamente. La imagen representa los puntos disponibles en el mapa original, no todos los terminales internos del FPGA; reloj/LED integrados pueden configurarse con la plantilla o el número de pin.

## Ondas: A/B y desplazamiento

- **Cursor**: clic coloca el cursor activo A o B; Mayús+clic coloca B. Arrastra su bandera para moverlo.
- **A / B** seleccionan el cursor activo. Se ven dos líneas con estilos distintos y **Δt** muestra su distancia absoluta.
- **Ajustar A–B** encuadra el intervalo; el imán ajusta el cursor al cambio más cercano de la señal seleccionada.
- **Mano**, Alt+arrastre o Mayús+rueda desplazan la ventana. También puedes arrastrar la ventana del resumen inferior o sus extremos para cambiar el intervalo visible.
- Las flechas y el control Ventana permiten desplazarse horizontalmente. Un cursor fuera de la ventana sigue conservando su tiempo; selecciónalo para traerlo a la vista.
- **Señales** conserva la jerarquía, búsqueda, añadir/insertar/quitar y ordenar de 0.4.0.

En **Estímulos interactivos**, **Editar entradas** mantiene el comportamiento de dibujo de 0.4.0. Cambia a Cursor o Mano para medir o navegar sin editar entradas. Mayús+clic también permite medir sin modificar estímulos. Solo se editan entradas; las salidas e internas son de lectura. Cada modificación usa el mismo motor GHDL/Icarus de 0.4.0.

El desplegable **Testbench** reúne archivo, top y botones de configuración. La acción principal Ejecutar testbench sigue disponible arriba. VHDL genera GHW y una copia VCD digital para el visor; Verilog/SystemVerilog genera VCD. Guardar ondas exporta el formato principal.

## Herramientas y desarrollo

En **Herramientas**, usa PATH automático si tus ejecutables están en `/usr/bin`. Puedes configurar `/usr/bin` como bin o indicar cada ejecutable. Abrir o guardar estas rutas conserva la vista y las mediciones. El flujo heredado de bitstream completo continúa requiriendo Directorio bin. La extensión no instala OSS CAD Suite.

El contenido de `extension/` va en la raíz de tu fork, incluyendo `.github/`. No subas `node_modules/`, `dist/` ni `.fpgaedu_hdl/`. Para desarrollar: `npm ci`, `npm run compile`, F5. GitHub Actions genera los VSIX de Linux y Windows con las dependencias de ejecución.

`npm run test:ci` comprueba la lógica y la interfaz sin herramientas HDL externas. `HDL_INTERACTIVE_BIN=/ruta/bin npm run test:interactive` comprueba los modos de simulación reales. Consulta `VERIFICACION/V0.5.0/RESULTADOS.md` para la evidencia de esta entrega. Windows está empaquetado e inspeccionado; la ejecución de las pruebas locales se hizo en Linux. No se ha programado una placa física.

Los límites y ejemplos de los modos de simulación se detallan también en `GUIA_v0.4.0.md`. Los proyectos mixtos siguen pendientes.

Referencias: [acciones nativas de VS Code](https://code.visualstudio.com/api/references/contribution-points#contributes.menus), [webviews y temas](https://code.visualstudio.com/api/extension-guides/webview), [FSM de Yosys](https://yosyshq.readthedocs.io/projects/yosys/en/v0.51/cmd/fsm_export.html).
