# FPGAeduDesign · v0.7.1 · Explorador nativo

## Instalar y empezar

1. Descomprime la entrega. En `instaladores/` encontrarás los VSIX para Linux x64 y Windows x64.
2. En VS Code abre Extensiones → menú `…` → **Instalar desde VSIX…**. Elige el archivo de tu sistema y recarga la ventana si se solicita.
3. Pulsa el logo de **FPGAeduDesign** en la barra de actividad. Si lo ocultaste, vuelve a activarlo desde el menú contextual de esa barra.
4. En **Proyectos**, usa **Nuevo proyecto** o **Abrir proyecto**. También están en la paleta de comandos con el prefijo `FPGAedu:`.

No necesitas ejecutar F5 ni instalar las dependencias de desarrollo para usar el VSIX. Para modificar la extensión, abre la carpeta `extension/`, ejecuta `npm ci` y `npm run compile`, y después F5.

## Un árbol que puedes plegar

El explorador tiene cuatro vistas nativas: **Proyectos**, **Diseño**, **Simulación** y **Herramientas**. Puedes plegar cada encabezado y cada grupo mediante su flecha; la acción **Contraer todo** está en la barra de cada árbol. Se guardan los grupos que dejaste abiertos o cerrados para el espacio de trabajo.

Proyectos muestra las fuentes, testbenches y restricciones de cada proyecto. El proyecto marcado como activo gobierna las vistas de diseño. Seleccionar otra vez ese mismo proyecto conserva el análisis y la simulación. Para cambiar a otro, primero debe terminar o cancelarse la operación en curso.

Diseño muestra las unidades declaradas y, después de analizar RTL, las FSM que extrajo Yosys. La lista no inventa máquinas cuando el compilador no las extrajo. Simulación muestra los bancos de pruebas del proyecto, el módulo interactivo preparado y los resultados disponibles. Herramientas agrupa síntesis, simulación y programación con su ruta o la indicación `PATH`.

## Pestañas y código

RTL, FSM, Ondas, Herramientas, Implementación y Programación se abren como pestañas independientes de VS Code, en el grupo derecho. Las fuentes HDL se abren en el editor nativo izquierdo. Puedes reorganizar las pestañas como cualquier editor de VS Code. Los accesos a otras vistas siguen disponibles en el menú de la pestaña y en la paleta de comandos.

Abrir o guardar Herramientas conserva las otras pestañas, sus cursores y su zoom. Cerrar solo Herramientas no cancela la simulación. Utiliza **Volver a la vista** para regresar a la pestaña de trabajo anterior. Las rutas individuales tienen prioridad sobre `bin`, y `bin` tiene prioridad sobre PATH. No se instala ninguna herramienta automáticamente.

El árbol nativo utiliza el tema y las fuentes de VS Code. Los formularios y diagramas usan los colores de sus controles y del editor; hay variantes claras y oscuras. La tipografía HDL utiliza la del editor. Se conserva la indentación de cuatro espacios y las guías de VS Code sin sustituir al editor por un visor de código.

## Crear un proyecto

El asistente abre su propia pestaña y tiene tres pasos:

- **Proyecto:** nombre, lenguaje y carpeta de destino elegida con el selector nativo.
- **Placa:** uno de los nueve perfiles incluidos en Lushay. Se generan sus restricciones de reloj y LED; UPduino 3.1 requiere reloj externo en este perfil.
- **Entorno:** PATH automático o un directorio `bin`. Si tus herramientas ya están en `/usr/bin` y se encuentran en PATH, deja la opción automática.

Se crea una carpeta nueva con `controller`, `demo_top`, testbench, restricciones, configuración y un archivo de ayuda. El asistente no sobrescribe una carpeta existente. El proyecto usa un solo lenguaje: VHDL, Verilog o SystemVerilog. Los proyectos mixtos quedan fuera de esta versión.

## RTL y FSM

La interfaz de la entidad se presenta como caja con símbolos de puerto coherentes con el RTL clásico. Los `inout` tienen un símbolo bidireccional. Doble clic en la caja abre su arquitectura si está implementada; una declaración sin arquitectura sigue mostrándose como interfaz.

Las instancias conservan su tamaño y color distintivos. Los bloques amarillos representan celdas FSM reales extraídas por Yosys; doble clic abre su máquina en la pestaña FSM. El RTL mantiene la ruta de jerarquía y los controles para volver o ir al top estructural.

La FSM utiliza petróleo y turquesa, texto claro en tema oscuro y texto oscuro en tema claro. El elemento seleccionado palpita sobre su propio contorno, sin un marco adicional. El RTL usa el mismo tipo de selección. Escape o un clic en el fondo del diagrama eliminan la selección. Se respeta la preferencia de movimiento reducido.

Los estados y las condiciones conservan los enlaces al código. Cuando el compilador no conserva una expresión única para una celda generada, se abre una referencia verificable o la declaración del módulo, y se indica en el inspector. No se inventa una línea exacta para una operación optimizada.

Puedes mover estados, curvaturas y etiquetas desde **Editar disposición**, restablecer el trazado y exportar PNG o SVG. Ctrl + rueda amplía RTL, FSM y Ondas alrededor del puntero.

## Simular y medir

Se mantienen los dos modos: **Archivo testbench** y **Estímulos interactivos**. En el segundo, solo se dibujan las entradas; GHDL/Icarus recalculan la respuesta. Es simulación por software, no depuración física de la FPGA.

Puedes seleccionar señales, añadirlas, quitarlas, ordenarlas y cambiar su formato individual o global. Los valores, desplazamientos por cambios y flancos de subida/bajada usan el cursor A o B activo. Se conservan Δt, las guías, el resumen temporal y el desplazamiento horizontal.

VHDL conserva el resultado GHW original y genera una representación digital VCD para el visor integrado. Verilog/SystemVerilog genera VCD. **Guardar ondas** exporta el archivo de simulación; **Imagen** exporta el diagrama como PNG/SVG.

## Pines, implementación y programación

**Pines** abre el editor gráfico de restricciones de Lushay, con imagen de la placa y selección de pines. Guarda con Ctrl+S.

En **Implementación**, **Generar bitstream** ejecuta las etapas locales y muestra la etapa que está en curso. `Registro` conserva la salida completa. El flujo admite PATH, un directorio bin y las rutas individuales; no exige OSS CAD Suite. En Gowin también se busca `nextpnr-himbaechel` en PATH.

En **Programación**, **Detectar FPGA** llama a `openFPGALoader -b <placa> --detect`. **Programar** usa el último bitstream generado en esta sesión. RAM es la opción inicial; Flash se elige explícitamente y persiste al apagar la placa. Si las fuentes, pines, rutas de herramientas o bytes del bitstream cambiaron, debe generarse de nuevo antes de programar. Esta comprobación evita reutilizar un resultado antiguo. Tras reiniciar la extensión también debes generar de nuevo.

Los permisos USB/controladores dependen de tu instalación del sistema y de la placa. No se realizaron pruebas de programación en hardware físico durante esta entrega. Windows x64 se empaquetó e inspeccionó, pero no se ejecutó VS Code en Windows durante la validación.

## Validación de esta entrega

La carpeta `VALIDACION/` del ZIP incluye el resultado de las pruebas y la revisión de los instaladores. Se probaron los tres lenguajes con GHDL/Yosys/Icarus reales, además de los controles visuales en navegador con los recursos de la extensión. Los árboles, la independencia de paneles, la creación de proyectos y los argumentos de programación se comprobaron con adaptadores de la API de VS Code. La prueba opcional de bitstream completo queda omitida si no está instalada la cadena de placa necesaria.

Se conservan GitHub Actions, los ejemplos, las licencias y los avisos de Lushay/netlistsvg. Esta entrega no publica en Marketplace ni modifica tu repositorio remoto.

## Actualizar desde v0.7.0

El error «No view is registered with id: fpgaedu.projects/design/simulation» se debía a un identificador inválido del contenedor lateral. Instala el VSIX v0.7.1 correspondiente a tu sistema sobre la extensión existente. Después, abre Ctrl+Shift+P y ejecuta **Developer: Reload Window** (Desarrollador: Recargar ventana). No hace falta borrar los proyectos ni las rutas de herramientas. Si tienes una ventana Extension Development Host con F5, detenla y sustituye también sus fuentes por las de esta entrega antes de volver a iniciarla.
